import { test } from "node:test";
import assert from "node:assert/strict";
import { CONDITIONS } from "../state/conditions.js";
import { summary, taken } from "./notes.js";

test("every condition has a summary in both editions, an own one none", () => {
  for (const old2014 of [true, false]) {
    for (const n of CONDITIONS) assert.ok(summary(n, { old2014 })?.length > 15, `${n} ${old2014}`);
    for (let level = 0; level <= 6; level++) assert.ok(summary("Exhaustion", { old2014, level }), `${level} ${old2014}`);
    assert.equal(summary("Hexed", { old2014 }), null);
    assert.equal(summary("constructor", { old2014 }), null);
  }
  assert.notEqual(summary("Grappled", { old2014: true }), summary("Grappled", { old2014: false }));
  assert.equal(summary("Exhaustion", { old2014: false, level: 2 }), "−4 ke všem d20 testům · −10 ft Speed");
});

test("which conditions take the turn away", () => {
  const all = (n) => ({ action: n, bonus: n, reaction: n });
  for (const n of ["Stunned", "Paralyzed", "Petrified", "Unconscious", "Incapacitated"]) assert.deepEqual(taken([{ n }]), all(n));
  assert.deepEqual(taken([{ n: "Poisoned" }, { n: "Hexed" }]), all(null));
  assert.deepEqual(taken([{ n: "Prone" }, { n: "Stunned" }, { n: "Paralyzed" }]), all("Stunned"));
});
