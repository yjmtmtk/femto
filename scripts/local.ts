import { access } from "../src/operations/keys.ts";
import { build } from "esbuild";
import { Miniflare } from "miniflare";
import { configuration as credentials } from "../src/operations/configuration.ts";
import { migrate } from "./migrate.ts";

export async function start(
  config: string,
  directory: string,
  port = 0,
  mode: "dev" | "access" = "dev",
) {
  try {
    (mode === "dev" ? credentials : access).parse(JSON.parse(config));
  } catch {
    throw new Error("Invalid authentication configuration");
  }
  const buildResult = await build({
    entryPoints: ["src/worker.ts"],
    format: "esm",
    target: "es2023",
    bundle: true,
    write: false,
  });
  const mf = new Miniflare({
    host: "127.0.0.1",
    port,
    modules: true,
    script: buildResult.outputFiles[0]!.text,
    compatibilityDate: "2026-06-01",
    bindings:
      mode === "dev"
        ? { FEMTO_LOCAL: "1", FEMTO_ACTORS: config }
        : { FEMTO_ACCESS: config },
    d1Databases: { DB: "femto" },
    d1Persist: directory,
    r2Buckets: { FILES: "femto-files" },
    r2Persist: directory + "/r2",
  });
  try {
    await migrate(mf);
    return mf;
  } catch (error) {
    await mf.dispose();
    throw error;
  }
}
