const { test } = require("node:test");
const assert = require("node:assert/strict");
const { resolveCopies } = require("../rules/creatureCopies");
const { prepareCreatures } = require("../rules/creatures");

const BASE = {
  name: "Mud Cat", source: "AAA", size: ["S"], type: "beast", alignment: ["U"], ac: [12], hp: { average: 9, formula: "2d6 + 2" },
  speed: { walk: 30 }, str: 10, dex: 14, con: 12, int: 3, wis: 11, cha: 6, passive: 10, cr: "1/4", familiar: true,
  skill: { stealth: "+4" }, save: { dex: "+4" }, languages: ["Mud"], senses: ["darkvision 60 ft."],
  trait: [{ name: "Muddy", entries: ["The mud cat hides. See {@creature mud cat}."] }, { name: "Wet", entries: ["It drips."] }],
  action: [{ name: "Claw", entries: ["{@atk mw} {@hit 4} to hit. {@h}{@damage 1d4 + 2} damage, {@dc 10}."] }],
};
const copy = (mod, more = {}) => ({ name: "Copy", source: "AAA", _copy: { name: "Mud Cat", source: "AAA", ...(mod && { _mod: mod }) }, ...more });
const solved = (creature, templates = []) => {
  const r = resolveCopies([BASE, creature], templates);
  assert.deepEqual(r.failed, []);
  return r.creatures.find((c) => c.name === creature.name);
};
const names = (list) => list.map((x) => x.name);

test("a copy takes what it doesn't say itself; a copy of a copy too; the original stays", () => {
  const before = structuredClone(BASE);
  const c = solved(copy({ trait: { mode: "removeArr", names: "Wet" } }, { str: 16, languages: null }));
  assert.equal(c.str, 16);
  assert.equal(c.dex, 14);
  assert.equal("languages" in c, false);
  assert.equal("_copy" in c, false);
  assert.deepEqual(BASE, before);
  const second = { name: "Second", source: "AAA", _copy: { name: "copy", source: "aaa" }, dex: 8 };
  const r = resolveCopies([second, BASE, copy(null, { str: 16 })], []);
  assert.equal(r.creatures.find((x) => x.name === "Second").str, 16);
});

test("familiar isn't taken from the original unless asked for", () => {
  assert.equal("familiar" in solved(copy()), false);
  const kept = copy();
  kept._copy._preserve = { familiar: true };
  assert.equal(solved(kept).familiar, true);
});

test("changes of lists", () => {
  const item = { name: "New", entries: ["x"] };
  const traits = (mod) => names(solved(copy({ trait: mod })).trait);
  assert.deepEqual(traits({ mode: "appendArr", items: item }), ["Muddy", "Wet", "New"]);
  assert.deepEqual(traits({ mode: "appendArr", items: [item, item] }), ["Muddy", "Wet", "New", "New"]);
  assert.deepEqual(traits({ mode: "prependArr", items: item }), ["New", "Muddy", "Wet"]);
  assert.deepEqual(traits({ mode: "insertArr", index: 1, items: item }), ["Muddy", "New", "Wet"]);
  assert.deepEqual(traits({ mode: "replaceArr", replace: "Muddy", items: item }), ["New", "Wet"]);
  assert.deepEqual(traits({ mode: "replaceArr", replace: { index: 1 }, items: [item] }), ["Muddy", "New"]);
  assert.deepEqual(traits({ mode: "removeArr", names: ["Wet"] }), ["Muddy"]);
  assert.deepEqual(traits({ mode: "removeArr", names: "Nothing", force: true }), ["Muddy", "Wet"]);
  assert.deepEqual(traits([{ mode: "removeArr", names: "Wet" }, { mode: "appendArr", items: item }]), ["Muddy", "New"]);
  assert.equal("trait" in solved(copy({ trait: "remove" })), false);
  assert.deepEqual(solved(copy({ languages: { mode: "appendIfNotExistsArr", items: ["Mud", "Elvish"] } })).languages, ["Mud", "Elvish"]);
  assert.deepEqual(solved(copy({ resist: { mode: "appendArr", items: "cold" } })).resist, ["cold"]);
});

test("changes of texts stay out of tags unless asked", () => {
  const first = (mod) => solved(copy({ "*": mod })).trait[0];
  assert.deepEqual(first({ mode: "replaceTxt", replace: "the mud cat", with: "Burt", flags: "i" }).entries, ["Burt hides. See {@creature mud cat}."]);
  assert.deepEqual(first({ mode: "replaceTxt", replace: "mud cat", with: "pet", tagInsensitive: true }).entries, ["The pet hides. See {@creature pet}."]);
  assert.equal(first({ mode: "replaceTxt", replace: "Muddy", with: "Clean" }).name, "Muddy");
  assert.equal(first({ mode: "replaceTxt", replace: "Muddy", with: "Clean", props: ["name"] }).name, "Clean");
});

test("changes of numbers, skills and senses", () => {
  const c = solved(copy({ _: [
    { mode: "setProp", prop: "hp.average", value: 5 },
    { mode: "addSkills", skills: { perception: 1, stealth: 2, athletics: 1 } },
    { mode: "addSenses", senses: { type: "darkvision", range: 120 } },
  ] }));
  assert.equal(c.hp.average, 5);
  // proficiency 2 of a CR 1/4; a better one stays
  assert.deepEqual(c.skill, { stealth: "+6", perception: "+2", athletics: "+2" });
  assert.deepEqual(c.senses, ["darkvision 120 ft."]);
});

test("changes of spells", () => {
  const spells = [{ name: "Casting", headerEntries: ["h"], will: ["a"], daily: { "1e": ["b", "c"] }, spells: { 1: { slots: 2, spells: ["d"] } } }];
  const cast = (mod) => solved(copy({ _: mod }, { spellcasting: spells })).spellcasting[0];
  assert.deepEqual(cast({ mode: "addSpells", will: ["z"], spells: { 2: { spells: ["e"] } } }).will, ["a", "z"]);
  assert.deepEqual(cast({ mode: "addSpells", spells: { 1: { spells: ["e"] } } }).spells[1], { slots: 2, spells: ["d", "e"] });
  const replaced = cast({ mode: "replaceSpells", spells: { 1: [{ replace: "d", with: "e" }] }, daily: { "1e": [{ replace: "c", with: ["x", "y"] }] } });
  assert.deepEqual(replaced.daily["1e"], ["b", "x", "y"]);
  assert.deepEqual(replaced.spells[1], { slots: 2, spells: ["e"] });
  assert.deepEqual(cast({ mode: "removeSpells", daily: { "1e": ["b"] } }).daily["1e"], ["c"]);
});

const ELFY = "<$title_short_name$> sees, {@dc <$spell_dc__cha$>}, <$to_hit__dex$>, <$damage_avg__2.5+dex$> (1d4<$damage_mod__dex$>).";
const TEMPLATES = [
  {
    name: "Elf", source: "TTT",
    apply: {
      _root: { size: ["M"], type: { type: "humanoid", tags: ["elf"] } },
      _mod: { trait: { mode: "appendArr", items: { name: "Elfy", entries: [ELFY] } } },
    },
  },
  { name: "Sea Elf", source: "TTT", _copy: { name: "Elf", source: "TTT", _mod: { _: { mode: "setProp", prop: "apply._root.size", value: ["L"] } } } },
  {
    name: "Weak", source: "TTT",
    apply: {
      _mod: {
        hp: [{ mode: "scalarMultProp", prop: "average", scalar: 0.5, floor: true }, { mode: "prefixSuffixStringProp", prop: "formula", prefix: "half (", suffix: ")" }],
        save: { mode: "scalarAddProp", prop: "*", scalar: -2 },
        action: [{ mode: "scalarAddHit", scalar: -2 }, { mode: "scalarAddDc", scalar: -2 }],
        reaction: { mode: "scalarAddHit", scalar: -2 },
        _: [{ mode: "maxSize", max: "T" }, { mode: "scalarMultXp", scalar: 0.5 }],
      },
    },
  },
];
const templated = (name, more) => {
  const c = copy(null, more);
  c._copy._templates = [{ name, source: "TTT" }];
  return solved(c, TEMPLATES);
};

test("templates: their values, their changes; the creature's own values win", () => {
  const elf = templated("Elf");
  assert.deepEqual([elf.size, elf.type.tags], [["M"], ["elf"]]);
  assert.deepEqual(elf.trait[2].entries, ["The copy sees, {@dc 8}, +4, 4 (1d4 + 2)."]);
  assert.deepEqual(templated("Elf", { size: ["H"] }).size, ["H"]);
  assert.match(templated("Elf", { name: "Ann Bee", isNamedCreature: true }).trait[2].entries[0], /^Ann sees/);
  assert.deepEqual(templated("Sea Elf").size, ["L"]);
  const weak = templated("Weak");
  assert.deepEqual([weak.hp, weak.save, weak.size], [{ average: 4, formula: "half (2d6 + 2)" }, { dex: "+2" }, ["T"]]);
  assert.match(weak.action[0].entries[0], /\{@hit 2\}.*\{@dc 8\}/);
});

test("what can't be put together is named and left out", () => {
  const bad = {
    mode: copy({ trait: { mode: "dance" } }),
    original: { name: "Copy", source: "AAA", _copy: { name: "Nobody", source: "AAA" } },
    target: copy({ trait: { mode: "replaceArr", replace: "Nothing", items: [] } }),
    leftover: copy({ trait: { mode: "appendArr", items: { name: "N", entries: ["<$name$>"] } } }),
    template: { name: "Copy", source: "AAA", _copy: { name: "Mud Cat", source: "AAA", _templates: [{ name: "No", source: "TTT" }] } },
  };
  for (const [what, creature] of Object.entries(bad)) {
    const r = resolveCopies([BASE, creature], []);
    assert.deepEqual(names(r.creatures), ["Mud Cat"], what);
    assert.deepEqual(names(r.failed), ["Copy"], what);
  }
  const circle = [{ name: "A", source: "X", _copy: { name: "B", source: "X" } }, { name: "B", source: "X", _copy: { name: "A", source: "X" } }];
  assert.equal(resolveCopies(circle, []).failed.length, 2);
});

const block = (more) => {
  const { bySource, failed } = prepareCreatures([{ ...BASE, ...more }], []);
  assert.deepEqual(failed, []);
  return bySource.get("AAA")["Mud Cat"];
};
const line = (b, name) => b.lines.find((l) => l.name === name);

test("a statblock has what the sheet shows and nothing else", () => {
  const b = block({ page: 5, hasToken: true, soundClip: {}, environment: ["swamp"], variant: [{ name: "Lore" }], fluff: {} });
  assert.deepEqual(b, {
    name: "Mud Cat", source: "AAA", size: ["S"], type: "beast", alignment: "unaligned", cr: "1/4",
    ac: { text: "12" }, hp: { average: 9, formula: "2d6 + 2" }, speed: { walk: 30 },
    scores: { str: 10, dex: 14, con: 12, int: 3, wis: 11, cha: 6 }, saves: { dex: "+4" }, skills: { stealth: "+4" }, passive: 10,
    lines: [{ name: "Senses", text: "darkvision 60 ft." }, { name: "Languages", text: "Mud" }],
    sections: [{ title: "Traits", entries: BASE.trait }, { title: "Actions", entries: BASE.action }],
  });
});

test("armor class", () => {
  const ac = (list) => block({ ac: list }).ac;
  assert.deepEqual(ac([{ ac: 16, from: ["natural armor", "{@item shield|phb}"] }]), { text: "16 (natural armor, {@item shield|phb})" });
  assert.deepEqual(ac([13, { ac: 16, condition: "with {@spell mage armor}", braces: true }]), { text: "13 (16 with {@spell mage armor})" });
  assert.deepEqual(ac([{ ac: 10, condition: "in humanoid form" }, { ac: 12, condition: "in bear form", from: ["hide"] }]), { text: "10 in humanoid form, 12 (hide) in bear form" });
  assert.deepEqual(ac([{ special: "14 + PB (natural armor)" }]), { special: "14 + PB (natural armor)" });
});

test("type, alignment, speed and challenge", () => {
  assert.equal(block({ type: { type: "humanoid", tags: ["wizard", { tag: "elf", prefix: "High" }] } }).type, "humanoid (wizard, High elf)");
  assert.equal(block({ type: { type: "beast", swarmSize: "T" } }).type, "swarm of Tiny beasts");
  assert.equal(block({ type: { type: { choose: ["fey", "fiend"] } } }).type, "fey or fiend");
  assert.equal(block({ alignment: ["L", "E"], alignmentPrefix: "typically " }).alignment, "typically lawful evil");
  assert.equal(block({ alignment: ["L", "NX", "C", "E"] }).alignment, "any evil");
  assert.equal(block({ alignment: [{ alignment: ["N", "G"] }, { alignment: ["N", "E"] }] }).alignment, "neutral good or neutral evil");
  const fast = block({ speed: { walk: 30, fly: { number: 40, condition: "(hover)" }, canHover: true } });
  assert.deepEqual([fast.speed, fast.speedNotes], [{ walk: 30, fly: 40 }, { fly: "(hover)" }]);
  const bear = block({ speed: { walk: 30, alternate: { walk: [{ number: 40, condition: "(bear form only)" }], climb: [{ number: 20, condition: "as a bear" }] } } });
  assert.deepEqual([bear.speed, bear.speedMore], [{ walk: 30 }, ["40 ft. (bear form only)", "climb 20 ft. as a bear"]]);
  assert.deepEqual(block({ speed: { walk: 20, choose: { from: ["climb", "fly"], amount: 20, note: "(DM's choice)" } } }).speedMore, ["climb or fly 20 ft. (DM's choice)"]);
  const skilled = block({ skill: { arcana: "3", special: "Good at mud.", other: [{ oneOf: { arcana: "+7", "animal handling": "+7" } }] } });
  assert.deepEqual([skilled.skills, skilled.skillsMore], [{ arcana: "+3" }, ["one of Arcana +7, Animal Handling +7", "Good at mud."]]);
  assert.equal(block({ cr: { cr: "5", lair: "6" } }).cr, "5");
  assert.equal("cr" in block({ cr: undefined }), false);
  assert.equal("cr" in block({ cr: "Unknown" }), false);
});

test("immunities with notes, and one that depends on a choice", () => {
  const b = block({
    immune: ["fire", { immune: ["bludgeoning", "piercing"], note: "from nonmagical attacks", cond: true }],
    resist: [{ resist: ["cold"], preNote: "While wet:" }], vulnerable: null, conditionImmune: ["charmed"],
  });
  assert.equal(line(b, "Damage Immunities").text, "fire; bludgeoning, piercing from nonmagical attacks");
  assert.equal(line(b, "Damage Resistances").text, "While wet: cold");
  assert.equal(line(b, "Condition Immunities").text, "charmed");
  assert.equal(line(b, "Damage Vulnerabilities"), undefined);
  assert.deepEqual(line(block({ immune: [{ special: "as chosen" }] }), "Damage Immunities"), { name: "Damage Immunities", special: "as chosen" });
});

test("spells become text, in the part they belong to", () => {
  const b = block({
    spellcasting: [
      {
        name: "Casting", headerEntries: ["It casts:"], will: ["a", { entry: "b", hidden: true }], daily: { 1: ["e"], "2e": ["c", "d"] },
        spells: { 0: { spells: ["f"] }, 1: { slots: 4, spells: ["g"] } }, footerEntries: ["Done."],
      },
      { name: "Trick", headerEntries: ["x"], will: ["y"], hidden: ["will"], displayAs: "action" },
    ],
  });
  assert.deepEqual(b.sections.map((s) => s.title), ["Traits", "Spellcasting", "Actions"]);
  assert.deepEqual(b.sections[1].entries, [
    { name: "Casting", entries: ["It casts:", { type: "list", items: ["At will: a", "2/day each: c, d", "1/day: e", "Cantrips: f", "Level 1 (4 slots): g"] }, "Done."] },
  ]);
  assert.deepEqual(b.sections[2].entries[1], { name: "Trick", entries: ["x"] });
});

test("legendary actions say how many there are", () => {
  const b = block({ legendary: [{ name: "Move", entries: ["m"] }], legendaryActions: 2, reaction: [{ name: "R", entries: ["r"] }], reactionHeader: ["Two per round."] });
  assert.deepEqual(b.sections.slice(2), [
    { title: "Reactions", entries: ["Two per round.", { name: "R", entries: ["r"] }] },
    { title: "Legendary Actions", entries: ["{@i 2 per round}", { name: "Move", entries: ["m"] }] },
  ]);
});

test("the list for the search", () => {
  const spirit = { ...BASE, name: "Mud Spirit", summonedBySpell: "Summon Mud|AAA", summonedBySpellLevel: 3, familiar: undefined, cr: undefined };
  const pet = { ...BASE, name: "Pet", summonedByClass: "Ranger|PHB", familiar: undefined };
  const { list, bySource } = prepareCreatures([pet, spirit, BASE], []);
  assert.deepEqual(list, [
    { name: "Mud Cat", source: "AAA", type: "beast", cr: "1/4", speeds: { walk: 30 }, familiar: true },
    { name: "Mud Spirit", source: "AAA", type: "beast", speeds: { walk: 30 }, spell: "Summon Mud" },
    { name: "Pet", source: "AAA", type: "beast", cr: "1/4", speeds: { walk: 30 }, by: "Ranger" },
  ]);
  assert.equal(bySource.get("AAA")["Mud Spirit"].spellLevel, 3);
  assert.equal(bySource.get("AAA").Pet.by, "Ranger");
});

test("the list says how a creature moves and which ones are swarms", () => {
  const bird = { ...BASE, name: "Bird", speed: { walk: 10, fly: { number: 60, condition: "(hover)" }, swim: true } };
  const swarm = { ...BASE, name: "Swarm of Birds", type: { type: "beast", swarmSize: "T" } };
  const { list } = prepareCreatures([bird, swarm, { ...BASE, name: "Rock", speed: undefined }], []);
  assert.deepEqual(list.map((c) => [c.name, c.speeds, c.swarm]), [
    ["Bird", { walk: 10, fly: 60, swim: 10 }, undefined],
    ["Rock", undefined, undefined],
    ["Swarm of Birds", { walk: 30 }, true],
  ]);
});
