#!/usr/bin/env node
import { client, ApiError } from "./client.ts";
import { readFileSync } from "node:fs";

async function main([command, collection, id, ...extra]: string[]) {
  if (!command || ["help", "--help", "-h"].includes(command)) {
    console.log(`femto init DIRECTORY
femto dev
femto describe
femto mcp
femto run ACTION < body.json
femto list COLLECTION
femto page COLLECTION < page.json
femto search COLLECTION < query.json
femto get COLLECTION ID
femto create COLLECTION < body.json
femto update COLLECTION ID < body.json
Set FEMTO_TOKEN and optionally FEMTO_URL (default http://127.0.0.1:8787).`);
    return;
  }
  if (command === "init" || command === "dev") {
    const { init, dev } = await import("./project.ts");
    if (command === "init" && collection && id === undefined)
      return init(collection);
    if (command === "dev" && collection === undefined) return dev();
    throw new ApiError(422, "invalid_input");
  }
  const api = client(process.env);
  if (command === "mcp" && collection === undefined) {
    const { serve } = await import("./mcp.ts");
    return serve(api);
  }
  if (command === "describe" && !collection) return api.describe();
  if (
    !collection ||
    extra.length ||
    !["run", "list", "page", "get", "create", "update", "search"].includes(
      command,
    )
  )
    throw new ApiError(422, "invalid_input");
  let body;
  if (
    command === "page" ||
    command === "run" ||
    command === "search" ||
    command === "create" ||
    command === "update"
  ) {
    try {
      body = JSON.parse(readFileSync(0, "utf8"));
    } catch {
      throw new ApiError(422, "invalid_input");
    }
  }
  if (command === "run") return api.run("actions", collection, id, body);
  return api.run(collection, "records." + command, id, body);
}
try {
  const result = await main(process.argv.slice(2));
  if (result !== undefined) console.log(JSON.stringify(result));
} catch (err) {
  console.error(
    JSON.stringify(
      err instanceof ApiError ? err : new ApiError(0, "connection_error"),
    ),
  );
  process.exitCode = 1;
}
