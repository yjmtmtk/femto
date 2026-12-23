import { z } from "zod";

export type Data = { [key: string]: string };
export interface Row {
  id: string;
  collection: string;
  data: Data;
  version: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
}
export type Reference = { id: string; assignee?: string };
export interface Store {
  getMany(collection: string, ids: string[], assignee?: string): Promise<Row[]>;
  insert(row: Row, reference?: Reference): Promise<void>;
  list(
    collection: string,
    limit: number,
    assignee?: string,
    query?: { field: string; equals: string },
    cursor?: Pick<Row, "id" | "createdAt">,
  ): Promise<Row[]>;
  get(collection: string, id: string, assignee?: string): Promise<Row | null>;
  replaceIfVersionMatches(
    row: Row,
    expected: number,
    assignee?: string,
    reference?: Reference,
  ): Promise<Row | null>;
}

export class Failure extends Error {}
export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new Failure("invalid_input");
  return parsed.data;
}

export async function create(
  store: Store,
  collection: string,
  actor: string,
  data: Data,
  reference?: Reference,
) {
  const now = new Date().toISOString();
  const row = {
    id: "rec_" + crypto.randomUUID(),
    collection,
    version: 1,
    data,
    createdAt: now,
    updatedAt: now,
    createdBy: actor,
    updatedBy: actor,
  };
  await store.insert(row, reference);
  return row;
}
export async function read(
  store: Store,
  collection: string,
  id: string,
  assignee?: string,
) {
  const row = await store.get(collection, id, assignee);
  if (!row) throw new Failure("not_found");
  return row;
}
export async function patch(
  store: Store,
  collection: string,
  actor: string,
  id: string,
  version: number,
  changes: Data,
  schema: z.ZodType<Data>,
  assignee?: string,
  reference?: Reference,
) {
  const row = await read(store, collection, id, assignee);
  if (row.version !== version) throw new Failure("conflict");
  const data = parse(schema, { ...row.data, ...changes });
  const updated = await store.replaceIfVersionMatches(
    {
      ...row,
      data,
      updatedBy: actor,
      updatedAt: new Date().toISOString(),
      version: version + 1,
    },
    version,
    assignee,
    reference,
  );
  if (!updated) throw new Failure("conflict");
  return updated;
}
