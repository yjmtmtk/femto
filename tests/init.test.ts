import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

test("init creates isolated development credentials and refuses overwrites", async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), "init-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const init = (target: string) =>
    execFileSync(
      process.execPath,
      [resolve("cli/dist/main.js"), "init", target],
      { cwd, encoding: "utf8", stdio: "pipe" },
    );
  const output = init("one");
  init("two");
  const key = (name: string) =>
    readFile(join(cwd, name, ".local/dev.token"), "utf8");
  const original = await key("one");
  assert.notEqual(original, await key("two"));
  assert.ok(!output.includes(original));
  assert.equal((await stat(join(cwd, "one/.local/dev.token"))).mode & 0o077, 0);
  assert.throws(() => init("one"), /directory_exists/);
  assert.equal(await key("one"), original);
  assert.match(
    await readFile(join(cwd, "one/.gitignore"), "utf8"),
    /\.local\//,
  );
});
