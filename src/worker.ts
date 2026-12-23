import { files } from "./adapters/r2/files.ts";
import { cancellations } from "./adapters/d1/reservations.ts";
import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { handle } from "./adapters/http/index.ts";
import { d1 } from "./adapters/d1/store.ts";

export default {
  fetch(
    request: Request,
    env: {
      DB: D1Database;
      FILES: R2Bucket;
      FEMTO_ACTORS?: string;
      FEMTO_LOCAL?: string;
      FEMTO_ACCESS?: string;
    },
  ) {
    return handle(request, d1(env.DB), env, {
      cancel: cancellations(env.DB),
      files: files(env.FILES),
    });
  },
};
