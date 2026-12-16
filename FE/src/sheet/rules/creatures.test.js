import { test } from "node:test";
import assert from "node:assert/strict";
import { challenges, creatureOptions, creatureTypes } from "./creatures.js";

const LIST = [
  { name: "Drake", source: "FTD", type: "dragon", by: "Ranger" },
  { name: "Land Beast", source: "PHB", type: "beast", by: "Ranger" },
  { name: "Night Owl", source: "MM", type: "beast", cr: "2" },
  { name: "Owl", source: "MM", type: "beast", cr: "0", familiar: true },
  { name: "Owl", source: "XMM", type: "beast", cr: "0", familiar: true },
  { name: "Owlbear", source: "MM", type: "monstrosity", cr: "3" },
  { name: "Owlbear", source: "XMM", type: "monstrosity", cr: "3" },
  { name: "Spirit", source: "XPHB", type: "fey or fiend", spell: "Summon Friend" },
  { name: "Wolf", source: "ODD", type: "beast", cr: "1/4" },
];
const index = { books: [{ code: "MM", year: 2014 }, { code: "XMM", year: 2025 }, { code: "XPHB", year: 2024 }, { code: "FTD", year: 2021 }, { code: "ODD", year: 2020 }] };
const ticked = new Set(["MM", "XMM", "XPHB"]);
const details = [{ name: "Ranger", features: [{ level: 1, entries: ["{@creature wolf}"] }], subclass: { features: [{ level: 3, entries: [{ entries: ["See {@creature drake|ftd|the drake}."] }] }] } }];
const find = (more) => creatureOptions({ list: LIST, index, ticked, picks: [{ name: "Ranger", level: 10 }], details, ...more });
const names = (list) => list.map((c) => `${c.name} ${c.source}`);

test("what the class brings comes first, also from a book that isn't ticked", () => {
  assert.deepEqual(names(find().own), ["Drake FTD"]);
  assert.deepEqual(names(find({ picks: [{ name: "Ranger", level: 2 }] }).own), []);
  assert.deepEqual(names(find({ picks: [], details: [] }).own), []);
  assert.deepEqual(names(find({ details: [undefined] }).own), []);
  assert.deepEqual(names(find({ details: ["unknown"] }).own), []);
});

test("then the familiars and the rest, the newer book first", () => {
  const all = find();
  assert.deepEqual(names(all.familiars), ["Owl XMM", "Owl MM"]);
  assert.deepEqual(names(all.others), ["Night Owl MM", "Owlbear XMM", "Owlbear MM", "Spirit XPHB"]);
  assert.deepEqual([all.more, all.hidden], [0, 2]);
});

test("search by name, by the spell, by type and challenge", () => {
  assert.deepEqual(names(find({ search: " owl " }).others), ["Owlbear XMM", "Owlbear MM", "Night Owl MM"]);
  assert.deepEqual(names(find({ search: "summon fri" }).others), ["Spirit XPHB"]);
  const familiar = find({ search: "find familiar" });
  assert.deepEqual([names(familiar.familiars), names(familiar.others)], [["Owl XMM", "Owl MM"], []]);
  assert.deepEqual(names(find({ type: "fiend" }).others), ["Spirit XPHB"]);
  assert.deepEqual(names(find({ cr: "2", type: "beast" }).others), ["Night Owl MM"]);
  assert.deepEqual(find({ search: "wolf" }), { own: [], familiars: [], others: [], more: 0, hidden: 1 });
});

test("what the filters offer", () => {
  assert.deepEqual(creatureTypes(LIST), ["beast", "dragon", "fey", "fiend", "monstrosity"]);
  assert.deepEqual(challenges(LIST), ["0", "1/4", "2", "3"]);
});

test("thousands of creatures: few lines at once, quickly", () => {
  const list = Array.from({ length: 4692 }, (_, i) => ({ name: `Beast ${i}`, source: "MM", type: "beast", cr: "1" }));
  const start = performance.now();
  const found = find({ list, search: "beast" });
  assert.ok(performance.now() - start < 200);
  assert.deepEqual([found.others.length, found.more], [50, 4642]);
});
