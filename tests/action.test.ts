import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start } from "../scripts/local.ts";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test("one cancellation across REST, CLI and MCP with action-only permission", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "femto-actions-"));
  const key = crypto.randomUUID(),
    other = crypto.randomUUID();
  const mf = await start(
    JSON.stringify({
      roles: {},
      actors: [
        { id: "bot", key, roles: [], actions: ["cancel-reservation"] },
        { id: "other", key: other, roles: [] },
      ],
    }),
    dir,
  );
  t.after(async () => {
    await mf.dispose();
    await rm(dir, { recursive: true, force: true });
  });
  const db = await mf.getD1Database("DB");
  await db.prepare("INSERT INTO sessions VALUES ('s',4,2)").run();
  await db
    .prepare("INSERT INTO reservations VALUES ('r','s',2,'active')")
    .run();
  const url = (await mf.ready).origin;
  const env = { FEMTO_URL: url, FEMTO_TOKEN: key };
  const data = { reservationId: "r", requestId: "req_1" };
  const call = (token: string, value: unknown) =>
    fetch(url + "/api/actions/cancel-reservation", {
      method: "POST",
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
      },
      body: JSON.stringify(value),
    });
  assert.equal((await call(other, data)).status, 403);
  assert.equal((await call(key, { ...data, quantity: 10 })).status, 422);
  const res = await call(key, data);
  assert.equal(res.status, 200);
  const receipt = await res.json();
  assert.equal(receipt.quantity, 2);
  const cli = spawn(
    process.execPath,
    ["cli/dist/main.js", "run", "cancel-reservation"],
    { env },
  );
  let stdout = "";
  cli.stdout.on("data", (b) => (stdout += b));
  cli.stdin.end(JSON.stringify(data));
  assert.equal(await new Promise((resolve) => cli.on("close", resolve)), 0);
  assert.deepEqual(JSON.parse(stdout), receipt);
  const mcp = new Client({ name: "actions", version: "1" });
  await mcp.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["cli/dist/main.js", "mcp"],
      env,
    }),
  );
  t.after(() => mcp.close());
  assert.deepEqual(
    (await mcp.listTools()).tools.map((x) => x.name),
    ["cancel_reservation"],
  );
  const result = await mcp.callTool({
    name: "cancel_reservation",
    arguments: data,
  });
  assert.deepEqual(
    JSON.parse((result.content as { text: string }[])[0]!.text),
    receipt,
  );
  assert.equal((await call(key, { ...data, requestId: "other" })).status, 409);
  assert.equal(
    await db.prepare("SELECT available FROM sessions").first("available"),
    4,
  );
  assert.equal(
    await db.prepare("SELECT count(*) AS n FROM outbox").first("n"),
    1,
  );
});
