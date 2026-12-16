// Creatures written as "the same as that one, but …" put together into whole ones.

const ABILITY = {
  athletics: "str", acrobatics: "dex", "sleight of hand": "dex", stealth: "dex", arcana: "int", history: "int",
  investigation: "int", nature: "int", religion: "int", "animal handling": "wis", insight: "wis", medicine: "wis",
  perception: "wis", survival: "wis", deception: "cha", intimidation: "cha", performance: "cha", persuasion: "cha",
};
const SIZES = ["T", "S", "M", "L", "H", "G"];
const TEXT_PARTS = [
  "trait", "action", "bonus", "reaction", "legendary", "mythic", "spellcasting", "legendaryHeader", "mythicHeader", "reactionHeader",
];
// what only the original itself is
const NOT_COPIED = new Set(["familiar", "variant", "legendaryGroup", "environment", "page", "_versions"]);

const key = (x) => `${x.name}|${x.source}`.toLowerCase();
const all = (x) => (x === undefined ? [] : [x].flat());
const modifier = (c, ability) => Math.floor((c[ability] - 10) / 2);
const signed = (n) => (n < 0 ? String(n) : `+${n}`);
const crNumber = (cr) => {
  const [a, b] = String(cr?.cr ?? cr ?? 0).split("/").map(Number);
  return b ? a / b : a || 0;
};
const proficiency = (c) => Math.max(2, 2 + Math.floor((Math.ceil(crNumber(c.cr)) - 1) / 4));

// every text under the given keys, or under any
function eachText(x, change, keys) {
  if (typeof x === "string") return change(x);
  if (Array.isArray(x)) return x.map((e) => eachText(e, change, keys));
  if (!x || typeof x !== "object") return x;
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, !keys || keys.has(k) ? eachText(v, change, keys) : v]));
}

// parts outside {@tags} only: those hold names of things, not words
function outsideTags(text, change) {
  let out = "";
  let plain = "";
  for (let i = 0; i < text.length; ) {
    if (!text.startsWith("{@", i)) {
      plain += text[i++];
      continue;
    }
    let depth = 0;
    let end = i;
    do {
      if (text[end] === "{") depth += 1;
      if (text[end] === "}") depth -= 1;
      end += 1;
    } while (depth && end < text.length);
    out += change(plain) + text.slice(i, end);
    plain = "";
    i = end;
  }
  return out + change(plain);
}

const TEXT_KEYS = new Set(["entries", "entry", "items", "headerEntries", "footerEntries", "rows"]);
function replaceText(x, { replace, with: to, flags = "", props, tagInsensitive }) {
  const re = new RegExp(replace, `g${flags.replace("g", "")}`);
  const change = (s) => (tagInsensitive ? s.replace(re, to) : outsideTags(s, (t) => t.replace(re, to)));
  return eachText(x, change, props ? new Set(props.map(String)) : TEXT_KEYS);
}

function placeOf(list, find, force) {
  const i = Number.isInteger(find?.index) ? find.index : list.findIndex((x) => (x?.name ?? x) === find);
  if (i >= 0 && i < list.length) return i;
  if (force) return -1;
  throw new Error(`nothing is called ${JSON.stringify(find)}`);
}
const without = (list, names, force) =>
  names.reduce((rest, name) => {
    const i = placeOf(rest, name, force);
    return i < 0 ? rest : rest.toSpliced(i, 1);
  }, list);

// a change in each list of spells: { will: […], daily: { "1e": […] }, spells: { 1: … } }
function changeSpells(c, mod, change) {
  const cast = c.spellcasting?.[0];
  if (!cast) throw new Error("no spells to change");
  if (mod.will) cast.will = change(cast.will || [], mod.will);
  for (const part of ["daily", "rest", "restLong"])
    for (const [k, v] of Object.entries(mod[part] || {})) cast[part] = { ...cast[part], [k]: change(cast[part]?.[k] || [], v) };
  for (const [level, v] of Object.entries(mod.spells || {})) {
    const own = cast.spells?.[level] || { spells: [] };
    cast.spells = { ...cast.spells, [level]: { ...own, ...(Array.isArray(v) ? {} : v), spells: change(own.spells, v.spells || v) } };
  }
}

// changes of the whole creature
const WHOLE = {
  setProp(c, { prop, value }) {
    const names = prop.split(".");
    const last = names.pop();
    const owner = names.reduce((x, n) => (x[n] ??= {}), c);
    if (value === null) delete owner[last];
    else owner[last] = value;
  },
  addSkills(c, { skills }) {
    c.skill = { ...c.skill };
    for (const [name, times] of Object.entries(skills)) {
      const n = modifier(c, ABILITY[name]) + times * proficiency(c);
      if (!(Number(c.skill[name]) >= n)) c.skill[name] = signed(n);
    }
  },
  addSenses(c, { senses }) {
    for (const { type, range } of all(senses)) {
      const old = (c.senses || []).find((s) => s.startsWith(type));
      if (old && Number(/\d+/.exec(old)?.[0]) >= range) continue;
      c.senses = [...(c.senses || []).filter((s) => s !== old), `${type} ${range} ft.`];
    }
  },
  addSpells: (c, mod) => changeSpells(c, mod, (list, added) => [...list, ...added]),
  removeSpells: (c, mod) => changeSpells(c, mod, (list, removed) => without(list, removed)),
  replaceSpells: (c, mod) =>
    changeSpells(c, mod, (list, changes) => changes.reduce((l, x) => l.toSpliced(placeOf(l, x.replace), 1, ...all(x.with)), list)),
  maxSize(c, { max }) {
    c.size = [...new Set(c.size.map((s) => SIZES[Math.min(SIZES.indexOf(s), SIZES.indexOf(max))]))];
  },
  scalarMultXp() {}, // the sheet doesn't show XP
};

const addNumber = (re, n) => (s) => s.replace(re, (_, tag, old) => `{@${tag} ${Number(old) + n}}`);

// changes of one of its parts: the old value -> the new one
const PART = {
  appendArr: (old, { items }) => [...(old || []), ...all(items)],
  prependArr: (old, { items }) => [...all(items), ...(old || [])],
  insertArr: (old, { index, items }) => (old || []).toSpliced(index, 0, ...all(items)),
  appendIfNotExistsArr: (old, { items }) => {
    const has = new Set((old || []).map((x) => JSON.stringify(x)));
    return [...(old || []), ...all(items).filter((x) => !has.has(JSON.stringify(x)))];
  },
  replaceArr: (old, { replace, items }) => (old || []).toSpliced(placeOf(old || [], replace), 1, ...all(items)),
  removeArr: (old, { names, items, force }) => without(old || [], all(names ?? items), force),
  replaceTxt: (old, mod) => old && replaceText(old, mod),
  scalarAddHit: (old, { scalar }) => old && eachText(old, addNumber(/\{@(hit) ([-+]?\d+)\}/g, scalar)),
  scalarAddDc: (old, { scalar }) => old && eachText(old, addNumber(/\{@(dc) (\d+)\}/g, scalar)),
  scalarMultProp: (old, { prop, scalar, floor }) => old && { ...old, [prop]: floor ? Math.floor(old[prop] * scalar) : old[prop] * scalar },
  prefixSuffixStringProp: (old, { prop, prefix = "", suffix = "" }) => old && { ...old, [prop]: `${prefix}${old[prop]}${suffix}` },
  scalarAddProp: (old, { prop, scalar }) =>
    old && Object.fromEntries(Object.entries(old).map(([k, v]) => [k, prop === "*" || prop === k ? signed(Number(v) + scalar) : v])),
};

function applyMod(c, where, mod) {
  if (mod === "remove") {
    delete c[where];
    return;
  }
  const known = where === "_" ? WHOLE[mod.mode] : PART[mod.mode];
  if (!known) throw new Error(`unknown change ${mod.mode}`);
  if (where === "_") {
    known(c, mod);
    return;
  }
  for (const part of where === "*" ? TEXT_PARTS.filter((p) => c[p]) : [where]) {
    const next = known(c[part], mod);
    if (next !== undefined) c[part] = next;
  }
}

// the words and numbers templates leave for the creature: "<$title_short_name$>", "<$spell_dc__int$>"
function fillIn(text, c) {
  const plain = typeof c.shortName === "string" ? c.shortName : c.name.split(/[,(]/)[0].trim();
  const own = c.shortName ? plain : plain.split(" ")[0];
  const short = c.isNamedCreature || c.isNpc ? own : `the ${plain.toLowerCase()}`;
  return text.replace(/<\$(\w+?)(?:__([\d.+]*)(str|dex|con|int|wis|cha))?\$>/g, (whole, what, number, ability) => {
    if (what === "short_name") return short;
    if (what === "title_short_name") return short[0].toUpperCase() + short.slice(1);
    if (!ability) return whole;
    const mod = modifier(c, ability);
    if (what === "spell_dc") return String(8 + proficiency(c) + mod);
    if (what === "to_hit") return signed(proficiency(c) + mod);
    if (what === "damage_mod") return mod ? ` ${mod < 0 ? "-" : "+"} ${Math.abs(mod)}` : "";
    if (what === "damage_avg") return String(Math.floor(parseFloat(number) + mod));
    return whole;
  });
}

// Templates are copies of each other too, but keep their "<$…$>" for the creature.
function templateFinder(templates) {
  const byKey = new Map(templates.map((t) => [key(t), t]));
  const find = (ref) => {
    const t = byKey.get(key(ref));
    if (!t) throw new Error(`no template ${ref.name} ${ref.source}`);
    if (!t._copy) return t;
    const whole = structuredClone({ ...find(t._copy), name: t.name, source: t.source });
    for (const [where, mods] of Object.entries(t._copy._mod || {})) for (const mod of all(mods)) applyMod(whole, where, structuredClone(mod));
    return whole;
  };
  return find;
}

// -> { creatures: whole ones, failed: [{ name, source, why }] }
function resolveCopies(creatures, templates) {
  const byKey = new Map(creatures.map((c) => [key(c), c]));
  const findTemplate = templateFinder(templates);
  const done = new Map();

  const solve = (x, path) => {
    if (!x._copy) return x;
    if (done.has(x)) return done.get(x);
    if (path.includes(x)) throw new Error("a circle of copies");
    const from = byKey.get(key(x._copy));
    if (!from) throw new Error(`no original ${x._copy.name} ${x._copy.source}`);
    const { _copy: rules, ...own } = x;
    const taken = Object.entries(solve(from, [...path, x])).filter(([k]) => !NOT_COPIED.has(k) || rules._preserve?.[k]);
    const used = (rules._templates || []).map(findTemplate);
    const roots = used.map((t) => t.apply?._root || {});
    const c = structuredClone(Object.assign({}, Object.fromEntries(taken), ...roots, own));
    for (const changes of [rules._mod, ...used.map((t) => t.apply?._mod)])
      for (const [where, mods] of Object.entries(changes || {}))
        for (const mod of all(mods)) applyMod(c, where, structuredClone(mod));
    for (const k of Object.keys(c)) if (c[k] === null) delete c[k];
    const whole = eachText(c, (s) => fillIn(s, c));
    if (JSON.stringify(whole).includes("<$")) throw new Error("a word left to fill in");
    done.set(x, whole);
    return whole;
  };

  const whole = [];
  const failed = [];
  for (const c of creatures) {
    try {
      whole.push(solve(c, []));
    } catch (err) {
      failed.push({ name: c.name, source: c.source, why: err.message });
    }
  }
  return { creatures: whole, failed };
}

module.exports = { resolveCopies };
