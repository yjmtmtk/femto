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
  city: text(80).optional(),
});
export const registration = z.strictObject({ data: customer });
export const change = z.strictObject({
  version: z.number().int().positive(),
  data: customer.partial().refine((value) => Object.keys(value).length > 0),
});
