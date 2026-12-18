import assert from "node:assert/strict";
import { test } from "node:test";
import { COINS, WORTH, coinsText, goldText, pay, readBox, worth, writeBox } from "./money.js";

test("a box", () => {
  const read = (...texts) => texts.map((t) => readBox(t, "gp"));
  assert.deepEqual(read(undefined, "", "\n", "-", "–", "0"), [0, 0, 0, 0, 0, 0]);
  assert.deepEqual(read("222", " 15 ", "10 GP", "10gp", "1 000", "1\u00a0000"), [222, 15, 10, 10, 1000, 1000]);
  assert.deepEqual(read("asi 20", "5+3", "-5", "10 SP", "1.5", "1 5", "1000000"), [null, null, null, null, null, null, null]);
});

test("a new number keeps the rest of the text", () => {
  assert.deepEqual([["10 GP", 22], ["-", 3], ["", 3], ["\n", 3], ["1 000", 7], [undefined, 3]].map((a) => writeBox(...a)), ["22 GP", "3", "3", "3", "7", "3"]);
});

test("paying", () => {
  const p = (have, price) => pay(have, price).coins;
  assert.deepEqual(p({ gp: 222, sp: 17 }, { gp: 12, sp: 5 }), { gp: -12, sp: -5 });
  assert.deepEqual(p({ gp: 1 }, { sp: 3 }), { gp: -1, sp: 7 });
  assert.deepEqual(p({ gp: 1, cp: 30 }, { sp: 3 }), { cp: -30 });
  assert.deepEqual(p({ pp: 1 }, { cp: 1 }), { pp: -1, gp: 9, sp: 9, cp: 9 });
  assert.deepEqual(p({ pp: 3 }, { gp: 25 }), { pp: -3, gp: 5 });
  assert.deepEqual(p({ ep: 3 }, { gp: 1, sp: 2 }), { ep: -3, sp: 3 });
  assert.deepEqual(pay({ gp: 2, sp: 1 }, { gp: 3 }), { missing: 90 });
  assert.deepEqual(pay({ gp: 2, sp: null }, { gp: 2 }), { coins: { gp: -2 } });
});

test("paying never makes or loses money", () => {
  for (let i = 0; i < 4 ** COINS.length; i++) {
    const have = Object.fromEntries(COINS.map((c, k) => [c, Math.floor(i / 4 ** k) % 4]));
    for (let cp = 1; cp < 400; cp += 7) {
      const price = { gp: Math.floor(cp / 100), sp: Math.floor((cp % 100) / 10), cp: cp % 10 };
      const { coins, missing } = pay(have, price);
      if (missing) assert.equal(worth(have) + missing, cp);
      else {
        assert.equal(worth(coins), -cp);
        assert.ok(COINS.every((c) => have[c] + (coins[c] ?? 0) >= 0));
      }
    }
  }
});

test("texts", () => {
  assert.deepEqual([coinsText({ sp: 5, gp: 12, cp: 0 }), coinsText({}), goldText(24120), goldText(5), goldText(30000)], ["12 gp, 5 sp", "0 gp", "241.2 gp", "0.05 gp", "300 gp"]);
  assert.equal(worth({ pp: 1, gp: 2, ep: null }), WORTH.pp + 2 * WORTH.gp);
});
