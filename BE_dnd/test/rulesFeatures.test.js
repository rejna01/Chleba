// Invented data in the dataset's format; no text from the books.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { prepareClasses, classFile } = require("../rules/features");

const cf = (name, level, entries, more = {}) => ({
  name, level, entries, source: "PHB", className: "Ranger", classSource: "PHB", ...more,
});
const sf = (name, level, entries, more = {}) => ({
  ...cf(name, level, entries), source: "FTD", subclassShortName: "Drake", subclassSource: "FTD", ...more,
});
const ref = (name, level) => ({ type: "refSubclassFeature", subclassFeature: `${name}|Ranger||Drake|FTD|${level}` });

const FILE = {
  class: [
    {
      name: "Ranger", source: "PHB", edition: "classic",
      classFeatures: [
        "Style|Ranger||2",
        "Tracking|Ranger||1",
        "Foe|Ranger||1|TCE",
        { classFeature: "Archetype|Ranger||3", gainSubclassFeature: true },
      ],
    },
    { name: "Hunter", source: "WoW", _copy: { name: "Ranger", source: "PHB" }, classFeatures: ["Tracking|Ranger|PHB|1"] },
  ],
  subclass: [
    {
      name: "Drake Warden", shortName: "Drake", source: "FTD", className: "Ranger", classSource: "PHB",
      subclassFeatures: ["Drake Warden|Ranger||Drake|FTD|3", "Wings|Ranger||Drake|FTD|7"],
    },
    {
      name: "Drake Warden", shortName: "Drake", source: "FTD", className: "Hunter", classSource: "WoW",
      _copy: { name: "Drake Warden", shortName: "Drake", source: "FTD", className: "Ranger", classSource: "PHB" },
    },
    {
      name: "Copy", shortName: "Copy", source: "FTD", className: "Ranger", classSource: "PHB",
      subclassFeatures: ["Wings|Ranger||Copy|FTD|3", "Claws|Ranger||Copy|FTD|7"],
    },
  ],
  classFeature: [
    cf("Tracking", 1, ["You track.", { type: "refClassFeature", classFeature: "Nowhere|Ranger||1" }]),
    cf("Foe", 1, ["Extra foe."], { source: "TCE", isClassFeatureVariant: true }),
    cf("Style", 2, [
      "Choose.",
      {
        type: "options", count: 1,
        entries: [
          { type: "refOptionalfeature", optionalfeature: "Archery" },
          { type: "refOptionalfeature", optionalfeature: "late shot|TCE" },
        ],
      },
    ]),
    cf("Archetype", 3, ["Placeholder."]),
    cf("Loop", 4, [{ type: "refClassFeature", classFeature: "Loop|Ranger||4" }]),
  ],
  subclassFeature: [
    sf("Drake Warden", 3, ["A bond.", ref("Gift", 3), ref("Companion", 3)]),
    sf("Gift", 3, ["{@i 3rd-level Drake Warden feature}", "A gift."], { header: 1 }),
    sf("Companion", 3, ["A drake.", { type: "list", items: [ref("Wings", 7)] }], { header: 1 }),
    sf("Wings", 7, ["It flies."], { header: 1 }),
    sf("Wings", 3, undefined, {
      subclassShortName: "Copy",
      _copy: {
        name: "Wings", source: "FTD", className: "Ranger", classSource: "PHB",
        subclassShortName: "Drake", subclassSource: "FTD", level: 7,
      },
    }),
    sf("Claws", 7, undefined, {
      subclassShortName: "Copy",
      _copy: {
        name: "Gift", source: "FTD", className: "Ranger", classSource: "PHB",
        subclassShortName: "Drake", subclassSource: "FTD", level: 3,
        _mod: { entries: { mode: "replaceArr", replace: { index: 1 }, items: ["Claws!"] } },
      },
    }),
  ],
};
const OPTIONAL = {
  optionalfeature: [
    { name: "Archery", source: "PHB", entries: ["Shoot well."] },
    { name: "Late Shot", source: "TCE", entries: ["Shoot late."], prerequisite: [{ level: { level: 5, class: { name: "Ranger" } } }] },
  ],
};
const build = (file = FILE) => prepareClasses({ classFiles: [file], optionalFeatures: OPTIONAL });
const ranger = () => build().get("ranger-phb.json");
const names = (list) => list.map((f) => `${f.level} ${f.name}`);
const sub = (c, name) => c.subclasses.find((s) => s.name === name);

test("classFile", () => {
  assert.equal(classFile("Death Knight", "WoW"), "death-knight-wow.json");
  assert.equal(classFile("../../x", "a/b"), "-x-a-b.json");
});

test("features come in level order without the subclass placeholders", () => {
  const c = ranger();
  assert.deepEqual(names(c.features), ["1 Tracking", "1 Foe", "2 Style"]);
  assert.equal(c.subclassLevel, 3);
  assert.equal(c.edition, "2014");
});

test("an intro's features become their own lines", () => {
  const drake = sub(ranger(), "Drake Warden");
  assert.deepEqual(names(drake.features), ["3 Drake Warden", "3 Gift", "3 Companion", "7 Wings"]);
  assert.deepEqual(drake.features[0].entries, ["A bond."]);
  assert.deepEqual(drake.features[1].entries, ["A gift."]); // "3rd-level … feature" is dropped
});

test("features of an intro moved to a later level move with it", () => {
  const file = {
    ...FILE,
    subclassFeature: FILE.subclassFeature.map((f) => (f.name === "Drake Warden" ? { ...f, entries: ["A bond.", ref("Early", 1), ref("Wings", 7)] } : f)).concat(sf("Early", 1, ["Soon."])),
  };
  assert.deepEqual(names(sub(build(file).get("ranger-phb.json"), "Drake Warden").features), ["3 Drake Warden", "3 Early", "7 Wings", "7 Wings"]);
});

test("a subclass placeholder with rules of its own stays, without its opening words", () => {
  const oath = cf("Archetype", 3, ["Choose one.", "It gives features.", { type: "entries", name: "Oath Spells", entries: ["Always ready."] }, "More."]);
  const file = { ...FILE, classFeature: FILE.classFeature.map((f) => (f.name === "Archetype" ? oath : f)) };
  const { features } = build(file).get("ranger-phb.json");
  assert.deepEqual(names(features), ["1 Tracking", "1 Foe", "2 Style", "3 Archetype"]);
  assert.deepEqual(features[3].entries, oath.entries.slice(2));
});

test("a listed feature keeps its own parts inside", () => {
  const file = {
    ...FILE,
    subclassFeature: FILE.subclassFeature.map((f) => (f.name === "Gift" ? { ...f, entries: ["Pick.", ref("Wings", 7)] } : f)),
  };
  const drake = sub(build(file).get("ranger-phb.json"), "Drake Warden").features;
  assert.deepEqual(names(drake), ["3 Drake Warden", "3 Gift", "3 Companion", "7 Wings"]);
  assert.deepEqual(drake[1].entries, ["Pick.", { type: "entries", name: "Wings", entries: ["It flies."] }]);
});

test("a reference deeper in the text is put in place", () => {
  const companion = sub(ranger(), "Drake Warden").features[2];
  assert.deepEqual(companion.entries[1].items[0], { type: "entries", name: "Wings", entries: ["It flies."] });
});

test("an intro with nothing of its own is dropped", () => {
  const bare = { ...FILE, subclassFeature: FILE.subclassFeature.map((f) => (f.name === "Drake Warden" ? { ...f, entries: f.entries.slice(1) } : f)) };
  const c = build(bare).get("ranger-phb.json");
  assert.deepEqual(names(sub(c, "Drake Warden").features), ["3 Gift", "3 Companion", "7 Wings"]);
});

test("a copied subclass and a copied feature have the original's text", () => {
  const hunter = build().get("hunter-wow.json");
  assert.deepEqual(names(sub(hunter, "Drake Warden").features), ["3 Drake Warden", "3 Gift", "3 Companion", "7 Wings"]);
  const copy = sub(ranger(), "Copy").features;
  assert.deepEqual(names(copy), ["3 Wings", "7 Claws"]);
  assert.deepEqual(copy[0].entries, ["It flies."]);
});

test("replaceArr changes one entry of a copy", () => {
  assert.deepEqual(sub(ranger(), "Copy").features[1].entries, ["Claws!"]);
});

test("a feature from another book is extra, a borrowed one isn't", () => {
  const [tracking, foe] = ranger().features;
  assert.deepEqual([foe.extra, foe.optional, foe.source], [true, true, "TCE"]);
  assert.deepEqual([tracking.extra, tracking.optional], [undefined, undefined]);
  const borrowed = build().get("hunter-wow.json").features[0];
  assert.deepEqual([borrowed.name, borrowed.extra], ["Tracking", undefined]);
});

test("options carry their texts and the lowest level", () => {
  const style = ranger().features[2];
  assert.equal(style.choose, true);
  assert.deepEqual(style.entries[1].entries, [
    { type: "entries", name: "Archery", entries: ["Shoot well."] },
    { type: "entries", name: "Late Shot", minLevel: 5, entries: ["Shoot late."] },
  ]);
  assert.equal(ranger().features[0].choose, undefined);
});

test("a feat reference is a choice and shows the feat's name", () => {
  const file = { ...FILE, classFeature: FILE.classFeature.map((f) => (f.name === "Style" ? { ...f, entries: [{ type: "refFeat", feat: "Druidic|XPHB" }] } : f)) };
  const style = build(file).get("ranger-phb.json").features[2];
  assert.deepEqual([style.choose, style.entries], [true, ["{@feat Druidic|XPHB}"]]);
});

test("an unknown or circular reference leaves a name, not an error", () => {
  assert.deepEqual(ranger().features[0].entries[1], { type: "entries", name: "Nowhere", entries: [], unresolved: true });
  const file = { ...FILE, class: [{ ...FILE.class[0], classFeatures: ["Loop|Ranger||4", "Gone|Ranger||5"] }] };
  const c = build(file).get("ranger-phb.json");
  assert.deepEqual(names(c.features), ["4 Loop", "5 Gone"]);
  assert.deepEqual(c.features[0].entries[0].name, "Loop");
  assert.deepEqual(c.features[1].entries, []);
});

test("two classes with the same file name are an error", () => {
  const file = { ...FILE, class: [...FILE.class, { ...FILE.class[0], name: "ranger" }] };
  assert.throws(() => build(file), /ranger-phb\.json/);
});

test("the hit die, also of a copied class", () => {
  const files = structuredClone(FILE);
  files.class[0].hd = { number: 1, faces: 10 };
  const classes = prepareClasses({ classFiles: [files], optionalFeatures: {} });
  assert.equal(classes.get("ranger-phb.json").hd, 10);
  assert.equal(classes.get("hunter-wow.json").hd, 10);
  assert.equal(prepareClasses({ classFiles: [FILE], optionalFeatures: {} }).get("ranger-phb.json").hd, null);
});

const casting = (more, sub = {}) => {
  const cls = { name: "Lamper", source: "X", edition: "one", classFeatures: [], ...more };
  const subclass = { name: "Dim", shortName: "Dim", source: "X", className: "Lamper", classSource: "X", subclassFeatures: [], ...sub };
  return prepareClasses({ classFiles: [{ class: [cls], subclass: [subclass] }], optionalFeatures: {} }).get("lamper-x.json");
};

test("how many spells a class prepares", () => {
  const of = (more) => casting(more).prepared;
  assert.deepEqual(of({ preparedSpellsProgression: [2, 3] }), [2, 3]);
  assert.deepEqual(of({ preparedSpells: "<$level$> / 2 + <$int_mod$>" }), { half: true, ability: "int" });
  assert.deepEqual(of({ preparedSpells: "<$level$> + <$wis_mod$>" }), { half: false, ability: "wis" });
  assert.equal(of({ preparedSpells: "as many as you like" }), undefined);
  assert.equal(of({ spellsKnownProgression: [2, 3], edition: "classic" }), undefined);
  assert.deepEqual(casting({}, { spellsKnownProgression: [0, 3] }).subclasses[0].prepared, [0, 3]);
  assert.equal(casting({ edition: "classic" }, { spellsKnownProgression: [0, 3] }).subclasses[0].prepared, undefined);
  assert.equal(casting({ spellcastingAbility: "cha" }).ability, "cha");
});

test("spells a class and a subclass always have prepared", () => {
  const { always, subclasses } = casting(
    { additionalSpells: [{ prepared: { 1: ["lamp mark|x"] } }] },
    { additionalSpells: [
      { prepared: { 3: ["lamp bolt|xphb", "glow#c", { choose: "level=1" }], s2: ["late"] }, known: { 5: ["dusk"] }, expanded: { 3: ["more"] } },
      { name: "Choice", prepared: { 3: ["other"] } },
    ] },
  );
  assert.deepEqual(always, [{ level: 1, name: "lamp mark" }]);
  assert.deepEqual(subclasses[0].always, [{ level: 3, name: "lamp bolt" }, { level: 5, name: "dusk" }]);
  assert.ok(!("always" in casting({})));
});

test("what a class gives at level 1, also one copied from another", () => {
  const base = {
    name: "Ranger", source: "PHB", edition: "classic", proficiency: ["str", "dex"], classFeatures: [],
    startingProficiencies: {
      armor: ["light", { proficiency: "shield", full: "wooden shields" }], weapons: ["simple", "{@item dart|phb|darts}"],
      tools: ["{@item herb kit|phb}"], skills: [{ choose: { from: ["animal handling", "stealth"], count: 2 } }],
    },
    startingEquipment: { default: ["(a) a {@item lamp|phb}"] },
  };
  const copy = {
    name: "Scout", source: "TCE", edition: "one", _copy: { name: "Ranger", source: "PHB" }, startingEquipment: { entries: ["Choose A or B"] },
    startingProficiencies: { skills: [{ any: 3 }] },
  };
  const made = prepareClasses({ classFiles: [{ class: [base, copy] }], optionalFeatures: {} });
  assert.deepEqual(made.get("ranger-phb.json").start, {
    saves: ["str", "dex"], skills: { fixed: [], choose: [{ from: ["animalHandling", "stealth"], count: 2 }] }, armor: ["light", "shield"],
    weapons: ["Simple weapons", "Darts"], tools: ["Herb Kit"], equipment: [{ type: "list", items: ["(a) a {@item lamp|phb}"] }],
  });
  const { start } = made.get("scout-tce.json");
  assert.deepEqual([start.saves, start.skills.choose[0].count, start.armor, start.equipment], [["str", "dex"], 3, [], ["Choose A or B"]]);
});
