import { z } from "zod";

export const collection = "customers";
export const description = "取引先の所在地を管理する";
// JSON Schema counts Unicode code points, whereas String.length counts UTF-16 units.
function text(maxLength: number, schema = z.string()) {
  return schema
    .refine((value) => Array.from(value).length <= maxLength)
    .meta({ maxLength });
}
export const customer = z.strictObject({
  name: text(120, z.string().regex(/\S/u)),
  referrerId: z
    .string()
    .regex(/^rec_[a-f0-9-]{36}$/)
    .describe("紹介元の顧客ID")
    .optional(),
  city: text(80).optional(),
  assignedTo: z.string().min(1).max(120).optional(),
});
export const registration = z.strictObject({ data: customer });
export const change = z.strictObject({
  version: z.number().int().positive(),
  data: customer.partial().refine((value) => Object.keys(value).length > 0),
});

import { credentials, type Actor } from "../core/access.ts";
import type { Row } from "../core/records.ts";

export const configuration = credentials.refine((entries) =>
  entries.every((actor) =>
    actor.grants.every(
      (g) =>
        g.collection === collection &&
        (!g.fields ||
          (g.fields.every((field) => Object.hasOwn(customer.shape, field)) &&
            (!g.allow.includes("search") ||
              g.fields.some((f) => f === "name" || f === "city")) &&
            (!g.allow.includes("create") || g.fields.includes("name")) &&
            (!g.allow.includes("update") ||
              g.fields.some((field) => !g.where || field !== "assignedTo")))),
    ),
  ),
);

export function policy(actor: Actor) {
  const grant = actor.grants.find((g) => g.collection === collection);
  const assignee = grant?.where ? actor.id : undefined;
  const fields = grant?.fields ?? Object.keys(customer.shape);
  const mask = (
    names: string[],
  ): Partial<Record<keyof typeof customer.shape, true>> =>
    Object.fromEntries(names.map((key) => [key, true as const]));
  const readable = customer.pick(mask(fields));
  const writable = customer.pick(
    mask(fields.filter((f) => !assignee || f !== "assignedTo")),
  );
  const project = (row: Row) => ({
    ...row,
    data: Object.fromEntries(
      Object.entries(row.data).filter(([k]) => fields.includes(k)),
    ),
  });
  return {
    assignee,
    readable,
    search: z.strictObject({
      field: z.enum(fields.filter((f) => f === "name" || f === "city")),
      equals: z.string().max(240),
    }),
    project,
    registration: z.strictObject({ data: writable }),
    change: z.strictObject({
      version: change.shape.version,
      data: writable.partial().refine((v) => Object.keys(v).length > 0),
    }),
  };
}
