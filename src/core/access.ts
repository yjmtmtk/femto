import { z } from "zod";

const grant = z.strictObject({
  collection: z.string().min(1),
  allow: z.array(z.enum(["read", "create", "update", "search", "page"])),
  fields: z.array(z.string().min(1)).min(1).optional(),
  where: z.strictObject({ assignedTo: z.literal("$user.id") }).optional(),
});
const key = z.string().regex(/^[a-zA-Z0-9_-]{32,128}$/);
const id = z.string().min(1).max(120);
const actions = z.array(z.string().min(1)).optional();
export const identity = z.strictObject({ id, actions, grants: z.array(grant) });
const direct = identity.extend({ key });
export type Actor = Omit<z.infer<typeof direct>, "key">;

const named = z
  .strictObject({
    roles: z.record(
      z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]*$/),
      z.array(grant),
    ),
    actors: z.array(
      z.strictObject({ id, key, actions, roles: z.array(z.string()) }),
    ),
  })
  .transform(({ roles, actors }, ctx) =>
    actors.map(({ roles: names, ...actor }) => ({
      ...actor,
      grants: names.flatMap((name) => {
        if (Object.hasOwn(roles, name)) return roles[name]!;
        ctx.addIssue({ code: "custom", message: "Unknown role" });
        return [];
      }),
    })),
  );

export const credentials = z
  .union([z.array(direct), named])
  .refine(
    (entries) =>
      new Set(entries.map((e) => e.key)).size === entries.length &&
      new Set(entries.map((e) => e.id)).size === entries.length &&
      entries.every(
        (e) =>
          new Set(e.grants.map((g) => g.collection)).size === e.grants.length,
      ),
  );

export function permits(
  actor: Actor,
  collection: string,
  permission: "read" | "create" | "update" | "search" | "page",
) {
  return actor.grants.some(
    (g) =>
      g.collection === collection &&
      g.allow.includes("read") &&
      g.allow.includes(permission),
  );
}
