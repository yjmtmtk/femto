import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { start } from "../scripts/local.ts";
import { client, ApiError } from "../cli/src/client.ts";

async function fixture(t: TestContext, permissions: string[][]) {
  const dir = await mkdtemp(join(tmpdir(), "femto-extensions-"));
  const actors = permissions.map((actions, i) => ({
    id: "user" + i,
    key: crypto.randomUUID(),
    actions,
    grants: [],
  }));
  const mf = await start(JSON.stringify(actors), dir);
  t.after(async () => {
    await mf.dispose();
    await rm(dir, { recursive: true, force: true });
  });
  const url = (await mf.ready).origin;
  const run = (i: number, name: string, input: unknown) =>
    client({ FEMTO_URL: url, FEMTO_TOKEN: actors[i]!.key }).run(
      "actions",
      name,
      undefined,
      input,
    );
  return { mf, run };
}
const status = (code: number) => (err: unknown) =>
  err instanceof ApiError && err.status === code;

test("R2 attachments follow news visibility and publication requires separate approval", async (t) => {
  const { mf, run } = await fixture(t, [
    ["draft-news", "publish-news"],
    ["preview-news", "publish-news"],
    ["read-news"],
  ]);
  const input = { title: "開店", body: "明日", attachment: "地図の説明" };
  const draft = await run(0, "draft-news", input);
  const lookup = { articleId: draft.articleId };
  assert.equal(draft.state, "draft");
  assert.equal(draft.attachmentKey, undefined);
  assert.equal(
    (await (await mf.getR2Bucket("FILES")).list()).objects.length,
    1,
  );
  assert.deepEqual(await run(1, "preview-news", lookup), draft);
  await assert.rejects(run(2, "read-news", lookup), status(404));
  await assert.rejects(
    run(0, "publish-news", { ...lookup, version: 1 }),
    status(403),
  );
  await assert.rejects(
    run(2, "publish-news", { ...lookup, version: 1 }),
    status(403),
  );
  const results = await Promise.allSettled(
    [1, 1].map((version) => run(1, "publish-news", { ...lookup, version })),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const published = await run(2, "read-news", lookup);
  assert.equal(published.attachment, input.attachment);
  assert.equal(published.state, "published");
  assert.equal(published.version, 2);
  await assert.rejects(
    run(1, "publish-news", { ...lookup, version: 2 }),
    status(409),
  );
});

test("form workflow protects ownership, revision and approval transitions", async (t) => {
  const { run } = await fixture(t, [
    ["submit-form", "my-application", "resubmit-form", "review-form"],
    ["review-inbox", "review-form"],
    ["my-application", "resubmit-form"],
  ]);
  const input = { subject: "利用申請", message: "申請内容" };
  await assert.rejects(
    run(0, "submit-form", { ...input, state: "approved" }),
    status(422),
  );
  const row = await run(0, "submit-form", input);
  const lookup = { applicationId: row.id };
  assert.deepEqual(await run(1, "review-inbox", {}), [row]);
  await assert.rejects(run(2, "my-application", lookup), status(404));
  const decision = {
    ...lookup,
    version: 1,
    decision: "returned",
    comment: "追記してください",
  };
  await assert.rejects(run(0, "review-form", decision), status(403));
  const returned = await run(1, "review-form", decision);
  assert.equal(returned.data.state, "returned");
  const revision = { ...input, ...lookup, version: 2, message: "追記済み" };
  await assert.rejects(run(2, "resubmit-form", revision), status(404));
  assert.equal((await run(0, "resubmit-form", revision)).version, 3);
  await assert.rejects(run(1, "review-form", decision), status(409));
  const approval = {
    ...decision,
    version: 3,
    decision: "approved",
    comment: "承認",
  };
  const results = await Promise.allSettled([
    run(1, "review-form", approval),
    run(1, "review-form", approval),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await run(0, "my-application", lookup)).data.state, "approved");
  await assert.rejects(
    run(0, "resubmit-form", { ...revision, version: 4 }),
    status(409),
  );
});
