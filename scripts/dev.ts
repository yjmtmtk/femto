import { start } from "./local.ts";
const mf = await start(process.env.FEMTO_ACTORS ?? "", ".local/d1", 8787);
console.log("Femto", (await mf.ready).origin);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => mf.dispose());
