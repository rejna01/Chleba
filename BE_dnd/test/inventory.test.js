const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  parseEquipment,
  buildInv,
  diffInventory,
} = require("../adapter/inventory");

const fixedId = () => "x1";

test("parseEquipment reads one item per line with trailing quantity", () => {
  assert.deepEqual(
    parseEquipment("Rope\nPotion of Healing x2\n\nTorch ×3\nRations (5)"),
    [
      { n: "Rope", q: 1 },
      { n: "Potion of Healing", q: 2 },
      { n: "Torch", q: 3 },
      { n: "Rations", q: 5 },
    ],
  );
});

test("parseEquipment of nothing is empty", () => {
  assert.deepEqual(parseEquipment(undefined), []);
  assert.deepEqual(parseEquipment(null), []);
});

test("buildInv puts hidden items first, then read-only equipment lines", () => {
  assert.deepEqual(buildInv([{ iid: "a1", n: "Gem", q: 1 }], "Rope\nTorch x3"), [
    { iid: "a1", n: "Gem", q: 1 },
    { n: "Rope", q: 1, iid: "eq0", ro: true },
    { n: "Torch", q: 3, iid: "eq1", ro: true },
  ]);
});

test("item without iid is added to hidden inventory", () => {
  const snap = buildInv([], "Rope");
  const added = { n: "Potion of Healing", q: 2, k: "p1", kd: "i", t: "" };
  const r = diffInventory([], snap, [...snap, added], fixedId);
  assert.deepEqual(r.hidden, [
    { iid: "x1", n: "Potion of Healing", q: 2, k: "p1", kd: "i", t: "" },
  ]);
  assert.deepEqual(r.events, [{ type: "add", n: "Potion of Healing", q: 2 }]);
});

test("hidden item missing from the new list is removed", () => {
  const hidden = [{ iid: "a1", n: "Gem", q: 1 }];
  const snap = buildInv(hidden, "Rope");
  const r = diffInventory(hidden, snap, snap.filter((i) => i.iid !== "a1"), fixedId);
  assert.deepEqual(r.hidden, []);
  assert.deepEqual(r.events, [{ type: "remove", n: "Gem" }]);
});

test("hidden item quantity change is applied", () => {
  const hidden = [{ iid: "a1", n: "Gem", q: 1 }];
  const snap = buildInv(hidden, "Rope");
  const next = snap.map((i) => (i.iid === "a1" ? { ...i, q: 3 } : i));
  const r = diffInventory(hidden, snap, next, fixedId);
  assert.deepEqual(r.hidden, [{ iid: "a1", n: "Gem", q: 3 }]);
  assert.deepEqual(r.events, [{ type: "qty", n: "Gem", from: 1, to: 3 }]);
});

test("edits to eq lines are ignored", () => {
  const hidden = [{ iid: "a1", n: "Gem", q: 1 }];
  const snap = buildInv(hidden, "Rope\nTorch x3");
  const removed = diffInventory(hidden, snap, snap.filter((i) => i.iid !== "eq0"), fixedId);
  assert.deepEqual(removed, { hidden, events: [] });
  const changed = diffInventory(
    hidden,
    snap,
    snap.map((i) => (i.iid === "eq1" ? { ...i, q: 9 } : i)),
    fixedId,
  );
  assert.deepEqual(changed, { hidden, events: [] });
});

test("hidden item added after the DM's read is kept", () => {
  const hidden = [
    { iid: "a1", n: "Gem", q: 1 },
    { iid: "b2", n: "Key", q: 1 },
  ];
  const snap = buildInv([hidden[0]], "");
  const r = diffInventory(hidden, snap, snap, fixedId);
  assert.deepEqual(r, { hidden, events: [] });
});
