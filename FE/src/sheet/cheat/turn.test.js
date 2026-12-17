import { test } from "node:test";
import assert from "node:assert/strict";
import { LEAVE, turnForm } from "../forms/turnForm.js";
import { BASIC, turnLines } from "./turn.js";

// invented classes, feats and spells
const f = (name, level, kinds, more) => ({ name, level, source: "X", entries: [`${name}.`], ...(kinds && { kinds: kinds.map((k) => (typeof k === "string" ? { kind: k, name } : k)) }), ...more });
const LAMP = {
  name: "Lamp", source: "X",
  features: [
    f("Glow", 1, ["bonus"]), f("Dim", 2), f("Burst", 5, ["action", "reaction"]), f("Glow", 6, ["bonus"]), f("Late", 12, ["action"]),
    f("Foreign", 1, ["action"], { source: "Z", extra: true }),
    f("Tricks", 3, [{ kind: "bonus", name: "Leap" }], { entries: ["Two.", { type: "entries", name: "Leap.", entries: ["Jump."] }] }),
  ],
  subclass: { name: "Torch", features: [f("Flare", 3, ["reaction"]), f("Blaze", 11, ["action"])] },
};
const INDEX = {
  books: [{ code: "X", standard: true, classes: 1 }, { code: "Z", classes: 1 }],
  feats: [{ name: "Shine", source: "X", kinds: [{ kind: "reaction", name: "Shine" }] }],
};
const spell = (name, unit, more) => ({ name, level: 1, prepared: false, ticked: false, spell: { name, time: [{ number: 1, unit }], entries: [] }, ...more });
const base = {
  picks: [{ name: "Lamp", source: "X", level: 10 }], details: [LAMP], feats: [{ id: "1", name: "Shine", source: "X" }], index: INDEX,
  values: { _books: '["X"]' }, spells: [], resources: [], cheat: { pinned: [], hidden: [], own: [] }, old2014: false,
};
const lines = (more) => turnLines({ ...base, ...more });
const names = (list) => list.map((l) => l.name);

test("own abilities up to the level, from ticked books, with feats", () => {
  const t = lines();
  assert.deepEqual(names(t.action.own), ["Burst"]);
  assert.deepEqual(names(t.bonus.own), ["Glow", "Leap"]);
  assert.deepEqual(names(t.reaction.own), ["Flare", "Burst", "Shine"]);
  assert.deepEqual(t.bonus.own[1].entries, ["Jump."]);
  assert.deepEqual([t.bonus.own[0].from, t.bonus.own[1].from, t.reaction.own[0].from], ["Lamp", "Tricks", "Torch"]);
  assert.deepEqual(t.reaction.own[2].feat, { name: "Shine", source: "X" });
  assert.deepEqual(lines({ details: ["missing"], index: null }).action.own, []);
});

test("ids are the same at another level and in another order", () => {
  const id = (t) => t.bonus.own.find((l) => l.name === "Glow").id;
  const turned = { ...LAMP, features: [...LAMP.features].reverse() };
  assert.equal(id(lines()), id(lines({ details: [turned], picks: [{ ...base.picks[0], level: 3 }] })));
  const ids = ["action", "bonus", "reaction"].flatMap((k) => [...lines()[k].own, ...lines()[k].basic]).map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("uses left", () => {
  const r = (more) => ({ id: "r", name: "Glow", from: "Lamp", max: 2, used: 1, ...more });
  const glow = (resources) => lines({ resources }).bonus.own.map(({ left, max }) => [left, max]);
  assert.deepEqual(glow([r()]), [[1, 2], [undefined, undefined]]);
  assert.deepEqual(glow([r({ name: "Tricks" })]), [[undefined, undefined], [1, 2]]); // a part uses its feature's
  for (const more of [{ hidden: true }, { max: null }, { max: Infinity }]) assert.deepEqual(glow([r(more)])[0], [undefined, undefined]);
});

test("spells by their casting time, the prepared ones when any is ticked", () => {
  const spells = [spell("A", "action"), spell("B", "bonus"), spell("R", "reaction"), spell("M", "minute"), { ...spell("Own"), spell: null }];
  const t = lines({ spells });
  assert.deepEqual([names(t.action.spells), names(t.bonus.spells), names(t.reaction.spells)], [["A"], ["B"], ["R"]]);
  assert.equal(t.action.spells[0].from, "Level 1");
  const ticked = lines({ spells: [...spells, spell("P", "action", { prepared: true }), spell("C", "action", { level: 0 })] });
  assert.deepEqual(names(ticked.action.spells), ["P", "C"]);
  assert.deepEqual(names(ticked.bonus.spells), []);
});

test("basic actions by edition", () => {
  assert.ok(names(lines().action.basic).includes("Utilize"));
  assert.ok(names(lines({ old2014: true }).action.basic).includes("Use an Object"));
  assert.deepEqual(Object.keys(BASIC), ["2014", "2024"]);
});

test("pinned first and only there, hidden aside, own lines", () => {
  const all = lines({ spells: [spell("A", "action")] });
  const pinned = [all.action.spells[0].id, all.action.basic[0].id, "gone"];
  const own = [{ id: "o1", kind: "action", name: "Bomb", note: "2d6" }];
  const t = lines({ spells: [spell("A", "action")], cheat: { pinned, hidden: [all.action.own[0].id, "gone2"], own } });
  assert.deepEqual(names(t.action.pinned), ["A", all.action.basic[0].name]);
  assert.deepEqual([names(t.action.own), names(t.action.spells), names(t.action.hidden)], [["Bomb"], [], ["Burst"]]);
  assert.equal(t.action.own[0].note, "2d6");
  assert.ok(t.action.own[0].mine);
  assert.ok(!names(t.action.basic).includes(all.action.basic[0].name));
  assert.ok(names(t.reaction.own).includes("Burst")); // hidden only among actions
});

test("a part of a feature that is the same kind itself isn't repeated", () => {
  const form = f("Form", 3, ["bonus", { kind: "bonus", name: "Archer" }, { kind: "reaction", name: "Ward" }]);
  const t = lines({ details: [{ name: "Lamp", features: [form] }], feats: [] });
  assert.deepEqual([names(t.bonus.own), names(t.reaction.own)], [["Form"], ["Ward"]]);
});

test("of a list to pick from only what the player wrote down", () => {
  const trick = (name) => ({ type: "entries", name, entries: [`${name}.`] });
  const tricks = f("Tricks", 3, ["Parry", "Riposte", "Rune (7th Level or Higher)"].map((name) => ({ kind: "reaction", name })), {
    choose: true, entries: ["Listed here.", { type: "options", count: 2, entries: [trick("Parry"), trick("Riposte"), trick("Rune (7th Level or Higher)")] }],
  });
  const of = (values) => lines({ details: [{ name: "Lamp", features: [tricks] }], feats: [], values: { _books: '["X"]', ...values } });
  assert.deepEqual([names(of({}).reaction.own), of({}).unpicked], [[], ["Tricks"]]);
  assert.deepEqual(names(of({ _cheatSheet: '{"pinned":["Lamp:Tricks:Parry:reaction"]}' }).reaction.own), []);
  const noted = of({ _choices: '{"Lamp:3:Tricks":"riposte, rune"}' });
  assert.deepEqual([names(noted.reaction.own), noted.unpicked], [["Riposte", "Rune (7th Level or Higher)"], []]);
  assert.deepEqual(names(of({ featuresAndTraits: "Manévry: Parry" }).reaction.own), ["Parry"]);
});

test("a form comes first, spells are off in it and the pinned lines stay", () => {
  const statblock = { sections: [{ title: "Traits", entries: [{ name: "Smell", entries: [] }] }, { title: "Actions", entries: ["Choose.", { name: "Bite {@recharge 5}", entries: ["It bites."] }] }, { title: "Reactions", entries: [{ name: "Dodge", entries: [] }] }] };
  const form = { kind: "beast", name: "Wolf" };
  const without = lines({ spells: [spell("A", "action")] });
  const pinned = [without.action.own[0].id];
  const of = (druid, f = form, block = statblock) => lines({ spells: [spell("A", "action")], cheat: { pinned, hidden: [], own: [] }, form: turnForm({ form: f, statblock: block, druid }) });
  const t = of({ casts: false });
  assert.deepEqual([names(t.action.pinned), t.action.own[0].name, t.action.own[0].entries], [["Burst"], "Bite (Recharge 5–6)", ["It bites."]]);
  assert.deepEqual([t.reaction.own[0].name, t.bonus.own[0].name, t.bonus.own[0].leave, names(t.action.spells)], ["Dodge", "Vrátit se", true, ["A"]]);
  assert.deepEqual([without.noSpells, t.noSpells, of({ circleSpells: true }).noSpells, of({ casts: true, circleSpells: true }).noSpells], [null, "v této formě nekouzlíš", "jen z Circle of the Moon", null]);
  assert.equal(of(null, form, null).bonus.own[0].id, LEAVE); // without the data it can still be left
  const star = of({}, { kind: "star", name: "Bow" }, null);
  assert.deepEqual([star.noSpells, names(star.bonus.own)], [null, names(without.bonus.own)]);
});
