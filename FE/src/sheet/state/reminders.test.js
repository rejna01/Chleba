import { test } from "node:test";
import assert from "node:assert/strict";
import { endingReason, lossBetween, reminderAfter, shownReminders, stillTrue } from "./reminders.js";

const V = { currentHitPoints: "39", currentHitPointsMaximum: "48", temporaryHitPoints: "10", _conc: '{"on":true,"spell":"Glow"}' };
const hp = (currentHitPoints, temporaryHitPoints = "10") => ({ ...V, currentHitPoints, temporaryHitPoints });
const STUNNED = { _conditions: '[{"n":"Stunned"}]' };

test("the drop of HP and temporary HP is the damage", () => {
  assert.equal(lossBetween(V, hp("35", "")), 14);
  assert.equal(lossBetween(V, hp("39", "6")), 4);
  assert.equal(lossBetween(V, hp("45")), 0);
  assert.equal(lossBetween(hp("68/36"), hp("30")), 0);
  assert.equal(lossBetween(hp("39", "-9"), hp("30", "-9")), 9); // temp unreadable and the same
});

test("a hit during concentration", () => {
  assert.deepEqual(reminderAfter(V, hp("35", ""), 14), { spell: "Glow", damage: 14 });
  assert.equal(reminderAfter({ ...V, _conc: "" }, { ...hp("35"), _conc: "" }, 4), null);
  assert.equal(reminderAfter(V, hp("45"), 0), null);
  assert.equal(reminderAfter(V, { ...hp("35"), _conc: '{"on":false,"spell":"Glow"}' }, 4), null); // ended with it
});

test("0 HP and some conditions end it", () => {
  assert.deepEqual(reminderAfter(V, hp("0", ""), 60), { spell: "Glow", ends: "0 HP" });
  assert.deepEqual(reminderAfter(V, { ...V, ...STUNNED }, 0), { spell: "Glow", ends: "Stunned" });
  assert.equal(reminderAfter({ ...V, ...STUNNED }, { ...V, ...STUNNED, speed: "1" }, 0), null); // said already
  assert.equal(endingReason({ _conditions: '[{"n":"Prone"}]', currentHitPoints: "" }), null);
});

test("what is still worth showing", () => {
  const hit = { id: 1, spell: "Glow", damage: 4 };
  const ends = { id: 2, spell: "Glow", ends: "0 HP" };
  assert.deepEqual(shownReminders([hit, { ...hit, id: 3 }], V), [hit, { ...hit, id: 3 }]);
  assert.deepEqual(shownReminders([hit, ends], hp("0")), [ends]);
  assert.deepEqual(shownReminders([hit, ends], hp("5")), [hit]); // not true any more
  assert.deepEqual(shownReminders([hit, ends], { ...V, _conc: '{"on":true,"spell":"Spark"}' }), []);
  assert.deepEqual(shownReminders([hit], { ...V, _conc: "" }), []);
});

test("what is over doesn't come back", () => {
  const hit = { id: 1, spell: "Glow", damage: 4 };
  const ends = { id: 2, spell: "Glow", ends: "0 HP" };
  assert.deepEqual(stillTrue([hit], { ...V, _conc: '{"on":false,"spell":"Glow"}' }), []); // and Glow cast again starts clean
  assert.deepEqual(stillTrue([hit, ends], hp("5")), [hit]);
  assert.deepEqual(stillTrue([hit, ends, { ...ends, id: 3 }], hp("0")), [hit, { ...ends, id: 3 }]);
});
