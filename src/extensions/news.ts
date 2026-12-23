import { z } from "zod";
import { create, read, patch, Failure, type Row } from "../core/records.ts";
import { action, type Context } from "../operations/action.ts";

const title = z.string().regex(/\S/).max(120);
const body = z.string().regex(/\S/).max(5000);
const article = z.strictObject({
  title,
  body,
  state: z.enum(["draft", "published"]),
  attachmentKey: z.string().optional(),
  publishedAt: z.string().optional(),
});
const lookup = z.strictObject({ articleId: z.string().min(1) });
const versioned = lookup.extend({ version: z.number().int().positive() });
const output = { type: "Article" };
async function render({ files }: Context, row: Row) {
  const { attachmentKey, ...data } = row.data;
  const attachment = attachmentKey ? await files.get(attachmentKey) : undefined;
  return { articleId: row.id, version: row.version, ...data, attachment };
}
export const news = [
  action(
    "draft-news",
    "お知らせの下書きを作成する",
    z.strictObject({
      title,
      body,
      attachment: z.string().max(4096).optional(),
    }),
    "write",
    output,
    async (ctx, { title, body, attachment }) => {
      const data: Record<string, string> = { title, body, state: "draft" };
      if (attachment !== undefined) {
        data.attachmentKey = "news/" + crypto.randomUUID();
        await ctx.files.put(data.attachmentKey, attachment);
      }
      const row = await create(ctx.store, "news", ctx.actor.id, data);
      return render(ctx, row);
    },
  ),
  action(
    "preview-news",
    "担当者が下書きと添付を確認する",
    lookup,
    "read",
    output,
    async (ctx, { articleId }) =>
      render(ctx, await read(ctx.store, "news", articleId)),
  ),
  action(
    "publish-news",
    "確認済みの下書きを公開する",
    versioned,
    "write",
    output,
    async (ctx, { articleId, version }) => {
      const draft = await read(ctx.store, "news", articleId);
      if (draft.createdBy === ctx.actor.id) throw new Failure("forbidden");
      if (draft.data.state !== "draft" || draft.version !== version)
        throw new Failure("conflict");
      const row = await patch(
        ctx.store,
        "news",
        ctx.actor.id,
        articleId,
        version,
        { state: "published", publishedAt: new Date().toISOString() },
        article,
      );
      return render(ctx, row);
    },
  ),
  action(
    "read-news",
    "公開されたお知らせと添付を取得する",
    lookup,
    "read",
    output,
    async (ctx, { articleId }) => {
      const row = await read(ctx.store, "news", articleId);
      if (row.data.state !== "published") throw new Failure("not_found");
      return render(ctx, row);
    },
  ),
];
