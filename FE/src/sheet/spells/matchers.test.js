import { test } from "node:test";
import assert from "node:assert/strict";
import { matchEntities } from "../matchEntities.js";
import { spellBook } from "./names.js";
import { spellMatchers } from "./matchers.js";

const spell = (name, source, edition = "2024") => ({ name, source, edition, level: 1 });
const matcher = (name) => ({ type: "spell", entity: { ...spell(name, "XPHB"), entries: ["text"] }, name, regex: new RegExp(`\\b${name}\\b`, "gi") });
const basic = [matcher("Glow"), matcher("Lamp Bolt")];
const lines = [spell("Glow", "XPHB"), spell("Lamp Bolt", "XPHB"), spell("Lamp Bolt", "PHB", "2014"), spell("Holy Glow", "WoW"), spell("Charge", "WoW"), spell("Dusk (x)", "EGW")];
const found = (text, matchers) => matchEntities(text, matchers).flatMap((p) => (p.entity ? [`${p.entity.entity.name} ${p.entity.entity.source}${p.entity.entity.entries ? " +" : ""}`] : []));

test("in spell rows every spell is a link, the longest name first", () => {
  const { rows } = spellMatchers(basic, spellBook(lines, false));
  assert.deepEqual(found("holy glow, glow, Lamp Bolt, charge", rows), ["Holy Glow WoW", "Glow XPHB +", "Lamp Bolt XPHB +", "Charge WoW"]);
  assert.deepEqual(found("Lamp Bolt", spellMatchers(basic, spellBook(lines, true)).rows), ["Lamp Bolt PHB"]);
});

test("in other texts a single common word of another book is no link", () => {
  const { texts } = spellMatchers(basic, spellBook(lines, true));
  assert.deepEqual(texts.map((m) => m.name).sort(), ["Dusk (x)", "Holy Glow"]);
});
