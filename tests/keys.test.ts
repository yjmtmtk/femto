import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, mkdir, copyFile, readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { access, resolveKey } from "../src/operations/keys.ts";
import { start } from "../scripts/local.ts";
import { client, ApiError } from "../cli/src/client.ts";

test("issued credentials expire, rotate and cannot widen actor grants", async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), "keys-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await mkdir(join(cwd, ".local"));
  await copyFile("examples/access.json", join(cwd, ".local/access.json"));
  const run = (...args: string[]) =>
    execFileSync(process.execPath, [resolve("scripts/keys.ts"), ...args], {
      cwd,
      encoding: "utf8",
      stdio: "pipe",
    });
  const read = (file: string) => readFile(join(cwd, ".local", file), "utf8");
  const expiry = new Date(Date.now() + 3600000).toISOString();
  const issue = (id: string) =>
    run("issue", id, "sales_01", expiry, "read", "publish-news");
  const output = issue("first");
  const first = await read("first.token");
  assert.equal(output.includes(first), false);
  assert.equal((await read("access.json")).includes(first), false);
  assert.equal((await stat(join(cwd, ".local/first.token"))).mode & 0o077, 0);
  assert.throws(() => issue("first"));
  issue("second");
  const config = access.parse(JSON.parse(await read("access.json")));
  assert.deepEqual((await resolveKey(config, first)).actions, []);
  await assert.rejects(
    resolveKey(config, first, Date.parse(expiry)),
    /unauthorized/,
  );
  run("revoke", "first");
  const mf = await start(
    await read("access.json"),
    join(cwd, "db"),
    0,
    "access",
  );
  t.after(() => mf.dispose());
  const url = (await mf.ready).origin;
  const api = (token: string) => client({ FEMTO_URL: url, FEMTO_TOKEN: token });
  await assert.rejects(
    api(first).describe(),
    (e) => e instanceof ApiError && e.status === 401,
  );
  const token = await read("second.token");
  const info = await api(token).describe();
  assert.equal(info.actor, "sales_01");
  assert.ok(info.operations.every((o) => o.effect === "read"));
  const response = await fetch(url + "/api/collections/customers/records", {
    method: "POST",
    headers: { authorization: "Bearer " + token },
  });
  assert.equal(response.status, 403);
});
