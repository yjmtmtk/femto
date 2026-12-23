import { test } from "node:test";
import assert from "node:assert/strict";
import { registration, change } from "../src/operations/customers.ts";
test("customer schema accepts boundaries and rejects invalid fields", () => {
  const name = "店".repeat(120),
    city = "市".repeat(80);
  registration.parse({ data: { name, city } });
  for (const data of [
    {},
    { name: "　 " },
    { name: 3 },
    { name: name + "a" },
    { name, city: city + "a" },
    { name, city: null },
    { name, status: "draft" },
    { name, createdBy: "me" },
  ])
    assert.equal(registration.safeParse({ data }).success, false);
  assert.equal(
    registration.safeParse({ data: { name }, version: 1 }).success,
    false,
  );
});
test("patch requires a positive integer version and nonempty changes", () => {
  change.parse({ version: 1, data: { city: "旭川市" } });
  for (const version of [undefined, 0, -1, 1.1, "1"])
    assert.equal(
      change.safeParse({ version, data: { city: "" } }).success,
      false,
    );
  for (const data of [{}, { id: "x" }, { name: " " }, { city: 5 }])
    assert.equal(change.safeParse({ version: 1, data }).success, false);
});
test("Unicode supplementary characters count once, as in JSON Schema", () => {
  const name = "𠮷".repeat(120),
    city = "🌊".repeat(80);
  registration.parse({ data: { name, city } });
  assert.equal(
    change.safeParse({ version: 1, data: { city: city + "市" } }).success,
    false,
  );
});
