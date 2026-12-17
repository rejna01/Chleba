import { test } from "node:test";
import assert from "node:assert/strict";
import { changeMany } from "./changeMany.js";
import { damage } from "./hp.js";
import { addCondition } from "./conditions.js";

// as PUT /fields/many stores it; `before(n)` runs before the n-th request, `lose(n)` drops its answer
function server(stored, { before = () => {}, lose = () => false } = {}) {
  let n = 0;
  const fetchFn = async (url, { body }) => {
    n += 1;
    await before(n, stored);
    const { changes, first } = JSON.parse(body);
    const differs = changes.filter((c) => (stored[c.nameOfField] ?? "") !== c.expected);
    const conflict = differs.some((c) => first || stored[c.nameOfField] !== c.value);
    if (!conflict) changes.forEach((c) => (stored[c.nameOfField] = c.value));
    if (lose(n)) throw new Error("lost");
    if (!conflict) return { ok: true, status: 200 };
    const current = Object.fromEntries(differs.map((c) => [c.nameOfField, stored[c.nameOfField] ?? ""]));
    return { ok: false, status: 409, json: async () => ({ current }) };
  };
  return { stored, fetchFn, sent: () => n };
}
const HP = { currentHitPoints: "39", currentHitPointsMaximum: "48" };
const hit = (s, values = HP) => changeMany({ char: "t1", values, change: damage(5), fetchFn: s.fetchFn });

test("damage counts from what the DM stored meanwhile", async () => {
  const s = server({ ...HP, currentHitPoints: "29" });
  const r = await hit(s);
  assert.deepEqual([r.ok, r.stored, r.from.currentHitPoints], [true, { currentHitPoints: "24" }, "29"]);
  assert.equal(s.stored.currentHitPoints, "24");
});

test("a lost answer counts once", async (t) => {
  t.mock.method(console, "error", () => {});
  const s = server({ ...HP }, { lose: (n) => n === 1 });
  assert.equal((await hit(s)).ok, true);
  assert.equal(s.stored.currentHitPoints, "34");
});

test("after a lost answer and another change it isn't known, so nothing is counted again", async (t) => {
  t.mock.method(console, "error", () => {});
  const s = server({ ...HP }, { lose: (n) => n === 1, before: (n, stored) => n === 2 && (stored.currentHitPoints = "20") });
  const r = await hit(s);
  assert.deepEqual([r.ok, r.unsure, s.stored.currentHitPoints], [false, true, "20"]);
});

test("no answer at all, and a refused request", async (t) => {
  t.mock.method(console, "error", () => {});
  const down = server({ ...HP }, { lose: () => true });
  assert.deepEqual(await hit(down), { ok: false, unsure: true });
  assert.equal(down.sent(), 2);
  assert.deepEqual(await hit({ fetchFn: async () => ({ ok: false, status: 400 }) }), { ok: false, unsure: false });
  assert.deepEqual(await hit({ fetchFn: async () => ({ ok: false, status: 502 }) }), { ok: false, unsure: true });
});

test("five conflicts: nothing stored", async () => {
  const s = server({ ...HP }, { before: (n, stored) => (stored.currentHitPoints = String(100 - n)) });
  const r = await hit(s);
  assert.deepEqual([r.ok, r.unsure, s.sent(), s.stored.currentHitPoints], [false, false, 5, "95"]);
});

test("nothing to change sends nothing; nothing left after a conflict is fine", async () => {
  const s = server({ ...HP });
  assert.deepEqual(await hit(s, { currentHitPoints: "68/36" }), { ok: true, stored: {}, from: { currentHitPoints: "68/36" } });
  assert.equal(s.sent(), 0);
  const list = '[{"n":"Prone"},{"n":"Blinded"}]';
  const r = await changeMany({ char: "t1", values: {}, change: addCondition("Prone"), fetchFn: server({ _conditions: list }).fetchFn });
  assert.deepEqual([r.ok, r.stored], [true, { _conditions: list }]);
});

test("another change that ended at the same number counts too", async () => {
  const s = server({ ...HP, currentHitPoints: "34" }); // the DM also took 5
  const r = await hit(s);
  assert.deepEqual([r.ok, s.stored.currentHitPoints], [true, "29"]);
});
