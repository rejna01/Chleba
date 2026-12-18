import { test } from "node:test";
import assert from "node:assert/strict";
import { recogniseSpell, spellBook } from "./names.js";

// invented spells
const spell = (name, source = "XPHB", more) => ({ name, source, edition: source === "XPHB" ? "2024" : "2014", ...more });
const LINES = [spell("Lamp Bolt", "PHB"), spell("Lamp Bolt", "XPHB", { alias: ["Lampbolt", "Glow"] }), spell("Hunter's Lamp"), spell("Glow/Dark"), spell("Glow", "XGE"), spell("Old Light", "XGE"), spell("Dusk", "AAG"), spell("Dusk", "PHB")];
const book = spellBook(LINES, false);
const name = (text) => recogniseSpell(text, book)?.name ?? null;

test("a spell with what players write behind it", () => {
  for (const text of ["Lamp Bolt", "LAMP BOLT (2d8)", "lamp bolt + int mod", "Lamp Bolt +int", "Lamp Bolt! + x", "Lamp Bolt - Elf", "Lamp Bolt C,R", "Lamp Bolt C R", "Lamp Bolt C/R/M", "Lamp Bolt C", "Lamp Bolt 1x day rea", "Lamp Bolt \u200eC\u200e (1/LR free)", "Lampbolt", "Lamp Bolt\n", " Lamp  Bolt [x]", "Lamp Bolt, 60 ft"])
    assert.equal(name(text), "Lamp Bolt", JSON.stringify(text));
  assert.deepEqual([name("Hunter’s Lamp"), name("hunters lamp (3/4x free)"), name("glow/dark")], ["Hunter's Lamp", "Hunter's Lamp", "Glow/Dark"]);
});

test("everything else isn't a spell", () => {
  for (const text of ["Lamp Bolt arrow", "Potion of Lamp Bolt", "Old Lamp Bolt", "Lamp", "------", "Common - 0", "", "+ int", undefined, null])
    assert.equal(name(text), null, JSON.stringify(text));
  assert.equal(recogniseSpell("Lamp Bolt", null), null);
});

test("one of more books: the character's edition first; a name before an alias", () => {
  const source = (text, old2014) => recogniseSpell(text, spellBook(LINES, old2014)).source;
  assert.deepEqual([source("Lamp Bolt", false), source("Lamp Bolt", true), source("Old Light", false), source("Dusk", false)], ["XPHB", "PHB", "XGE", "PHB"]);
  assert.equal(recogniseSpell("Glow", book).name, "Glow");
});
