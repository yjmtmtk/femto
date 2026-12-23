import { z } from "zod";
import type { Store } from "./records.ts";
export const pageInput = z.strictObject({
  limit: z.number().int().min(1).max(50).optional(),
  cursor: z
    .strictObject({
      createdAt: z.iso.datetime(),
      id: z.string().min(1).max(128),
    })
    .optional(),
});
type Input = z.infer<typeof pageInput> & {
  filter?: { field: string; equals: string };
};
export async function page(
  store: Store,
  collection: string,
  { limit = 50, cursor, filter }: Input,
  assignee?: string,
) {
  const rows = await store.list(
    collection,
    limit + 1,
    assignee,
    filter,
    cursor,
  );
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? { createdAt: last.createdAt, id: last.id }
        : null,
  };
}
