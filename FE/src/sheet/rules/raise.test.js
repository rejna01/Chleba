import { test } from "node:test";
import assert from "node:assert/strict";
import { raise, raiseHitDice } from "./raise.js";

test("raise: a number, or left/total, that says the old amount", () => {
  for (const [text, from, to, expected] of [
    ["4", 4, 5, "5"], ["4/4\n", 4, 5, "5/5"], ["0/4", 4, 5, "0/5"], ["2/4", 4, 5, "3/5"], ["2", 2, 0, "0"], ["2/2", 2, 0, "0/0"],
    ["3", 4, 5, null], ["2/SR", 2, 3, null], ["/4", 4, 5, null], ["", 4, 5, null], [undefined, 4, 5, null],
  ])
    assert.equal(raise(text, from, to), expected, text);
});

test("raiseHitDice: the players' ways of writing them", () => {
  for (const [text, level, expected] of [
    ["10/10", 10, "11/11"], ["     5/7", 7, "6/8"], ["     0/9", 9, "0/10"], ["9d8", 9, "10d8"], ["9", 9, "10"],
    ["1d8", 9, undefined], ["1d8", 1, "2d8"], ["", 9, undefined], ["\n", 9, undefined], [undefined, 9, undefined],
    ["8d6", 17, null], ["3", 4, null], ["1d10+2d8", 7, null], ["9/9", 8, null],
  ])
    assert.equal(raiseHitDice(text, level, 8, true), expected, text);
  assert.equal(raiseHitDice("9d8", 9, 10, false), "9d8+1d10"); // a level of another class
  assert.equal(raiseHitDice("9d8", 9, 8, false), "10d8");
  assert.equal(raiseHitDice("9d8", 9, null, true), "10d8");
});
