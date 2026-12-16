import { test } from "node:test";
import assert from "node:assert/strict";
import { damage, giveTemp, heal, hpChange, readHp, saveDc, setMaxMod } from "./hp.js";

const hp = (currentHitPoints, currentHitPointsMaximum = "48", temporaryHitPoints = "", _hpMaxMod) => ({
  currentHitPoints, currentHitPointsMaximum, temporaryHitPoints, ...(_hpMaxMod && { _hpMaxMod }),
});

test("damage takes temporary HP first and stops at 0", () => {
  const v = hp("39", "48", "10");
  assert.deepEqual(damage(4)(v), { temporaryHitPoints: "6" });
  assert.deepEqual(damage(14)(v), { temporaryHitPoints: "", currentHitPoints: "35" });
  assert.deepEqual(damage(60)(v), { temporaryHitPoints: "", currentHitPoints: "0" });
  assert.deepEqual(damage(5)(hp("0")), {});
});

test("healing stops at the maximum with the modifier", () => {
  assert.deepEqual(heal(5)(hp("39")), { currentHitPoints: "44" });
  assert.deepEqual(heal(20)(hp("39")), { currentHitPoints: "48" });
  assert.deepEqual(heal(5)(hp("50")), {}); // already above it
  assert.deepEqual(heal(20)(hp("48", "48", "", "5")), { currentHitPoints: "53" });
  assert.deepEqual(heal(20)(hp("35", "38(40)")), { currentHitPoints: "55" }); // no maximum to stop at
});

test("healing from 0 clears the ticked death saves", () => {
  const v = { ...hp("0"), deathSavesCheckboxFailure1: "1.0", deathSavesCheckboxSuccess2: "1.0", deathSavesCheckboxFailure3: "0.0" };
  assert.deepEqual(heal(1)(v), { currentHitPoints: "1", deathSavesCheckboxSuccess2: "0.0", deathSavesCheckboxFailure1: "0.0" });
  assert.deepEqual(heal(1)({ ...v, currentHitPoints: "3" }), { currentHitPoints: "4" });
});

test("empty HP are full HP, as on the DM Screen", () => {
  assert.deepEqual(damage(5)(hp("", "30")), { currentHitPoints: "25" });
  assert.deepEqual(heal(5)(hp("", "30")), {});
  assert.deepEqual(readHp(hp("", "")).problems, ["currentHitPoints"]);
  assert.deepEqual(damage(5)(hp("", "")), {});
});

test("values written in an own way are never replaced", () => {
  assert.deepEqual(readHp(hp("68/36")).problems, ["currentHitPoints"]);
  assert.deepEqual([damage(5)(hp("68/36")), heal(5)(hp("68/36"))], [{}, {}]);
  for (const temp of ["-9", "+5,-31", "5 (Aid)"]) {
    assert.deepEqual(readHp(hp("39", "48", temp)).problems, ["temporaryHitPoints"]);
    assert.deepEqual([damage(5)(hp("39", "48", temp)), giveTemp(5)(hp("39", "48", temp))], [{}, {}]);
    assert.deepEqual(heal(5)(hp("39", "48", temp)), { currentHitPoints: "44" });
  }
  for (const none of ["---", "0/0", "0", "", " "]) {
    assert.deepEqual([readHp(hp("39", "48", none)).temp, readHp(hp("39", "48", none)).problems], [0, []]);
    assert.deepEqual(damage(5)(hp("39", "48", none)), { currentHitPoints: "34" });
  }
  assert.equal(readHp(hp("30", "32\n")).max, 32);
  assert.deepEqual([readHp(hp("30", "38(40)")).max, readHp(hp("30", "38(40)")).problems], [null, ["currentHitPointsMaximum"]]);
  assert.deepEqual(readHp({}).problems, ["currentHitPoints"]);
});

test("temporary HP replace only lower ones", () => {
  assert.deepEqual(giveTemp(5)(hp("39", "48", "10")), {});
  assert.deepEqual(giveTemp(12)(hp("39", "48", "10")), { temporaryHitPoints: "12" });
});

test("the modifier of the maximum, with or without current HP", () => {
  const raised = setMaxMod(5, { alsoCurrent: true })(hp("48"));
  assert.deepEqual(raised, { _hpMaxMod: "5", currentHitPoints: "53" });
  assert.deepEqual(setMaxMod(0, { alsoCurrent: true })({ ...hp("48"), ...raised }), { _hpMaxMod: "", currentHitPoints: "48" });
  assert.deepEqual(setMaxMod(5, { alsoCurrent: false })(hp("48")), { _hpMaxMod: "5" });
  assert.deepEqual(setMaxMod(-10, { alsoCurrent: true })(hp("30")), { _hpMaxMod: "-10" }); // 30 of 38 stays
  assert.deepEqual(setMaxMod(5, { alsoCurrent: true })(hp("68/36")), { _hpMaxMod: "5" });
  assert.deepEqual(setMaxMod(5, { alsoCurrent: true })(hp("")), { _hpMaxMod: "5" }); // empty stays full
  assert.deepEqual(setMaxMod(5, { alsoCurrent: true })(hp("48", "48", "", "5")), {});
  assert.equal(readHp(hp("48", "48", "", "-60")).top, 0);
});

test("only whole positive amounts", () => {
  for (const n of [0, -3, 1.5, NaN, null, undefined]) for (const f of [damage, heal, giveTemp]) assert.deepEqual(f(n)(hp("39")), {});
  for (const n of [1.5, NaN, null]) assert.deepEqual(setMaxMod(n, {})(hp("39")), {});
});

test("DC of the concentration save", () => {
  assert.deepEqual([saveDc(9), saveDc(23), saveDc(80), saveDc(80, true)], [10, 11, 30, 40]);
});

test("what a change did, in words", () => {
  const v = hp("39", "48", "10");
  const said = (change) => hpChange(v, { ...v, ...change(v) });
  assert.equal(said(damage(14)), "Temp HP 10 → 0 · HP 39 → 35");
  assert.equal(said(heal(3)), "HP 39 → 42");
  assert.equal(said(setMaxMod(5, { alsoCurrent: true })), "Max HP 48 → 53 · HP 39 → 44");
  assert.equal(said(giveTemp(5)), "");
});
