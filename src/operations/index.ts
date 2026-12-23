import {
  actionName,
  cancellation,
  type Cancel,
} from "../extensions/reservations.ts";
import { expand, reference } from "./relations.ts";
import { z } from "zod";
import { permits, type Actor } from "../core/access.ts";
import {
  create,
  patch,
  read,
  parse,
  Failure,
  type Store,
} from "../core/records.ts";
import { collection, description, customer, policy } from "./customers.ts";

const base = "/api/collections/" + collection + "/records";
const single = base + "/{id}";
const limit = 50;
type Context = { cancel: Cancel; store: Store; actor: Actor; id: string };
type Operation = {
  name: string;
  method: string;
  path: string;
  permission: "read" | "create" | "update" | "search" | "action";
  description: string;
  body?: z.ZodType;
  run: (ctx: Context, value: unknown) => Promise<unknown>;
};
export function operations(actor: Actor): Operation[] {
  const { assignee, project, registration, change, search } = policy(actor);
  const present = (store: Store) => (row: import("../core/records.ts").Row) =>
    expand(store, [row], project, assignee).then((rows) => rows[0]);
  return [
    {
      name: actionName,
      method: "POST",
      path: "/api/actions/" + actionName,
      permission: "action",
      description:
        "予約を取り消して返席する。再送時は同じ requestId を指定する",
      body: cancellation,
      run: ({ cancel, actor }, value) =>
        cancel(actor.id, parse(cancellation, value)),
    },
    {
      name: "records.list",
      method: "GET",
      path: base,
      permission: "read",
      description: "取引先を作成日時の新しい順に取得する",
      run: ({ store }) =>
        store
          .list(collection, limit, assignee)
          .then((rows) => expand(store, rows, project, assignee)),
    },
    {
      name: "records.search",
      method: "POST",
      path: base + "/search",
      permission: "search",
      description: "閲覧可能な項目の完全一致で取引先を検索する",
      body: search,
      run: ({ store }, value) =>
        store
          .list(collection, limit, assignee, parse(search, value))
          .then((rows) => expand(store, rows, project, assignee)),
    },
    {
      name: "records.get",
      method: "GET",
      path: single,
      permission: "read",
      description: "取引先を1件取得する",
      run: ({ store, id }) =>
        read(store, collection, id, assignee).then(present(store)),
    },
    {
      name: "records.create",
      method: "POST",
      path: base,
      permission: "create",
      description: "取引先を登録する",
      body: registration,
      run: async ({ store, actor }, value) => {
        const { data } = parse(registration, value);
        return create(
          store,
          collection,
          actor.id,
          {
            ...data,
            ...(assignee ? { assignedTo: assignee } : {}),
          },
          await reference(store, data, assignee),
        ).then(present(store));
      },
    },
    {
      name: "records.update",
      method: "PATCH",
      path: single,
      permission: "update",
      description: "指定した項目だけを更新する",
      body: change,
      run: async ({ store, actor, id }, value) => {
        const { version, data } = parse(change, value);
        return patch(
          store,
          collection,
          actor.id,
          id,
          version,
          data,
          customer,
          assignee,
          await reference(store, data, assignee, id),
        ).then(present(store));
      },
    },
  ];
}

function authorized(actor: Actor, op: Operation) {
  return op.permission === "action"
    ? actor.actions?.includes(op.name) === true
    : permits(actor, collection, op.permission);
}
export function execute(
  op: Operation,
  ctx: Context,
  input: () => Promise<unknown>,
) {
  if (!authorized(ctx.actor, op)) throw new Failure("forbidden");
  return input().then((value) => op.run(ctx, value));
}

export function describe(actor: Actor) {
  const visible = operations(actor).filter((op) => authorized(actor, op));
  return {
    actor: actor.id,
    collections: permits(actor, collection, "read")
      ? {
          [collection]: {
            description,
            fields: z.toJSONSchema(policy(actor).readable),
          },
        }
      : {},
    operations: visible.map(
      ({ name, method, path, permission, description, body }) => {
        const input = body ? z.toJSONSchema(body) : undefined;
        if (input && permission === "update")
          Object.assign(input.properties!.data as object, { minProperties: 1 });
        return {
          name,
          collection: permission === "action" ? "actions" : collection,
          description,
          method,
          path,
          effect:
            permission === "read" || permission === "search" ? "read" : "write",
          arguments:
            path === single ? { id: { type: "string", required: true } } : {},
          input,
          output:
            permission === "action"
              ? {
                  type: "Receipt",
                  fields: ["reservationId", "sessionId", "quantity", "eventId"],
                }
              : (path === base && !body) || permission === "search"
                ? { type: "Record[]", limit }
                : { type: "Record" },
          errors: {
            unauthorized: "認証情報を確認",
            forbidden: "権限を再確認",
            invalid_input: "入力を修正",
            ...(path === single ? { not_found: "IDを確認" } : {}),
            ...(permission === "action"
              ? { conflict: "予約状態と依頼IDを確認" }
              : {}),
            ...(permission === "update"
              ? { conflict: "再取得し変更内容を確認" }
              : {}),
          },
        };
      },
    ),
  };
}
