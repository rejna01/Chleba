// Invented data in the dataset's format; no text from the books.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { kindsOf } = require("../rules/kinds");
const { prepareClasses } = require("../rules/features");
const { prepareFeats } = require("../rules/feats");
const { prepareConditions, prepareActions } = require("../rules/conditions");

const kinds = (text) => kindsOf("Glow", [text]).map((k) => k.kind);

test("which kind of action a text is", () => {
  for (const [text, expected] of [
    ["As a {@variantrule Bonus Action|XPHB}, you glow.", ["bonus"]],
    ["As a bonus action, you can glow.", ["bonus"]],
    ["On your turn, you can use a bonus action to glow.", ["bonus"]],
    ["When you take the Attack action, you can glow as a Bonus Action.", ["bonus"]],
    ["When hit, you can take a {@variantrule Reaction|XPHB} to halve it.", ["reaction"]],
    ["You can use the bonus action granted by your Shine to glow.", ["bonus"]],
    ["You can use your reaction to glow.", ["reaction"]],
    ["As a Magic action, you glow.", ["action"]],
    ["As an action, you can glow.", ["action"]],
    ["You can use an action to glow.", ["action"]],
    ["You can take the Magic action to glow.", ["action"]],
    ["As an action or a bonus action, you can glow.", ["action", "bonus"]],
    ["The target can't take reactions.", []],
    ["It can't use a reaction, and you glow.", []],
    ["The target can use its reaction to move.", []],
    ["You move without provoking, until the end of its next action.", []],
    ["When you take the Attack action, you glow.", []],
    ["It can do only one of these on its turns: move, take an action, or take a bonus action.", []],
    ["The lamp does nothing unless you take a bonus action to command it.", ["bonus"]],
    ["A creature you can see falls, and you can use your reaction to catch it.", ["reaction"]],
    ["When you use your action to cast a cantrip, you glow.", []],
    ["As an action, a creature can put it out.", []],
    ["You can also sacrifice one of your attacks to command the lamp to take the Magic action.", []],
    ["You can take a bonus action to command it to take an action in its block.", ["bonus"]],
    ["Asking your lamp's light for help requires you to use your action.", ["action"]],
    ["You can glow as a bonus action, rather than as an action.", ["bonus"]],
    ["You glow as a bonus action. You can end it as a bonus action.", ["bonus"]],
  ])
    assert.deepEqual(kinds(text), expected, text);
});

test("named parts give their own names", () => {
  const parts = [
    "You know two tricks.",
    { type: "entries", name: "Leap", entries: ["You jump as a bonus action."] },
    { type: "list", items: [{ type: "item", name: "Guard.", entry: "You can use your reaction to block." }] },
  ];
  assert.deepEqual(kindsOf("Tricks", parts), [{ kind: "bonus", name: "Leap" }, { kind: "reaction", name: "Guard" }]);
  assert.deepEqual(kindsOf("Tricks", undefined), []);
});

test("features and feats carry their kinds", () => {
  const feature = { name: "Glow", source: "X", className: "Lamp", classSource: "X", level: 1, entries: ["You glow as a bonus action."] };
  const lamp = { name: "Lamp", source: "X", edition: "one", classFeatures: ["Glow|Lamp|X|1", "Dim|Lamp|X|2"] };
  const files = [{ class: [lamp], classFeature: [feature, { ...feature, name: "Dim", level: 2, entries: ["You dim."] }] }];
  const [detail] = [...prepareClasses({ classFiles: files, optionalFeatures: { optionalfeature: [] } }).values()];
  assert.deepEqual(detail.features.map((f) => f.kinds), [[{ kind: "bonus", name: "Glow" }], undefined]);
  const { list } = prepareFeats([{ name: "Shine", source: "X", entries: ["Use a reaction to shine."] }, { name: "Alert", source: "X" }]);
  assert.deepEqual(list.map((f) => f.kinds), [undefined, [{ kind: "reaction", name: "Shine" }]]);
});

test("conditions of both editions, no diseases and other books", () => {
  const c = (name, source) => ({ name, source, page: 1, entries: [`${name}.`] });
  const file = { condition: [c("Dizzy", "XPHB"), c("Dizzy", "PHB"), c("Dizzy", "AAG")], disease: [c("Cough", "DMG")], status: [c("Concentration", "XPHB"), c("Surprised", "XPHB")] };
  const out = prepareConditions(file);
  assert.deepEqual(out.map((x) => `${x.name} ${x.source}`), ["Dizzy XPHB", "Dizzy PHB", "Concentration XPHB"]);
  assert.deepEqual(out[0], { name: "Dizzy", source: "XPHB", entries: ["Dizzy."] });
});

test("actions with their kind", () => {
  const a = (name, time, source = "XPHB") => ({ name, source, time, entries: [name] });
  const out = prepareActions({ action: [a("Hop", [{ number: 1, unit: "action" }]), a("Duck", [{ number: 1, unit: "reaction" }]), a("Skip", [{ number: 1, unit: "bonus" }], "PHB"), a("Talk", ["Free"]), a("Swim", undefined), a("Odd", [{ number: 1, unit: "action" }], "DMG")] });
  assert.deepEqual(out.map((x) => [x.name, x.source, x.kind]), [["Hop", "XPHB", "action"], ["Duck", "XPHB", "reaction"], ["Skip", "PHB", "bonus"]]);
});
