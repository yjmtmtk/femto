import { execFileSync } from "node:child_process";
import { readFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const dir = resolve(".local/release");
await mkdir(dir, { recursive: true });
const [pack] = JSON.parse(
  execFileSync(
    "npm",
    [
      "pack",
      "-w",
      "cli",
      "--ignore-scripts",
      "--json",
      "--pack-destination",
      dir,
    ],
    { encoding: "utf8" },
  ),
);
assert.equal(pack.name, "@yjmtmtk/femto");
const expected = [
  "README.md",
  "package.json",
  "dist/starter.json",
  ...["client", "main", "mcp", "project", "sdk"].flatMap((name) => [
    "dist/" + name + ".js",
    "dist/" + name + ".d.ts",
  ]),
];
assert.deepEqual(
  pack.files.map((entry: { path: string }) => entry.path).sort(),
  expected.sort(),
);
const archive = join(dir, pack.filename);
const template = JSON.parse(
  execFileSync("tar", ["-xOf", archive, "package/dist/starter.json"], {
    encoding: "utf8",
  }),
);
for (const path of Object.keys(template)) {
  assert.match(
    path,
    /^(?:\.gitignore|package\.json|README\.md|tsconfig\.json|(?:src|scripts)\/[a-zA-Z0-9_/-]+\.ts|migrations\/\d+_[a-z]+\.sql|docs\/operations\.md|examples\/(?:access\.json|env\.sh|welcome\.ts\.txt))$/,
  );
}
const cwd = await mkdtemp(join(tmpdir(), "femto-package-"));
try {
  execFileSync(
    "npm",
    ["install", "--ignore-scripts", "--no-audit", "--no-fund", archive],
    { cwd },
  );
  const output = execFileSync("npx", ["--offline", "femto", "init", "sample"], {
    cwd,
    encoding: "utf8",
  });
  assert.equal(JSON.parse(output).directory, join(cwd, "sample"));
  execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      'import {createFemto} from "@yjmtmtk/femto";if(typeof createFemto!=="function")process.exit(1)',
    ],
    { cwd },
  );
  console.log(
    pack.filename,
    "sha256",
    createHash("sha256")
      .update(await readFile(archive))
      .digest("hex"),
  );
} finally {
  await rm(cwd, { recursive: true, force: true });
}
