import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start } from "../scripts/local.ts";
import { client, ApiError } from "../cli/src/client.ts";
import { configuration } from "../src/operations/configuration.ts";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const full = {
  collection: "customers",
  allow: ["read", "create", "update", "search"],
};
const sales = {
  ...full,
  where: { assignedTo: "$user.id" },
  fields: ["name", "referrerId"],
};
const admin = crypto.randomUUID(),
  alice = crypto.randomUUID(),
  bob = crypto.randomUUID();
const config = {
  roles: { admin: [full], sales: [sales] },
  actors: [
    { id: "admin", key: admin, roles: ["admin"] },
    { id: "alice", key: alice, roles: ["sales"] },
    { id: "bob", key: bob, roles: ["sales"] },
  ],
};

test("configuration rejects unknown fields and unusable grants", () => {
  for (const fields of [["missing"], ["city"], ["constructor"]])
    assert.equal(
      configuration.safeParse({
        ...config,
        roles: { ...config.roles, sales: [{ ...sales, fields }] },
      }).success,
      false,
    );
});

test("assignee and field policy applies to REST, CLI client and MCP", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "femto-policy-"));
  const mf = await start(JSON.stringify(config), dir);
  t.after(async () => {
    await mf.dispose();
    await rm(dir, { recursive: true, force: true });
  });
  const url = (await mf.ready).origin;
  const connect = (token: string) =>
    client({ FEMTO_URL: url, FEMTO_TOKEN: token });
  const a = connect(alice),
    b = connect(bob),
    root = connect(admin);
  const api = (token: string, id: string, body?: unknown) =>
    fetch(url + "/api/collections/customers/records/" + id, {
      method: body ? "PATCH" : "GET",
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
  const info = await a.describe();
  assert.doesNotMatch(JSON.stringify(info), /city|assignedTo/);
  const row = await root.run("customers", "records.create", undefined, {
    data: { name: "公開", city: "秘密", assignedTo: "alice" },
  });
  const own = await b.run("customers", "records.create", undefined, {
    data: { name: "別担当" },
  });
  assert.equal(
    (await root.run("customers", "records.get", own.id)).data.assignedTo,
    "bob",
  );
  assert.equal((await api(alice, own.id)).status, 404);
  assert.equal(
    (await api(alice, own.id, { version: 9, data: { name: "変更" } })).status,
    404,
  );
  for (const data of [
    { city: "変更" },
    { assignedTo: "bob" },
    { unknown: "x" },
  ]) {
    const res = await api(alice, row.id, { version: 1, data });
    assert.equal(res.status, 422);
    assert.deepEqual(await res.json(), { error: { code: "invalid_input" } });
  }
  const updated = await a.run("customers", "records.update", row.id, {
    version: 1,
    data: { name: "更新" },
  });
  assert.deepEqual(updated.data, { name: "更新" });
  assert.deepEqual((await root.run("customers", "records.get", row.id)).data, {
    ...row.data,
    name: "更新",
  });
  const db = await mf.getD1Database("DB");
  await db.batch(
    Array.from({ length: 51 }, (_, i) =>
      db
        .prepare(
          "INSERT INTO records SELECT collection,?,data,version,?,updatedAt,createdBy,updatedBy FROM records WHERE id=?",
        )
        .bind("late" + i, "2099", own.id),
    ),
  );
  assert.deepEqual(await a.run("customers", "records.list"), [updated]);
  const search = (field: string, equals: string) =>
    a.run("customers", "records.search", undefined, { field, equals });
  assert.deepEqual(await search("name", "更新"), [updated]);
  assert.deepEqual(await search("name", "別担当"), []);
  for (const field of ["city", "assignedTo", "referrerId", "unknown"])
    await assert.rejects(
      search(field, "秘密"),
      (err) => err instanceof ApiError && err.status === 422,
    );
  const mcp = new Client({ name: "policy", version: "1" });
  await mcp.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["cli/dist/main.js", "mcp"],
      env: { FEMTO_URL: url, FEMTO_TOKEN: alice },
    }),
  );
  t.after(() => mcp.close());
  assert.doesNotMatch(JSON.stringify(await mcp.listTools()), /city|assignedTo/);
  const hidden = await mcp.callTool({
    name: "customers_records_search",
    arguments: { field: "city", equals: "秘密" },
  });
  assert.equal(hidden.isError, true);
  assert.doesNotMatch(JSON.stringify(hidden), /city|秘密/);
  const result = await mcp.callTool({
    name: "customers_records_list",
    arguments: {},
  });
  assert.deepEqual(
    JSON.parse((result.content as { text: string }[])[0]!.text),
    [updated],
  );
  const linked = await a.run("customers", "records.create", undefined, {
    data: { name: "紹介先", referrerId: row.id },
  });
  assert.deepEqual(linked.relations.referrer, {
    id: row.id,
    data: { name: "更新" },
  });
  for (const referrerId of [own.id, linked.id, "rec_" + crypto.randomUUID()]) {
    await assert.rejects(
      a.run("customers", "records.update", linked.id, {
        version: 1,
        data: { referrerId },
      }),
      (err) => err instanceof ApiError && err.status === 422,
    );
  }
  const relink = await a.run("customers", "records.update", linked.id, {
    version: 1,
    data: { referrerId: row.id },
  });
  assert.equal(relink.version, 2);
  await root.run("customers", "records.update", row.id, {
    version: 2,
    data: { assignedTo: "bob" },
  });
  const after = await a.run("customers", "records.get", linked.id);
  assert.deepEqual(after.data, { name: "紹介先" });
  assert.equal(after.relations, undefined);
  assert.deepEqual(await a.run("customers", "records.list"), [after]);
  assert.equal(
    (await root.run("customers", "records.get", linked.id)).relations.referrer
      .id,
    row.id,
  );
  await assert.rejects(
    a.run("customers", "records.get", row.id),
    (err) => err instanceof ApiError && err.status === 404,
  );
});
