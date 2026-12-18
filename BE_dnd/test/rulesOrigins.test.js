// Invented data in the dataset's format; no text from the books.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { prepareOrigins, skillsOf, proficiencyOf } = require("../rules/origins");
const { prepareIndex } = require("../rules/prepare");

const trait = (name, text, data) => ({ type: "entries", name, entries: [text], ...(data && { data }) });
const FEATS = [{ name: "Quick", source: "XPHB" }, { name: "Magic Gift", source: "XPHB" }, { name: "Scion of the Moon", source: "XPHB" }];
const prepare = ({ race = [], subrace = [], background = [] }) => prepareOrigins({ races: { race, subrace }, backgrounds: { background }, feats: FEATS });
const one = (species) => prepare({ race: [{ name: "Mothling", source: "PHB", speed: 30, ...species }] }).species[0];
const names = (list) => list.map((x) => `${x.name}|${x.source}`);

test("bonuses: fixed, chosen and weighted", () => {
  assert.deepEqual(one({ ability: [{ dex: 2, wis: 1 }] }).bonus, [{ fixed: { dex: 2, wis: 1 }, choose: [] }]);
  assert.deepEqual(one({ ability: [{ cha: 2, choose: { from: ["str", "dex", "con"], count: 2 } }] }).bonus, [
    { fixed: { cha: 2 }, choose: [{ from: ["str", "dex", "con"], amounts: [1, 1] }] },
  ]);
  assert.deepEqual(one({ ability: [{ choose: { from: ["str", "dex"], amount: 2 } }] }).bonus[0].choose, [{ from: ["str", "dex"], amounts: [2] }]);
  const weighted = (weights) => ({ choose: { weighted: { from: ["dex", "con", "wis"], weights } } });
  assert.deepEqual(one({ ability: [weighted([2, 1]), weighted([1, 1, 1])] }).bonus.map((b) => b.choose[0].amounts), [[2, 1], [1, 1, 1]]);
  assert.deepEqual(one({}).bonus, []);
});

test("a subrace adds to its race, or replaces what it says", () => {
  const { species, texts } = prepare({
    race: [{
      name: "Mothling", source: "PHB", speed: 25, ability: [{ dex: 2 }], skillProficiencies: [{ perception: true }], languageProficiencies: [{ common: true }],
      entries: [trait("Age", "Old."), trait("Wings", "Small."), trait("Dust", "Grey.")],
    }],
    subrace: [
      { name: "High", source: "PHB", raceName: "Mothling", raceSource: "PHB", ability: [{ int: 1 }], entries: [trait("Glow", "Light."), trait("Gold Dust", "Gold.", { overwrite: "Dust" })] },
      { name: "Wood", source: "TCE", raceName: "Mothling", raceSource: "PHB", speed: 35, overwrite: { ability: true }, ability: [{ wis: 1 }] },
      { source: "PHB", raceName: "Human", raceSource: "PHB", ability: [{ str: 1 }] },
      { name: "Lost", source: "PHB", raceName: "Nobody", raceSource: "PHB" },
    ],
  });
  assert.deepEqual(names(species), ["Mothling (High)|PHB", "Mothling (Wood)|TCE"]); // not the race alone
  const [high, wood] = species;
  assert.deepEqual(high.bonus, [{ fixed: { dex: 2, int: 1 }, choose: [] }]);
  assert.deepEqual([high.speed, high.traits, high.skills.fixed, high.languages], ["25", ["Wings", "Gold Dust", "Glow"], ["perception"], ["Common"]]);
  assert.deepEqual([wood.speed, wood.bonus], ["35", [{ fixed: { wis: 1 }, choose: [] }]]);
  assert.deepEqual(texts["species|Mothling (High)|PHB"].map((e) => e.name), ["Age", "Wings", "Gold Dust", "Glow"]);
});

test("an unnamed subrace is the race itself", () => {
  const { species } = prepare({ race: [{ name: "Human", source: "PHB" }], subrace: [{ source: "PHB", raceName: "Human", raceSource: "PHB", ability: [{ str: 1 }] }] });
  assert.deepEqual([names(species), species[0].bonus[0].fixed], [["Human|PHB"], { str: 1 }]);
});

test("a copy says only what is different; a copy of itself or of nothing doesn't break it", () => {
  const { species, texts } = prepare({
    race: [
      { name: "Mothling", source: "PHB", speed: 30, darkvision: 60, _versions: [{ name: "Mothling; Red", source: "PHB" }, { name: "Mothling; Blue", source: "PHB" }], entries: [trait("Wings", "Small."), trait("Dust", "Grey.")] },
      {
        name: "Batling", source: "MOT", speed: { walk: 20, fly: true },
        _copy: {
          name: "Mothling", source: "PHB",
          _mod: {
            entries: [
              { mode: "replaceArr", replace: "Dust", items: trait("Ears", "Big.") }, { mode: "appendArr", items: [trait("Teeth", "Two.")] },
              { mode: "insertArr", index: 0, items: trait("First", "One.") }, { mode: "removeArr", names: "Wings" },
            ],
          },
        },
      },
      { name: "Loop", source: "PHB", _copy: { name: "Loop", source: "PHB" } },
      { name: "Orphan", source: "PHB", _copy: { name: "Nobody", source: "PHB" } },
    ],
  });
  assert.deepEqual(names(species), ["Batling|MOT", "Mothling (Blue)|PHB", "Mothling (Red)|PHB"]);
  assert.deepEqual([species[0].speed, species[0].traits], ["20, fly 20", ["First", "Ears", "Teeth"]]);
  assert.equal(texts["species|Mothling (Red)|PHB"].length, 2);
});

test("lineages are species of their own", () => {
  const { species, texts } = prepare({
    race: [
      {
        name: "Elfkin", source: "XPHB", edition: "one", speed: 30, skillProficiencies: [{ any: 1 }], entries: [trait("Lineage", "Pick.")],
        _versions: [
          { name: "Elfkin; Wood Lineage", source: "XPHB", speed: 35, _mod: { entries: { mode: "replaceArr", replace: "Lineage", items: trait("Lineage (Wood)", "Fast.") } } },
          { name: "Elfkin; Dark Lineage", source: "XPHB", skillProficiencies: null, additionalSpells: [{}] },
        ],
      },
      {
        name: "Drake", source: "XPHB", edition: "one",
        _versions: [{
          _abstract: { name: "Drake ({{color}})", source: "XPHB", _mod: { entries: [{ mode: "appendArr", items: trait("Breath", "{{kind}} breath") }] } },
          _implementations: [{ _variables: { color: "Black", kind: "Acid" } }, { _variables: { color: "Red", kind: "Fire" } }],
        }],
      },
      { name: "Gift", source: "PSK", _versions: [{ name: "Gift; Extra", source: "PSK" }] },
    ],
  });
  assert.deepEqual(names(species), ["Drake (Black)|XPHB", "Drake (Red)|XPHB", "Elfkin (Dark Lineage)|XPHB", "Elfkin (Wood Lineage)|XPHB", "Gift|PSK", "Gift (Extra)|PSK"]);
  const by = (name) => species.find((s) => s.name === name);
  assert.deepEqual([by("Elfkin (Wood Lineage)").speed, by("Elfkin (Wood Lineage)").traits, by("Elfkin (Wood Lineage)").edition], ["35", ["Lineage (Wood)"], "2024"]);
  assert.deepEqual([by("Elfkin (Dark Lineage)").skills, by("Elfkin (Dark Lineage)").spells], [{ fixed: [], choose: [] }, true]);
  assert.deepEqual(texts["species|Drake (Red)|XPHB"][0].entries, ["Fire breath"]);
});

test("a lineage of a subrace keeps what its race gives", () => {
  const { species } = prepare({
    race: [{ name: "Halfkin", source: "PHB", speed: 30, ability: [{ cha: 2 }], skillProficiencies: [{ any: 2 }] }],
    subrace: [{
      name: "Variant; Dark", source: "SCAG", raceName: "Halfkin", raceSource: "PHB", skillProficiencies: [{ any: 2 }], overwrite: { skillProficiencies: true },
      _versions: [{ name: "Variant; Dark; Magic", source: "SCAG", skillProficiencies: null }, { name: "Variant; Dark; Skill", source: "SCAG" }],
    }],
  });
  assert.deepEqual(species.map((s) => [s.name, s.bonus[0].fixed.cha, s.skills.choose.length]), [["Halfkin (Variant; Dark; Magic)", 2, 0], ["Halfkin (Variant; Dark; Skill)", 2, 1]]);
});

test("speeds", () => {
  const speed = (s) => one({ speed: s }).speed;
  assert.deepEqual([speed(30), speed({ walk: 30, fly: true }), speed({ walk: 25, swim: 40, climb: 20 }), speed(undefined)], ["30", "30, fly 30", "25, swim 40, climb 20", null]);
});

test("skills with the sheet's names", () => {
  assert.deepEqual(skillsOf([{ "sleight of hand": true, "animal handling": true }]).value, { fixed: ["sleightOfHand", "animalHandling"], choose: [] });
  assert.equal(skillsOf([{ any: 2 }]).value.choose[0].from.length, 18);
  assert.deepEqual(skillsOf([{ insight: true, choose: { from: ["arcana", "history"] } }]).value, { fixed: ["insight"], choose: [{ from: ["arcana", "history"], count: 1 }] });
  assert.deepEqual(skillsOf(null).value, { fixed: [], choose: [] });
});

test("feats by the names of the feats data", () => {
  const feats = (f) => one({ feats: [f] }).feats;
  assert.deepEqual(feats({ "quick|xphb": true }), { fixed: [{ name: "Quick", source: "XPHB" }], choose: [] });
  assert.deepEqual(feats({ "magic gift; cleric|xphb": true }).fixed, [{ name: "Magic Gift", source: "XPHB", note: "Cleric" }]);
  assert.deepEqual(feats({ any: 1 }).choose, [{ category: null, count: 1 }]);
  assert.deepEqual(feats({ anyFromCategory: { category: ["O"] } }).choose, [{ category: "Origin", count: 1 }]);
  assert.deepEqual(feats({ "Quick|xphb": true }).fixed.length, 1);
  assert.deepEqual(one({ feats: [{ "quick|xphb": true }, { "scion of the moon|xphb": true }] }).unknown, ["feats: Quick or Scion of the Moon"]);
  assert.deepEqual(one({ feats: [{ "quick|xphb": true }, { anyFromCategory: { category: ["DG"] } }] }).unknown, ["feats: Quick or a Dark Gift feat"]);
  assert.deepEqual(one({ feats: [{ "nobody|xphb": true }] }).unknown, ["feats: nobody|xphb"]);
});

test("languages, tools, weapons and armor in words", () => {
  const s = one({
    languageProficiencies: [{ common: true, "deep speech": true, anyStandard: 2 }], weaponProficiencies: [{ "longsword|phb": true, choose: { fromFilter: "x", count: 2 } }],
    toolProficiencies: [{ choose: { from: ["smith's tools", "brewer's supplies"] } }], armorProficiencies: [{ light: true, medium: true }],
  });
  assert.deepEqual(s.languages, ["Common", "Deep Speech", "2 standard languages of your choice"]);
  assert.deepEqual(s.tools, ["1 of your choice: Smith's Tools, Brewer's Supplies"]);
  assert.deepEqual([s.weapons, s.armor], [["Longsword", "2 weapons of your choice"], ["light", "medium"]]);
  assert.deepEqual(proficiencyOf([{ anyArtisansTool: 1, "vehicles (land)": true }], "tool").value, ["1 type of artisan's tools of your choice", "Vehicles (Land)"]);
  assert.deepEqual(proficiencyOf([{ lute: true, drum: true }, { anyGamingSet: 1 }], "tool").value, ["Lute + Drum, or 1 gaming set of your choice"]);
});

test("what isn't understood is named and left out", () => {
  const s = one({
    ability: [{ luck: 2 }], speed: "fast", skillProficiencies: [{ juggling: true, stealth: true }], skillToolLanguageProficiencies: [{ choose: [{ from: ["anySkill", "anyTool"], count: 2 }] }],
  });
  assert.deepEqual([s.bonus, s.speed, s.skills.fixed], [[], null, ["stealth"]]);
  assert.deepEqual(s.unknown, ["ability", "skills: juggling", "speed", "skills or tools"]);
  assert.equal("unknown" in one({ speed: 30 }), false);
});

test("backgrounds, without the races of monsters", () => {
  const { species, backgrounds, texts } = prepare({
    race: [{ name: "Ogrekin", source: "DMG", traitTags: ["NPC Race"] }],
    background: [
      {
        name: "Keeper", source: "PHB", skillProficiencies: [{ insight: true }], languageProficiencies: [{ anyStandard: 1 }],
        entries: [
          { type: "list", items: [{ type: "item", name: "Equipment:", entry: "A {@item lamp|phb} and 5 gp" }] },
          { type: "entries", name: "Feature: Night Watch", entries: ["You wake."], data: { isFeature: true } },
        ],
      },
      { name: "Keeper (Grim)", source: "SCAG", _copy: { name: "Keeper", source: "PHB" } },
    ],
  });
  assert.deepEqual([species, names(backgrounds)], [[], ["Keeper|PHB", "Keeper (Grim)|SCAG"]]);
  assert.deepEqual([backgrounds[1].skills.fixed, backgrounds[1].traits, backgrounds[1].equipment], [["insight"], ["Night Watch"], "A {@item lamp|phb} and 5 gp"]);
  assert.equal(texts["background|Keeper|PHB"].length, 2);
});

test("books with only species or backgrounds are listed", () => {
  const index = prepareIndex({
    classFiles: [], feats: {}, adventures: {}, books: { book: [{ source: "AAG", name: "Stars", published: "2022-01-01" }] },
    species: [{ source: "AAG" }, { source: "AAG" }], backgrounds: [{ source: "AAG" }],
  });
  assert.deepEqual(index.books.map((b) => [b.code, b.name, b.species, b.backgrounds, b.classes]), [["AAG", "Stars", 2, 1, 0]]);
});

test("names with brackets of their own", () => {
  const race = [
    { name: "Scalekin (Bright)", source: "PHB", _versions: [{ name: "Scalekin (Bright; Red)", source: "PHB" }, { name: "Scalekin (Bright; Blue)", source: "PHB" }] },
    { name: "Elfkin (Far)", source: "PHB" },
  ];
  const { species, texts } = prepare({ race, subrace: [{ name: "Hill Nation", source: "PHB", raceName: "Elfkin (Far)", raceSource: "PHB" }] });
  assert.deepEqual(species.map((s) => s.name), ["Elfkin (Far; Hill Nation)", "Scalekin (Bright; Blue)", "Scalekin (Bright; Red)"]);
  assert.ok("species|Elfkin (Far; Hill Nation)|PHB" in texts);
});

test("a version that replaces what replaced a trait of the race", () => {
  const { species } = prepare({
    race: [{ name: "Halfkin", source: "PHB", skillProficiencies: [{ any: 2 }], traitTags: ["Skill Proficiency"], entries: [trait("Skilled", "Two.")] }],
    subrace: [{
      name: "Variant", source: "SCAG", raceName: "Halfkin", raceSource: "PHB", entries: [trait("Choose 1", "One.", { overwrite: "Skilled" })],
      _versions: ["Swim", "Climb"].map((n) => ({ name: `Variant; ${n}`, source: "SCAG", skillProficiencies: null, overwrite: { skillProficiencies: true }, _mod: { entries: { mode: "replaceArr", replace: "Choose 1", items: trait(n, "Yes.") } } })),
    }],
  });
  assert.deepEqual(species.map((s) => [s.traits, s.skills.choose, s.unknown]), [[["Climb"], [], undefined], [["Swim"], [], undefined]]);
});

test("a skill that is only in the text, and a language without a name", () => {
  assert.deepEqual(one({ traitTags: ["Skill Proficiency"] }).unknown, ["skills"]);
  assert.equal(one({ traitTags: ["Skill Proficiency"], skillProficiencies: [{ stealth: true }] }).unknown, undefined);
  assert.deepEqual(one({ languageProficiencies: [{ common: true, other: true }] }).languages, ["Common", "another one (see the text)"]);
});
