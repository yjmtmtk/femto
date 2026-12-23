export type Operation = {
  collection: string;
  name: string;
  method: string;
  path: string;
  description: string;
  effect: "read" | "write";
  output: Record<string, unknown>;
  errors: Record<string, string>;
  arguments: Record<string, unknown>;
  input?: { properties: Record<string, unknown>; required?: string[] };
};
export type Description = {
  actor: string;
  collections: Record<
    string,
    { description: string; fields: Record<string, unknown> }
  >;
  operations: Operation[];
};
export class ApiError extends Error {
  status: number;
  constructor(status: number, code: string) {
    super(code);
    this.status = status;
  }
  toJSON() {
    return { status: this.status, error: { code: this.message } };
  }
}
export function client(env: Record<string, string | undefined>) {
  const token = env.FEMTO_TOKEN;
  if (!token) throw new ApiError(401, "unauthorized");
  const url = new URL(env.FEMTO_URL ?? "http://127.0.0.1:8787");
  const local =
    url.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (!local && url.protocol !== "https:") ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new ApiError(0, "invalid_url");
  async function request(path: string, method: string, body?: unknown) {
    const endpoint = new URL(path, url);
    if (
      endpoint.origin !== url.origin ||
      !endpoint.pathname.startsWith("/api/")
    )
      throw new ApiError(0, "invalid_route");
    const res = await fetch(endpoint, {
      method,
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    const result = await res.json();
    if (!res.ok)
      throw new ApiError(res.status, result.error?.code ?? "http_error");
    return result;
  }
  return {
    describe: (): Promise<Description> => request("/api/describe", "GET"),
    async run(collection: string, name: string, id?: unknown, body?: unknown) {
      const info = await this.describe();
      const op = info.operations.find(
        (o) => o.collection === collection && o.name === name,
      );
      if (!op) throw new ApiError(403, "forbidden");
      return this.invoke(op, id, body);
    },
    async invoke(op: Operation, id?: unknown, body?: unknown) {
      const needsId = Object.hasOwn(op.arguments, "id");
      if (
        needsId !== (id !== undefined) ||
        (needsId &&
          (typeof id !== "string" || !id || id === "." || id === "..")) ||
        Boolean(op.input) !== (body !== undefined)
      )
        throw new ApiError(422, "invalid_input");
      const path = op.path.replace("{id}", () =>
        encodeURIComponent(String(id)),
      );
      return request(path, op.method, body);
    },
  };
}
export type Client = ReturnType<typeof client>;
