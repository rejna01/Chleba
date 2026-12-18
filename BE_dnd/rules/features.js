// Features of every class with their whole text: copies, references and options resolved, so the
// sheet only has to pick levels and draw them.

const { EDITIONS, classValues } = require("./prepare");
const { tablesOf, countedFeatures, featureUses } = require("./uses");
const { kindsOf } = require("./kinds");
const { spellsByLevel } = require("./additional");
const { startOf } = require("./origins");

const lower = (parts) => parts.map((p) => String(p ?? "").toLowerCase()).join("|");
const part = (ref, i, otherwise) => ref.split("|")[i] || otherwise;

// How many spells are prepared: by level, or level (or half of it) + modifier. Classes of the 2014 rules
// that know their spells have no such number.
function preparedOf({ progression, formula, known }, edition) {
  if (progression) return progression;
  const found = /^<\$level\$>( \/ 2)? \+ <\$(\w{3})_mod\$>$/.exec(formula ?? "");
  if (found) return { half: Boolean(found[1]), ability: found[2] };
  return edition === "2024" ? known : undefined;
}

// what a class or a subclass says about spells; `value(name)` reads it
function spellsOf(value, edition) {
  const prepared = preparedOf({ progression: value("preparedSpellsProgression"), formula: value("preparedSpells"), known: value("spellsKnownProgression") }, edition);
  const always = spellsByLevel(value("additionalSpells"));
  const ability = value("spellcastingAbility");
  return { ...(prepared && { prepared }), ...(always.length && { always }), ...(ability && { ability }) };
}

const classFile = (name, source) => `${name}-${source}`.toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".json";

// "Style|Ranger||2|TCE"; no class source is PHB, no own source is the class's
function classRef(ref) {
  const owner = part(ref, 2, "PHB");
  return { name: part(ref, 0), cls: part(ref, 1), owner, level: Number(part(ref, 3)), source: part(ref, 4, owner) };
}
// "Gift|Ranger||Drake|FTD|3"
function subclassRef(ref) {
  const owner = part(ref, 4, "PHB");
  return {
    name: part(ref, 0), cls: part(ref, 1), clsSource: part(ref, 2, "PHB"), short: part(ref, 3), owner,
    level: Number(part(ref, 5)), source: part(ref, 6, owner),
  };
}
const classKey = (r) => lower([r.name, r.cls, r.owner, r.level, r.source]);
const subclassKey = (r) => lower([r.name, r.cls, r.clsSource, r.short, r.owner, r.level, r.source]);

const REFS = new Set(["refClassFeature", "refSubclassFeature", "refOptionalfeature"]);
const LEVEL_NOTE = /^\{@i \d+(st|nd|rd|th)-level .* feature\}$/i;

function prepareClasses({ classFiles, optionalFeatures }) {
  const every = (name) => classFiles.flatMap((f) => f[name] || []);
  const { all, value } = classValues(classFiles);
  const classFeatures = new Map(
    every("classFeature").map((f) => [
      classKey({ name: f.name, cls: f.className, owner: f.classSource, level: f.level, source: f.source }), f,
    ]),
  );
  const ownKey = (f) =>
    subclassKey({
      name: f.name, cls: f.className, clsSource: f.classSource, short: f.subclassShortName,
      owner: f.subclassSource, level: f.level, source: f.source,
    });
  const subclassFeatures = new Map(every("subclassFeature").map((f) => [ownKey(f), f]));
  const subKey = (s) => lower([s.name, s.source, s.className, s.classSource]);
  const subclasses = new Map(every("subclass").map((s) => [subKey(s), s]));
  const options = new Map((optionalFeatures.optionalfeature || []).map((o) => [lower([o.name, o.source]), o]));

  function entriesOf(feature, seen = new Set()) {
    if (feature.entries || !feature._copy || seen.has(feature)) return feature.entries || [];
    seen.add(feature);
    const original = subclassFeatures.get(ownKey(feature._copy));
    const entries = [...(original ? entriesOf(original, seen) : [])];
    for (const mod of [feature._copy._mod?.entries || []].flat())
      if (mod.mode === "replaceArr" && Number.isInteger(mod.replace?.index))
        entries.splice(mod.replace.index, 1, ...[mod.items].flat());
    return entries;
  }

  function target(entry) {
    if (entry.type === "refClassFeature") return [entry.classFeature, classFeatures.get(classKey(classRef(entry.classFeature)))];
    if (entry.type === "refSubclassFeature")
      return [entry.subclassFeature, subclassFeatures.get(subclassKey(subclassRef(entry.subclassFeature)))];
    const ref = entry.optionalfeature;
    return [ref, options.get(lower([part(ref, 0), part(ref, 1, "PHB")]))];
  }

  // Text with every reference replaced by what it names; `path` stops one that contains itself.
  function resolve(entry, path) {
    if (Array.isArray(entry)) return entry.map((e) => resolve(e, path));
    if (!entry || typeof entry !== "object") return entry;
    if (entry.type === "refFeat") return `{@feat ${entry.feat}}`;
    if (REFS.has(entry.type)) {
      const [ref, found] = target(entry);
      const name = entry.name || found?.name || part(ref, 0);
      if (!found || path.includes(found)) return { type: "entries", name, entries: [], unresolved: true };
      const level = found.prerequisite?.map((p) => p.level?.level ?? p.level).find(Number.isInteger);
      return {
        type: "entries",
        name,
        ...(level ? { minLevel: level } : {}),
        entries: resolve(withoutLevelNote(entriesOf(found)), [...path, found]),
      };
    }
    return Object.fromEntries(Object.entries(entry).map(([k, v]) => [k, resolve(v, path)]));
  }
  const withoutLevelNote = (entries) => entries.filter((e) => typeof e !== "string" || !LEVEL_NOTE.test(e));
  const hasChoice = (e) =>
    Array.isArray(e) ? e.some(hasChoice) : Boolean(e && typeof e === "object") && (e.type === "options" || e.type === "refFeat" || Object.values(e).some(hasChoice));

  function feature(ref, found, entries) {
    return {
      name: found?.name || ref.name,
      level: ref.level,
      source: ref.source,
      ...(ref.source.toLowerCase() === ref.owner.toLowerCase() ? {} : { extra: true }),
      ...(found?.isClassFeatureVariant ? { optional: true } : {}),
      ...(hasChoice(entries) ? { choose: true } : {}),
      entries: resolve(entries, found ? [found] : []),
    };
  }

  // One line of a subclass. `intro`: the features its text only lists become lines of their own.
  // They are never below its level: an old subclass of a 2024 class starts later than it says.
  function subclassLines(text, intro, from = 0) {
    const ref = subclassRef(text);
    ref.level = Math.max(ref.level, from);
    const found = subclassFeatures.get(subclassKey(subclassRef(text)));
    const entries = found ? withoutLevelNote(entriesOf(found)) : [];
    const isLine = (e) => intro && e?.type === "refSubclassFeature";
    const listed = entries.filter(isLine);
    const own = entries.filter((e) => !isLine(e));
    return [
      ...(own.length || !listed.length ? [feature(ref, found, own)] : []),
      ...listed.flatMap((e) => subclassLines(e.subclassFeature, false, ref.level)),
    ];
  }
  const byLevel = (list) => list.sort((a, b) => a.level - b.level); // stable: the book's order stays

  // what a copied subclass doesn't say itself
  function subValue(s, name) {
    const seen = new Set();
    for (let from = s; from && !seen.has(from); from = from._copy && subclasses.get(subKey(from._copy))) {
      if (from[name] !== undefined) return from[name];
      seen.add(from);
    }
    return undefined;
  }

  // optional features don't count: the sheet can't know whether the player has them
  const withUses = (features, owner, edition, counted) =>
    features.map((f) => {
      const uses = f.optional ? [] : featureUses(owner, edition, f.name, f.entries, counted);
      const kinds = f.optional ? [] : kindsOf(f.name, f.entries);
      return { ...f, ...(uses.length && { uses }), ...(kinds.length && { kinds }) };
    });

  function subclassDetail(s, classEdition, counted) {
    // an older subclass can be played with a newer class
    const edition = EDITIONS[subValue(s, "edition")] || classEdition;
    const refs = subValue(s, "subclassFeatures");
    const tables = tablesOf(subValue(s, "subclassTableGroups"), subValue(s, "casterProgression"), edition);
    const all = new Set([...counted, ...countedFeatures(tables.resources)]);
    const features = withUses(byLevel((refs || []).flatMap((r) => subclassLines(r, true))), s.name, edition, all);
    return { name: s.name, short: s.shortName || s.name, source: s.source, ...tables, ...spellsOf((name) => subValue(s, name), edition), features };
  }

  const out = new Map();
  for (const c of all) {
    if (value(c, "isSidekick")) continue;
    const refs = value(c, "classFeatures") || [];
    const gain = refs.find((f) => f.gainSubclassFeature);
    const file = classFile(c.name, c.source);
    const edition = EDITIONS[value(c, "edition")] || null;
    const tables = tablesOf(value(c, "classTableGroups"), value(c, "casterProgression"), edition);
    const counted = countedFeatures(tables.resources);
    if (out.has(file)) throw new Error(`Two classes would be saved as ${file}`);
    out.set(file, {
      name: c.name,
      source: c.source,
      edition,
      hd: value(c, "hd")?.faces ?? null,
      ...tables,
      ...spellsOf((name) => value(c, name), edition),
      start: startOf((name) => value(c, name)),
      subclassLevel: gain ? classRef(gain.classFeature).level : null,
      features: withUses(byLevel(
        refs.flatMap((f) => {
          const ref = classRef(f.classFeature || f);
          const found = classFeatures.get(classKey(ref));
          const entries = found ? withoutLevelNote(entriesOf(found)) : [];
          if (!f.gainSubclassFeature) return [feature(ref, found, entries)];
          // only marks where subclass features go, but may hold rules, e.g. for oath spells
          const rules = entries.findIndex((e) => typeof e !== "string");
          return rules < 0 ? [] : [feature(ref, found, entries.slice(rules))];
        }),
      ), c.name, edition, counted),
      subclasses: every("subclass").filter((s) => s.className === c.name && s.classSource === c.source).map((s) => subclassDetail(s, edition, counted)),
    });
  }
  return out;
}

module.exports = { prepareClasses, classFile };
