import { page, pageInput } from "../core/page.ts";
import { z } from "zod";
import { create, read, patch, Failure } from "../core/records.ts";
import { action } from "../operations/action.ts";

const collection = "applications";
const text = z.string().regex(/\S/).max(2000);
const submission = z.strictObject({
  subject: z.string().regex(/\S/).max(120),
  message: text,
});
const application = submission.extend({
  state: z.enum(["pending", "returned", "approved"]),
  comment: z.string().max(2000),
});
const lookup = z.strictObject({ applicationId: z.string().min(1) });
const versioned = lookup.extend({ version: z.number().int().positive() });
const output = { type: "Application" };
export const forms = [
  action(
    "review-page",
    "申請をページ単位で取得する",
    pageInput,
    "read",
    { type: "Page", limit: 50, fields: ["items", "nextCursor"] },
    ({ store }, input) => page(store, collection, input),
  ),
  action(
    "submit-form",
    "申請を提出する",
    submission,
    "write",
    output,
    ({ store, actor }, input) =>
      create(store, collection, actor.id, {
        ...input,
        state: "pending",
        comment: "",
      }),
  ),
  action(
    "my-application",
    "本人の申請と審査結果を確認する",
    lookup,
    "read",
    output,
    async ({ store, actor }, { applicationId }) => {
      const row = await read(store, collection, applicationId);
      if (row.createdBy !== actor.id) throw new Failure("not_found");
      return row;
    },
  ),
  action(
    "review-inbox",
    "審査用に直近の申請を取得する",
    z.strictObject({}),
    "read",
    { type: "Application[]", limit: 50 },
    ({ store }) => store.list(collection, 50),
  ),
  action(
    "review-form",
    "申請を承認または差し戻す",
    versioned.extend({
      decision: z.enum(["approved", "returned"]),
      comment: text,
    }),
    "write",
    output,
    async ({ store, actor }, { applicationId, version, decision, comment }) => {
      const row = await read(store, collection, applicationId);
      if (row.createdBy === actor.id) throw new Failure("forbidden");
      if (row.data.state !== "pending" || row.version !== version)
        throw new Failure("conflict");
      return patch(
        store,
        collection,
        actor.id,
        applicationId,
        version,
        { state: decision, comment },
        application,
      );
    },
  ),
  action(
    "resubmit-form",
    "差し戻された本人の申請を修正して再提出する",
    versioned.extend(submission.shape),
    "write",
    output,
    async ({ store, actor }, { applicationId, version, ...changes }) => {
      const row = await read(store, collection, applicationId);
      if (row.createdBy !== actor.id) throw new Failure("not_found");
      if (row.data.state !== "returned" || row.version !== version)
        throw new Failure("conflict");
      return patch(
        store,
        collection,
        actor.id,
        applicationId,
        version,
        { ...changes, state: "pending", comment: "" },
        application,
      );
    },
  ),
];
