import { readFile } from "node:fs/promises";
import type { Miniflare } from "miniflare";

export async function migrate(mf: Miniflare) {
  const db = await mf.getD1Database("DB");
  const sql = await readFile(
    new URL("../migrations/0001_records.sql", import.meta.url),
    "utf8",
  );
  await db.batch(
    sql
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => db.prepare(s)),
  );
  return db;
}
