import type { D1Database } from "@cloudflare/workers-types";
import type { Row, Store } from "../../core/records.ts";
type Stored = Omit<Row, "data"> & { data: string };
function decode(row: Stored): Row {
  return { ...row, data: JSON.parse(row.data) };
}

export function d1(db: D1Database): Store {
  return {
    async insert(r) {
      await db
        .prepare(
          `INSERT INTO records(collection,id,data,version,createdAt,updatedAt,createdBy,updatedBy)
 VALUES(?,?,?,?,?,?,?,?)`,
        )
        .bind(
          r.collection,
          r.id,
          JSON.stringify(r.data),
          r.version,
          r.createdAt,
          r.updatedAt,
          r.createdBy,
          r.updatedBy,
        )
        .run();
    },
    async list(collection, limit) {
      const result = await db
        .prepare(
          "SELECT * FROM records WHERE collection=? ORDER BY createdAt DESC,id DESC LIMIT ?",
        )
        .bind(collection, limit)
        .all<Stored>();
      return result.results.map(decode);
    },
    async get(collection, id) {
      const row = await db
        .prepare("SELECT * FROM records WHERE collection=? AND id=?")
        .bind(collection, id)
        .first<Stored>();
      return row && decode(row);
    },
    async replaceIfVersionMatches(r, expected) {
      const row = await db
        .prepare(
          `UPDATE records SET data=?,version=version+1,updatedAt=?,updatedBy=?
 WHERE collection=? AND id=? AND version=? RETURNING *`,
        )
        .bind(
          JSON.stringify(r.data),
          r.updatedAt,
          r.updatedBy,
          r.collection,
          r.id,
          expected,
        )
        .first<Stored>();
      return row && decode(row);
    },
  };
}
