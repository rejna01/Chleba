const { test } = require("node:test");
const assert = require("node:assert/strict");
const layout = require("../layouts/characterSheet.json");
const { CATALOGUE, isAllowedField } = require("../sheet/catalogue");
const byId = new Map(CATALOGUE.fields.map((f) => [f.id, f]));

test("every current sheet field is in the catalogue", () => {
  for (const f of layout.fields) assert.ok(byId.has(f.id), f.id);
});

test("types follow the stored formats", () => {
  assert.equal(byId.get("appearance").type, "img");
  assert.equal(byId.get("alliesAndOrganizationsSymbol").type, "img");
  assert.equal(byId.get("strengthCheckbox").type, "check3");
  assert.equal(byId.get("deathSavesCheckboxFailure2").type, "check");
  assert.equal(byId.get("spellLevel1Spells1Prepared").type, "check");
  assert.equal(byId.get("inspiration").type, "inspiration");
  assert.equal(byId.get("characterName").type, "text");
  assert.equal(byId.get("subclass").type, "text");
});

test("isAllowedField", () => {
  for (const ok of [
    "characterName", "feats", "weaponName7", "cantrips12", "spellLevel3Spells20",
    "spellLevel3Spells20Prepared", "cantrips2Range", "spellLevel9Spells1Ritual", "_layout", "_books", "_classes", "_choices", "_feats", "_used", "_counters", "_levelUps", "_companions", "_conditions", "_exh", "_conc", "_hpMaxMod", "_cheatSheet", "_wildShape", "_rest", "_auras", "attunement6",
  ])
    assert.equal(isAllowedField(ok), true, ok);
  for (const no of ["_inventory", "_dm", "_dmMessages", "nope", "weaponName", "spellLevel0Spells1", "constructor", ""])
    assert.equal(isAllowedField(no), false, no);
});
