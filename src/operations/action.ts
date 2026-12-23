import type { z } from "zod";
import type { Actor } from "../core/access.ts";
import { parse, type Store } from "../core/records.ts";
import type { Cancel } from "../extensions/reservations.ts";
export interface Files {
  put(key: string, content: string): Promise<void>;
  get(key: string): Promise<string>;
}
export type Services = { cancel: Cancel; files: Files };
export type Context = Services & { store: Store; actor: Actor; id: string };
export function action<T>(
  name: string,
  description: string,
  body: z.ZodType<T>,
  effect: "read" | "write",
  output: object,
  run: (ctx: Context, input: T) => Promise<unknown>,
) {
  return {
    name,
    description,
    body,
    effect,
    output,
    permission: "action" as const,
    method: "POST",
    path: "/api/actions/" + name,
    run: (ctx: Context, value: unknown) => run(ctx, parse(body, value)),
  };
}
