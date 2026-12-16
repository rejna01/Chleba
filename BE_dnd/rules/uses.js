// What has a limited number of uses: from the class table, the hand-written resources.json,
// or the common wordings of the rules text. Only numbers and names, for the sheet to count.

const RESOURCES = require("./resources.json");

const plain = (s) => {
  let text = String(s);
  // a tag's shown words are its third part, else the first; only the first in a filter
  for (let before = null; before !== text; ) {
    before = text;
    text = text.replace(/\{@(\w+) ([^|{}]*)(?:\|[^|{}]*(?:\|([^|{}]*))?[^{}]*)?\}/g, (_, tag, first, shown) => (tag !== "filter" && shown) || first);
  }
  return text;
};

// ---- the class table ----

const number = (cell) => (/^unlimited$/i.test(cell) ? -1 : Number.parseInt(plain(cell?.value ?? cell), 10) || 0);

function tablesOf(groups = [], progression, edition) {
  const slots = groups.find((g) => g.rowsSpellProgression)?.rowsSpellProgression;
  const columns = groups.flatMap((g) => (g.colLabels || []).map((label, i) => ({ label: plain(label), cells: (g.rows || []).map((r) => r[i]) })));
  const cellsOf = (label) => columns.find((c) => c.label === label)?.cells;
  const out = {};
  if (slots) Object.assign(out, { caster: progression, slots });
  if (progression === "pact" && cellsOf("Slot Level")) {
    const levels = cellsOf("Slot Level");
    out.pact = cellsOf("Spell Slots").map((n, i) => [number(n), number(levels[i])]);
  }
  const resources = columns
    .filter((c) => Object.hasOwn(RESOURCES.columns, c.label))
    .map((c) => {
      const { name, rest } = RESOURCES.columns[c.label];
      return { name: name || c.label, max: { levels: c.cells.map(number) }, rest: rest[edition] || rest["2024"] };
    });
  if (resources.length) out.resources = resources;
  return out;
}

// the features a counted column of this table is about ("Rages": Rage)
const countedFeatures = (resources = []) =>
  new Set(
    Object.entries(RESOURCES.columns).flatMap(([label, c]) => (resources.some((r) => r.name === (c.name || label)) ? c.of : [])),
  );

// ---- the wordings ----

const REST = String.raw`(?:finish(?:es)?|completes?|starts?|after) (?:a|an|your next|another|\d*d\d) (short rest or (?:a )?long|short or long|long or short|short|long) rest`;
const YOU = "(?:you|he or she)";
const WORDS = { once: 1, one: 1, twice: 2, two: 2, three: 3, four: 4, five: 5, six: 6 };
const ABILITIES = "Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma";
const re = (s) => new RegExp(s, "i");

const ONCE = [
  re(String.raw`\bonce\b.*\b(?:can't|cannot|must)\b.*${REST}`),
  re(String.raw`\b(?:can't|cannot)\b.*\b(?:again|it|feature|benefit)\b.* until ${YOU} ${REST}`),
  re(String.raw`\bmust ${REST} before\b`),
  re(String.raw`\bagain, you must ${REST}`),
  re(String.raw`\bregain the ability to\b.*${REST}`),
];
const REGAIN = re(String.raw`\b(?:regain|restore)s?\b.*${REST}`);
const NOT_A_USE = [
  /\b(?:on|with) (?:it|that|them|the same|the creature|the target|the attacker)\b.* again until/i,
  /\b(?:creature|target)\b[^,]*(?:can't|cannot)/i,
  /\b(?:last|lasts|remains?)\b[^,]* until/i,
  /\bexpended (?:[\w]+ )?slots?\b/i,
  /\bhit points? (?:when|whenever)\b/i,
];

const restOf = (sentence) => (/short/i.test(re(REST).exec(sentence)[1]) ? "short" : "long");

// { max, name } from "a number of times equal to …", "three times", "a number of Luck Points equal to …"
function amountIn(text) {
  const equal = re(String.raw`number of ((?:[\w'’]+ ){1,4}?)equal to (twice |1 \+ |one plus )?(?:your )?(?:(proficiency)|(${ABILITIES}) modifier)([^.]*)`).exec(text);
  if (equal) {
    const [, what, times, prof, ability, rest] = equal;
    const named = /\b(?:points|dice)\b/i.test(what) ? { name: what.trim() } : {};
    if (prof) return { max: { prof: /twice/i.test(times || "") ? 2 : 1 }, ...named };
    const max = { ability: ability.slice(0, 3).toLowerCase() };
    if (times && !/twice/i.test(times)) max.plus = 1;
    if (/minimum/i.test(rest)) max.min = 1;
    return { max, ...named };
  }
  const points = re(String.raw`\byou (?:have|gain) (${Object.keys(WORDS).join("|")}|\d+) ((?:[\w'’]+ ){0,3}(?:points|dice))`).exec(text);
  if (points) return { max: { n: WORDS[points[1].toLowerCase()] || Number(points[1]) }, name: points[2] };
  const count = re(String.raw`\b(${Object.keys(WORDS).join("|")}) uses of\b`).exec(text);
  if (count) return { max: { n: WORDS[count[1].toLowerCase()] } };
  const times = re(String.raw`\b(once|twice|(${Object.keys(WORDS).join("|")}) times)\b`).exec(text);
  return times ? { max: { n: WORDS[(times[2] || times[1]).toLowerCase()] } } : null;
}

const capitals = (name) => name.replace(/(^|\s)[a-z]/g, (c) => c.toUpperCase());

function useIn(text) {
  const sentences = plain(text).replace(/’/g, "'").split(/(?<=[.!?:])\s+/);
  for (let i = 0; i < sentences.length; i++) {
    const s = sentences[i];
    if (!re(REST).test(s) || NOT_A_USE.some((no) => no.test(s))) continue;
    if (REGAIN.test(s) && !/regain the ability|\bagain until\b/i.test(s)) {
      const oneShort = /\b(?:regain|restore)s? one\b.*short rest/i.test(s) && /\ball\b.*long rest/i.test(sentences.slice(i, i + 2).join(" "));
      // the number is in the same sentence, or the last one before it that has one
      const amount = sentences.slice(0, i + 1).reverse().map(amountIn).find(Boolean);
      if (amount) return { ...amount, ...(amount.name && { name: capitals(amount.name) }), rest: oneShort ? "one-short" : restOf(s) };
    } else if (ONCE.some((yes) => yes.test(s))) {
      const several = /\bused? (?:it|this \w+) (twice|\w+ times)/i.exec(s);
      // each of two spells has its own use
      const both = /\b(?:either|each|both|two)\b[^,]* spells?\b/i.test(s) && !/this feature/i.test(s);
      return { ...((several && amountIn(several[1])) || { max: { n: both ? 2 : 1 } }), rest: restOf(s) };
    }
  }
  return null;
}

// "options" in the dataset are also lists of everything a feature gives; the words before tell
const isChoice = (before) => typeof before !== "string" || /\b(?:choose|choice|choices|options?|one of|select)\b/i.test(before);

// The text of a feature by its named parts, without what the player may not have picked.
function partsOf(name, entries) {
  const parts = [{ name, text: "" }];
  const add = (part, e) => {
    if (typeof e === "string") part.text += ` ${e}`;
    else if (Array.isArray(e)) e.forEach((x, i) => (x?.type === "options" && isChoice(e[i - 1]) ? null : add(part, x)));
    else if (e && typeof e === "object" && e.type !== "table") {
      const own = e.name && (e.entries || e.entry) ? { name: plain(e.name).replace(/[.:]$/, ""), text: "" } : part;
      if (own !== part) parts.push(own);
      [e.entries, e.entry, e.items].forEach((x) => x !== undefined && add(own, x));
    }
  };
  add(parts[0], entries);
  return parts;
}

function usesOf(name, entries) {
  const found = partsOf(name, entries).flatMap((part) => {
    const use = useIn(part.text.trim());
    return use ? [{ name: use.name || part.name, named: Boolean(use.name), max: use.max, rest: use.rest }] : [];
  });
  const byName = new Map();
  for (const u of found) if (!byName.has(u.name)) byName.set(u.name, u);
  return [...byName.values()].map((u) => ({
    name: byName.size === 1 && !u.named ? name : u.name,
    max: u.max,
    rest: u.rest,
    text: true,
  }));
}

// ---- the hand-written file ----

const listOf = (use, name) => (use ? [use].flat().map((u) => ({ name, ...u })) : []);

// the uses it gives for a feature ([] = none), or undefined when it doesn't say
function handWritten(hand, owner, edition, feature) {
  for (const o of [owner, "*"])
    for (const e of [edition, "*"]) {
      const key = `${o}|${e}|${feature}`;
      if (!Object.hasOwn(hand.features, key)) continue;
      handWritten.used?.add(key); // check.mjs looks for keys that name nothing
      const use = hand.features[key];
      return listOf(use, feature);
    }
  return undefined;
}

const featureUses = (owner, edition, name, entries, counted) =>
  handWritten(RESOURCES, owner, edition, name) ?? (counted.has(name) ? [] : usesOf(name, entries));

const featUses = (feat) => {
  const key = `${feat.name}|${feat.source}`;
  if (!Object.hasOwn(RESOURCES.feats, key)) return usesOf(feat.name, feat.entries || []);
  handWritten.used?.add(key);
  return listOf(RESOURCES.feats[key], feat.name);
};

module.exports = { plain, partsOf, tablesOf, countedFeatures, usesOf, handWritten, featureUses, featUses, RESOURCES };
