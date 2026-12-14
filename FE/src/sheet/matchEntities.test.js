import { test } from "node:test";
import assert from "node:assert/strict";
import { matchEntities } from "./matchEntities.js";

test("splits text around matched entities", () => {
  const parts = matchEntities("Cast Fireball now", [{ regex: /Fireball/g, name: "Fireball" }]);
  assert.equal(parts.length, 3);
  assert.deepEqual(parts[1], { text: "Fireball", entity: { name: "Fireball" } });
  assert.equal(parts.map((p) => p.text).join(""), "Cast Fireball now");
});

test("no matchers -> one plain part", () => {
  assert.deepEqual(matchEntities("hello", []), [{ text: "hello", entity: null }]);
});

test("a global regex can be reused", () => {
  const m = [{ regex: /a/g, name: "A" }];
  assert.equal(matchEntities("a b a", m).filter((p) => p.entity).length, 2);
  assert.equal(matchEntities("a b a", m).filter((p) => p.entity).length, 2);
});
