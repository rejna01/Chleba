// What the character can do in a turn: the lines of the cheat sheet by the kind of action.

import { tickedBooks } from "../rules/books.js";
import { featureLevels } from "../rules/features.js";
import { KINDS } from "./cheatList.js";

// The actions everyone has, as they are called in the rules data.
export const BASIC = {
  2024: {
    action: ["Attack", "Dash", "Disengage", "Dodge", "Help", "Hide", "Influence", "Magic", "Ready", "Search", "Study", "Utilize", "Escape a Grapple"],
    bonus: ["Two-Weapon Fighting"],
    reaction: ["Opportunity Attack"],
  },
  2014: {
    action: ["Attack", "Dash", "Disengage", "Dodge", "Grapple", "Help", "Hide", "Ready", "Search", "Shove", "Use an Object", "Escape a Grapple", "Stabilize a Creature"],
    bonus: ["Two-Weapon Fighting"],
    reaction: ["Opportunity Attack"],
  },
};

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const plain = (name) => String(name).replace(/\{@\w+ ([^|{}]+)[^{}]*\}/g, "$1").replace(/[.:]$/, "");

// names in lists the player picks only some of
const toPick = (entries) =>
  entries.flatMap((e) => {
    if (!e || typeof e !== "object") return [];
    const inside = [e.entries, e.entry, e.items].flat().filter((x) => x !== undefined);
    return e.type === "options" && e.count ? inside.map((x) => plain(x?.name ?? "")) : toPick(inside);
  });
const words = (text) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

// the text of a feature's named part, null if it isn't there
function partOf(entries, name) {
  for (const e of entries) {
    if (!e || typeof e !== "object") continue;
    const inside = [e.entries, e.entry, e.items].flat().filter((x) => x !== undefined);
    if (e.name && same(plain(e.name), name)) return inside;
    const found = partOf(inside, name);
    if (found) return found;
  }
  return null;
}

// Uses left, when the Resources box counts them: of the part, or of the whole feature.
function usesOf(resources, names) {
  const counted = resources.filter((r) => !r.hidden && Number.isFinite(r.max));
  const r = names.map((name) => counted.find((c) => same(c.name, name))).find(Boolean);
  return r ? { left: r.max - r.used, max: r.max } : {};
}

function abilities({ picks, details, feats, index, values, resources }) {
  const ticked = index && tickedBooks(values, index);
  const features = picks.flatMap((pick, i) => {
    const detail = details[i];
    if (!detail || typeof detail !== "object") return [];
    return featureLevels(detail, pick, ticked)
      .filter((l) => !l.ahead)
      .flatMap((l) => l.items)
      .map((item) => ({ ...item, owner: item.ofSubclass ? detail.subclass.name : detail.name }));
  });
  // the player's texts and notes, not this list itself
  const texts = Object.entries(values).flatMap(([id, v]) => (typeof v === "string" && (id === "_choices" || !id.startsWith("_")) ? [v] : []));
  const written = words(texts.join(" "));
  const isWritten = (name) => written.includes(words(name.replace(/\(.*\)/, "")));
  const unpicked = new Set();
  const kindsOf = (f) => {
    const own = (f.kinds || []).filter((k) => k.name === f.name).map((k) => k.kind);
    const options = new Set(toPick(f.entries));
    const parts = (f.kinds || []).filter((k) => k.name === f.name || !own.includes(k.kind));
    const picked = parts.filter((k) => !options.has(k.name) || isWritten(k.name));
    if (options.size && parts.length && ![...options].some(isWritten)) unpicked.add(f.name);
    return picked;
  };
  const lines = [
    ...features.flatMap((f) =>
      kindsOf(f).map(({ kind, name }) => ({
        kind,
        id: `${f.owner}:${f.name}:${name}:${kind}`,
        name,
        from: name === f.name ? f.owner : f.name,
        entries: (name !== f.name && partOf(f.entries, name)) || f.entries,
        ...usesOf(resources, [name, f.name]),
      })),
    ),
    ...feats.flatMap((feat) =>
      (index?.feats?.find((f) => f.name === feat.name && f.source === feat.source)?.kinds || []).map(({ kind, name }) => ({
        kind,
        id: `feat:${feat.name}:${name}:${kind}`,
        name,
        from: name === feat.name ? "Feat" : feat.name,
        feat: { name: feat.name, source: feat.source },
        ...usesOf(resources, [name, feat.name]),
      })),
    ),
  ];
  // a feature can come again with a level
  return { lines: lines.filter((l, i) => lines.findIndex((o) => o.id === l.id) === i), unpicked: [...unpicked] };
}

function spellLines(spells) {
  const ticked = spells.some((s) => s.prepared);
  return spells
    .filter((s) => s.spell && (!ticked || s.prepared || s.level === 0))
    .flatMap((s) => {
      const kind = s.spell.time?.[0]?.unit;
      if (!Object.hasOwn(KINDS, kind ?? "")) return [];
      return [{ kind, id: `spell:${s.name}:${kind}`, name: s.name, from: s.level ? `Level ${s.level}` : "Cantrip", spell: s.spell }];
    });
}

// { action, bonus, reaction }, each { pinned, own, spells, basic, hidden } of lines { id, name,
// from, left?, max?, entries?, feat?, spell?, basic?, mine?, note? }: `mine` are the player's own.
// `form` (from turnForm) adds what the form can do and says why spells are off (`noSpells`).
// `unpicked`: features with a list to pick from where nothing on the sheet says what was picked.
export function turnLines({ picks, details, feats, index, values, spells, resources, cheat, old2014, form = null }) {
  const { lines, unpicked } = abilities({ picks, details, feats, index, values, resources });
  const basic = BASIC[old2014 ? 2014 : 2024];
  const groups = {
    own: [
      ...(form?.lines || []),
      ...cheat.own.map((l) => ({ ...l, from: "", mine: true })),
      ...lines,
    ],
    spells: spellLines(spells),
    basic: Object.entries(basic).flatMap(([kind, names]) => names.map((name) => ({ kind, id: `basic:${name}`, name, from: "", basic: true }))),
  };
  const linesOf = (kind) => {
    const of = Object.fromEntries(Object.entries(groups).map(([group, list]) => [group, list.filter((l) => l.kind === kind)]));
    const all = Object.values(of).flat();
    const pinned = cheat.pinned.map((id) => all.find((l) => l.id === id)).filter(Boolean);
    const hidden = all.filter((l) => cheat.hidden.includes(l.id) && !pinned.includes(l));
    const left = (list) => list.filter((l) => !pinned.includes(l) && !hidden.includes(l));
    return { pinned, own: left(of.own), spells: left(of.spells), basic: left(of.basic), hidden };
  };
  return { ...Object.fromEntries(Object.keys(KINDS).map((kind) => [kind, linesOf(kind)])), unpicked, noSpells: form?.noSpells ?? null };
}
