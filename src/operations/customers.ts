import { z } from "zod";

export const collection = "customers";
export const description = "取引先の所在地を管理する";
export const customer = z.strictObject({
  name: z.string().max(120).regex(/\S/u),
  city: z.string().max(80).optional(),
});
export const registration = z.strictObject({ data: customer });
export const change = z.strictObject({
  version: z.number().int().positive(),
  data: customer.partial().refine((value) => Object.keys(value).length > 0),
});
