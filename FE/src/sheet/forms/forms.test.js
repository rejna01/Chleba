import { test } from "node:test";
import assert from "node:assert/strict";
import { addForms, formEnds, leaveForm, removeForm, switchStar, takeForm } from "./forms.js";
import { formStatblock, numbersOf } from "./formStatblock.js";
import { readForms } from "./stored.js";
import { damage, heal, hpChange, readHp } from "../state/hp.js";

const wolf = { name: "Wolf", source: "AAA" };
const stored = (part) => JSON.stringify({ known: [], form: null, ...part });
const USES = { id: "Druid:Wild Shape", max: 3, cost: 1 };
const hp = { currentHitPoints: "39", currentHitPointsMaximum: "48", temporaryHitPoints: "" };
const taking = { id: "c1", kind: "beast", ...wolf, ac: "13", speed: "40 ft." };

test("known forms are added once and what isn't understood stays", () => {
  const raw = '{"known":[{"name":"Cat","source":"AAA","note":"x"},5],"later":1}';
  const after = addForms([{ ...wolf, cr: "1/4" }])({ _wildShape: raw });
  assert.deepEqual(JSON.parse(after._wildShape), { known: [{ name: "Cat", source: "AAA", note: "x" }, 5, wolf], later: 1 });
  assert.deepEqual(addForms([wolf])(after), {});
  assert.deepEqual(readForms(after._wildShape).known, [{ name: "Cat", source: "AAA" }, wolf]);
  assert.deepEqual(JSON.parse(removeForm({ name: "Cat", source: "AAA" })(after)._wildShape).known, [5, wolf]);
  assert.deepEqual(removeForm({ name: "Cat", source: "BBB" })(after), {});
  for (const bad of [undefined, "", "{oops", "[]", "null"]) assert.deepEqual(readForms(bad), { known: [], form: null });
});

test("taking a form spends a use and gives temporary HP", () => {
  const take = (values, options) => takeForm(taking, { temp: 9, uses: USES, ...options })({ ...hp, ...values });
  const first = take({ _used: '{"other":2}' });
  assert.deepEqual(first, { _wildShape: JSON.stringify({ form: taking }), _used: '{"other":2,"Druid:Wild Shape":1}', temporaryHitPoints: "9" });
  assert.equal(take({ temporaryHitPoints: "4" }).temporaryHitPoints, "9");
  assert.equal("temporaryHitPoints" in take({ temporaryHitPoints: "12" }), false);
  assert.deepEqual(Object.keys(take({ temporaryHitPoints: "-9" })), ["_wildShape", "_used"]); // can't be read
  assert.deepEqual(take(first), {}); // the same click again
  assert.deepEqual(take({ _used: '{"Druid:Wild Shape":3}' }), {});
  assert.deepEqual(take({ _used: '{"Druid:Wild Shape":2}' }, { uses: { ...USES, cost: 2 } }), {});
  assert.equal("_used" in take({ _used: '{"Druid:Wild Shape":3}' }, { uses: null }), false);
  assert.equal("_used" in take({}, { uses: { ...USES, max: Infinity } }), false);
  const before = stored({ known: [wolf], form: { kind: "beast", name: "Cat" } });
  assert.deepEqual(JSON.parse(take({ _wildShape: before })._wildShape), { known: [wolf], form: taking });
});

test("constellations and leaving", () => {
  const bow = { _wildShape: stored({ known: [wolf], form: { id: "c1", kind: "star", name: "Bow", later: 1 } }) };
  assert.deepEqual(JSON.parse(switchStar("Cup")(bow)._wildShape).form, { id: "c1", kind: "star", name: "Cup", later: 1 });
  assert.deepEqual([switchStar("Bow")(bow), switchStar("Cup")({ _wildShape: stored({ form: taking }) })], [{}, {}]);
  assert.deepEqual(leaveForm()({ ...hp, ...bow }), { _wildShape: stored({ known: [wolf] }) });
  assert.deepEqual([leaveForm()({}), leaveForm()({ _wildShape: stored() })], [{}, {}]);
});

test("a beast with its own HP takes the damage first", () => {
  const inWolf = (form, more) => ({ ...hp, ...more, _wildShape: stored({ form: { ...taking, max: 11, ...form } }) });
  const run = (change, values) => ({ ...values, ...change(values) });
  assert.deepEqual(readHp(inWolf()).form, { name: "Wolf", hp: 11, max: 11 });
  assert.equal(readHp(hp).form, null);
  const hit = run(damage(5), inWolf({}, { temporaryHitPoints: "3" }));
  assert.deepEqual([readHp(hit).form.hp, readHp(hit).temp, readHp(hit).hp], [9, 0, 39]);
  const over = run(damage(20), inWolf({}, { temporaryHitPoints: "3" }));
  assert.deepEqual([readForms(over._wildShape).form, readHp(over).hp], [null, 33]);
  const exact = run(damage(11), inWolf());
  assert.deepEqual([readForms(exact._wildShape).form, readHp(exact).hp], [null, 39]);
  const healed = run(heal(5), inWolf({ hp: 9 }));
  assert.deepEqual([readHp(healed).form.hp, healed.currentHitPoints], [11, "39"]);
  assert.equal("hp" in JSON.parse(healed._wildShape).form, false); // full is not stored
  assert.deepEqual(heal(5)(inWolf()), {});
  assert.equal(hpChange(inWolf(), run(damage(4), inWolf())), "Wolf 11 → 7");
  assert.equal(hpChange(inWolf(), run(damage(13), inWolf())), "Wolf končí · HP 39 → 37");
  // without its own HP (2024) nothing is different
  assert.deepEqual(damage(5)({ ...hp, _wildShape: stored({ form: taking }) }), { currentHitPoints: "34" });
  // own HP that can't be read: the beast takes what it can, what is left over is never lost quietly
  assert.equal(readHp(run(damage(4), inWolf({}, { currentHitPoints: "68/36" }))).form.hp, 7);
  assert.deepEqual(damage(20)(inWolf({}, { currentHitPoints: "68/36" })), {});
});

test("what ends a form", () => {
  const form = (kind) => ({ ...hp, _wildShape: stored({ form: { kind, name: "X" } }) });
  const cond = (n) => ({ _conditions: JSON.stringify([{ n }]) });
  const beast = form("beast");
  assert.deepEqual(
    [formEnds({ ...beast, currentHitPoints: "0" }, false), formEnds({ ...beast, currentHitPoints: "" }, false), formEnds(beast, false)],
    ["0 HP", null, null],
  );
  assert.deepEqual([formEnds({ ...beast, ...cond("Stunned") }, false), formEnds({ ...beast, ...cond("Prone") }, false)], ["Stunned", null]);
  assert.deepEqual([formEnds({ ...beast, ...cond("Stunned") }, true), formEnds({ ...beast, ...cond("Unconscious") }, true)], [null, "Unconscious"]);
  assert.equal(formEnds({ ...form("star"), ...cond("Stunned") }, true), "Stunned");
  assert.equal(formEnds({ ...hp, currentHitPoints: "0" }, false), null);
});

const WOLF = {
  name: "Wolf", source: "AAA", size: ["M"], type: "beast", alignment: "unaligned", cr: "1/4",
  ac: { text: "12 (natural armor)" }, hp: { average: 11, formula: "2d8 + 2" }, speed: { walk: 40 },
  scores: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 }, saves: {}, skills: { perception: "+5", stealth: "+4" },
  passive: 15, lines: [], sections: [],
};
const DRUID = {
  classAndLevel: "Druid 9", proeficiencyBonus: "+4", intelligence: "10", wisdom: "18", charisma: "9", wisdomCheckbox: "1.0",
  savingThrowWisdom: "+8", perceptionCheckbox: "0.0", athleticsCheckbox: "1.0", natureCheckbox: "2.0",
};
const block = (values = DRUID, druid = { old2014: false }) => formStatblock(WOLF, { values, druid });
const detail = (s, name) => s.details.find((d) => d.name === name)?.text;

test("a form keeps the druid's mind and proficiencies", () => {
  const s = block();
  assert.deepEqual(s.scores.map((a) => a.score), [12, 15, 12, 10, 18, 9]);
  assert.equal(detail(s, "Saves"), "WIS +8");
  assert.equal(detail(s, "Skills"), "Athletics +5, Stealth +6, Nature +8, Perception +8");
  assert.equal(detail(s, "Passive Perception"), "18");
  assert.deepEqual([s.hp, s.pb], [{ max: null, text: "tvoje" }, "+4"]);
  assert.deepEqual(numbersOf(s, { old2014: false }), { ac: "12", speed: "40 ft." });
});

test("the beast's number where it is higher or the druid's can't be read", () => {
  const s = block({ wisdom: "", intelligence: "zzz" });
  assert.deepEqual(s.scores.map((a) => a.score), [12, 15, 12, 3, 12, 6]);
  assert.equal(detail(s, "Skills"), "Stealth +4, Perception +5");
  assert.equal(/NaN|undefined|Infinity/.test(JSON.stringify(block({}, null))), false);
});

test("the Circle of the Moon and 2014", () => {
  const moon = { circleAc: true, circleSave: true };
  assert.equal(block(DRUID, moon).ac.text, "17 (Circle Forms)");
  assert.equal(block({ ...DRUID, wisdom: "8" }, moon).ac.text, "12 (natural armor)");
  assert.equal(detail(block(DRUID, moon), "Saves"), "CON +5, WIS +8");
  const old = block(DRUID, { old2014: true });
  assert.deepEqual([old.hp.max, numbersOf(old, { old2014: true })], [11, { ac: "12", speed: "40 ft.", max: 11 }]);
});
