import type { D1Database } from "@cloudflare/workers-types";
import {
  Failure,
  type Reference,
  type Row,
  type Store,
} from "../../core/records.ts";
type Stored = Omit<Row, "data"> & { data: string };
function decode(row: Stored): Row {
  return { ...row, data: JSON.parse(row.data) };
}

function scope(assignee?: string) {
  return assignee === undefined
    ? { sql: "", args: [] }
    : { sql: " AND json_extract(data,'$.assignedTo')=?", args: [assignee] };
}

// Recheck target visibility in the same statement as the mutation.
function guard(collection: string, reference?: Reference) {
  if (!reference) return { sql: "", args: [] };
  const filter = scope(reference.assignee);
  return {
    sql: `EXISTS (SELECT 1 FROM records WHERE collection=? AND id=?${filter.sql})`,
    args: [collection, reference.id, ...filter.args],
  };
}

export function d1(db: D1Database): Store {
  return {
    async getMany(collection, ids, assignee) {
      if (!ids.length) return [];
      const filter = scope(assignee);
      const result = await db
        .prepare(
          `SELECT * FROM records WHERE collection=? AND id IN (SELECT value FROM json_each(?))${filter.sql}`,
        )
        .bind(collection, JSON.stringify(ids), ...filter.args)
        .all<Stored>();
      return result.results.map(decode);
    },
    async insert(r, reference) {
      const target = guard(r.collection, reference);
      const result = await db
        .prepare(
          `INSERT INTO records(collection,id,data,version,createdAt,updatedAt,createdBy,updatedBy)
 SELECT ?,?,?,?,?,?,?,? ${target.sql ? "WHERE " + target.sql : ""}`,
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
          ...target.args,
        )
        .run();
      if (!result.meta.changes) throw new Failure("invalid_input");
    },
    async list(collection, limit, assignee, query, cursor) {
      const filter = scope(assignee);
      const result = await db
        .prepare(
          `SELECT * FROM records WHERE collection=?${filter.sql} ${query ? "AND json_extract(data,?)=?" : ""} ${cursor ? "AND (createdAt,id)<(?,?)" : ""} ORDER BY createdAt DESC,id DESC LIMIT ?`,
        )
        .bind(
          collection,
          ...filter.args,
          ...(query ? ["$." + query.field, query.equals] : []),
          ...(cursor ? [cursor.createdAt, cursor.id] : []),
          limit,
        )
        .all<Stored>();
      return result.results.map(decode);
    },
    async get(collection, id, assignee) {
      const filter = scope(assignee);
      const row = await db
        .prepare(
          `SELECT * FROM records WHERE collection=? AND id=?${filter.sql}`,
        )
        .bind(collection, id, ...filter.args)
        .first<Stored>();
      return row && decode(row);
    },
    async replaceIfVersionMatches(r, expected, assignee, reference) {
      const target = guard(r.collection, reference);
      const filter = scope(assignee);
      const row = await db
        .prepare(
          `UPDATE records SET data=?,version=version+1,updatedAt=?,updatedBy=?
 WHERE collection=? AND id=? AND version=?${filter.sql} ${target.sql ? "AND " + target.sql : ""} RETURNING *`,
        )
        .bind(
          JSON.stringify(r.data),
          r.updatedAt,
          r.updatedBy,
          r.collection,
          r.id,
          expected,
          ...filter.args,
          ...target.args,
        )
        .first<Stored>();
      return row && decode(row);
    },
  };
}
