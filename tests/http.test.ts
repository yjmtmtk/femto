import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start } from "../scripts/local.ts";

test("Worker over HTTP with persistent local D1", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "femto-"));
  const writer = crypto.randomUUID(),
    reader = crypto.randomUUID(),
    denied = crypto.randomUUID();
  const actor = (id: string, key: string, allow: string[]) => ({
    id,
    key,
    grants: [{ collection: "customers", allow }],
  });
  const config = JSON.stringify([
    actor("staff", writer, ["read", "create", "update"]),
    actor("ai", reader, ["read"]),
    actor("none", denied, []),
  ]);
  let mf = await start(config, directory);
  t.after(async () => {
    await mf.dispose();
    await rm(directory, { recursive: true, force: true });
  });
  const base = "/api/collections/customers/records";
  const request = async (
    key: string,
    path: string,
    method = "GET",
    value?: unknown,
  ) => {
    const response = await fetch(new URL(path, await mf.ready), {
      method,
      headers: {
        "content-type": "application/json",
        "x-actor": "staff",
        ...(key ? { authorization: "Bearer " + key } : {}),
      },
      body: typeof value === "string" ? value : JSON.stringify(value),
    });
    return { status: response.status, body: await response.json() };
  };
  const failure = (status: number, code: string) => ({
    status,
    body: { error: { code } },
  });
  await t.test("discovery, authentication and direct access", async () => {
    for (const key of ["", "wrong"])
      assert.deepEqual(
        await request(key, "/api/describe"),
        failure(401, "unauthorized"),
      );
    assert.deepEqual((await request(denied, "/api/describe")).body, {
      actor: "none",
      collections: {},
      operations: [],
    });
    assert.deepEqual(await request(denied, base), failure(403, "forbidden"));
    const info = (await request(reader, "/api/describe")).body;
    assert.equal(info.actor, "ai");
    assert.deepEqual(
      info.operations.map((o: { name: string }) => o.name),
      ["records.list", "records.get"],
    );
    assert.equal(
      info.collections.customers.fields.properties.name.maxLength,
      120,
    );
    assert.deepEqual(
      await request(reader, base, "POST", "{"),
      failure(403, "forbidden"),
    );
    assert.deepEqual(
      await request(reader, base + "/missing", "PATCH", {}),
      failure(403, "forbidden"),
    );
    assert.deepEqual(
      await request(reader, base + "/missing"),
      failure(404, "not_found"),
    );
  });
  const data = { name: "サンプル商店", city: "旭川市" };
  await t.test(
    "invalid JSON, identity spoofing and invalid fields",
    async () => {
      for (const value of [
        "{",
        " ".repeat(17000),
        { data, createdBy: "ai" },
        { data: { ...data, status: "draft" } },
        { data: { name: "　" } },
      ])
        assert.deepEqual(
          await request(writer, base, "POST", value),
          failure(422, "invalid_input"),
        );
      assert.deepEqual((await request(reader, base)).body, []);
    },
  );
  const created = await request(writer, base, "POST", { data });
  assert.equal(created.status, 201);
  const { id, createdAt } = created.body;
  assert.deepEqual(created.body, {
    id,
    createdAt,
    updatedAt: createdAt,
    version: 1,
    data,
    collection: "customers",
    createdBy: "staff",
    updatedBy: "staff",
  });
  const path = base + "/" + id;
  assert.deepEqual((await request(reader, base)).body, [created.body]);
  assert.deepEqual((await request(reader, path)).body, created.body);
  const update = (city: string) =>
    request(writer, path, "PATCH", { version: 1, data: { city } });
  const results = await Promise.all([update("富良野市"), update("札幌市")]);
  const winner = results.findIndex((r) => r.status === 200);
  assert.ok(winner >= 0);
  assert.deepEqual(results[1 - winner], failure(409, "conflict"));
  const saved = results[winner]!.body;
  assert.deepEqual(saved, {
    ...created.body,
    version: 2,
    updatedAt: saved.updatedAt,
    data: { ...data, city: ["富良野市", "札幌市"][winner] },
  });
  await mf.dispose();
  mf = await start(config, directory);
  assert.deepEqual(await request(reader, path), { status: 200, body: saved });
});
