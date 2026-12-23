import { cancellations } from "./adapters/d1/reservations.ts";
import type { D1Database } from "@cloudflare/workers-types";
import { handle } from "./adapters/http/index.ts";
import { d1 } from "./adapters/d1/store.ts";

export default {
  fetch(request: Request, env: { DB: D1Database; FEMTO_ACTORS: string }) {
    return handle(request, d1(env.DB), env.FEMTO_ACTORS, cancellations(env.DB));
  },
};
