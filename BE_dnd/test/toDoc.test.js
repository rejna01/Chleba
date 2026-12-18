const { test } = require("node:test");
const assert = require("node:assert/strict");
const { toDoc, parseClassAndLevel, DM_KEYS } = require("../adapter/toDoc");
const { parnFields } = require("./fixtures");

test("parseClassAndLevel handles common forms", () => {
  assert.deepEqual(parseClassAndLevel("Druid 9"), { cls: "Druid", sub: "", lvl: 9 });
  assert.deepEqual(parseClassAndLevel("Druid (Stars) 9"), { cls: "Druid", sub: "Stars", lvl: 9 });
  assert.deepEqual(parseClassAndLevel("Fighter 5 / Wizard 2"), {
    cls: "Fighter / Wizard",
    sub: "",
    lvl: 7,
  });
  assert.deepEqual(parseClassAndLevel(""), { cls: "?", sub: "", lvl: 1 });
});

test("parseClassAndLevel reads a level in brackets, and the level field when the text has none", () => {
  assert.deepEqual(parseClassAndLevel("Monk (7)"), { cls: "Monk", sub: "", lvl: 7 });
  assert.deepEqual(parseClassAndLevel("Ranger & 9"), { cls: "Ranger", sub: "", lvl: 9 });
  assert.equal(parseClassAndLevel("Ranger", "10").lvl, 10);
  assert.equal(parseClassAndLevel("Ranger 9", "4").lvl, 9);
  assert.equal(parseClassAndLevel("Ranger", "ten").lvl, 1);
});

test("toDoc builds the DM Screen state S", () => {
  const S = JSON.parse(toDoc(parnFields()).s);
  assert.equal(S.nm, "Parn");
  assert.equal(S.cls, "Druid");
  assert.equal(S.sub, "Stars");
  assert.equal(S.lvl, "9");
  assert.equal(S.spc, "Human");
  assert.equal(S.str, "9");
  assert.equal(S.sv0, true);
  assert.equal(S.sv1, false);
  assert.equal(S.sv4, true);
  assert.equal(S.pb, 4);
  assert.equal(S.hpm, 84);
  assert.equal(S.hp, "72");
  assert.equal(S.thp, "");
  assert.equal(S.insp, true);
  assert.deepEqual(S.ds, ["p", "f", "f"]);
  assert.deepEqual(S.inv, [
    { n: "Rope", q: 1, iid: "eq0", ro: true },
    { n: "Potion", q: 2, iid: "eq1", ro: true },
  ]);
  assert.deepEqual(S.sp, [
    { n: "Guidance", l: 0, c: false, t: "" },
    { n: "Bless", l: 1, c: false, t: "" },
  ]);
  assert.deepEqual(S.cd, [{ n: "Poisoned" }]);
  assert.equal(S.conc, true);
  assert.equal(S.concs, "Bless");
  assert.equal(S.exh, "1");
  assert.deepEqual(S.dmm, []);
});

test("toDoc builds the summary with a DM snapshot", () => {
  const { s, sum } = toDoc(parnFields());
  const S = JSON.parse(s);
  assert.equal(sum.lvl, 9);
  assert.equal(sum.ac, "15");
  assert.equal(sum.init, "+1");
  assert.equal(sum.spd, "30 ft");
  assert.equal(sum.hpm, 84);
  assert.equal(sum.ab.str, 9);
  assert.equal(sum.ab.wis, 20);
  assert.equal(sum.ab.dex, 10);
  assert.deepEqual(sum.sv, [true, false, false, false, true, false]);
  assert.deepEqual(sum.atk, [{ n: "Dagger", hit: "+4", dmg: "1d4 piercing" }]);
  assert.equal(sum.dc, "16");
  assert.equal(sum.sat, "+8");
  assert.deepEqual(sum._dm, Object.fromEntries(DM_KEYS.map((k) => [k, S[k]])));
});

test("toDoc survives broken hidden fields", () => {
  const S = JSON.parse(
    toDoc({ characterName: "X", _conditions: "{oops", _conc: "", _exh: "", _inventory: "nope" }).s,
  );
  assert.deepEqual(S.cd, []);
  assert.equal(S.conc, false);
  assert.equal(S.concs, "");
  assert.equal(S.exh, "0");
  assert.deepEqual(S.inv, []);
  assert.equal(S.cls, "?");
});

test("the DM sees the sheet's own subclass field when the class text has none", () => {
  const sub = (f) => toDoc(f).sum.sub;
  assert.equal(sub({ classAndLevel: "Ranger 7", subclass: " Hollow Warden " }), "Hollow Warden");
  assert.equal(sub({ classAndLevel: "Ranger 7 (Hunter)", subclass: "Hollow Warden" }), "Hunter");
  assert.equal(sub({ classAndLevel: "Ranger 7" }), "");
});

test("a subclass picked for another class isn't shown to the DM", () => {
  const sub = (classAndLevel, subclass) =>
    toDoc({ classAndLevel, subclass, _classes: '[{"name":"Ranger","sub":"Drakewarden"}]' }).sum.sub;
  assert.equal(sub("Ranger & 11", "Drakewarden"), "Drakewarden");
  assert.equal(sub("Druid 10", "Drakewarden"), "");
  assert.equal(sub("Druid 10", "Typed"), "Typed");
  assert.equal(toDoc({ classAndLevel: "Druid 1", subclass: "Moon", _classes: "[null, 5]" }).sum.sub, "Moon");
});

test("the DM sees the maximum HP with the player's modifier", () => {
  const hpm = (max, mod) => {
    const doc = toDoc({ currentHitPointsMaximum: max, _hpMaxMod: mod });
    assert.equal(doc.sum.hpm, JSON.parse(doc.s).hpm);
    return doc.sum.hpm;
  };
  assert.deepEqual([hpm("74", "5"), hpm("38(40)", "5"), hpm("74", "-10"), hpm("74", "x"), hpm("", "5"), hpm("5", "-9")], [79, 43, 64, 74, 0, 0]);
});

const wolf = { kind: "beast", name: "Wolf", source: "XPHB", ac: "13", speed: "40 ft." };
const inForm = (form) => JSON.stringify({ known: [], form });

test("the DM sees the AC, the speed and the name of a form", () => {
  const fields = { characterName: "X", armorClass: "11", Speed: "30", _conditions: '[{"n":"Prone"}]', _wildShape: inForm(wolf) };
  const { s, sum } = toDoc(fields);
  const S = JSON.parse(s);
  assert.deepEqual([sum.ac, sum.spd, S.spd], ["13", "40 ft.", "40 ft."]);
  assert.deepEqual(S.cd, [{ n: "Prone" }, { n: "Wild Shape: Wolf", w: "form" }]);
  assert.deepEqual(sum._dm.cd, S.cd);
  const star = toDoc({ ...fields, _wildShape: inForm({ kind: "star", name: "Archer" }) });
  assert.deepEqual([star.sum.ac, star.sum.spd], ["11", "30"]);
  assert.deepEqual(JSON.parse(star.s).cd.at(-1), { n: "Starry Form: Archer", w: "form" });
});

test("without a readable form the document is as before", () => {
  const fields = { characterName: "X", armorClass: "11", Speed: "30", _conditions: "[]" };
  const before = toDoc(fields);
  for (const raw of ["", "{oops", "null", "[]", "5", inForm(null), inForm({ kind: "beast" }), inForm({ kind: "beast", name: 5 }), inForm({ kind: "tree", name: "Oak" })])
    assert.deepEqual(toDoc({ ...fields, _wildShape: raw }), before, raw);
});

test("the DM sees the emanations that were switched on", () => {
  const fields = { characterName: "X", _conditions: '[{"n":"Prone"}]', _wildShape: inForm(wolf) };
  const on = [{ id: "a", name: "Holy Light", range: "30 ft" }, { id: "b", name: " Blessing ", range: "" }];
  const { s, sum } = toDoc({ ...fields, _auras: JSON.stringify({ on, own: [] }) });
  const { cd } = JSON.parse(s);
  assert.deepEqual(cd, [
    { n: "Prone" },
    { n: "Wild Shape: Wolf", w: "form" },
    { n: "Holy Light 30 ft", w: "aura" },
    { n: "Blessing", w: "aura" },
  ]);
  assert.deepEqual(sum._dm.cd, cd);
});

test("without readable emanations the document is as before", () => {
  const fields = { characterName: "X", _conditions: '[{"n":"Prone"}]' };
  const before = toDoc(fields);
  for (const raw of ["", "x", "null", "[]", "5", '{"on":5}', '{"on":[null,{"id":1},{"id":"a","name":"  "},{"id":"b","name":5}]}'])
    assert.deepEqual(toDoc({ ...fields, _auras: raw }), before, raw);
});
