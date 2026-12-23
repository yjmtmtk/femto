import { readFile } from "node:fs/promises";
import { start } from "./local.ts";
async function localConfig() {
  const key = await readFile(".local/dev.token", "utf8").catch(() => {
    throw new Error("Run femto init or source examples/env.sh first");
  });
  return JSON.stringify([
    {
      id: "developer",
      key,
      grants: [
        {
          collection: "customers",
          allow: ["read", "create", "update", "search", "page"],
        },
      ],
    },
  ]);
}
const mf = await start(
  process.env.FEMTO_ACCESS ?? process.env.FEMTO_ACTORS ?? (await localConfig()),
  ".local/d1",
  8787,
  process.env.FEMTO_ACCESS === undefined ? "dev" : "access",
);
console.log("Femto", (await mf.ready).origin);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => mf.dispose());
