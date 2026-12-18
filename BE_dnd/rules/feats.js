// Turns the 5etools feats into one line each for the index and one file with their texts.

const { featUses } = require("./uses");
const { kindsOf } = require("./kinds");
const { spellsByName } = require("./additional");

const CATEGORIES = { G: "General", O: "Origin", EB: "Epic Boon", D: "Dragonmark", DG: "Dark Gift", FS: "Fighting Style" };
const ABILITIES = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };

const AGAIN = /this feat (multiple times|more than once)/; // the 2014 feats have it only as text

const category = (code) => (code ? CATEGORIES[code.split(":")[0]] || code : null);
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const title = (s) => s.replace(/(^|[\s(-])(?!(?:of|the)\b)([a-z])/g, (_, before, c) => before + c.toUpperCase());
const plain = (s) => String(s).replace(/\{@\w+ ([^|{}]+)[^{}]*\}/g, "$1");
const any = (list, words) => list.map(words).join(" or ");

function proficiency(p) {
  const weapon = p.weapon || p.weaponGroup;
  if (weapon) return `${capital(weapon)} weapons`;
  if (p.armor) return p.armor === "shield" ? "Shield" : `${capital(p.armor)} armor`;
  return any([].concat(p.tool || Object.values(p)[0]), (t) => title(String(t)));
}

// Words for each kind of prerequisite; one we don't know is "Special".
const WORDS = {
  level: (l) => `Level ${l.level ?? l}+${l.class?.name ? ` ${l.class.name}` : ""}`,
  ability: (list) =>
    any(list, (a) => Object.entries(a).map(([id, score]) => `${ABILITIES[id]} ${score}`).join(" and ")),
  feat: (list) =>
    any(list, (ref) => {
      const [name, , shown] = ref.split("|");
      return title(shown || name);
    }),
  race: (list) => any(list, (r) => title(r.name) + (r.subrace ? ` (${r.subrace})` : "")),
  feature: (list) => any(list, plain),
  spellcasting: () => "Spellcasting",
  spellcasting2020: () => "Spellcasting",
  spellcastingFeature: () => "Spellcasting",
  proficiency: (list) => any(list, proficiency),
  background: (list) => `${any(list, (b) => b.name)} background`,
  campaign: (list) => `${any(list, plain)} campaign`,
  featCategory: (list) => `Any ${any(list, category)} feat`,
  exclusiveFeatCategory: (list) => `No other ${any(list, category)} feat`,
  otherSummary: (o) => plain(o.entry),
  other: plain,
};

// One alternative: its words, and as data what the sheet can judge (see unmet in the sheet's feats.js).
function need(prerequisite) {
  const { level, ability, feat } = prerequisite;
  return {
    text: Object.entries(prerequisite)
      .map(([kind, value]) => (Object.hasOwn(WORDS, kind) ? WORDS[kind](value) : "Special"))
      .join(", "),
    ...(level ? { level: level.level ?? level } : {}),
    ...(level?.class?.name ? { className: level.class.name } : {}),
    ...(ability ? { abilities: ability } : {}),
    ...(feat ? { feats: feat.map((ref) => ref.split("|")[0]) } : {}),
  };
}

function increase({ choose, max = 20, hidden, ...fixed }) {
  if (hidden) return null;
  if (choose?.entry) return choose.entry;
  const end = (amount) => `by ${amount}, to a maximum of ${max}.`;
  if (!choose) return Object.entries(fixed).map(([id, n]) => `Increase your ${ABILITIES[id]} score ${end(n)}`).join(" ");
  const names = choose.from.map((id) => ABILITIES[id]);
  const amount = choose.amount ?? 1;
  if (names.length === Object.keys(ABILITIES).length) return `Increase one ability score of your choice ${end(amount)}`;
  const listed = names.length < 3 ? names.join(" or ") : `${names.slice(0, -1).join(", ")}, or ${names.at(-1)}`;
  return `Increase your ${listed} score ${end(amount)}`;
}

// The ability score a feat raises: one of `from`.
function gainOf(feat) {
  const gain = (feat.ability || []).find((a) => !a.hidden);
  if (!gain) return null;
  const { choose, max = 20, ...fixed } = gain;
  if (choose) return { from: choose.from, amount: choose.amount ?? 1, max };
  const [[id, amount]] = Object.entries(fixed);
  return { from: [id], amount, max };
}

// The books print the increase as a part of the text; the dataset has it only as data.
function entries(feat) {
  const gains = (feat.ability || []).map(increase).filter(Boolean);
  const text = feat.entries || [];
  return gains.length ? [{ type: "entries", name: "Ability Score Increase", entries: gains }, ...text] : text;
}

// the player picks only some of the spells in their data
const PICKED = new Set(["Rune Shaper"]);

function prepareFeats(feats) {
  const list = feats
    .map((f) => ({ ...f, uses: featUses(f), kinds: kindsOf(f.name, f.entries), always: PICKED.has(f.name) ? [] : spellsByName(f.additionalSpells) }))
    .map((f) => ({
      name: f.name,
      source: f.source,
      edition: f.category ? "2024" : "2014", // only the 2024 rules sort feats into categories
      category: category(f.category),
      ...(f.repeatable || AGAIN.test(JSON.stringify(f.entries)) ? { repeatable: true } : {}),
      ...(f.prerequisite?.length ? { needs: f.prerequisite.map(need) } : {}),
      ...(gainOf(f) ? { gain: gainOf(f) } : {}),
      ...(f.uses.length ? { uses: f.uses } : {}),
      ...(f.kinds.length ? { kinds: f.kinds } : {}),
      ...(f.always.length ? { always: f.always } : {}),
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.source.localeCompare(b.source));
  return { list, texts: Object.fromEntries(feats.map((f) => [`${f.name}|${f.source}`, entries(f)])) };
}

module.exports = { prepareFeats, CATEGORIES };
