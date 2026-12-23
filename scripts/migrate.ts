import { readFile } from "node:fs/promises";
import type { Miniflare } from "miniflare";

export async function migrate(mf: Miniflare) {
  const db = await mf.getD1Database("DB");
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)",
    )
    .run();
  for (const name of [
    "0001_records.sql",
    "0002_reservations.sql",
    "0003_audit.sql",
  ]) {
    if (
      await db
        .prepare("SELECT name FROM schema_migrations WHERE name=?")
        .bind(name)
        .first()
    )
      continue;
    const sql = await readFile(
      new URL("../migrations/" + name, import.meta.url),
      "utf8",
    );
    const statements = sql
      .split(sql.includes("-- statement") ? /^-- statement\s*$/m : /;\s*$/m)
      .map((s) => s.trim())
      .filter(Boolean);
    await db.batch([
      ...statements.map((s) => db.prepare(s)),
      db.prepare("INSERT INTO schema_migrations(name) VALUES(?)").bind(name),
    ]);
  }
  return db;
}
