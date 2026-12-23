import { z } from "zod";
import { identity, type Actor } from "../core/access.ts";
import { validActor } from "./configuration.ts";
import { Failure } from "../core/records.ts";

const label = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const key = z.strictObject({
  id: label,
  actor: label,
  digest: z.string().regex(/^[a-f0-9]{64}$/),
  expiresAt: z.iso.datetime(),
  revoked: z.boolean(),
  permissions: z.array(z.enum(["read", "create", "update", "search", "page"])),
  actions: z.array(z.string()),
});
export const access = z
  .strictObject({
    actors: z.array(identity.extend({ id: label }).refine(validActor)),
    keys: z.array(key),
  })
  .refine(
    ({ actors, keys }) =>
      new Set(actors.map((a) => a.id)).size === actors.length &&
      actors.every(
        (a) =>
          new Set(a.grants.map((g) => g.collection)).size === a.grants.length,
      ) &&
      new Set(keys.map((k) => k.id)).size === keys.length &&
      new Set(keys.map((k) => k.digest)).size === keys.length &&
      keys.every((k) => actors.some((a) => a.id === k.actor)),
  );
export type Access = z.infer<typeof access>;

export async function digest(token: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function resolveKey(
  config: Access,
  token: string,
  now = Date.now(),
): Promise<Actor> {
  if (!/^fmt_[A-Za-z0-9_-]{43}$/.test(token)) throw new Failure("unauthorized");
  const hash = await digest(token);
  const credential = config.keys.find((k) => k.digest === hash);
  if (
    !credential ||
    credential.revoked ||
    Date.parse(credential.expiresAt) <= now
  )
    throw new Failure("unauthorized");
  const actor = config.actors.find((a) => a.id === credential.actor);
  if (!actor) throw new Failure("unauthorized");
  return {
    id: actor.id,
    actions: (actor.actions ?? []).filter((a) =>
      credential.actions.includes(a),
    ),
    grants: actor.grants.map((g) => ({
      ...g,
      allow: g.allow.filter((p) => credential.permissions.includes(p)),
    })),
  };
}
