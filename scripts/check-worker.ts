import { Miniflare } from "miniflare";
import { migrate } from "./migrate.ts";
import { digest } from "../src/operations/keys.ts";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const token = "fmt_" + randomBytes(32).toString("base64url");
const config = {
  actors: [
    { id: "tester", grants: [{ collection: "customers", allow: ["read"] }] },
  ],
  keys: [
    {
      id: "one",
      actor: "tester",
      digest: await digest(token),
      expiresAt: new Date(Date.now() + 60000).toISOString(),
      revoked: false,
      permissions: ["read"],
      actions: [],
    },
  ],
};
const script = await readFile(
  process.argv[2] ?? ".cloudflare/output/v1/workers/default/bundle/index.js",
  "utf8",
);
const mf = new Miniflare({
  modules: true,
  script,
  compatibilityDate: "2026-06-01",
  d1Databases: ["DB"],
  r2Buckets: ["FILES"],
  bindings: { FEMTO_ACCESS: JSON.stringify(config) },
});
try {
  await migrate(mf);
  const url = "https://example.org/api/collections/customers/records";
  assert.equal((await mf.dispatchFetch(url)).status, 401);
  const res = await mf.dispatchFetch(url, {
    headers: { Authorization: "Bearer " + token },
  });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), []);
  console.log("cf build smoke test passed");
} finally {
  await mf.dispose();
}
