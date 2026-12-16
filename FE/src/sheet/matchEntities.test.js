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

const matcher = (name) => ({
  type: "x",
  name,
  regex: new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi"),
});

test("finds the same names as searching for each one in turn", () => {
  // the first in the list wins where names overlap
  const names = ["Shield", "Healing Word", "Potion of Healing", "Healing", "Shield of Faith", "Light", "Hunter's Mark", "+1 Dagger", "Dagger"];
  const matchers = names.map(matcher);
  const found = (text) => matchEntities(text, matchers).filter((p) => p.entity).map((p) => `${p.text}=${p.entity.name}`);
  assert.deepEqual(found("Shield of Faith, SHIELDS, shield."), ["Shield=Shield", "shield=Shield"]);
  assert.deepEqual(found("potion of healing; healing word; Healing"), [
    "potion of healing=Potion of Healing",
    "healing word=Healing Word",
    "Healing=Healing",
  ]);
  assert.deepEqual(found("Hunter's Mark\nlight-dagger Lighting élight"), [
    "Hunter's Mark=Hunter's Mark",
    "light=Light",
    "dagger=Dagger",
    "light=Light",
  ]);
  const text = "Cast Light, light! (dagger) & more";
  assert.equal(matchEntities(text, matchers).map((p) => p.text).join(""), text);
});

test("a long text with thousands of names doesn't hold the page up", () => {
  const matchers = Array.from({ length: 3400 }, (_, i) => matcher(`Name${i} of Things`));
  const text = "The dragon has Name7 of Things and Name3000 of things, light and rope.\n".repeat(800);
  const start = performance.now();
  const parts = matchEntities(text, matchers);
  assert.equal(parts.filter((p) => p.entity).length, 1600);
  assert.ok(performance.now() - start < 300, `${Math.round(performance.now() - start)} ms`);
});
