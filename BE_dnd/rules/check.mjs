// Checks the downloaded rules data as the sheet would show it. Run by hand after fetch.js:
//   node BE_dnd/rules/check.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { featureLevels } from "../../FE/src/sheet/rules/features.js";
import { needsText } from "../../FE/src/sheet/rules/feats.js";
import { choicesAt, levelUpPlan, nextPicks } from "../../FE/src/sheet/rules/levelUp.js";
import { resourcesOf } from "../../FE/src/sheet/rules/resources.js";
import { slotTotals } from "../../FE/src/sheet/rules/slots.js";
import { AURAS, REVIEWED } from "../../FE/src/sheet/emanations/table.js";
import { statblockFor } from "../../FE/src/sheet/rules/statblock.js";
import { blockOf } from "../../FE/src/sheet/rules/text.js";

const { rulesDir } = createRequire(import.meta.url)("./dir.js");
const dir = path.join(rulesDir(), "class");
const KNOWN = new Set(["entries", "options", "item", "itemSub", "list", "table", "cell", "row", "inset", "insetReadaloud", "quote", "abilityDc", "abilityAttackMod", "statblock", "section"]);
const problems = new Map(); // problem -> first place
const problem = (what, where) => problems.has(what) || problems.set(what, where);

function checkRaw(e, where) {
  if (Array.isArray(e)) return e.forEach((x) => checkRaw(x, where));
  if (!e || typeof e !== "object") return undefined;
  if (e.type && !KNOWN.has(e.type)) problem(`unknown block ${e.type}`, where);
  if (e.unresolved) problem(`unresolved reference ${e.name}`, where);
  return Object.values(e).forEach((x) => checkRaw(x, where));
}
function checkShown(b, where) {
  if (Array.isArray(b)) return b.forEach((x) => checkShown(x, where));
  if (typeof b === "string" && /\{@|undefined|\[object/.test(b)) problem(`raw text "${b.slice(0, 60)}"`, where);
  if (b && typeof b === "object") Object.values(b).forEach((x) => checkShown(x, where));
  return undefined;
}

// every ability 14, so each amount is at least 1
const SCORES = Object.fromEntries(["strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma"].map((a) => [a, "14"]));
let resources = 0;
function checkResources(list, where) {
  resources += list.length;
  if (new Set(list.map((r) => r.id)).size !== list.length) problem(`repeated resources: ${where}`, where);
  for (const r of list)
    if (!(Number.isInteger(r.max) || r.max === Infinity) || r.max < 1 || !r.name || !r.rest) problem(`resource ${r.id}: ${JSON.stringify(r)}`, where);
}

// every line of every level up can be shown and stored
let levelUps = 0;
function checkLevelUp(detail, pick, where) {
  const picks = [{ sub: null, subSource: null, ...pick }];
  const { slots } = slotTotals(picks, [detail]);
  const values = {
    ...SCORES, classAndLevel: `${pick.name} ${pick.level}`, _classes: JSON.stringify(picks), proeficiencyBonus: `+${2 + Math.floor((pick.level - 1) / 4)}`,
    currentHitPointsMaximum: "50", currentHitPoints: "40", hitDice: `${pick.level}/${pick.level}`,
    ...Object.fromEntries(Object.entries(slots).filter(([, n]) => n).map(([l, n]) => [`spellLevel${l}${l === "7" || l === "9" ? "total" : "Total"}`, String(n)])),
  };
  const next = nextPicks(picks, { at: 0 });
  const plan = levelUpPlan({ values, index: null, picks, details: [detail], next, nextDetails: [detail], choice: { at: 0 }, feats: [] });
  levelUps += 1;
  const visible = plan.lines.filter((l) => !l.hidden);
  if (/undefined|NaN|null/.test(JSON.stringify([visible, plan.shown, plan.kept, plan.title]))) problem(`level up ${JSON.stringify(visible)}`, where);
  if (visible.some((l) => !l.ticked || l.before === l.after)) problem(`level up: a line isn't clear at ${pick.level}`, where);
  for (const field of ["classAndLevel", "currentHitPointsMaximum", "currentHitPoints", "hitDice"])
    if (!visible.some((l) => l.field === field)) problem(`level up without ${field}`, where);
  if (next[0].level % 4 === 0 && next[0].level < 20 && !choicesAt(detail, next[0]).increase) problem(`no ability scores at ${next[0].level}`, where);
}

let classes = 0;
let subclasses = 0;
const longest = { kb: 0 };
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
  const { subclasses: subs, ...cls } = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
  classes += 1;
  if (!cls.hd) problem(`no hit die: ${cls.name} ${cls.source}`, cls.name);
  for (const subclass of [null, ...subs]) {
    const where = `${cls.name} ${cls.source}${subclass ? ` / ${subclass.name} ${subclass.source}` : ""}`;
    if (subclass) subclasses += 1;
    const detail = { ...cls, subclass };
    const kb = JSON.stringify(detail).length / 1024;
    if (kb > longest.kb) Object.assign(longest, { kb, where });
    if (subclass && !subclass.features.length) problem(`no features`, where);
    if (subclass?.features.some((f) => f.level < cls.subclassLevel)) problem(`a feature before the subclass: ${where}`, where);
    let before = 0;
    for (let level = 1; level <= 20; level++) {
      const picks = [{ name: cls.name, source: cls.source, level }];
      const list = resourcesOf({ picks, details: [detail], feats: [], index: null, values: SCORES });
      if (level === 20) checkResources(list, where);
      // worth of all slots: a Warlock's only move to a higher level
      const worth = Object.entries(slotTotals(picks, [detail]).slots).reduce((sum, [l, n]) => sum + l * n, 0);
      if (worth < before) problem(`fewer slots at level ${level}`, where);
      before = worth;
      const items = featureLevels(detail, { level }, null).filter((l) => !l.ahead).flatMap((l) => l.items);
      if (!items.length && level > 1) problem(`nothing at level ${level}`, where);
      if (level < 20) {
        checkLevelUp(detail, picks[0], where);
        continue;
      }
      if (new Set(items.map((i) => i.id)).size !== items.length) problem(`repeated features: ${where}`, where);
      for (const item of items) {
        checkRaw(item.entries, `${where}: ${item.name}`);
        checkShown(item.entries.map(blockOf), `${where}: ${item.name}`);
        if (!item.entries.length) problem(`no text: ${item.id}`, where);
      }
    }
  }
}
const { feats } = JSON.parse(fs.readFileSync(path.join(rulesDir(), "index.json"), "utf8"));
const texts = JSON.parse(fs.readFileSync(path.join(rulesDir(), "feats.json"), "utf8"));
const raw = JSON.parse(fs.readFileSync(path.join(rulesDir(), "raw", "feats.json"), "utf8")).feat;
const CATEGORIES = new Set([null, "General", "Origin", "Epic Boon", "Dragonmark", "Dark Gift", "Fighting Style"]);
for (const f of feats) {
  const where = `${f.name} ${f.source}`;
  const text = texts[`${f.name}|${f.source}`];
  if (!text?.length) problem(`no text: ${where}`, where);
  checkRaw(text, where);
  checkShown((text || []).map(blockOf), where);
  if (!CATEGORIES.has(f.category)) problem(`unknown category ${f.category}`, where);
  if (/Special|undefined|\{@|\[object/.test(needsText(f))) problem(`prerequisite "${needsText(f)}"`, where);
  const gains = raw.find((r) => r.name === f.name && r.source === f.source).ability?.some((a) => !a.hidden);
  if (Boolean(gains) !== (text?.[0]?.name === "Ability Score Increase")) problem(`ability increase: ${where}`, where);
}
feats.forEach((f, i) =>
  checkResources(resourcesOf({ picks: [], details: [], feats: [{ ...f, id: String(i) }], index: { feats: [f], books: [], classes: [] }, values: { ...SCORES, level: "5" } }), `${f.name} ${f.source}`),
);
// a hand-written line must be about something in the data
const { RESOURCES, handWritten, featureUses, featUses } = createRequire(import.meta.url)("./uses.js");
handWritten.used = new Set();
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
  const { subclasses: subs, ...cls } = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
  for (const part of [cls, ...subs])
    for (const edition of ["2014", "2024"])
      for (const f of part.features) featureUses(part.name, edition, f.name, [], new Set());
}
feats.forEach((f) => featUses({ ...f, entries: [] }));
for (const key of [...Object.keys(RESOURCES.features), ...Object.keys(RESOURCES.feats)])
  if (!handWritten.used.has(key)) problem(`resources.json: nothing is called ${key}`, "resources.json");

// creatures: every one can be shown
const { creatures } = JSON.parse(fs.readFileSync(path.join(rulesDir(), "creatures.json"), "utf8"));
const creatureDir = path.join(rulesDir(), "creature");
const statblocks = new Map();
for (const file of fs.readdirSync(creatureDir))
  for (const c of Object.values(JSON.parse(fs.readFileSync(path.join(creatureDir, file), "utf8")))) statblocks.set(`${c.name}|${c.source}`, c);
if (statblocks.size !== creatures.length) problem(`${creatures.length} creatures in the list, ${statblocks.size} statblocks`, "creatures.json");
for (const line of creatures) {
  const where = `${line.name} ${line.source}`;
  const c = statblocks.get(`${line.name}|${line.source}`);
  if (!c) {
    problem(`no statblock: ${where}`, where);
    continue;
  }
  const { sections, lines, ac, hp, skillsMore, ...head } = c;
  if (/undefined|NaN|\[object|<\$/.test(JSON.stringify(c))) problem(`broken text: ${where}`, where);
  if (/\{@/.test(JSON.stringify(head))) problem(`a tag outside texts: ${where}`, where);
  if (!(ac.special || /^\d/.test(ac.text)) || !(hp.special || hp.average > 0) || !Object.keys(c.speed).length) problem(`no AC, HP or speed: ${where}`, where);
  if (line.type === "beast" && !line.speeds) problem(`a beast without speeds in the list: ${where}`, where);
  if (![0, 6].includes(Object.keys(c.scores).length)) problem(`some scores missing: ${where}`, where);
  sections.forEach((s) => {
    checkRaw(s.entries, where);
    checkShown(s.entries.map(blockOf), where);
  });
  checkShown([...lines.map((l) => l.text ?? l.special), ac.text ?? ac.special].map(blockOf), where);
}
console.log(`${creatures.length} creatures`);

// every wording with the character's numbers in it, at level 1, 10 and 20
const growth = createRequire(import.meta.url)("./growth.json");
const character = (cls, level) => ({
  ...SCORES, classAndLevel: `${cls} ${level}`, proeficiencyBonus: `+${2 + Math.floor((level - 1) / 4)}`, spellAttackBonus: "+7", spellSaveDC: "15",
});
const toType = [];
for (const c of statblocks.values()) {
  const where = `${c.name} ${c.source}`;
  for (const level of [1, 10, 20]) {
    const s = statblockFor({ ...c, growth: growth[`${c.name}|${c.source}`] }, { values: character(c.by || "Fighter", level) });
    if (/\{@/.test(JSON.stringify([s.ac, s.hp, s.speed]))) problem(`a tag in AC, HP or speed: ${where}`, where);
    if (/NaN|undefined/.test(JSON.stringify(s))) problem(`numbers of ${where}`, where);
    if ((c.by || c.spell) && level === 10) {
      if (s.ac.unknown) toType.push(`${where}: AC ${s.ac.text}`);
      if (s.hp.unknown) toType.push(`${where}: HP ${s.hp.text}`);
      const left = JSON.stringify([s.details, s.sections]).match(/[^".]*(?:\bPB\b|summon\w*Level|YourSpell|your spell (?:attack|save))[^".]*/g);
      for (const text of left || []) toType.push(`${where}: ${text}`);
    }
  }
}
for (const [key, g] of Object.entries(growth)) {
  const c = statblocks.get(key);
  if (!c) problem(`growth.json: nothing is called ${key}`, "growth.json");
  const names = new Set(
    fs.readdirSync(dir).flatMap((f) => {
      const cls = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      return cls.name === g.class ? cls.subclasses.flatMap((s) => s.features.map((x) => x.name)) : [];
    }),
  );
  for (const { feature, extraDamage = {} } of Object.values(g.levels)) {
    if (feature && !names.has(feature)) problem(`growth.json: no feature ${feature}`, key);
    for (const name of Object.keys(extraDamage))
      if (!c?.sections.some((s) => s.entries.some((e) => e.name === name && / damage\.$/.test(e.entries.at(-1))))) problem(`growth.json: no attack ${name}`, key);
  }
  if (g.choice && !c?.lines.some((l) => l.name === g.choice.for && l.special)) problem(`growth.json: nothing to choose for`, key);
}
// weapons: each can be calculated and its words explained
const { weapons, properties, masteries } = JSON.parse(fs.readFileSync(path.join(rulesDir(), "weapons.json"), "utf8"));
const rawWeapons = JSON.parse(fs.readFileSync(path.join(rulesDir(), "raw", "items-base.json"), "utf8")).baseitem.filter((w) => w.weapon);
for (const w of weapons) {
  const where = `${w.name} ${w.source}`;
  if (w.dice && (!/^(\d+|\d+d\d+)$/.test(w.dice) || !w.type)) problem(`damage of ${where}`, where);
  if (w.properties.length !== (rawWeapons.find((r) => r.name === w.name && r.source === w.source).property || []).length) problem(`unknown property of ${where}`, where);
  for (const p of w.properties) if (p !== "Special" && !properties[w.edition]?.[p]) problem(`no text of the property ${p}, ${w.edition}`, where);
  if (w.source === "XPHB" && !masteries[w.mastery]) problem(`no mastery: ${where}`, where);
  checkRaw(w.entries, where);
}
for (const [name, text] of [...Object.entries(masteries), ...Object.values(properties).flatMap((p) => Object.entries(p))]) {
  checkRaw(text, name);
  checkShown(text.map(blockOf), name);
}
console.log(`${weapons.length} weapons`);
// spells: each can be described, found by class, and what classes and feats give is there
const { spells } = JSON.parse(fs.readFileSync(path.join(rulesDir(), "spells.json"), "utf8"));
const spellNames = new Set(spells.map((s) => s.name.toLowerCase()));
const known2024 = JSON.parse(fs.readFileSync(new URL("../../FE/public/spells-xphb.json", import.meta.url), "utf8")).spell;
for (const { name } of known2024) if (!spells.some((s) => s.name === name && s.source === "XPHB")) problem(`no spell ${name}`, "spells.json");
for (const s of spells) {
  const where = `${s.name} ${s.source}`;
  if (!Number.isInteger(s.level) || !s.time?.length || !s.range?.type || !s.duration?.length || !s.components) problem(`something missing in ${where}`, where);
  if (s.source === "XPHB" && (!s.classes.length || s.edition !== "2024")) problem(`class or edition of ${where}`, where);
}
const spellTexts = path.join(rulesDir(), "spell");
const inBooks = fs.readdirSync(spellTexts).flatMap((f) => Object.values(JSON.parse(fs.readFileSync(path.join(spellTexts, f), "utf8"))));
if (inBooks.length !== spells.length) problem(`${spells.length} spells, ${inBooks.length} texts`, "spells.json");
for (const s of inBooks) if (!s.entries?.length) problem(`no text: ${s.name} ${s.source}`, s.name);
// the type beside the first dice has to be the one in the list
const written = new Map(inBooks.map((s) => [`${s.name}|${s.source}`, / (\w+) damage/.exec(/\{@damage [^}]*\}( \w+ damage)/.exec(JSON.stringify(s.entries))?.[1] ?? "")?.[1].toLowerCase()]));
for (const s of spells) {
  const type = written.get(`${s.name}|${s.source}`);
  if (s.damage?.type && type && type !== s.damage.type) problem(`${s.name} ${s.source}: ${s.damage.type}, in the text ${type}`, s.name);
}
for (const f of feats) for (const name of f.always || []) if (!spellNames.has(name)) problem(`no spell ${name}`, `${f.name} ${f.source}`);
for (const file of fs.readdirSync(dir)) {
  const { subclasses: subs, ...cls } = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
  for (const p of [cls, ...subs]) {
    const where = `${cls.name} ${p.name} ${p.source}`;
    for (const { name } of p.always || []) if (!spellNames.has(name)) problem(`no spell ${name}`, where);
    if (Array.isArray(p.prepared) && p.prepared.length !== 20) problem(`${p.prepared.length} numbers of prepared spells`, where);
  }
  if (cls.source === "XPHB" && cls.slots && !cls.prepared) problem(`no number of prepared spells`, cls.name);
}
console.log(`${spells.length} spells, the list has ${Math.round(JSON.stringify(spells).length / 1024)} kB`);
// conditions and actions of both editions; which features the cheat sheet lists
const state = JSON.parse(fs.readFileSync(path.join(rulesDir(), "conditions.json"), "utf8"));
const CONDITIONS = "Blinded Charmed Deafened Exhaustion Frightened Grappled Incapacitated Invisible Paralyzed Petrified Poisoned Prone Restrained Stunned Unconscious";
for (const source of ["XPHB", "PHB"]) {
  for (const name of CONDITIONS.split(" "))
    if (!state.conditions.some((c) => c.name === name && c.source === source)) problem(`no condition ${name} ${source}`, "conditions.json");
  for (const name of ["Attack", "Dash", "Disengage", "Dodge", "Help", "Hide", "Ready", "Opportunity Attack"])
    if (!state.actions.some((a) => a.name === name && a.source === source)) problem(`no action ${name} ${source}`, "conditions.json");
}
for (const x of [...state.conditions, ...state.actions]) {
  checkRaw(x.entries, x.name);
  checkShown(x.entries.map(blockOf), x.name);
}
// emanations: each row of the list is in the data, and each feature with the word has been read
const auraWord = /\baura|emanat|centered on you|moves with you|allies within \d+ feet of you/i; // the text isn't always so kind to say "aura"
const auraRows = new Set();
function checkAura(of, source, name, entries, where, siblings = []) {
  const row = AURAS.find((r) => r.of === of && r.name === name && (!r.books || r.books.includes(source)));
  if (row) auraRows.add(row);
  const text = JSON.stringify([name, entries]).replace(/\{@spell [^}]*\}/g, "");
  if (!auraWord.test(text)) return;
  if (!row) {
    if (!REVIEWED.includes(name)) problem(`an emanation nobody looked at: ${name}`, where);
    return;
  }
  if (!Array.isArray(row.range)) return;
  const feetIn = (t) => [...t.matchAll(/(\d+)[- ](?:foot|feet)/g)].map((m) => Number(m[1]));
  const said = new Set(feetIn(text));
  // a longer range may be in a feature of its own, at that level
  const grown = (level) => siblings.filter((f) => f.level === level).flatMap((f) => feetIn(JSON.stringify(f.entries)));
  const unsaid = row.range.filter(([level, feet]) => !said.has(feet) && !grown(level).includes(feet));
  if (unsaid.length) problem(`range of ${name}: ${unsaid.map(([, feet]) => feet).join(", ")} ft isn't in the text (${[...said].join(", ")})`, where);
  // "increases to 30 feet", "also in a 10-foot emanation": a range the row doesn't have
  const ranges = [...text.matchAll(/(\d+)[- ](?:foot|feet)[^.]{0,30}(?:aura|emanation|radius)|(?:aura|emanation|range)[^.]{0,60}?(\d+)[- ](?:foot|feet)/gi)].map((m) => Number(m[1] ?? m[2]));
  const other = ranges.filter((feet) => !row.range.some(([, f]) => f === feet));
  if (other.length) toRead.push(`${name} (${where}): the text also has ${[...new Set(other)].join(", ")} ft`);
}
const toRead = [];
for (const file of fs.readdirSync(dir)) {
  const { subclasses: subs, ...cls } = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
  for (const p of [cls, ...subs]) for (const f of p.features) checkAura(p.name, p.source, f.name, f.entries, `${cls.name} ${cls.source} / ${p.name} ${p.source} ${f.level}`, p.features);
}
for (const f of feats) checkAura("feat", f.source, f.name, texts[`${f.name}|${f.source}`], `feat ${f.source}`);
for (const row of AURAS) if (!auraRows.has(row)) problem(`emanations: nobody has ${row.name} of ${row.of}${row.books ? ` from ${row.books}` : ""}`, "emanations/table.js");
console.log(`${AURAS.length} emanations`);
toRead.forEach((t) => console.log(`  ${t}`));
const kindCount = { action: 0, bonus: 0, reaction: 0 };
for (const file of fs.readdirSync(dir)) {
  const { subclasses: subs, ...cls } = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
  for (const f of [cls, ...subs].flatMap((p) => p.features)) for (const k of f.kinds || []) kindCount[k.kind] += 1;
}
console.log(`kinds of features: ${JSON.stringify(kindCount)}`);
console.log(`${toType.length} wordings of class and spell companions stay as written:`);
toType.forEach((t) => console.log(`  ${t.slice(0, 200)}`));
console.log(`${resources} resources, ${levelUps} level ups`);
console.log(`largest answer: ${Math.round(longest.kb)} kB (${longest.where})`);
for (const [what, where] of problems) console.log(`- ${what}  (${where})`);
console.log(`${classes} classes, ${subclasses} subclasses, ${feats.length} feats: ${problems.size ? `${problems.size} problems` : "OK"}`);
process.exitCode = problems.size ? 1 : 0;
