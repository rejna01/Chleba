// Invented data; only well-known names.
import { test } from "node:test";
import assert from "node:assert/strict";
import { featOptions, foundFeats, foundInNotes, needsText, unmet } from "./feats.js";

const feat = (name, source, category, more) => ({ name, source, edition: category ? "2024" : "2014", category: category || null, ...more });
const index = {
  books: [
    { code: "NEW", name: "New Book", year: 2026 },
    { code: "XPHB", name: "Handbook (2024)", year: 2024 },
    { code: "TCE", name: "Cauldron", year: 2020 },
    { code: "PHB", name: "Handbook (2014)", year: 2014 },
  ],
  feats: [
    feat("Ability Score Improvement", "XPHB", "General"),
    feat("Crossbow Expert", "PHB"),
    feat("Crossbow Expert", "XPHB", "General"),
    feat("Expert", "PHB"),
    feat("Fey Touched", "TCE"),
    feat("Fey-Touched", "XPHB", "General"),
    feat("Healer", "XPHB", "Origin"),
    feat("Lucky", "PHB"),
    feat("Lucky", "XPHB", "Origin"),
    feat("Lucky", "NEW", "Origin"),
  ],
};
const names = (feats) => feats.map((f) => `${f.name}|${f.source}`);
const all = new Set(["NEW", "XPHB", "TCE", "PHB"]);

test("the search: 2024 before 2014, then by name; unticked books are counted", () => {
  assert.deepEqual(names(featOptions(index, all, "expert", null).feats), ["Crossbow Expert|XPHB", "Crossbow Expert|PHB", "Expert|PHB"]);
  const one = featOptions(index, new Set(["PHB"]), "lucky", null);
  assert.deepEqual([names(one.feats), one.hidden], [["Lucky|PHB"], 2]);
  assert.deepEqual(names(featOptions(index, new Set(["XPHB"]), "", "Origin").feats), ["Healer|XPHB", "Lucky|XPHB"]);
  assert.equal(featOptions(index, new Set(["XPHB"]), "", "Origin").hidden, 1);
  assert.deepEqual(featOptions({ books: [], classes: [] }, all, "", null), { feats: [], hidden: 0 });
});

const needs = (...list) => ({ name: "X", source: "XPHB", needs: list });
const level4 = { text: "Level 4+", level: 4 };

test("the words of a prerequisite, shared parts once", () => {
  assert.equal(needsText({ name: "X" }), "");
  assert.equal(needsText(needs(level4)), "Level 4+");
  const either = needs({ text: "Level 4+, Strength 13" }, { text: "Level 4+, Dexterity 13" });
  assert.equal(needsText(either), "Level 4+, Strength 13 or Dexterity 13");
});

test("unmet level: of the character, or of one class", () => {
  assert.equal(unmet(needs(level4), { classAndLevel: "Druid 3" }, []), "Level 4+");
  assert.equal(unmet(needs(level4), { classAndLevel: "Druid 4" }, []), null);
  assert.equal(unmet(needs(level4), { classAndLevel: "Druid", level: "3" }, []), "Level 4+");
  assert.equal(unmet(needs(level4), { classAndLevel: "Druid 2 / Wizard 2" }, []), null);
  const wizard = needs({ text: "Level 4+ Wizard", level: 4, className: "Wizard" });
  assert.equal(unmet(wizard, { classAndLevel: "Ranger 4 / Wizard 1" }, []), "Level 4+ Wizard");
  assert.equal(unmet(wizard, { classAndLevel: "Ranger 1 / Wizard 4" }, []), null);
  assert.equal(unmet(wizard, { classAndLevel: "Kouzelník 4" }, []), null); // maybe that is a Wizard
  const picked = JSON.stringify([{ name: "Ranger", source: "XPHB", sub: null, subSource: null, level: 9 }]);
  assert.equal(unmet(wizard, { classAndLevel: "Ranger 9", _classes: picked }, []), "Level 4+ Wizard");
});

test("unmet ability scores: one alternative is enough", () => {
  const either = needs({ text: "Strength 13", abilities: [{ str: 13 }] }, { text: "Dexterity 13", abilities: [{ dex: 13 }] });
  assert.equal(unmet(either, { strength: "12", dexterity: "14" }, []), null);
  assert.equal(unmet(either, { strength: "12", dexterity: "12" }, []), "Strength 13 or Dexterity 13");
  const both = needs({ text: "D", abilities: [{ dex: 13, wis: 13 }] });
  assert.equal(unmet(both, { dexterity: "18 (+4)", wisdom: "10" }, []), "D");
  assert.equal(unmet(both, { dexterity: "18 (+4)", wisdom: "13" }, []), null);
});

test("what can't be read never warns", () => {
  const need = needs({ text: "T", level: 4, abilities: [{ str: 13 }] });
  for (const values of [{}, { strength: "" }, { strength: "x", classAndLevel: "?" }, { strength: "+2", level: "lots" }, { strength: "120" }, { strength: "3 (16)" }, { strength: "8 → 16" }])
    assert.equal(unmet(need, values, []), null, JSON.stringify(values));
  assert.equal(unmet({ name: "X" }, {}, []), null);
  assert.equal(unmet(needs({ text: "Spellcasting" }), {}, []), null);
});

test("a needed feat counts from the list and from the player's texts", () => {
  const need = needs({ text: "Fey Touched", feats: ["fey touched"] });
  assert.equal(unmet(need, {}, []), "Fey Touched");
  assert.equal(unmet(need, {}, [{ id: "1", name: "Fey-Touched" }]), null);
  assert.equal(unmet(need, { featuresAndTraits: "mám fey-touched" }, []), null);
  assert.equal(unmet(need, {}, [{ id: "1", name: "Fey Touched (Misty Step)" }]), null);
  assert.equal(unmet(need, {}, [{ id: "1", name: "Fey Touchedness" }]), "Fey Touched");
  const agent = needs({ text: "A", feats: ["lords' alliance agent"] });
  assert.equal(unmet(agent, {}, [{ id: "1", name: "Lords’ Alliance Agent" }]), null);
});

const found = (text, list = [], books = null) =>
  names(foundFeats(index, { featuresAndTraits: text, ...(books ? { _books: JSON.stringify(books) } : {}) }, list));

test("names in the player's texts", () => {
  assert.deepEqual(found("Lucky - 3x za den", [], ["PHB"]), ["Lucky|PHB"]); // a ticked book first
  assert.deepEqual(found("Lucky", [], ["PHB", "XPHB"]), ["Lucky|XPHB"]); // then 2024
  assert.deepEqual(found("Lucky"), ["Lucky|NEW"]); // then the newest
  assert.deepEqual(found("jsem lucky, Luckyho, Healer's Kit, Ability Score Improvement"), []);
  assert.deepEqual(found("FEY TOUCHED, Fey-Touched"), ["Fey-Touched|XPHB"]);
  assert.deepEqual(found("Crossbow expert", [], ["PHB"]), ["Crossbow Expert|PHB"]);
  assert.deepEqual(found("Fey-Touched a Lucky", [{ id: "1", name: "Fey Touched" }], ["XPHB"]), ["Lucky|XPHB"]);
  for (const id of ["additionalFeaturesAndTraits", "feats"]) assert.equal(foundFeats(index, { [id]: "Lucky" }, []).length, 1, id);
  assert.deepEqual(found("Expert ekſpert", [], ["PHB"]), ["Expert|PHB"]);
  assert.deepEqual(foundFeats({ ...index, feats: [feat("Master", "PHB")] }, { feats: "Maſter" }, []), []); // an old s
  assert.deepEqual(foundFeats({ books: [], classes: [] }, { feats: "Lucky" }, []), []);
});

const ranger = { name: "Ranger", source: "XPHB", sub: null, subSource: null, level: 4 };
const withNotes = (notes, classes = [ranger]) => ({
  classAndLevel: classes.map((c) => `${c.name} ${c.level}`).join(" / "),
  _classes: JSON.stringify(classes),
  _choices: JSON.stringify(notes),
  _books: '["XPHB"]',
});
const chosen = (values, list = []) => foundInNotes(index, values, list).map((f) => [f.name, f.source, f.level]);

test("a feat written as the choice of a class feature, with its level", () => {
  assert.deepEqual(chosen(withNotes({ "Ranger:2:Fighting Style": "healer", "Ranger:4:Ability Score Improvement": "+1 WIS\nLucky" })), [
    ["Healer", "XPHB", 2],
    ["Lucky", "XPHB", 4],
  ]);
  assert.deepEqual(chosen(withNotes({ "Ranger:2:Fighting Style": "jsem healer" })), []); // only a word in a sentence
  assert.deepEqual(chosen(withNotes({ "Ranger:2:Fighting Style": "Healer" }), [{ id: "1", name: "Healer" }]), []);
});

test("only choices the character has now count", () => {
  const notes = { "Druid:1:Primal Order": "Lucky", "Ranger:8:Ability Score Improvement": "Healer", odd: "Lucky" };
  assert.deepEqual(chosen(withNotes(notes)), []);
  assert.deepEqual(foundInNotes(index, { _choices: "{broken", classAndLevel: "Ranger 4" }, []), []);
  assert.deepEqual(foundInNotes({ books: [], classes: [] }, withNotes({ "Ranger:2:Fighting Style": "Lucky" }), []), []);
  // a level in one of two classes isn't the character's level
  const druid = { ...ranger, name: "Druid", level: 1 };
  assert.deepEqual(chosen(withNotes({ "Druid:1:Primal Order": "Lucky" }, [ranger, druid])), [["Lucky", "XPHB", undefined]]);
});

test("choices are offered with the names from the texts, once", () => {
  const values = { ...withNotes({ "Ranger:4:Ability Score Improvement": "Lucky" }), feats: "Lucky, Healer" };
  assert.deepEqual(foundFeats(index, values, []).map((f) => [f.name, f.level]), [["Lucky", 4], ["Healer", undefined]]);
  assert.equal(unmet(needs({ text: "Lucky", feats: ["lucky"] }), withNotes({ "Ranger:4:X": "Lucky" }), []), null);
});

test("traits of the species and background aren't feats, other lines are", () => {
  const values = { race: " Halfkin (Light) ", background: "Scholar", featuresAndTraits: "Halfkin (Light): Lucky, Brave\nScholar: Healer\nFeats: Crossbow Expert" };
  assert.deepEqual(names(foundFeats(index, values, [])), ["Crossbow Expert|XPHB"]);
  assert.equal(foundFeats(index, { ...values, race: "Halfkin", background: "" }, []).length, 3);
  assert.equal(foundFeats(index, { race: "", featuresAndTraits: ": Lucky" }, []).length, 1);
});
