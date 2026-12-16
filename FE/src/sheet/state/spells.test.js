import { test } from "node:test";
import assert from "node:assert/strict";
import { concentrationSpells, spellsOnSheet } from "./spells.js";

const spell = (name, concentration) => ({
  type: "spell", name, regex: new RegExp(`\\b${name}\\b`, "gi"),
  entity: { name, duration: [{ type: "timed", ...(concentration && { concentration }) }] },
});
const MATCHERS = [spell("Glow", true), spell("Spark", false), spell("Hold Lamp", true)];

test("spells of the sheet's rows, each once, with their marks", () => {
  const values = {
    cantrips2: "Spark", cantrips10: "Glow", spellLevel1Spells1: "hold lamp (ring)", spellLevel1Spells1Prepared: "1.0",
    spellLevel1Spells2: "Homemade", spellLevel1Spells2Concentration: "1.0", spellLevel2Spells1: "Spark", spellLevel2Spells2: " ",
    spellLevel1Spells1Range: "60 ft", feats: "Glow",
  };
  assert.deepEqual(
    spellsOnSheet(values, MATCHERS).map(({ name, level, prepared, ticked, spell: s }) => [name, level, prepared, ticked, Boolean(s)]),
    [["Spark", 0, false, false, true], ["Glow", 0, false, false, true], ["Hold Lamp", 1, true, false, true], ["Homemade", 1, false, true, false]],
  );
  assert.deepEqual(concentrationSpells(spellsOnSheet(values, MATCHERS)), ["Glow", "Hold Lamp", "Homemade"]);
  assert.deepEqual(spellsOnSheet({}, MATCHERS), []);
});

test("the same spell twice is prepared when one of the rows is", () => {
  const values = { spellLevel1Spells1: "Glow", spellLevel2Spells1: "Glow", spellLevel2Spells1Prepared: "1.0" };
  assert.deepEqual(spellsOnSheet(values, MATCHERS).map((s) => [s.name, s.level, s.prepared]), [["Glow", 1, true]]);
});
