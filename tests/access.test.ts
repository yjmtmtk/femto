import { test } from "node:test";
import assert from "node:assert/strict";
import { credentials } from "../src/core/access.ts";
import { describe } from "../src/operations/index.ts";
const grant = { collection: "customers", allow: ["read"] };
const reader = { id: "ai", key: crypto.randomUUID(), grants: [grant] };
test("reject duplicate keys and unsupported scopes", () => {
  for (const extra of [{ fields: [] }, { where: {} }])
    assert.equal(
      credentials.safeParse([{ ...reader, grants: [{ ...grant, ...extra }] }])
        .success,
      false,
    );
  assert.equal(
    credentials.safeParse([reader, { ...reader, id: "other" }]).success,
    false,
  );
});
test("describe filters operations and requires read for record responses", () => {
  const [actor] = credentials.parse([reader]);
  assert.deepEqual(
    describe(actor!).operations.map((o) => o.name),
    ["records.list", "records.get"],
  );
  assert.deepEqual(
    describe({
      id: "x",
      grants: [{ collection: "customers", allow: ["create"] }],
    }).collections,
    {},
  );
  const update = describe({
    id: "x",
    grants: [{ collection: "customers", allow: ["read", "update"] }],
  }).operations.at(-1);
  assert.equal(
    (update?.input?.properties?.data as { minProperties: number })
      .minProperties,
    1,
  );
});
test("named roles reject unknown and overlapping grants", () => {
  const roles = { sales: [grant], other: [grant] };
  const parse = (names: string[]) =>
    credentials.safeParse({
      roles,
      actors: [{ id: "ai", key: reader.key, roles: names }],
    });
  assert.deepEqual(parse(["sales"]).data, [reader]);
  for (const names of [["missing"], ["constructor"], ["sales", "other"]])
    assert.equal(parse(names).success, false);
});
