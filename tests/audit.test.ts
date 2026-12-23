import { Miniflare } from "miniflare";
import { test } from "node:test";
import assert from "node:assert/strict";
import { migrate } from "../scripts/migrate.ts";
import { d1 } from "../src/adapters/d1/store.ts";
import { create, patch } from "../src/core/records.ts";
import { customer } from "../src/operations/customers.ts";

test("audit snapshots are committed only with successful mutations", async (t) => {
  const mf = new Miniflare({
    modules: true,
    compatibilityDate: "2026-06-01",
    script: "export default {fetch(){return new Response()}}",
    d1Databases: ["DB"],
  });
  t.after(() => mf.dispose());
  const db = await migrate(mf);
  const store = d1(db);
  const row = await create(store, "customers", "creator", { name: "first" });
  await patch(
    store,
    "customers",
    "editor",
    row.id,
    1,
    { name: "second" },
    customer,
  );
  assert.equal(await store.replaceIfVersionMatches(row, 1), null);
  await migrate(mf);
  const result = await db
    .prepare(
      "SELECT actor,operation,version,data FROM audit_log JOIN revisions USING(sequence) WHERE record_id=? ORDER BY version",
    )
    .bind(row.id)
    .all();
  assert.deepEqual(result.results, [
    {
      actor: "creator",
      operation: "create",
      version: 1,
      data: '{"name":"first"}',
    },
    {
      actor: "editor",
      operation: "update",
      version: 2,
      data: '{"name":"second"}',
    },
  ]);
  await db
    .prepare(
      "CREATE TRIGGER simulate_failure BEFORE INSERT ON revisions BEGIN SELECT RAISE(ABORT,'history unavailable'); END;",
    )
    .run();
  await assert.rejects(
    patch(store, "customers", "editor", row.id, 2, { name: "third" }, customer),
  );
  assert.equal((await store.get("customers", row.id))?.version, 2);
  assert.equal(
    await db.prepare("SELECT count(*) AS n FROM audit_log").first("n"),
    2,
  );
});
