// Species and backgrounds for creating a character: what each gives, as data, and their texts apart.
// What the data says in a way unknown here is only named in `unknown`, so the player fills it in.

const { EDITIONS } = require("./prepare");
const { CATEGORIES } = require("./feats");

const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"];
const SKILLS = [
  "athletics", "acrobatics", "sleight of hand", "stealth", "arcana", "history", "investigation", "nature", "religion",
  "animal handling", "insight", "medicine", "perception", "survival", "deception", "intimidation", "performance", "persuasion",
];
const ARMOR = ["light", "medium", "heavy", "shield"];
// entries every species has, or that only say a number the sheet has elsewhere
const NO_TRAIT = new Set(["age", "alignment", "size", "speed", "languages", "language", "ability score increase", "ability score increases", "creature type"]);

const key = (x) => `${x.name}|${x.source}`;
const list = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);
const title = (s) => s.replace(/(^|[\s(-])(?!(?:of|the|and|or)\b)([a-z])/g, (_, before, c) => before + c.toUpperCase());
const skillId = (name) => name.replace(/ (\w)/g, (_, c) => c.toUpperCase());
const isSkill = (name) => SKILLS.includes(name);
// "{@item hand crossbow|phb|hand crossbows}" shows the third part, "{@filter Light|items|...}" the first
const shown = (s) => String(s).replace(/\{@(\w+) ([^{}]*)\}/g, (_, tag, text) => (tag === "filter" ? text.split("|")[0] : text.split("|")[2] || text.split("|")[0]));

// ---- copies and versions

function changed(entries, mods) {
  let out = [...entries];
  for (const mod of list(mods)) {
    const items = list(mod.items);
    const at = Number.isInteger(mod.replace?.index) ? mod.replace.index : out.findIndex((e) => e?.name === mod.replace);
    // what took the place of a race's trait still does
    const data = out[at]?.data?.overwrite && items.length === 1 && typeof items[0] === "object" ? { data: out[at].data } : null;
    if (mod.mode === "replaceArr" && at >= 0) out.splice(at, 1, ...(data ? [{ ...data, ...items[0] }] : items));
    else if (mod.mode === "appendArr") out.push(...items);
    else if (mod.mode === "prependArr") out.unshift(...items);
    else if (mod.mode === "insertArr") out.splice(mod.index, 0, ...items);
    else if (mod.mode === "removeArr") out = out.filter((e) => !list(mod.names).includes(e?.name));
  }
  return out;
}

const without = (x, name) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== name));

// the whole of something that says only how it differs from another; null when that one isn't there
function copied(x, find, seen = new Set()) {
  if (!x._copy) return x;
  if (seen.has(x)) return null;
  seen.add(x);
  const from = find(x._copy);
  const original = from && copied(from, find, seen);
  if (!original) return null;
  return { ...without(original, "_versions"), ...without(x, "_copy"), entries: x.entries || changed(original.entries || [], x._copy._mod?.entries) };
}

const inText = (v) => JSON.stringify(String(v)).slice(1, -1);
const filled = (v, variables) => JSON.parse(JSON.stringify(v).replace(/\{\{(\w+)\}\}/g, (all, name) => (Object.hasOwn(variables, name) ? inText(variables[name]) : all)));

// the choices a species makes once for all ("Elf; Wood Elf Lineage"), as it would be with each
function versions(x) {
  const all = (x._versions || []).flatMap((v) => (v._abstract ? v._implementations.map((i) => ({ ...filled(v._abstract, i._variables || {}), ...without(i, "_variables") })) : [v]));
  const base = without(x, "_versions");
  const made = all.map((v) => ({ ...base, ...without(v, "_mod"), entries: v.entries || changed(base.entries || [], v._mod?.entries) }));
  return made.length > 1 ? made : [base, ...made]; // a single one is only a possible extra
}

// "Elf; Wood Elf Lineage" of the race Elf, "High" of its subrace, "Dragonborn (Black)" already whole;
// a race with brackets of its own, "Elf (Far)", gets it inside them
function fullName(race, name) {
  const open = race.endsWith(")") && `${race.slice(0, -1)}; `;
  if (!name || name === race || name.startsWith(`${race} (`) || (open && name.startsWith(open))) return name || race;
  if (open) return `${open}${name})`;
  return `${race} (${name.startsWith(`${race}; `) ? name.slice(race.length + 2) : name})`;
}

// what a race and its subrace both give; `parts` keeps the two apart, as both count
const ADDED = ["ability", "skillProficiencies", "languageProficiencies", "toolProficiencies", "weaponProficiencies", "armorProficiencies", "feats", "skillToolLanguageProficiencies", "traitTags"];

function joined(race, sub) {
  const own = sub.entries || [];
  const replaced = new Map(own.filter((e) => e?.data?.overwrite).map((e) => [e.data.overwrite, e]));
  const entries = (race.entries || []).map((e) => replaced.get(e?.name) || e);
  return {
    ...race,
    ...sub,
    name: fullName(race.name, sub.name),
    edition: sub.edition || race.edition,
    speed: sub.speed ?? race.speed,
    additionalSpells: sub.additionalSpells || race.additionalSpells,
    entries: [...entries, ...own.filter((e) => !entries.includes(e))],
    parts: Object.fromEntries(ADDED.map((name) => [name, [sub.overwrite?.[name] ? null : race[name], sub[name]].filter(Boolean)])),
  };
}

function allSpecies({ race: races = [], subrace: subraces = [] }) {
  const raceOf = new Map(races.map((r) => [key(r), r]));
  const subKey = (s) => [s.name, s.source, s.raceName, s.raceSource].join("|");
  const subOf = new Map(subraces.map((s) => [subKey(s), s]));
  const subs = subraces.map((s) => copied(s, (c) => subOf.get(subKey(c)))).filter(Boolean);
  return races
    .map((r) => copied(r, (c) => raceOf.get(key(c))))
    .filter(Boolean)
    .flatMap((r) => {
      const own = subs.filter((s) => s.raceName === r.name && s.raceSource === r.source);
      if (own.length) return own.flatMap(versions).map((s) => joined(without(r, "_versions"), s));
      return versions(r).map((v) => ({ ...joined(v, {}), name: fullName(r.name, v.name) }));
    });
}

// ---- what they give; each returns { value, unknown }

const addition = (a, b) => {
  const fixed = { ...a.fixed };
  for (const [id, n] of Object.entries(b.fixed)) fixed[id] = (fixed[id] || 0) + n;
  return { fixed, choose: [...a.choose, ...b.choose] };
};

function bonusOf({ choose, ...fixed }) {
  if (!Object.entries(fixed).every(([id, n]) => ABILITIES.includes(id) && Number.isInteger(n))) return null;
  if (!choose) return { fixed, choose: [] };
  const { from, weights } = choose.weighted || { from: choose.from, weights: Array(choose.count ?? 1).fill(choose.amount ?? 1) };
  const clear = Array.isArray(from) && from.every((id) => ABILITIES.includes(id)) && weights.length > 0 && weights.length <= from.length && weights.every(Number.isInteger);
  return clear ? { fixed, choose: [{ from, amounts: weights }] } : null;
}

// `lists`: what the race and the subrace say, each a list of alternatives
function bonusesOf(lists) {
  let out = [];
  for (const alternatives of lists) {
    const read = alternatives.map(bonusOf);
    if (read.includes(null)) return { value: [], unknown: ["ability"] };
    out = out.length ? out.flatMap((a) => read.map((b) => addition(a, b))) : read;
  }
  return { value: out, unknown: [] };
}

function skillsOf(alternatives) {
  const value = { fixed: [], choose: [] };
  const unknown = [];
  const lists = list(alternatives);
  if (lists.length > 1) unknown.push("skills: alternatives");
  for (const [name, v] of Object.entries(lists[0] || {})) {
    if (isSkill(name)) value.fixed.push(skillId(name));
    else if (name === "any") value.choose.push({ from: SKILLS.map(skillId), count: v });
    else if (name === "choose" && v.from?.every(isSkill)) value.choose.push({ from: v.from.map(skillId), count: v.count ?? 1 });
    else unknown.push(`skills: ${name}`);
  }
  return { value, unknown };
}

const some = (n, one, more) => `${n} ${n === 1 ? one : more} of your choice`;
const ANY = {
  any: (n, kind) => some(n, kind, `${kind}s`),
  anyStandard: (n) => some(n, "standard language", "standard languages"),
  anyLanguage: (n) => some(n, "language", "languages"),
  anyArtisansTool: (n) => some(n, "type of artisan's tools", "types of artisan's tools"),
  anyGamingSet: (n) => some(n, "gaming set", "gaming sets"),
  anyMusicalInstrument: (n) => some(n, "musical instrument", "musical instruments"),
};
const SAID = { anyArtisansTool: "Artisan's Tools", other: "another one (see the text)" };
const thing = (name) => SAID[name] || title(name.split("|")[0]);

// languages, tools or weapons in words
function proficiencyOf(alternatives, kind) {
  const unknown = [];
  const words = ([name, v]) => {
    if (Object.hasOwn(ANY, name) && Number.isInteger(v)) return ANY[name](v, kind);
    if (name === "choose" && v.from) return `${v.count ?? 1} of your choice: ${v.from.map(thing).join(", ")}`;
    if (name === "choose" && v.fromFilter) return some(v.count ?? 1, kind, `${kind}s`);
    if (v === true) return thing(name);
    unknown.push(`${kind}s: ${name}`);
    return null;
  };
  const read = list(alternatives).map((one) => Object.entries(one).map(words).filter(Boolean));
  return { value: read.length > 1 ? [read.map((r) => r.join(" + ")).join(", or ")] : read[0] || [], unknown };
}

function featsOf(alternatives, feats) {
  const value = { fixed: [], choose: [] };
  const unknown = [];
  const lists = list(alternatives);
  const words = ([ref, v]) => (ref === "anyFromCategory" ? `a ${list(v.category).map((c) => CATEGORIES[c] || c).join(" or ")} feat` : thing(ref));
  if (lists.length > 1) return { value, unknown: [`feats: ${lists.flatMap((one) => Object.entries(one).map(words)).join(" or ")}`] };
  for (const [ref, v] of Object.entries(lists[0] || {})) {
    const [named, source = ""] = ref.toLowerCase().split("|");
    const [name, note] = named.split("; ");
    const found = feats.find((f) => f.name.toLowerCase() === name && f.source.toLowerCase() === source);
    const category = ref === "anyFromCategory" && v.category?.length === 1 && CATEGORIES[v.category[0]];
    if (ref === "any") value.choose.push({ category: null, count: v });
    else if (category) value.choose.push({ category, count: v.count ?? 1 });
    else if (found) value.fixed.push({ name: found.name, source: found.source, ...(note && { note: title(note) }) });
    else unknown.push(`feats: ${ref}`);
  }
  return { value, unknown };
}

const armorOf = (alternatives) => {
  const names = Object.keys(list(alternatives)[0] || {});
  return { value: names.filter((n) => ARMOR.includes(n)), unknown: names.filter((n) => !ARMOR.includes(n)).map((n) => `armor: ${n}`) };
};

// 30 or { walk: 30, fly: true }; true = as fast as walking
function speedOf(speed) {
  if (speed === undefined) return { value: null, unknown: [] };
  const { walk, ...others } = typeof speed === "object" && speed ? speed : { walk: speed };
  if (!Number.isInteger(walk)) return { value: null, unknown: ["speed"] };
  const more = Object.entries(others).filter(([, v]) => v).map(([how, v]) => `${how} ${v === true ? walk : v}`);
  return { value: [walk, ...more].join(", "), unknown: [] };
}

// what is read from the race and from the subrace, put together
function both(lists, read) {
  const all = lists.map(read);
  const value = all.length ? all.map((r) => r.value).reduce((a, b) =>
    Array.isArray(a) ? [...a, ...b] : { fixed: [...new Set([...a.fixed, ...b.fixed])], choose: [...a.choose, ...b.choose] },
  ) : read(null).value;
  return { value, unknown: all.flatMap((r) => r.unknown) };
}

const featureName = (e) => e?.name && (e.data?.isFeature || /^feature:/i.test(e.name)) && e.name.replace(/^feature:\s*/i, "");
const equipmentText = (entries) => entries.flatMap((e) => (e?.type === "list" ? e.items : [])).find((i) => /^equipment/i.test(i?.name || ""))?.entry;

function origin(x, feats, isBackground) {
  const of = (name) => x.parts?.[name] || (x[name] ? [x[name]] : []);
  const read = {
    bonus: bonusesOf(of("ability")),
    skills: both(of("skillProficiencies"), skillsOf),
    feats: both(of("feats"), (f) => featsOf(f, feats)),
    languages: both(of("languageProficiencies"), (p) => proficiencyOf(p, "language")),
    tools: both(of("toolProficiencies"), (p) => proficiencyOf(p, "tool")),
    weapons: both(of("weaponProficiencies"), (p) => proficiencyOf(p, "weapon")),
    armor: both(of("armorProficiencies"), armorOf),
    speed: speedOf(x.speed),
  };
  const unknown = [...Object.values(read).flatMap((r) => r.unknown), ...(of("skillToolLanguageProficiencies").length ? ["skills or tools"] : [])];
  const { fixed, choose } = read.skills.value;
  const inText = of("traitTags").flat().includes("Skill Proficiency") && !x.overwrite?.skillProficiencies;
  if (inText && !fixed.length && !choose.length && !unknown.some((u) => u.startsWith("skills"))) unknown.push("skills");
  const entries = x.entries || [];
  const traits = isBackground ? entries.map(featureName) : entries.map((e) => e?.name).filter((n) => n && !NO_TRAIT.has(n.toLowerCase()));
  const equipment = isBackground && equipmentText(entries);
  return {
    name: x.name,
    source: x.source,
    edition: EDITIONS[x.edition] || "2014",
    ...Object.fromEntries(Object.entries(read).map(([name, r]) => [name, r.value])),
    traits: traits.filter(Boolean),
    ...(x.additionalSpells ? { spells: true } : {}),
    ...(equipment ? { equipment } : {}),
    ...(unknown.length ? { unknown } : {}),
  };
}

const byName = (a, b) => a.name.localeCompare(b.name) || a.source.localeCompare(b.source);
const unique = (all) => [...new Map(all.map((x) => [key(x), x])).values()];

function prepareOrigins({ races, backgrounds, feats }) {
  const species = unique(allSpecies(races).filter((r) => !r.parts.traitTags.flat().includes("NPC Race")));
  const all = backgrounds.background || [];
  const backgroundOf = new Map(all.map((b) => [key(b), b]));
  const known = unique(all.map((b) => copied(b, (c) => backgroundOf.get(key(c)))).filter(Boolean));
  return {
    species: species.map((s) => origin(s, feats, false)).sort(byName),
    backgrounds: known.map((b) => origin(b, feats, true)).sort(byName),
    texts: Object.fromEntries([...species.map((s) => [`species|${key(s)}`, s.entries || []]), ...known.map((b) => [`background|${key(b)}`, b.entries || []])]),
  };
}

// ---- what a class gives at level 1

function startOf(value) {
  const given = value("startingProficiencies") || {};
  const armor = list(given.armor).map((a) => ARMOR.find((kind) => shown(a.proficiency || a).toLowerCase().startsWith(kind)));
  const named = (s) => (/^\{@[^{}]*\}$/.test(s) ? title(shown(s)) : shown(s)); // a whole sentence stays as it is
  const weapon = (w) => (/^(simple|martial)$/.test(w) ? `${title(w)} weapons` : named(w));
  const equipment = value("startingEquipment");
  return {
    saves: list(value("proficiency")).filter((id) => ABILITIES.includes(id)),
    skills: skillsOf(given.skills).value,
    armor: [...new Set(armor.filter(Boolean))],
    weapons: list(given.weapons).map((w) => weapon(w.proficiency || w)),
    tools: list(given.tools).map(named),
    equipment: equipment?.entries || (equipment?.default ? [{ type: "list", items: equipment.default }] : null),
  };
}

module.exports = { prepareOrigins, startOf, skillsOf, proficiencyOf };
