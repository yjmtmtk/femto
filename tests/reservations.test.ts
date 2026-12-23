import { Miniflare } from "miniflare";
import { test } from "node:test";
import assert from "node:assert/strict";
import { migrate } from "../scripts/migrate.ts";
import { cancellations, deliverNext } from "../src/adapters/d1/reservations.ts";

test("atomic seat returns, replay and notification retry", async (t) => {
  const mf = new Miniflare({
    modules: true,
    compatibilityDate: "2026-06-01",
    script: "export default {fetch(){return new Response()}}",
    d1Databases: ["DB"],
  });
  t.after(() => mf.dispose());
  const db = await migrate(mf);
  await migrate(mf);
  await db.prepare("INSERT INTO sessions VALUES('s',10,5)").run();
  await db
    .prepare(
      "INSERT INTO reservations VALUES ('r','s',2,'active'),('r2','s',3,'active'),('invalid','s',10,'active')",
    )
    .run();
  const cancel = cancellations(db);
  const args = { reservationId: "r", requestId: "one" };
  const receipts = await Promise.all([cancel("a", args), cancel("a", args)]);
  assert.deepEqual(receipts[0], receipts[1]);
  await assert.rejects(
    cancel("a", { ...args, reservationId: "r2" }),
    /conflict/,
  );
  await assert.rejects(cancel("b", args), /conflict/);
  assert.equal(
    await db.prepare("SELECT available FROM sessions").first("available"),
    7,
  );
  const delivered: string[] = [];
  await assert.rejects(
    deliverNext(
      db,
      async (e) => {
        delivered.push(e.eventId);
        throw new Error("offline");
      },
      0,
    ),
    /offline/,
  );
  const send = async (e: { eventId: string }) => {
    delivered.push(e.eventId);
  };
  assert.equal(await deliverNext(db, send, 1), false);
  const results = await Promise.all([
    deliverNext(db, send, 60001),
    deliverNext(db, send, 60001),
  ]);
  assert.equal(results.filter(Boolean).length, 1);
  assert.deepEqual(delivered, [receipts[0].eventId, receipts[0].eventId]);
  assert.equal(await deliverNext(db, send, 150000), false);
  const race = await Promise.allSettled(
    ["two", "three"].map((requestId) =>
      cancel("a", { reservationId: "r2", requestId }),
    ),
  );
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(
    await db.prepare("SELECT available FROM sessions").first("available"),
    10,
  );
  await assert.rejects(
    cancel("a", { reservationId: "invalid", requestId: "four" }),
  );
  assert.equal(
    await db
      .prepare("SELECT state FROM reservations WHERE id='invalid'")
      .first("state"),
    "active",
  );
  for (const table of ["seat_returns", "outbox", "audit_log"])
    assert.equal(
      await db.prepare("SELECT count(*) AS n FROM " + table).first("n"),
      2,
    );
});
