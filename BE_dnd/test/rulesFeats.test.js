// Invented data in the dataset's format; no text from the books.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { prepareFeats } = require("../rules/feats");

const one = (feat) => {
  const { list, texts } = prepareFeats([{ name: "Quick", source: "XPHB", entries: ["You run."], ...feat }]);
  return { line: list[0], text: texts["Quick|XPHB"] };
};
const needs = (...prerequisite) => one({ prerequisite }).line.needs;
const words = (prerequisite) => needs(prerequisite)[0].text;

test("a feat's line has its edition, category and needs, not its text", () => {
  const feats = [
    { name: "Quick", source: "XPHB", category: "G", repeatable: true, prerequisite: [{ level: 4 }], entries: ["You run."] },
    { name: "Old", source: "PHB", entries: ["You rest."] },
    { name: "Aim", source: "XPHB", category: "FS:P", entries: [] },
  ];
  const before = JSON.stringify(feats);
  assert.deepEqual(prepareFeats(feats), {
    list: [
      { name: "Aim", source: "XPHB", edition: "2024", category: "Fighting Style" },
      { name: "Old", source: "PHB", edition: "2014", category: null },
      { name: "Quick", source: "XPHB", edition: "2024", category: "General", repeatable: true, needs: [{ text: "Level 4+", level: 4 }] },
    ],
    texts: { "Aim|XPHB": [], "Old|PHB": ["You rest."], "Quick|XPHB": ["You run."] },
  });
  assert.equal(JSON.stringify(feats), before);
});

test("alternatives stay separate", () => {
  assert.deepEqual(needs({ level: 4, ability: [{ str: 13 }] }, { level: 4, ability: [{ dex: 13 }] }), [
    { text: "Level 4+, Strength 13", level: 4, abilities: [{ str: 13 }] },
    { text: "Level 4+, Dexterity 13", level: 4, abilities: [{ dex: 13 }] },
  ]);
});

test("what can be judged is kept as data", () => {
  assert.deepEqual(needs({ level: { level: 1, class: { name: "Wizard", visible: true } } }), [
    { text: "Level 1+ Wizard", level: 1, className: "Wizard" },
  ]);
  assert.deepEqual(needs({ feat: ["mark of old|x|mark of old (blue)", "lone wolf|x"] }), [
    { text: "Mark of Old (Blue) or Lone Wolf", feats: ["mark of old", "lone wolf"] },
  ]);
});

test("each kind of prerequisite has words", () => {
  assert.equal(words({ ability: [{ str: 13 }, { dex: 13 }] }), "Strength 13 or Dexterity 13");
  assert.equal(words({ ability: [{ dex: 13, wis: 13 }] }), "Dexterity 13 and Wisdom 13");
  assert.equal(words({ race: [{ name: "elf", subrace: "drow" }, { name: "half-elf" }] }), "Elf (drow) or Half-Elf");
  assert.equal(words({ feature: ["Spellcasting", "Pact Magic"] }), "Spellcasting or Pact Magic");
  for (const kind of ["spellcasting", "spellcasting2020", "spellcastingFeature"]) assert.equal(words({ [kind]: true }), "Spellcasting", kind);
  assert.equal(words({ proficiency: [{ weapon: "martial" }] }), "Martial weapons");
  assert.equal(words({ proficiency: [{ weaponGroup: "martial" }, { armor: "medium" }] }), "Martial weapons or Medium armor");
  assert.equal(words({ proficiency: [{ armor: "shield" }] }), "Shield");
  assert.equal(words({ feat: ["sign of the moon|x"] }), "Sign of the Moon");
  assert.equal(words({ proficiency: [{ tool: ["painter's supplies"] }] }), "Painter's Supplies");
  assert.equal(words({ background: [{ name: "Rune Carver", displayEntry: "{@background Rune Carver|BGG}" }] }), "Rune Carver background");
  assert.equal(words({ campaign: ["Dragonlance"] }), "Dragonlance campaign");
  assert.equal(words({ otherSummary: { entry: "When {@b asked}", entrySummary: "Special" } }), "When asked");
  assert.equal(words({ other: "No other mark" }), "No other mark");
  assert.equal(words({ exclusiveFeatCategory: ["D"] }), "No other Dragonmark feat");
  assert.equal(words({ featCategory: ["D"] }), "Any Dragonmark feat");
  assert.equal(words({ moonPhase: { full: true } }), "Special");
  assert.equal(words({ level: 4, campaign: ["Eberron"] }), "Level 4+, Eberron campaign");
});

test("an ability increase is written into the text", () => {
  const says = (ability) => one({ ability: [ability] }).text;
  const part = (text) => [{ type: "entries", name: "Ability Score Increase", entries: [text] }, "You run."];
  const all = ["str", "dex", "con", "int", "wis", "cha"];
  assert.deepEqual(says({ cha: 1 }), part("Increase your Charisma score by 1, to a maximum of 20."));
  assert.deepEqual(says({ choose: { from: ["str", "dex"] } }), part("Increase your Strength or Dexterity score by 1, to a maximum of 20."));
  assert.deepEqual(
    says({ choose: { from: ["int", "wis", "cha"], amount: 2 }, max: 30 }),
    part("Increase your Intelligence, Wisdom, or Charisma score by 2, to a maximum of 30."),
  );
  assert.deepEqual(says({ choose: { from: all } }), part("Increase one ability score of your choice by 1, to a maximum of 20."));
  assert.deepEqual(says({ choose: { from: all, entry: "Choose one you lack." } }), part("Choose one you lack."));
  assert.deepEqual(says({ choose: { from: all }, hidden: true }), ["You run."]);
});

test("the 2014 feats say only in their text that they can be taken again", () => {
  const again = (entries) => one({ entries }).line.repeatable;
  assert.equal(again([{ type: "list", items: ["You can select this feat multiple times."] }]), true);
  assert.equal(again(["You can use it multiple times."]), undefined);
});

test("the ability a feat raises is kept as data", () => {
  const gain = (ability) => one({ ability }).line.gain;
  assert.deepEqual(gain([{ con: 1 }]), { from: ["con"], amount: 1, max: 20 });
  assert.deepEqual(gain([{ choose: { from: ["con", "str"] }, max: 30 }]), { from: ["con", "str"], amount: 1, max: 30 });
  assert.deepEqual(gain([{ choose: { from: ["con", "str"], amount: 1, entry: "Words." } }]), { from: ["con", "str"], amount: 1, max: 20 });
  assert.equal(gain([{ choose: { from: ["str"], amount: 2 }, hidden: true }]), undefined);
  assert.equal(gain(undefined), undefined);
});

test("spells a feat gives by name", () => {
  const always = (additionalSpells) => one({ additionalSpells }).line.always;
  assert.deepEqual(always([{ ability: "inherit", innate: { _: { daily: { "1e": ["glow|xphb", { choose: "level=1" }] } } }, known: { _: ["spark#c"] } }]), ["glow"]);
  assert.equal(always([{ name: "One", innate: { _: ["glow"] } }, { name: "Two", innate: { _: ["dusk"] } }]), undefined);
  assert.equal(always([{ expanded: { s1: ["glow"] } }]), undefined);
});

test("a feat whose player picks some of its spells says nothing about them", () => {
  const additionalSpells = [{ innate: { _: { daily: { 1: ["glow|xphb", "dusk|xphb"] } } } }];
  const always = (name) => prepareFeats([{ name, source: "X", entries: [], additionalSpells }]).list[0].always;
  assert.deepEqual([always("Lamp Shaper"), always("Rune Shaper")], [["glow", "dusk"], undefined]);
});
