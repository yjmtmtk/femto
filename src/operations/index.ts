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
type Context = { store: Store; actor: Actor; id: string };
type Operation = {
  name: string;
  method: string;
  path: string;
  permission: "read" | "create" | "update";
  description: string;
  body?: z.ZodType;
  run: (ctx: Context, value: unknown) => Promise<unknown>;
};
export function operations(actor: Actor): Operation[] {
  const { assignee, project, registration, change } = policy(actor);
  return [
    {
      name: "records.list",
      method: "GET",
      path: base,
      permission: "read",
      description: "取引先を作成日時の新しい順に取得する",
      run: ({ store }) =>
        store
          .list(collection, limit, assignee)
          .then((rows) => rows.map(project)),
    },
    {
      name: "records.get",
      method: "GET",
      path: single,
      permission: "read",
      description: "取引先を1件取得する",
      run: ({ store, id }) =>
        read(store, collection, id, assignee).then(project),
    },
    {
      name: "records.create",
      method: "POST",
      path: base,
      permission: "create",
      description: "取引先を登録する",
      body: registration,
      run: ({ store, actor }, value) =>
        create(store, collection, actor.id, {
          ...parse(registration, value).data,
          ...(assignee ? { assignedTo: assignee } : {}),
        }).then(project),
    },
    {
      name: "records.update",
      method: "PATCH",
      path: single,
      permission: "update",
      description: "指定した項目だけを更新する",
      body: change,
      run: ({ store, actor, id }, value) => {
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
        ).then(project);
      },
    },
  ];
}

export function execute(
  op: Operation,
  ctx: Context,
  input: () => Promise<unknown>,
) {
  if (!permits(ctx.actor, collection, op.permission))
    throw new Failure("forbidden");
  return input().then((value) => op.run(ctx, value));
}

export function describe(actor: Actor) {
  const visible = operations(actor).filter((op) =>
    permits(actor, collection, op.permission),
  );
  return {
    actor: actor.id,
    collections: visible.length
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
          collection,
          description,
          method,
          path,
          effect: permission === "read" ? "read" : "write",
          arguments:
            path === single ? { id: { type: "string", required: true } } : {},
          input,
          output:
            path === base && !body
              ? { type: "Record[]", limit }
              : { type: "Record" },
          errors: {
            unauthorized: "認証情報を確認",
            forbidden: "権限を再確認",
            invalid_input: "入力を修正",
            ...(path === single ? { not_found: "IDを確認" } : {}),
            ...(permission === "update"
              ? { conflict: "再取得し変更内容を確認" }
              : {}),
          },
        };
      },
    ),
  };
}
