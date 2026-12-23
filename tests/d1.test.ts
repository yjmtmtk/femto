import { Miniflare } from "miniflare";
import { test } from "node:test";
import assert from "node:assert/strict";
import { migrate } from "../scripts/migrate.ts";
import { d1 } from "../src/adapters/d1/store.ts";
import { create, patch } from "../src/core/records.ts";
import { customer, collection } from "../src/operations/customers.ts";

test("local D1 isolates collections and rejects stale writes atomically", async (t) => {
  const mf = new Miniflare({
    modules: true,
    compatibilityDate: "2026-06-01",
    script: "export default {fetch(){return new Response()}}",
    d1Databases: ["DB"],
  });
  t.after(() => mf.dispose());
  const store = d1(await migrate(mf));
  const original = await create(store, collection, "one", { name: "商店" });
  assert.equal(await store.get("other", original.id), null);
  const updated = await patch(
    store,
    collection,
    "two",
    original.id,
    1,
    { city: "富良野市" },
    customer,
  );
  assert.deepEqual(updated, {
    ...original,
    version: 2,
    updatedBy: "two",
    updatedAt: updated.updatedAt,
    data: { name: "商店", city: "富良野市" },
  });
  assert.equal(await store.replaceIfVersionMatches(original, 1), null);
  assert.deepEqual(await store.get(collection, original.id), updated);
  await create(store, collection, "one", { name: "銀行" });
  assert.equal((await store.list(collection, 1)).length, 1);
});
