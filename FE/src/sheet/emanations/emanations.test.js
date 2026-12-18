import { test } from "node:test";
import assert from "node:assert/strict";
import { addOwn, barLine, changeOwn, emanations, nowLines, readAuras, removeOwn, spellRange, switchOff, switchOn } from "./emanations.js";

const GROWS = [[1, 10], [18, 30]];
const TABLE = [
  { of: "Lamp", name: "Glow", range: GROWS, runs: "always", stops: "incapacitated", bonus: true },
  { of: "Lamp", name: "Haze", range: [[1, 10]], runs: "always", stops: "unconscious" },
  { of: "Oath of Heat", name: "Warmth", books: ["OLD"], range: GROWS, runs: "always" },
  { of: "Oath of Heat", name: "Warmth", runs: "part" },
  { of: "Oath of Heat", name: "Flare", range: "protection", runs: "switch", stops: "incapacitated" },
  { of: "feat", name: "Candle", range: [[1, 5]], runs: "switch" },
];
const feature = (level, name) => ({ level, name, source: "NEW", entries: [`${name} text`] });
const lamp = (source = "NEW") => ({
  name: "Lamp",
  source: "NEW",
  features: [feature(1, "Wick"), feature(6, "Glow")],
  subclass: { name: "Oath of Heat", source, features: [feature(7, "Warmth"), feature(20, "Flare")] },
});
const torch = { name: "Torch", source: "NEW", features: [feature(1, "Glow")], subclass: null };

const has = (level, { values = {}, details = [lamp()], picks, ...rest } = {}) =>
  emanations({ values, picks: picks || [{ name: "Lamp", source: "NEW", level }], details, index: null, feats: [], spells: [], ...rest }, TABLE);
const brief = (list) => list.map((a) => [a.name, a.range, a.runs, a.on]);
const hazy = { ...lamp(), features: [feature(1, "Haze")] };

test("an aura comes with its level and grows with it", () => {
  assert.deepEqual(has(5), []);
  assert.deepEqual(brief(has(6)), [["Glow", "10 ft", "always", true]]);
  assert.equal(has(17)[0].range, "10 ft");
  assert.equal(has(18)[0].range, "30 ft");
  assert.deepEqual(has(6)[0].entries, ["Glow text"]);
});

test("levels of another class don't count", () => {
  const picks = [{ name: "Lamp", source: "NEW", level: 6 }, { name: "Torch", source: "NEW", level: 12 }];
  assert.deepEqual(brief(has(0, { picks, details: [lamp(), torch] })), [["Glow", "10 ft", "always", true]]);
});

test("what only adds to another aura is named there, from an old book it is one of its own", () => {
  const [glow, ...others] = has(7);
  assert.deepEqual(glow.parts, [{ name: "Warmth", entries: ["Warmth text"] }]);
  assert.deepEqual(others, []);
  const old = has(7, { details: [lamp("OLD")] });
  assert.deepEqual(old.map((a) => [a.name, a.range, a.parts]), [["Glow", "10 ft", []], ["Warmth", "10 ft", []]]);
});

test("the bonus is the modifier of Charisma, at least 1", () => {
  const bonus = (charisma) => has(6, { values: { charisma } })[0].bonus;
  assert.deepEqual(["18", "8", "", "3 (16)", undefined].map(bonus), ["+4 k saving throwům", "+1 k saving throwům", null, null, null]);
});

test("conditions and 0 HP stop an aura", () => {
  const stopped = (values, details) => has(6, { values, details })[0].stopped;
  const cond = (...names) => ({ _conditions: JSON.stringify(names.map((n) => ({ n }))) });
  assert.equal(stopped(cond("Prone", "Stunned")), "Stunned");
  assert.equal(stopped({ currentHitPoints: "0", currentHitPointsMaximum: "20" }), "0 HP");
  assert.equal(stopped({ currentHitPoints: "", currentHitPointsMaximum: "20" }), null);
  assert.equal(stopped(cond("Prone")), null);
  assert.equal(stopped(cond("Stunned"), [hazy]), null);
  assert.equal(stopped(cond("Stunned", "Unconscious"), [hazy]), "Unconscious");
});

test("a held spell runs when it is an emanation that lasts", () => {
  const spell = (type, duration = "timed", unit = "feet") => ({ range: { type, distance: { type: unit, amount: 30 } }, duration: [{ type: duration }] });
  const held = (data, on = true, name = "halo") =>
    has(1, { values: { _conc: JSON.stringify({ on, spell: name }) }, spells: [{ name: "Other", spell: spell("emanation") }, { name: "Halo", spell: data }] });
  const [halo] = held(spell("emanation"));
  assert.deepEqual([halo.name, halo.range, halo.runs, halo.on], ["Halo", "30 ft", "spell", true]);
  assert.equal(held(spell("radius"))[0].range, "30 ft"); // how the data of 2014 say it
  for (const none of [held(spell("emanation", "instant")), held(spell("sphere")), held(spell("radius", "timed", "miles")), held(null), held(spell("emanation"), false), held(spell("emanation"), true, "Hal")])
    assert.deepEqual(none, []);
});

const flare = { id: "Lamp:20:Flare (Oath of Heat)", name: "Flare", range: "30 ft", runs: "switch" };

test("switching on and off", () => {
  const off = has(20).find((a) => a.name === "Flare");
  assert.deepEqual([off.id, off.range, off.runs, off.on], [flare.id, "30 ft", "switch", false]);
  const another = { _auras: '{"on":[{"id":"x","name":"X","range":""}]}' };
  const once = switchOn(off)(another);
  assert.deepEqual(JSON.parse(once._auras).on, [{ id: "x", name: "X", range: "" }, { id: flare.id, name: "Flare", range: "30 ft" }]);
  assert.deepEqual(switchOn(off)(once), {});
  assert.equal(has(20, { values: once }).find((a) => a.name === "Flare").on, true);
  assert.deepEqual(JSON.parse(switchOff(flare.id)(once)._auras).on, [{ id: "x", name: "X", range: "" }]);
  assert.deepEqual(switchOff("y")(once), {});
  assert.deepEqual(switchOff("y")({}), {});
});

test("a switched-off aura isn't stopped, a switched-on one is", () => {
  const values = { _conditions: '[{"n":"Stunned"}]' };
  const find = (v) => has(20, { values: v }).find((a) => a.name === "Flare").stopped;
  assert.deepEqual([find(values), find({ ...values, ...switchOn(flare)({}) })], [null, "Stunned"]);
});

test("one that was on and went with a level can still be switched off", () => {
  const values = switchOn(flare)({});
  assert.deepEqual(has(6, { values }).slice(1).map((a) => [a.id, a.name, a.range, a.runs, a.on]), [[flare.id, "Flare", "30 ft", "switch", true]]);
  // also while the classes are loading, or without the rules data
  assert.deepEqual(brief(has(20, { values, details: [] })), [["Flare", "30 ft", "switch", true]]);
  for (const answer of [null, undefined, "failed", "missing", "unknown"])
    assert.deepEqual(brief(has(20, { values, details: [answer] })), [["Flare", "30 ft", "switch", true]], answer);
});

test("a feat of the list", () => {
  const [candle] = has(1, { feats: [{ id: "f", name: "Candle", source: "NEW" }] });
  assert.deepEqual([candle.name, candle.range, candle.runs, candle.on, candle.feat.name], ["Candle", "5 ft", "switch", false, "Candle"]);
});

test("with the index: a feat from the texts counts, a feature of a book that isn't used doesn't", () => {
  const index = { books: [{ code: "NEW", name: "New" }, { code: "EXTRA", name: "Extra" }], classes: [], feats: [{ name: "Candle", source: "NEW" }] };
  const details = [{ ...lamp(), features: [{ ...feature(6, "Glow"), source: "EXTRA", extra: true }] }];
  const names = (books) => has(6, { details, index, values: { feats: "Candle", _books: JSON.stringify(books) } }).map((a) => a.name);
  assert.deepEqual(names(["NEW"]), ["Candle"]);
  assert.deepEqual(names(["NEW", "EXTRA"]), ["Glow", "Candle"]);
});

const blessing = { id: "b", name: " Blessing ", range: " 10 ft ", text: " +1 AC " };

test("own ones: add, change while on, remove", () => {
  assert.deepEqual(addOwn({ ...blessing, name: "  " })({}), {});
  const added = addOwn(blessing)({});
  assert.deepEqual(readAuras(added), { on: [], own: [{ id: "b", name: "Blessing", range: "10 ft", text: "+1 AC" }] });
  assert.deepEqual(addOwn(blessing)(added), {}); // the same one sent again
  const [shown] = has(1, { values: added });
  assert.deepEqual([shown.name, shown.range, shown.runs, shown.on, shown.text], ["Blessing", "10 ft", "own", false, "+1 AC"]);
  const on = switchOn(shown)(added);
  const changed = changeOwn("b", { name: "Boon", range: "", text: "x" })(on);
  assert.deepEqual(readAuras(changed), { on: [{ id: "b", name: "Boon", range: "" }], own: [{ id: "b", name: "Boon", range: "", text: "x" }] });
  assert.deepEqual(changeOwn("b", { name: " ", range: "", text: "" })(on), {});
  assert.deepEqual(changeOwn("b", { name: "Boon", range: "", text: "x" })(changed), {});
  assert.deepEqual(changeOwn("gone", { name: "Boon", range: "", text: "" })(on), {});
  assert.deepEqual(readAuras(removeOwn("b")(changed)), { on: [], own: [] });
  assert.deepEqual(removeOwn("gone")(changed), {});
});

test("an own one removed on another device isn't switched on", () => {
  const [shown] = has(1, { values: addOwn(blessing)({}) });
  assert.deepEqual(switchOn(shown)({}), {});
});

test("what can't be read is nothing, and what isn't understood stays", () => {
  for (const raw of ["", "x", "[]", "null", "5", '{"on":5,"own":"x"}', '{"own":[null,{"id":"a"},{"name":"b"}],"on":[null]}'])
    assert.deepEqual(readAuras({ _auras: raw }), { on: [], own: [] }, raw);
  const kept = JSON.parse(addOwn(blessing)({ _auras: '{"later":1,"own":[{"id":5}]}' })._auras);
  assert.equal(kept.later, 1);
  assert.deepEqual(kept.own[0], { id: 5 });
  assert.ok(addOwn(blessing)({ _auras: "x" })._auras);
});

test("always running first, then the spell, switched ones and own ones", () => {
  const values = { ...addOwn(blessing)({}), _conc: '{"on":true,"spell":"Halo"}' };
  const spells = [{ name: "Halo", spell: { range: { type: "emanation", distance: { type: "feet", amount: 30 } }, duration: [{ type: "timed" }] } }];
  assert.deepEqual(has(20, { values, spells }).map((a) => a.runs), ["always", "spell", "switch", "own"]);
});

test("what the cheat sheet says about the ones that run", () => {
  const values = { charisma: "18", _conc: '{"on":true,"spell":"Halo"}', ...addOwn(blessing)({}) };
  const spells = [{ name: "Halo", spell: { range: { type: "emanation", distance: { type: "feet", amount: 30 } }, duration: [{ type: "timed" }] } }];
  const on = { ...values, ...switchOn({ id: "b", name: "Blessing", range: "10 ft", runs: "own" })(values) };
  const flaring = { ...on, ...switchOn(flare)(on) };
  assert.deepEqual(nowLines(has(20, { values, spells })), [["Glow 30 ft", "+4 k saving throwům · Warmth"]]); // the spell has its own line
  assert.deepEqual(nowLines(has(20, { values: flaring, spells })).slice(1), [["Flare 30 ft", "zapnuto"], ["Blessing 10 ft", "+1 AC"]]);
  assert.deepEqual(nowLines(has(20, { values: { ...values, _conditions: '[{"n":"Stunned"}]' } })), [["Glow 30 ft", "neplatí: Stunned"]]);
});

test("spells whose data say it otherwise", () => {
  const spell = (name, range) => ({ name, range, duration: [{ type: "timed" }] });
  const around = { type: "emanation", distance: { type: "feet", amount: 30 } };
  assert.equal(spellRange(spell("Mass Polymorph", around)), ""); // only who is chosen when it is cast
  assert.equal(spellRange(spell("Pass without Trace", { type: "point", distance: { type: "self" } })), "30 ft");
  assert.equal(spellRange(spell("Antimagic Field", { type: "sphere", distance: { type: "feet", amount: 10 } })), "10 ft");
  assert.equal(spellRange(spell("constructor", { type: "point" })), "");
});

test("the bar has those switched on and says when one doesn't work", () => {
  const values = { ...addOwn(blessing)({}), ...switchOn(flare)(addOwn(blessing)({})) };
  assert.equal(barLine(has(20, { values })), "◎ Flare 30 ft");
  assert.equal(barLine(has(20, { values: { ...values, _conditions: '[{"n":"Stunned"}]' } })), "◎ Flare 30 ft (neplatí)");
  assert.equal(barLine(has(20)), "");
});
