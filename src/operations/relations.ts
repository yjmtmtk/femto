import { Failure, type Data, type Store, type Row } from "../core/records.ts";
import { collection } from "./customers.ts";

export async function reference(
  store: Store,
  data: Data,
  assignee?: string,
  source?: string,
) {
  const id = data.referrerId;
  if (!id) return;
  if (id === source || !(await store.get(collection, id, assignee)))
    throw new Failure("invalid_input");
  return { id, assignee };
}

// Resolve only one hop. Never return an unchecked target ID, including nested references.
export async function expand(
  store: Store,
  rows: Row[],
  project: (row: Row) => Row,
  assignee?: string,
) {
  const visible = rows.map(project);
  const ids = new Set<string>();
  for (const row of visible)
    if (row.data.referrerId) ids.add(row.data.referrerId);
  if (!ids.size) return visible;
  const targets = new Map(
    (await store.getMany(collection, [...ids], assignee)).map((row) => [
      row.id,
      project(row),
    ]),
  );
  return visible.map((row) => {
    const { referrerId, ...data } = row.data;
    const target = referrerId && targets.get(referrerId);
    if (!target) return { ...row, data };
    const { referrerId: _, ...fields } = target.data;
    return { ...row, relations: { referrer: { id: target.id, data: fields } } };
  });
}
