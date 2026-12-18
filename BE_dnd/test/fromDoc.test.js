const { test } = require("node:test");
const assert = require("node:assert/strict");
const { toDoc } = require("../adapter/toDoc");
const { fromDoc, mergeConditions } = require("../adapter/fromDoc");
const { parnFields } = require("./fixtures");

const fixedId = () => "x1";
function setup(overrides = {}) {
  const F = { ...parnFields(), ...overrides };
  const doc = toDoc(F);
  return { F, doc, S0: JSON.parse(doc.s) };
}
const pick = (n) => ({ kind: n.kind, text: n.text, sticky: n.sticky });

test("hp change becomes a field write and a non-sticky notice", () => {
  const { F, doc, S0 } = setup();
  const r = fromDoc({ ...S0, hp: "60" }, doc.sum, F, fixedId);
  assert.deepEqual(r.changes, { currentHitPoints: "60" });
  assert.deepEqual(r.notices, [
    {
      kind: "hp",
      field: "currentHitPoints",
      label: "HP",
      from: "72",
      to: "60",
      text: "DM: HP 72 → 60",
      sticky: false,
      ref: null,
    },
  ]);
});

test("stale resend leaves player's newer value", () => {
  const { doc, S0 } = setup();
  const F2 = { ...parnFields(), currentHitPoints: "80" };
  const r = fromDoc(
    { ...S0, cd: [{ n: "Poisoned" }, { n: "Prone" }] },
    doc.sum,
    F2,
    fixedId,
  );
  assert.deepEqual(Object.keys(r.changes), ["_conditions"]);
  assert.deepEqual(r.notices.map(pick), [
    { kind: "cond", text: "DM: you are Prone", sticky: true },
  ]);
});

// What the DM Screen resends for hp/thp after its own toChar() normalisation
// (dm.html: hp = X.hp === '' ? hpm : (+X.hp || 0); thp = +X.thp || 0; pushChar sends String(...)).
const dmScreenHp = (S) => String(S.hp === "" ? S.hpm : +S.hp || 0);
const dmScreenThp = (S) => (+S.thp ? String(+S.thp) : "");

for (const [hp, thp] of [
  ["", "0"],
  ["72/84", ""],
  ["72 ", ""],
]) {
  test(`DM Screen's normalised resend of hp ${JSON.stringify(hp)} / thp ${JSON.stringify(thp)} is not a change`, () => {
    const { F, doc, S0 } = setup({ currentHitPoints: hp, temporaryHitPoints: thp });
    const r = fromDoc(
      { ...S0, hp: dmScreenHp(S0), thp: dmScreenThp(S0), cd: [...S0.cd, { n: "Prone" }] },
      doc.sum,
      F,
      fixedId,
    );
    assert.deepEqual(Object.keys(r.changes), ["_conditions"]);
    assert.deepEqual(r.notices.map((n) => n.kind), ["cond"]);
  });
}

test("a real DM hp change from a blank HP field is still written", () => {
  const { F, doc, S0 } = setup({ currentHitPoints: "" });
  const r = fromDoc({ ...S0, hp: "50" }, doc.sum, F, fixedId);
  assert.deepEqual(r.changes, { currentHitPoints: "50" });
});

test("non-DM keys are ignored", () => {
  const { F, doc, S0 } = setup();
  assert.deepEqual(fromDoc({ ...S0, nm: "X", str: "18" }, doc.sum, F, fixedId), {
    changes: {},
    notices: [],
    removed: [],
  });
});

test("condition removed and exhaustion change", () => {
  const { F, doc, S0 } = setup();
  const r = fromDoc({ ...S0, cd: [], exh: "2" }, doc.sum, F, fixedId);
  assert.equal(r.changes._conditions, "[]");
  assert.equal(r.changes._exh, "2");
  assert.deepEqual(r.notices.map(pick), [
    { kind: "cond", text: "DM: Poisoned removed", sticky: true },
    { kind: "cond", text: "DM: exhaustion 1 → 2", sticky: true },
  ]);
});

test("concentration ended", () => {
  const { F, doc, S0 } = setup();
  const r = fromDoc({ ...S0, conc: false }, doc.sum, F, fixedId);
  assert.equal(r.changes._conc, '{"on":false,"spell":"Bless"}');
  assert.deepEqual(r.notices.map(pick), [
    { kind: "conc", text: "DM: concentration on Bless ended", sticky: true },
  ]);
});

test("concentration started", () => {
  const { F, doc, S0 } = setup({ _conc: '{"on":false,"spell":""}' });
  const r = fromDoc({ ...S0, conc: true, concs: "Moonbeam" }, doc.sum, F, fixedId);
  assert.equal(r.changes._conc, '{"on":true,"spell":"Moonbeam"}');
  assert.deepEqual(r.notices.map(pick), [
    { kind: "conc", text: "DM: concentrating on Moonbeam", sticky: true },
  ]);
});

test("DM message becomes a sticky notice with its id", () => {
  const { F, doc, S0 } = setup();
  const m = { i: "m1", f: "dm", t: "Roll perception", at: 1 };
  const r = fromDoc({ ...S0, dmm: [m] }, doc.sum, F, fixedId);
  assert.equal(r.changes._dmMessages, JSON.stringify([m]));
  assert.equal(r.notices.length, 1);
  assert.equal(r.notices[0].kind, "msg");
  assert.equal(r.notices[0].ref, "m1");
  assert.equal(r.notices[0].text, "💬 DM: Roll perception");
  assert.equal(r.notices[0].sticky, true);
});

test("DM message list is capped at 200", () => {
  const { F, doc, S0 } = setup();
  const many = Array.from({ length: 205 }, (_, i) => ({ i: "m" + i, f: "dm", t: "x", at: i }));
  const r = fromDoc({ ...S0, dmm: many }, doc.sum, F, fixedId);
  assert.equal(JSON.parse(r.changes._dmMessages).length, 200);
});

test("inventory add goes to hidden inventory, never equipment", () => {
  const { F, doc, S0 } = setup();
  const r = fromDoc(
    { ...S0, inv: [...S0.inv, { n: "Potion of Healing", q: 2 }] },
    doc.sum,
    F,
    fixedId,
  );
  assert.deepEqual(r.changes, {
    _inventory: '[{"iid":"x1","n":"Potion of Healing","q":2}]',
  });
  assert.deepEqual(r.notices.map(pick), [
    { kind: "item", text: "DM added: Potion of Healing ×2", sticky: true },
  ]);
});

test("inventory remove and quantity notices", () => {
  const hidden = [
    { iid: "a1", n: "Gem", q: 1 },
    { iid: "a2", n: "Torch", q: 3 },
  ];
  const { F, doc, S0 } = setup({ _inventory: JSON.stringify(hidden) });
  const inv = S0.inv
    .filter((i) => i.iid !== "a1")
    .map((i) => (i.iid === "a2" ? { ...i, q: 2 } : i));
  const r = fromDoc({ ...S0, inv }, doc.sum, F, fixedId);
  assert.deepEqual(JSON.parse(r.changes._inventory), [{ iid: "a2", n: "Torch", q: 2 }]);
  assert.deepEqual(r.notices.map((n) => n.text), ["DM removed: Gem", "DM: Torch ×3 → ×2"]);
});

test("edits to equipment lines are ignored", () => {
  const { F, doc, S0 } = setup();
  const removed = S0.inv.filter((i) => i.iid !== "eq0");
  assert.deepEqual(fromDoc({ ...S0, inv: removed }, doc.sum, F, fixedId), {
    changes: {},
    notices: [],
    removed: [],
  });
  const changed = S0.inv.map((i) => (i.iid === "eq1" ? { ...i, q: 9 } : i));
  assert.deepEqual(fromDoc({ ...S0, inv: changed }, doc.sum, F, fixedId), {
    changes: {},
    notices: [],
    removed: [],
  });
});

test("inspiration given", () => {
  const { F, doc, S0 } = setup({ inspiration: "" });
  const r = fromDoc({ ...S0, insp: true }, doc.sum, F, fixedId);
  assert.deepEqual(r.changes, { inspiration: "1" });
  assert.deepEqual(r.notices.map(pick), [
    { kind: "insp", text: "DM: you got Inspiration", sticky: false },
  ]);
});

test("inspiration used", () => {
  const { F, doc, S0 } = setup();
  const r = fromDoc({ ...S0, insp: false }, doc.sum, F, fixedId);
  assert.deepEqual(r.changes, { inspiration: "" });
  assert.equal(r.notices[0].text, "DM: Inspiration used");
});

test("temp HP shows empty as 0", () => {
  const { F, doc, S0 } = setup();
  const r = fromDoc({ ...S0, thp: "5" }, doc.sum, F, fixedId);
  assert.deepEqual(r.changes, { temporaryHitPoints: "5" });
  assert.equal(r.notices[0].text, "DM: temp HP 0 → 5");
  assert.equal(r.notices[0].label, "temp HP");
  assert.equal(r.notices[0].field, "temporaryHitPoints");
});

test("death saves map counts to checkboxes", () => {
  const { F, doc, S0 } = setup();
  const r = fromDoc({ ...S0, ds: ["p", "p", "f"] }, doc.sum, F, fixedId);
  assert.deepEqual(r.changes, {
    deathSavesCheckboxSuccess1: "1.0",
    deathSavesCheckboxSuccess2: "1.0",
    deathSavesCheckboxSuccess3: "0.0",
    deathSavesCheckboxFailure1: "1.0",
    deathSavesCheckboxFailure2: "0.0",
    deathSavesCheckboxFailure3: "0.0",
  });
  assert.deepEqual(r.notices.map(pick), [
    { kind: "ds", text: "DM: death saves 2 ✓ 1 ✗", sticky: false },
  ]);
});

test("without a snapshot, compares with current values", () => {
  const { F, S0 } = setup();
  const r = fromDoc({ ...S0, hp: "50" }, {}, F, fixedId);
  assert.deepEqual(r.changes, { currentHitPoints: "50" });
});

test("the DM's changes of conditions are merged with the player's", () => {
  const P = { n: "Poisoned" };
  const B = { n: "Blinded", t: "do konce kola" };
  const X = (l) => ({ n: "Exhaustion", l });
  assert.deepEqual(mergeConditions([P, B], [P], [P, X(1)]), [P, B, X(1)]); // the player's B stays
  assert.deepEqual(mergeConditions([P, B], [P], []), [B]);
  assert.deepEqual(mergeConditions([], [P], [P]), []); // the player removed it, the DM didn't touch it
  assert.deepEqual(mergeConditions([X(2)], [X(1)], [X(3)]), [X(3)]);
  assert.deepEqual(mergeConditions([P], [], [P]), [P]); // both added it
});

test("what the DM Screen leaves out of a condition isn't a change", () => {
  const stored = [{ n: "Poisoned", extra: 1, t: "" }, { n: "Exhaustion" }, null];
  assert.deepEqual(mergeConditions(stored, stored, [{ n: "Poisoned" }, { n: "Exhaustion", l: 1 }]), stored);
  assert.deepEqual(mergeConditions(stored, stored, [{ n: "Poisoned", t: "x" }, { n: "Exhaustion", l: 1 }])[0], { n: "Poisoned", extra: 1, t: "x" });
});

test("a DM write of HP keeps conditions the player changed since; notices name only the DM's", () => {
  const { doc, S0 } = setup({ _conditions: '[{"n":"Poisoned"}]' });
  const F2 = { ...parnFields(), _conditions: '[{"n":"Prone"}]' };
  assert.deepEqual(Object.keys(fromDoc({ ...S0, hp: "60" }, doc.sum, F2, fixedId).changes), ["currentHitPoints"]);
  const r = fromDoc({ ...S0, cd: [{ n: "Poisoned" }, { n: "Stunned" }] }, doc.sum, F2, fixedId);
  assert.deepEqual(JSON.parse(r.changes._conditions), [{ n: "Prone" }, { n: "Stunned" }]);
  assert.deepEqual(r.notices.map((n) => n.text), ["DM: you are Stunned"]);
});

test("a blank HP stays blank when the player changed the maximum meanwhile", () => {
  const { F, doc, S0 } = setup({ currentHitPoints: "" });
  const sent = { ...S0, hp: dmScreenHp(S0), cd: [...S0.cd, { n: "Prone" }] };
  assert.deepEqual(Object.keys(fromDoc(sent, doc.sum, { ...F, _hpMaxMod: "5" }, fixedId).changes), ["_conditions"]);
});

test("a form never gets among the player's conditions", () => {
  const form = JSON.stringify({ known: [], form: { kind: "beast", name: "Wolf", ac: "13" } });
  const { F, doc, S0 } = setup({ _conditions: '[{"n":"Dazed","w":"own"}]', _wildShape: form });
  const chip = S0.cd.at(-1);
  assert.equal(chip.w, "form");
  const prone = fromDoc({ ...S0, cd: [...S0.cd, { n: "Prone" }] }, doc.sum, F, fixedId);
  assert.deepEqual(prone.changes, { _conditions: '[{"n":"Dazed","w":"own"},{"n":"Prone"}]' });
  assert.deepEqual(prone.notices.map(pick), [{ kind: "cond", text: "DM: you are Prone", sticky: true }]);
  const nothing = { changes: {}, notices: [], removed: [] };
  assert.deepEqual(fromDoc({ ...S0, cd: S0.cd.slice(0, -1) }, doc.sum, F, fixedId), nothing);
  // the player left the form meanwhile, or took another one
  const left = { ...F, _wildShape: "" };
  assert.deepEqual(fromDoc(S0, doc.sum, left, fixedId), nothing);
  assert.deepEqual(fromDoc({ ...S0, cd: [...S0.cd, { n: "Prone" }] }, doc.sum, left, fixedId).changes, prone.changes);
});

test("a DM message keeps what the player wrote meanwhile", () => {
  const { doc, S0 } = setup();
  const mine = { i: "p1", f: "pl", t: "Ahoj", at: 3 };
  const F2 = { ...parnFields(), _dmMessages: JSON.stringify([mine]) };
  const m = { i: "m1", f: "dm", t: "Roll perception", at: 4 };
  const r = fromDoc({ ...S0, dmm: [m] }, doc.sum, F2, fixedId);
  assert.equal(r.changes._dmMessages, JSON.stringify([mine, m]));
  assert.deepEqual(r.notices.map(pick), [{ kind: "msg", text: "💬 DM: Roll perception", sticky: true }]);
  assert.deepEqual(r.removed, []);
});

test("a session divider is no notice", () => {
  const { F, doc, S0 } = setup();
  const r = fromDoc({ ...S0, dmm: [{ i: "s1", f: "ses", t: "Session 4", at: 1 }] }, doc.sum, F, fixedId);
  assert.equal(JSON.parse(r.changes._dmMessages).length, 1);
  assert.deepEqual(r.notices, []);
});

test("a message the DM deleted is reported", () => {
  const m = { i: "m1", f: "dm", t: "Oops", at: 1 };
  const { F, doc, S0 } = setup({ _dmMessages: JSON.stringify([m]) });
  const r = fromDoc({ ...S0, dmm: [] }, doc.sum, F, fixedId);
  assert.equal(r.changes._dmMessages, "[]");
  assert.deepEqual(r.removed, ["m1"]);
});

test("an emanation never gets among the player's conditions", () => {
  const { F, doc, S0 } = setup({ _conditions: "[]", _auras: JSON.stringify({ on: [{ id: "a", name: "Holy Light", range: "30 ft" }] }) });
  assert.deepEqual(S0.cd, [{ n: "Holy Light 30 ft", w: "aura" }]);
  const prone = fromDoc({ ...S0, cd: [...S0.cd, { n: "Prone" }] }, doc.sum, F, fixedId);
  assert.deepEqual(prone.changes, { _conditions: '[{"n":"Prone"}]' });
  assert.deepEqual(prone.notices.map(pick), [{ kind: "cond", text: "DM: you are Prone", sticky: true }]);
  const nothing = { changes: {}, notices: [], removed: [] };
  assert.deepEqual(fromDoc({ ...S0, cd: [] }, doc.sum, F, fixedId), nothing);
  // switched off meanwhile, and the DM Screen still has the older list
  const off = { ...F, _auras: "" };
  assert.deepEqual(fromDoc(S0, doc.sum, off, fixedId), nothing);
  assert.deepEqual(fromDoc({ ...S0, cd: [...S0.cd, { n: "Prone" }] }, doc.sum, off, fixedId).changes, prone.changes);
  assert.deepEqual(fromDoc(S0, undefined, off, fixedId), nothing); // also without the list it got
});
