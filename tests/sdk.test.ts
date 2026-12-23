import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start } from "../scripts/local.ts";
import { createFemto, ApiError } from "@yjmtmtk/femto";

test("SDK uses discovery and preserves conflict and permission errors", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "femto-sdk-"));
  const token = crypto.randomUUID();
  const mf = await start(
    JSON.stringify([
      {
        id: "test",
        key: token,
        grants: [
          {
            collection: "customers",
            allow: ["read", "create", "update", "search"],
          },
        ],
        actions: ["submit-form"],
      },
    ]),
    dir,
  );
  t.after(async () => {
    await mf.dispose();
    await rm(dir, { recursive: true, force: true });
  });
  const api = createFemto({ url: (await mf.ready).origin, token });
  assert.equal((await api.describe()).actor, "test");
  const row = await api.customers.create({ name: "店" });
  assert.deepEqual(await api.customers.get(row.id), row);
  assert.deepEqual(await api.customers.list(), [row]);
  const updated = await api.customers.update(row.id, row.version, {
    city: "札幌市",
  });
  assert.deepEqual(await api.customers.search("city", "札幌市"), [updated]);
  await assert.rejects(
    api.customers.update(row.id, 1, { name: "変更" }),
    (e) => e instanceof ApiError && e.status === 409,
  );
  await api.run("submit-form", { subject: "申請", message: "本文" });
  await assert.rejects(
    api.run("review-inbox", {}),
    (e) => e instanceof ApiError && e.status === 403,
  );
});
