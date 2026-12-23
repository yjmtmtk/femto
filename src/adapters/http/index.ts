import { access, resolveKey } from "../../operations/keys.ts";
import type { Services } from "../../operations/action.ts";
import { configuration as credentials } from "../../operations/configuration.ts";
import { type Actor } from "../../core/access.ts";
import { Failure, type Store } from "../../core/records.ts";
import { describe, execute, operations } from "../../operations/index.ts";

const statuses = new Map([
  ["unauthorized", 401],
  ["forbidden", 403],
  ["not_found", 404],
  ["conflict", 409],
  ["invalid_input", 422],
]);
function send(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      "cache-control": "no-store",
      ...(status === 401 ? { "www-authenticate": "Bearer" } : {}),
    },
  });
}
type Auth = {
  FEMTO_ACCESS?: string;
  FEMTO_LOCAL?: string;
  FEMTO_ACTORS?: string;
};
async function authenticate(req: Request, env: Auth): Promise<Actor> {
  const key = /^Bearer ([A-Za-z0-9_-]+)$/i.exec(
    req.headers.get("authorization") ?? "",
  )?.[1];
  if (!key) throw new Failure("unauthorized");
  if (env.FEMTO_ACCESS !== undefined)
    return resolveKey(access.parse(JSON.parse(env.FEMTO_ACCESS)), key);
  if (env.FEMTO_LOCAL !== "1" || !env.FEMTO_ACTORS)
    throw new Failure("unauthorized");
  const match = credentials
    .parse(JSON.parse(env.FEMTO_ACTORS))
    .find((item) => item.key === key);
  if (!match) throw new Failure("unauthorized");
  return { id: match.id, grants: match.grants, actions: match.actions };
}
async function body(req: Request) {
  if (
    req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !==
    "application/json"
  )
    throw new Failure("invalid_input");
  const stream = req.body?.getReader();
  if (!stream) throw new Failure("invalid_input");
  const bytes = new Uint8Array(16384);
  let length = 0;
  try {
    while (true) {
      const { value, done } = await stream.read();
      if (done) break;
      if (length + value.length > bytes.length) {
        await stream.cancel();
        throw new Failure("invalid_input");
      }
      bytes.set(value, length);
      length += value.length;
    }
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        bytes.subarray(0, length),
      ),
    );
  } catch {
    throw new Failure("invalid_input");
  }
}
export async function handle(
  req: Request,
  store: Store,
  config: Auth,
  services: Services,
) {
  try {
    const actor = await authenticate(req, config);
    const { pathname, search } = new URL(req.url);
    if (search) throw new Failure("invalid_input");
    if (req.method === "GET" && pathname === "/api/describe")
      return send(describe(actor));
    const id = pathname.split("/").at(-1)!;
    const op = operations(actor).find(
      (o) =>
        o.method === req.method &&
        (o.path.endsWith("/{id}")
          ? id && o.path.replace("{id}", () => id) === pathname
          : o.path === pathname),
    );
    if (!op) throw new Failure("not_found");
    const result = await execute(op, { store, actor, id, ...services }, () =>
      op.body ? body(req) : Promise.resolve(undefined),
    );
    return send(result, op.permission === "create" ? 201 : 200);
  } catch (error) {
    const code =
      error instanceof Failure && statuses.has(error.message)
        ? error.message
        : "internal_error";
    return send({ error: { code } }, statuses.get(code) ?? 500);
  }
}
