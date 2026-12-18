import { test } from "node:test";
import assert from "node:assert/strict";
import { shown, spellDetails } from "./details.js";

const timed = (type, amount, concentration) => [{ type: "timed", duration: { type, amount }, ...(concentration && { concentration }) }];
const SPELL = { level: 1, time: [{ number: 1, unit: "action" }], range: { type: "point", distance: { type: "feet", amount: 60 } }, components: { v: true }, duration: [{ type: "instant" }] };
const of = (more) => spellDetails({ ...SPELL, ...more });

test("casting time", () => {
  const time = (number, unit) => of({ time: [{ number, unit }] }).castingTime;
  assert.deepEqual([time(1, "action"), time(1, "bonus"), time(1, "reaction"), time(10, "minute"), time(8, "hour"), time(1, "lunch")], ["Action", "Bonus", "Reaction", "10 min", "8 h", ""]);
  assert.equal(of({ time: [{ number: 1, unit: "action" }, { number: 1, unit: "minute" }] }).castingTime, "Action / 1 min");
});

test("range", () => {
  const range = (type, distance) => of({ range: { type, ...(distance && { distance }) } }).range;
  assert.deepEqual(
    [["point", { type: "feet", amount: 60 }], ["point", { type: "miles", amount: 1 }], ["point", { type: "touch" }], ["point", { type: "self" }], ["point", { type: "sight" }], ["point", { type: "unlimited" }], ["cone", { type: "feet", amount: 15 }], ["emanation", { type: "feet", amount: 10 }], ["radius", { type: "miles", amount: 5 }], ["special"], ["odd", { type: "odd" }]].map((r) => range(...r)),
    ["60 ft", "1 mile", "Touch", "Self", "Sight", "Unlimited", "Self (15-ft cone)", "Self (10-ft emanation)", "Self (5-mile radius)", "Special", ""],
  );
});

test("concentration, ritual, material", () => {
  const marks = (more) => { const { concentration, ritual, material } = of(more); return [concentration, ritual, material]; };
  assert.deepEqual(marks({}), [false, false, false]);
  assert.deepEqual(marks({ duration: timed("minute", 1, true), meta: { ritual: true }, components: { m: "a lamp" } }), [true, true, true]);
  assert.deepEqual(marks({ components: { v: true, m: { text: "a lamp", cost: 1000 } } }), [false, false, true]);
});

test("notes: duration and what has to be rolled", () => {
  assert.equal(of({ duration: timed("minute", 1, true), savingThrow: ["wisdom"] }).notes, "1 min · Wis save");
  assert.equal(of({ spellAttack: ["R"], level: 0 }).notes, "Spell attack");
  assert.equal(of({ duration: timed("round", 2), savingThrow: ["strength", "dexterity"] }).notes, "2 rounds · Str / Dex save");
  assert.deepEqual([timed("hour", 8), timed("day", 1), [{ type: "permanent", ends: ["dispel"] }], [{ type: "special" }], [{ type: "odd" }]].map((duration) => of({ duration }).notes), ["8 h", "1 day", "Until dispelled", "", ""]);
});

test("a calculated detail only where nothing is stored", () => {
  const spell = { ...SPELL, duration: timed("minute", 1, true), meta: { ritual: true } };
  const id = "spellLevel1Spells2";
  assert.deepEqual(shown({ [`${id}CastingTime`]: "\n", [`${id}Range`]: "5 ft", [`${id}Concentration`]: "0.0" }, id, spell), {
    [`${id}CastingTime`]: "Action", [`${id}Ritual`]: true, [`${id}Notes`]: "1 min",
  });
  assert.deepEqual(shown({}, id, null), {});
  assert.deepEqual(shown({ [`${id}Ritual`]: "", [`${id}Concentration`]: "1.0" }, id, spell)[`${id}Ritual`], true);
});
