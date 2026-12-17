import { test } from "node:test";
import assert from "node:assert/strict";
import { diceHp, diceMeaning, diceOf, readDice, writeDice } from "./hitDice.js";

test("Hit Dice are read as the players write them", () => {
  assert.deepEqual(readDice("     5/7", 7, "left"), { total: 7, left: 5, form: "pair" });
  assert.deepEqual(readDice("0/9", 9, "used"), { total: 9, left: 9, form: "pair" });
  assert.deepEqual(readDice("10/10", 10, null), { total: 10, left: null, form: "pair" });
  assert.deepEqual(readDice("3/5", 7, "left"), { total: 5, left: 3, form: "pair" }); // the player's total
  assert.deepEqual(readDice("3/5", null, "left"), { total: 5, left: 3, form: "pair" });
  assert.deepEqual(readDice("3", 4, "left"), { total: 4, left: 3, form: "number" });
  assert.deepEqual(readDice("9d10", 9, null), { total: 9, left: 9, form: "dice" });
  assert.deepEqual(readDice("0d10", 9, null), { total: 9, left: 0, form: "dice" });
  assert.deepEqual(readDice("1d8", 1, null), { total: 1, left: 1, form: "dice" });
  // one left, or only the kind of the die
  assert.deepEqual(readDice("1d8", 9, null), { total: 9, unclear: true });
  for (const text of ["1d10+2d8", "12d8", "plné", "11"]) assert.deepEqual(readDice(text, 7, "left"), { total: 7, unclear: true }, text);
  assert.deepEqual(readDice("12/9", 9, "left"), { total: 9, unclear: true });
  assert.deepEqual(readDice("3", null, "left"), { total: null, unclear: true });
  assert.equal(readDice(" ", 9, null), null);
  assert.equal(readDice(undefined, 9, null), null);
});

test("and written back the same way", () => {
  assert.equal(writeDice("     0/9", 9, "used", 7), "2/9");
  assert.equal(writeDice("10/10", 10, "left", 8), "8/10");
  assert.equal(writeDice("9d10", 9, null, 7), "7d10");
  assert.equal(writeDice("3", 4, "used", 4), "0");
  assert.equal(writeDice("", 7, "left", 5), "5/7");
});

test("HP from dice", () => {
  assert.equal(diceHp({ count: 2, die: 10, roll: null, con: 2, least: 1 }), 16);
  assert.equal(diceHp({ count: 2, die: 6, roll: 3, con: -3, least: 1 }), 2);
  assert.equal(diceHp({ count: 2, die: 6, roll: 3, con: -3, least: 0 }), 0);
  assert.equal(diceHp({ count: 2, die: null, roll: 9, con: 1, least: 1 }), 11);
  assert.equal(diceHp({ count: 0, die: 6, roll: null, con: 2, least: 1 }), 0);
});

test("which dice the character has", () => {
  const picks = [{ name: "A", level: 3 }, { name: "B", level: 4 }, { name: "C", level: 1 }];
  assert.deepEqual(diceOf(picks, [{ hd: 10 }, { hd: 8 }, { hd: 10 }], 8, {}), [{ die: 10, count: 4 }, { die: 8, count: 4 }]);
  assert.deepEqual(diceOf(picks, [{ hd: 10 }, "failed", { hd: 10 }], 8, {}), []);
  assert.deepEqual(diceOf([], [], 7, { totalHitDice: "1d8", hitDice: "5/7" }), [{ die: 8, count: 7 }]);
  assert.deepEqual(diceOf([], [], 7, { totalHitDice: "1d10+2d8" }), []);
  assert.deepEqual(diceOf([], [], null, { totalHitDice: "1d8" }), []);
});

test("what a rest writes can be read again", () => {
  for (const before of ["5d8", "5/5", "5", ""])
    for (const meaning of ["left", "used"])
      for (let left = 0; left <= 5; left++) {
        const after = writeDice(before, 5, meaning, left);
        assert.equal(readDice(after, 5, diceMeaning(before, after, meaning)).left, left, `${before} ${meaning} ${after}`);
      }
  assert.equal(diceMeaning("", "4/5", null), "left");
  assert.equal(diceMeaning("1d8", "5d8", null), "left");
  assert.equal(diceMeaning("1d10+2d8", "1d10+1d8", null), null);
});
