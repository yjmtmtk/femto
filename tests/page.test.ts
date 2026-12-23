import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start } from "../scripts/local.ts";
import { createFemto, ApiError, type Cursor } from "@yjmtmtk/femto";

test("keyset pages retain tied visible rows, hide other fields and recheck scope", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "pages-"));
  const token = crypto.randomUUID();
  const config = [
    {
      id: "a",
      key: token,
      actions: ["review-page"],
      grants: [
        {
          collection: "customers",
          allow: ["read", "page", "search"],
          fields: ["name"],
          where: { assignedTo: "$user.id" },
        },
      ],
    },
  ];
  const mf = await start(JSON.stringify(config), dir);
  t.after(async () => {
    await mf.dispose();
    await rm(dir, { recursive: true, force: true });
  });
  const db = await mf.getD1Database("DB");
  const createdAt = new Date().toISOString();
  const insert = (id: string, collection: string, assignedTo: string) =>
    db
      .prepare("INSERT INTO records VALUES(?,?,?,1,?,?,?,?)")
      .bind(
        collection,
        id,
        JSON.stringify({ name: "店", city: "秘密", assignedTo }),
        createdAt,
        createdAt,
        "mgr",
        "mgr",
      );
  await db.batch(
    Array.from({ length: 80 }, (_, i) =>
      insert("r" + String(i).padStart(2, "0"), "customers", i % 4 ? "a" : "b"),
    ),
  );
  await db.batch([
    insert("a1", "applications", "a"),
    insert("a2", "applications", "a"),
  ]);
  const api = createFemto({ url: (await mf.ready).origin, token });
  let cursor: Cursor | undefined;
  const ids: string[] = [];
  do {
    const result = await api.customers.page({
      cursor,
      limit: 13,
      filter: { field: "name", equals: "店" },
    });
    if (!cursor) await insert("r99", "customers", "a").run();
    for (const item of result.items) {
      assert.deepEqual(item.data, { name: "店" });
      ids.push(item.id);
    }
    cursor = result.nextCursor ?? undefined;
  } while (cursor);
  assert.equal(ids.length, 60);
  assert.equal(new Set(ids).size, 60);
  assert.ok(ids.every((id) => id !== "r99" && Number(id.slice(1)) % 4 !== 0));
  assert.deepEqual(ids, [...ids].sort().reverse());
  for (const options of [
    { limit: 0 },
    { limit: 51 },
    { filter: { field: "city" as const, equals: "秘密" } },
  ])
    await assert.rejects(
      api.customers.page(options),
      (e) => e instanceof ApiError && e.status === 422,
    );
  const inbox = (await api.run("review-page", { limit: 1 })) as {
    nextCursor: Cursor;
  };
  assert.equal(inbox.nextCursor.id, "a2");
  const next = (await api.run("review-page", { cursor: inbox.nextCursor })) as {
    items: { id: string }[];
  };
  assert.deepEqual(
    next.items.map((row) => row.id),
    ["a1"],
  );
});
