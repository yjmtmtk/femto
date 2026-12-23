import { z } from "zod";
const grant = z.strictObject({
  collection: z.string().min(1),
  allow: z.array(z.enum(["read", "create", "update"])),
});
const identity = z.strictObject({
  id: z.string().min(1),
  grants: z.array(grant),
});
export type Actor = z.infer<typeof identity>;
export const credentials = z
  .array(identity.extend({ key: z.string().regex(/^[a-zA-Z0-9_-]{32,128}$/) }))
  .refine(
    (entries) =>
      new Set(entries.map((e) => e.key)).size === entries.length &&
      new Set(entries.map((e) => e.id)).size === entries.length,
  );
export function permits(
  actor: Actor,
  collection: string,
  permission: "read" | "create" | "update",
) {
  return actor.grants.some(
    (g) =>
      g.collection === collection &&
      g.allow.includes("read") &&
      g.allow.includes(permission),
  );
}
