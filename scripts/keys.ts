import { mkdir, readFile, writeFile, rename, unlink } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { access, digest } from "../src/operations/keys.ts";

async function manage([
  operation,
  id,
  actor,
  expiry,
  permissions,
  actions,
  ...extra
]: string[]) {
  const path = ".local/access.json";
  await mkdir(".local", { recursive: true, mode: 0o700 });
  const lock = path + ".lock";
  await writeFile(lock, "", { flag: "wx", mode: 0o600 });
  try {
    const config = access.parse(JSON.parse(await readFile(path, "utf8")));
    if (
      operation === "issue" &&
      id &&
      actor &&
      expiry &&
      permissions &&
      actions &&
      !extra.length
    ) {
      const token = "fmt_" + randomBytes(32).toString("base64url");
      const entry = {
        id,
        actor,
        digest: await digest(token),
        expiresAt: expiry,
        revoked: false,
        permissions: permissions === "-" ? [] : permissions.split(","),
        actions: actions === "-" ? [] : actions.split(","),
      };
      const next = access.parse({ ...config, keys: [...config.keys, entry] });
      if (Date.parse(expiry) <= Date.now()) throw new Error();
      await writeFile(".local/" + id + ".token", token, {
        flag: "wx",
        mode: 0o600,
      });
      config.keys = next.keys;
    } else if (operation === "revoke" && id && actor === undefined) {
      const found = config.keys.find((k) => k.id === id);
      if (!found) throw new Error();
      found.revoked = true;
    } else throw new Error();
    await writeFile(lock, JSON.stringify(config, null, 2) + "\n");
    await rename(lock, path);
  } catch (error) {
    await unlink(lock);
    throw error;
  }
}
try {
  await manage(process.argv.slice(2));
  console.log(
    "Updated local configuration. Apply FEMTO_ACCESS to activate changes.",
  );
} catch {
  console.error(
    "Check .local/access.json, lock, unique key ID, scopes and expiry. Usage: issue ID ACTOR ISO_EXPIRY PERMISSIONS ACTIONS | revoke ID",
  );
  process.exitCode = 1;
}
