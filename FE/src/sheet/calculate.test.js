import { test } from "node:test";
import assert from "node:assert/strict";
import { calculate, derived } from "./calculate.js";

test("calculate returns only changed derived values", () => {
  const out = calculate({
    strength: "15",
    proeficiencyBonus: "2",
    strengthCheckbox: "1.0",
    athleticsCheckbox: "2.0",
    strengthBonus: "2",
  });
  assert.equal(out.savingThrowStrength, "4");
  assert.equal(out.athletics, "6");
  assert.equal(out.dexterityBonus, "0");
  assert.ok(!("strengthBonus" in out));
});

test("calculate leaves already-correct values out", () => {
  const out = calculate({ dexterity: "10", dexterityBonus: "0", acrobatics: "0", savingThrowDexterity: "0" });
  assert.ok(!("dexterityBonus" in out));
  assert.ok(!("acrobatics" in out));
  assert.ok(!("savingThrowDexterity" in out));
});

test("derived gives every calculated number", () => {
  const all = derived({ dexterity: "15", proeficiencyBonus: "+3", stealthCheckbox: "2.0", dexterityBonus: "2" });
  assert.deepEqual([all.dexterityBonus, all.stealth, all.acrobatics, all.strengthBonus], [2, 8, 2, 0]);
});
