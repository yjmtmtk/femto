import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { start } from "../scripts/local.ts";

test("MCP stdio discovery, permission checks and optimistic concurrency", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "femto-mcp-"));
  const keys = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
  const mf = await start(
    JSON.stringify(
      keys.map((key, i) => ({
        key,
        id: "actor" + i,
        grants: [
          {
            collection: "customers",
            allow: [["read", "create", "update"], ["read"], []][i],
          },
        ],
      })),
    ),
    dir,
  );
  t.after(async () => {
    await mf.dispose();
    await rm(dir, { recursive: true, force: true });
  });
  async function connect(token: string) {
    const client = new Client({ name: "test", version: "1" });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ["cli/dist/main.js", "mcp"],
        env: { FEMTO_URL: (await mf.ready).origin, FEMTO_TOKEN: token },
      }),
    );
    t.after(() => client.close());
    return client;
  }
  const writer = await connect(keys[0]!),
    reader = await connect(keys[1]!),
    none = await connect(keys[2]!);
  assert.deepEqual((await none.listTools()).tools, []);
  assert.deepEqual(
    (await reader.listTools()).tools.map((tool) => tool.name),
    ["customers_records_list", "customers_records_get"],
  );
  const tools = (await writer.listTools()).tools;
  assert.equal(tools.length, 4);
  assert.deepEqual(
    tools.find((tool) => tool.name.endsWith("_update"))?.inputSchema.required,
    ["id", "version", "data"],
  );
  async function call(
    c: Client,
    op: string,
    args: Record<string, unknown>,
    status?: number,
  ) {
    const response = await c.callTool({
      name: "customers_records_" + op,
      arguments: args,
    });
    assert.equal(Boolean(response.isError), !!status);
    const result = JSON.parse(
      (response.content as { text: string }[])[0]!.text,
    );
    if (status) assert.equal(result.status, status);
    return result;
  }
  const data = { name: "サンプル商店" };
  assert.equal(
    (await call(reader, "create", { data }, 403)).error.code,
    "forbidden",
  );
  await call(writer, "create", { data: { name: " " } }, 422);
  const row = await call(writer, "create", { data });
  assert.deepEqual(await call(reader, "list", {}), [row]);
  assert.deepEqual(await call(reader, "get", { id: row.id }), row);
  const args = { id: row.id, version: 1, data: { city: "旭川市" } };
  await call(reader, "update", args, 403);
  assert.equal((await call(writer, "update", args)).version, 2);
  assert.equal(
    (await call(writer, "update", args, 409)).error.code,
    "conflict",
  );
});
