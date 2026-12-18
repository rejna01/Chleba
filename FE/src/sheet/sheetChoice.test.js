import assert from "node:assert/strict";
import { test } from "node:test";
import { sheetChoice } from "./sheetChoice.js";

test("only the address opens the new sheet", () => {
  globalThis.localStorage = { getItem: () => "new", setItem: () => assert.fail("nothing is remembered") }; // what browsers kept before
  const of = (query) => sheetChoice(new URLSearchParams(query));
  assert.deepEqual(["", "page=spells", "sheet=old", "sheet=", "sheet=x"].map(of), ["old", "old", "old", "old", "old"]);
  assert.deepEqual(["sheet=new", "sheet=new&page=spells"].map(of), ["new", "new"]);
  delete globalThis.localStorage;
});
