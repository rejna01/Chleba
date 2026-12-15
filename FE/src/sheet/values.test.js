import { test } from "node:test";
import assert from "node:assert/strict";
import { isChecked, nextCheck3, nextCheck, nextInspiration, slotInfo, listSlots, blurSave, fitChars, rowState } from "./values.js";
import { fieldType } from "./catalogue.js";

test("isChecked follows the DM adapter's rule", () => {
  for (const v of ["1.0", "2.0", "1", "ano"]) assert.equal(isChecked(v), true, v);
  for (const v of ["", "0", "0.0", "  ", undefined]) assert.equal(isChecked(v), false, String(v));
});

test("nextCheck3: click toggles proficient, double click toggles expertise", () => {
  assert.equal(nextCheck3("0.0", "single"), "1.0");
  assert.equal(nextCheck3("1.0", "single"), "0.0");
  assert.equal(nextCheck3("2.0", "single"), "1.0");
  assert.equal(nextCheck3("1.0", "double"), "2.0");
  assert.equal(nextCheck3("2.0", "double"), "0.0");
  assert.equal(nextCheck3("", "single"), "1.0");
});

test("nextCheck and nextInspiration", () => {
  assert.equal(nextCheck("1.0"), "0.0");
  assert.equal(nextCheck("0.0"), "1.0");
  assert.equal(nextCheck(""), "1.0");
  assert.equal(nextInspiration("ano"), "");
  assert.equal(nextInspiration(""), "1");
});

test("slotInfo", () => {
  assert.deepEqual(slotInfo("3", "1"), { total: 3, expended: 1 });
  assert.deepEqual(slotInfo("3", ""), { total: 3, expended: 0 });
  assert.deepEqual(slotInfo("3", "5"), { total: 3, expended: 3 });
  assert.equal(slotInfo("2/3", "1"), null);
  assert.equal(slotInfo("", ""), null);
});

test("listSlots", () => {
  assert.deepEqual(
    listSlots({ weaponName1: "a", weaponName5: "b", weaponNameX: "c" }, "weaponName", 3),
    [1, 2, 3, 4, 5],
  );
  assert.equal(listSlots({}, "cantrips", 8).length, 8);
  assert.deepEqual(listSlots({ spellLevel1Spells2Prepared: "0.0" }, "spellLevel1Spells", 1), [1]);
});

test("fieldType uses the catalogue, then patterns", () => {
  assert.equal(fieldType("strengthCheckbox"), "check3");
  assert.equal(fieldType("feats"), "longtext");
  assert.equal(fieldType("cantrips12Ritual"), "check");
  assert.equal(fieldType("weaponNotes9"), "text");
  assert.equal(fieldType("whatever"), "text");
});

test("listSlots counts a row by any of its fields, not only the name", () => {
  assert.deepEqual(listSlots({ weaponDamage4: "1d6" }, ["weaponName", "weaponAttackBonus", "weaponDamage", "weaponNotes"], 3), [1, 2, 3, 4]);
  assert.deepEqual(listSlots({ spellLevel1Spells3Range: "60 ft" }, "spellLevel1Spells", 1), [1, 2, 3]);
  assert.deepEqual(listSlots({ spellLevel1Spells2Prepared: "1.0" }, "spellLevel1Spells", 1), [1, 2]);
  assert.deepEqual(listSlots({ cantrips5Ritual: "0.0", cantrips4Notes: " " }, "cantrips", 3), [1, 2, 3]);
});

test("blurSave saves only what the player typed", () => {
  // focused, DM changed the value meanwhile, player typed nothing -> no save
  assert.equal(blurSave({ typed: false, editable: true, draft: "58", stored: "40" }), null);
  assert.equal(blurSave({ typed: true, editable: true, draft: "45", stored: "40" }), "45");
  assert.equal(blurSave({ typed: true, editable: true, draft: "40", stored: "40" }), null);
  assert.equal(blurSave({ typed: true, editable: false, draft: "45", stored: "40" }), null);
});

test("fitChars: how many characters a big number has to make room for", () => {
  assert.equal(fitChars("17\n"), 2);
  assert.equal(fitChars("14 (8+prof+wis)"), 15);
  assert.equal(fitChars("5"), 2);
  assert.equal(fitChars(""), 2);
  assert.equal(fitChars(undefined), 2);
});

test("added rows: filling them adds no more, and empty ones can be taken back", () => {
  const spells = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`cantrips${i + 1}`, "x"]));
  const added = rowState(spells(3), "cantrips", 3, 6); // three filled, three added
  assert.deepEqual(added, { rows: [1, 2, 3, 4, 5, 6], canRemove: true });
  assert.deepEqual(rowState(spells(6), "cantrips", 3, 6), { rows: [1, 2, 3, 4, 5, 6], canRemove: false });
  assert.deepEqual(rowState(spells(3), "cantrips", 3, 5).rows.length, 5);
  assert.deepEqual(rowState({}, "cantrips", 3, 0), { rows: [1, 2, 3], canRemove: false });
});
