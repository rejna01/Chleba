// Invented data in the dataset's format; no text from the books.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { prepareIndex } = require("../rules/prepare");
const { fetchRules, savedIn, missingFrom } = require("../rules/fetch");

const ranger = (source, edition, level) => ({
  name: "Ranger",
  source,
  edition,
  classFeatures: [
    `Tracking|Ranger|${source}|1`,
    { classFeature: `Ranger Subclass|Ranger|${source}|${level}`, gainSubclassFeature: true },
    { classFeature: `Subclass Feature|Ranger|${source}|7`, gainSubclassFeature: true },
  ],
});
const drake = { name: "Drakewarden", shortName: "Drakewarden", source: "FTD", className: "Ranger", classSource: "PHB" };
const CLASS_FILES = [
  {
    class: [ranger("PHB", "classic", 3), ranger("XPHB", "one", 4)],
    subclass: [drake, { ...drake, classSource: "XPHB", _copy: drake }],
  },
  {
    class: [
      { name: "Demon Hunter", source: "WoW", _copy: { name: "Ranger", source: "XPHB" } },
      { name: "Helper", source: "PHB", isSidekick: true, classFeatures: [] },
      { name: "Plain", source: "UAx", classFeatures: ["Nothing|Plain|UAx|1"] },
    ],
  },
];
const FEATS = { feat: [{ name: "Alert", source: "XPHB", entries: ["You wake."] }, { name: "Odd", source: "PSK" }] };
const BOOKS = {
  book: [
    { id: "PHB", source: "PHB", name: "Handbook (2014)", published: "2014-08-19" },
    { id: "XPHB", source: "XPHB", name: "Handbook (2024)", published: "2024-09-17" },
    { id: "FTD", source: "FTD", name: "Dragons", published: "2021-10-26" },
    { id: "WoW", source: "WoW", name: "World of Warcraft", published: "2026-11-17" },
    { id: "EMPTY", source: "EMPTY", name: "Nothing here", published: "2020-01-01" },
  ],
};
const ADVENTURES = { adventure: [{ id: "PSK", source: "PSK", name: "Plane Shift: Kaladesh", published: "2017-02-16" }] };
const build = () =>
  prepareIndex({ classFiles: CLASS_FILES, feats: FEATS, books: BOOKS, adventures: ADVENTURES });
const cls = (index, name, source) => index.classes.find((c) => c.name === name && c.source === source);

test("subclasses are joined to the class of their own edition", () => {
  const index = build();
  const expected = [{ name: "Drakewarden", short: "Drakewarden", source: "FTD" }];
  assert.deepEqual(cls(index, "Ranger", "XPHB").subclasses, expected);
  assert.deepEqual(cls(index, "Ranger", "PHB").subclasses, expected);
});

test("edition, also for a class copied from another", () => {
  const index = build();
  assert.equal(cls(index, "Ranger", "XPHB").edition, "2024");
  assert.equal(cls(index, "Ranger", "PHB").edition, "2014");
  assert.equal(cls(index, "Demon Hunter", "WoW").edition, "2024");
});

test("subclassLevel is the level of the first feature that gives a subclass", () => {
  const index = build();
  assert.equal(cls(index, "Ranger", "PHB").subclassLevel, 3);
  assert.equal(cls(index, "Ranger", "XPHB").subclassLevel, 4);
  assert.equal(cls(index, "Demon Hunter", "WoW").subclassLevel, 4);
  assert.equal(cls(index, "Plain", "UAx").subclassLevel, null);
});

test("books: only those with something, newest first, unnamed last", () => {
  assert.deepEqual(build().books, [
    { code: "WoW", name: "World of Warcraft", year: 2026, classes: 1, subclasses: 0, feats: 0, spells: 0, creatures: 0 },
    { code: "XPHB", name: "Handbook (2024)", year: 2024, classes: 1, subclasses: 0, feats: 1, spells: 0, creatures: 0 },
    { code: "FTD", name: "Dragons", year: 2021, classes: 0, subclasses: 1, feats: 0, spells: 0, creatures: 0 },
    { code: "PSK", name: "Plane Shift: Kaladesh", year: 2017, classes: 0, subclasses: 0, feats: 1, spells: 0, creatures: 0 },
    { code: "PHB", name: "Handbook (2014)", year: 2014, classes: 1, subclasses: 0, feats: 0, spells: 0, creatures: 0 },
    { code: "UAx", name: null, year: null, classes: 1, subclasses: 0, feats: 0, spells: 0, creatures: 0 },
  ]);
});

test("a book with creatures only is listed too", () => {
  const { books } = prepareIndex({ classFiles: CLASS_FILES, feats: FEATS, books: BOOKS, adventures: ADVENTURES, creatures: [{ name: "Cat", source: "EMPTY" }, { name: "Owl", source: "EMPTY" }] });
  assert.deepEqual(books.find((b) => b.code === "EMPTY"), { code: "EMPTY", name: "Nothing here", year: 2020, classes: 0, subclasses: 0, feats: 0, spells: 0, creatures: 2 });
});

test("sidekick classes are left out", () => {
  assert.equal(cls(build(), "Helper", "PHB"), undefined);
});

const FILES = {
  "class/index.json": { a: "class-a.json", b: "class-b.json" },
  "class/class-a.json": CLASS_FILES[0],
  "class/class-b.json": CLASS_FILES[1],
  "optionalfeatures.json": { optionalfeature: [] },
  "feats.json": FEATS,
  "books.json": BOOKS,
  "adventures.json": ADVENTURES,
  "bestiary/index.json": { EMPTY: "bestiary-empty.json", "X-y": "bestiary-x-y.json" },
  "bestiary/template.json": { monsterTemplate: [] },
  "bestiary/bestiary-empty.json": { monster: [{ name: "Cat", source: "EMPTY", type: "beast", hp: { average: 2 } }] },
  "conditionsdiseases.json": { condition: [{ name: "Dizzy", source: "XPHB", entries: ["You spin."] }] },
  "actions.json": { action: [{ name: "Hop", source: "XPHB", time: [{ number: 1, unit: "action" }], entries: ["You hop."] }] },
  "races.json": { race: [{ name: "Mothling", source: "XPHB", edition: "one", speed: 30 }], subrace: [] },
  "backgrounds.json": { background: [{ name: "Keeper", source: "XPHB", edition: "one" }] },
  "items-base.json": { baseitem: [{ name: "Stick", source: "XPHB", type: "M", weapon: true, dmg1: "1d4", dmgType: "B" }] },
  "spells/index.json": { EMPTY: "spells-empty.json" },
  "spells/sources.json": { EMPTY: { Glow: { class: [{ name: "Ranger", source: "XPHB" }] } } },
  "spells/spells-empty.json": { spell: [{ name: "Glow", source: "EMPTY", level: 1, entries: ["It glows."] }] },
  "bestiary/bestiary-x-y.json": { monster: [{ name: "Big Cat", source: "X-y", _copy: { name: "Cat", source: "EMPTY" } }] },
};

test("fetchRules saves the raw files and the index", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rules-"));
  const index = await fetchRules({ dir, get: async (p) => JSON.stringify(FILES[p]) });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "index.json"), "utf8")), index);
  assert.match(index.commit, /^[0-9a-f]{40}$/);
  assert.ok(fs.existsSync(path.join(dir, "raw", "class", "class-a.json")));
  const ranger = JSON.parse(fs.readFileSync(path.join(dir, "class", "ranger-xphb.json"), "utf8"));
  assert.equal(ranger.name, "Ranger");
  assert.equal(ranger.subclasses[0].name, "Drakewarden");
  assert.deepEqual(index.feats.map((f) => f.name), ["Alert", "Odd"]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "feats.json"), "utf8")), { "Alert|XPHB": ["You wake."], "Odd|PSK": [] });
  // the same again from the files already here, without a download
  assert.deepEqual(await fetchRules({ dir, get: savedIn(dir), local: true }), index);
  const creature = (file) => JSON.parse(fs.readFileSync(path.join(dir, "creature", file), "utf8"));
  assert.equal(creature("creatures-x-y.json")["Big Cat"].hp.average, 2);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "creatures.json"), "utf8")).creatures.map((c) => c.name), ["Big Cat", "Cat"]);
  const conditions = () => JSON.parse(fs.readFileSync(path.join(dir, "conditions.json"), "utf8"));
  assert.deepEqual([conditions().conditions[0].name, conditions().actions[0].kind], ["Dizzy", "action"]);
  // a download from before the conditions
  fs.rmSync(path.join(dir, "raw", "actions.json"));
  assert.deepEqual(await fetchRules({ dir, get: savedIn(dir), local: true }), index);
  // only what is missing
  const asked = [];
  await fetchRules({ dir, get: missingFrom(dir, async (p) => (asked.push(p), JSON.stringify(FILES[p]))) });
  assert.deepEqual(asked, ["actions.json"]);
  assert.equal(conditions().actions[0].name, "Hop");
  // a download from before the weapons
  const weapons = path.join(dir, "weapons.json");
  assert.deepEqual(JSON.parse(fs.readFileSync(weapons, "utf8")).weapons.map((w) => w.name), ["Stick"]);
  fs.rmSync(weapons);
  fs.rmSync(path.join(dir, "raw", "items-base.json"));
  assert.deepEqual(await fetchRules({ dir, get: savedIn(dir), local: true }), index);
  assert.ok(!fs.existsSync(weapons));
  // a download from before the spells: they stay as they were
  const spells = () => JSON.parse(fs.readFileSync(path.join(dir, "spells.json"), "utf8")).spells;
  assert.deepEqual(spells().map((s) => [s.name, s.classes]), [["Glow", ["Ranger"]]]);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, "spell", "spells-empty.json"), "utf8")).Glow.entries[0], "It glows.");
  assert.equal(index.books.find((b) => b.code === "EMPTY").spells, 1);
  fs.rmSync(path.join(dir, "raw", "spells"), { recursive: true });
  assert.deepEqual(await fetchRules({ dir, get: savedIn(dir), local: true }), index);
  assert.equal(spells().length, 1);
  // a download from before the creatures: the rest is prepared, the creatures stay
  fs.rmSync(path.join(dir, "raw", "bestiary", "bestiary-x-y.json")); // an interrupted one
  assert.deepEqual(await fetchRules({ dir, get: savedIn(dir), local: true }), index);
  fs.rmSync(path.join(dir, "raw", "bestiary"), { recursive: true });
  assert.deepEqual(await fetchRules({ dir, get: savedIn(dir), local: true }), index);
  assert.equal(creature("creatures-empty.json").Cat.name, "Cat");
  fs.rmSync(dir, { recursive: true });
});

for (const broken of ["class/class-b.json", "optionalfeatures.json", "conditionsdiseases.json", "bestiary/index.json", "bestiary/bestiary-x-y.json", "spells/index.json", "spells/sources.json", "spells/spells-empty.json"]) test(`a failed ${broken} leaves the old index`, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rules-"));
  fs.writeFileSync(path.join(dir, "index.json"), '{"old":true}');
  const get = async (p) => {
    if (p === broken) throw new Error("offline");
    return JSON.stringify(FILES[p]);
  };
  await assert.rejects(fetchRules({ dir, get }), /offline/);
  assert.equal(fs.readFileSync(path.join(dir, "index.json"), "utf8"), '{"old":true}');
  fs.rmSync(dir, { recursive: true });
});

test("a strange file name of spells stops the preparation", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rules-"));
  const files = { ...FILES, "spells/index.json": { X: "../x.json" } };
  await assert.rejects(fetchRules({ dir, get: async (p) => JSON.stringify(files[p]) }), /unexpected file name/);
  assert.ok(!fs.existsSync(path.join(dir, "index.json")));
  fs.rmSync(dir, { recursive: true });
});
