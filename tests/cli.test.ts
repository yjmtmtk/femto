import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start } from "../scripts/local.ts";
import { client } from "../cli/src/client.ts";

test("CLI rejects insecure remote connections", () => {
  assert.throws(
    () => client({ FEMTO_URL: "http://example.com", FEMTO_TOKEN: "test" }),
    /invalid_url/,
  );
});
test("CLI discovers and invokes Worker operations", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "femto-cli-"));
  const writer = crypto.randomUUID(),
    reader = crypto.randomUUID();
  const mf = await start(
    JSON.stringify(
      [writer, reader].map((key, i) => ({
        key,
        id: "actor" + i,
        grants: [
          {
            collection: "customers",
            allow: i ? ["read"] : ["read", "create", "update"],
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
  const url = (await mf.ready).origin;
  async function run(key: string, args: string[], body?: unknown) {
    const child = spawn(process.execPath, ["cli/dist/main.js", ...args], {
      env: { FEMTO_URL: url, FEMTO_TOKEN: key },
    });
    let out = "",
      err = "";
    child.stdout.on("data", (chunk) => (out += chunk));
    child.stderr.on("data", (chunk) => (err += chunk));
    child.stdin.end(JSON.stringify(body));
    const status = await new Promise((resolve) => child.on("close", resolve));
    assert.equal(status, err ? 1 : 0);
    assert.ok(!(out + err).includes(key));
    return JSON.parse(err || out);
  }
  assert.equal((await run(reader, ["describe"])).operations.length, 2);
  const data = { name: "商店" };
  assert.deepEqual(await run(reader, ["create", "customers"], { data }), {
    status: 403,
    error: { code: "forbidden" },
  });
  const row = await run(writer, ["create", "customers"], { data });
  assert.deepEqual(await run(reader, ["list", "customers"]), [row]);
  assert.deepEqual(await run(reader, ["get", "customers", row.id]), row);
  const args = ["update", "customers", row.id],
    patch = { version: 1, data: { city: "旭川市" } };
  assert.equal((await run(writer, args, patch)).version, 2);
  assert.deepEqual(await run(writer, args, patch), {
    status: 409,
    error: { code: "conflict" },
  });
});
