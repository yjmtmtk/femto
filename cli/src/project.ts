import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { ApiError } from "./client.ts";

export async function init(directory: string) {
  const root = resolve(directory);
  const template: Record<string, string> = JSON.parse(
    await readFile(new URL("./starter.json", import.meta.url), "utf8"),
  );
  try {
    await mkdir(root, { mode: 0o700 });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST")
      throw new ApiError(0, "directory_exists");
    throw new ApiError(0, "cannot_create_directory");
  }
  for (const [path, source] of Object.entries(template)) {
    const dest = join(root, path);
    await mkdir(dirname(dest), { recursive: true });
    await writeFile(dest, source, { flag: "wx" });
  }
  await mkdir(join(root, ".local"), { mode: 0o700 });
  await writeFile(
    join(root, ".local/dev.token"),
    randomBytes(32).toString("base64url"),
    { mode: 0o600, flag: "wx" },
  );
  return {
    directory: root,
    next: ["npm install", "npm run check", "npm run dev"],
  };
}
export async function dev() {
  const entry = resolve("scripts/dev.ts");
  try {
    const pkg = JSON.parse(await readFile("package.json", "utf8"));
    if (pkg.femtoProject !== 1) throw new Error();
    await access(entry);
  } catch {
    throw new ApiError(0, "not_femto_project");
  }
  try {
    await import(pathToFileURL(entry).href);
  } catch {
    throw new ApiError(0, "dev_start_failed");
  }
}
