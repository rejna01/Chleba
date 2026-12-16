// The dataset's text as plain parts and a few kinds of blocks, for Entries.jsx to draw.

import { ABILITIES } from "../abilities.js";

// Where a tag keeps the words to show, if it has any; otherwise they are its first part.
const DISPLAY = { dice: 1, damage: 1, deity: 3, subclass: 4, quickref: 4, classFeature: 5, subclassFeature: 7, filter: 0, book: 0, chance: 1, footnote: 0 };
const STYLES = { b: "b", bold: "b", i: "i", italic: "i" };

const REACH = { m: "Melee", r: "Ranged" };
const WITH = { w: " Weapon", s: " Spell" };
// "mw,rw" -> "Melee or Ranged Weapon", "m" -> "Melee"
const attack = (codes) => {
  const list = codes.split(",").map((c) => c.trim());
  const reach = [...new Set(list.map((c) => REACH[c[0]] || c))].join(" or ");
  return reach + (WITH[list[0][1]] || "");
};
const ability = (id) => ABILITIES.find((a) => a.id.startsWith(id))?.id || id;
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// the fixed words of a statblock
const FIXED = {
  atk: (codes) => `${attack(codes)} Attack:`,
  atkr: (codes) => `${attack(codes)} Attack Roll:`,
  h: () => "Hit: ",
  hom: () => "Hit or Miss: ",
  actSave: (id) => `${capital(ability(id))} Saving Throw:`,
  actSaveFail: () => "Failure:",
  actSaveFailBy: (n) => `Failure by ${n} or More:`,
  actSaveSuccess: () => "Success:",
  actSaveSuccessOrFail: () => "Failure or Success:",
  actTrigger: () => "Trigger:",
  actResponse: () => "Response:",
  recharge: (from) => (from && from !== "6" ? `(Recharge ${from}–6)` : "(Recharge 6)"),
  skillCheck: (check) => `+${check.split(" ").at(-1)}`,
  dc: (n) => `DC ${n}`,
  hit: (n) => (/^[-−]/.test(n) ? n : `+${n}`),
  hitYourSpellAttack: (words) => words || "your spell attack modifier",
  dcYourSpellSave: (words) => words || "your spell save DC",
};

function tagParts(tag, body) {
  if (tag in STYLES) return [{ text: parseText(body).map((p) => p.text).join(""), style: STYLES[tag] }];
  if (tag === "note") return parseText(body);
  if (Object.hasOwn(FIXED, tag)) return [{ text: FIXED[tag](body) }];
  const words = body.split("|");
  return parseText(words[DISPLAY[tag] ?? 2] || words[0]);
}

// the end of the tag that starts at `from`, counting the ones inside it; -1 if it never ends
function tagEnd(s, from) {
  let depth = 0;
  for (let i = from; i < s.length; i++) {
    if (s.startsWith("{@", i)) depth += 1;
    else if (s[i] === "}" && --depth === 0) return i;
  }
  return -1;
}

export function parseText(input) {
  const s = String(input);
  const out = [];
  const add = (part) => {
    const last = out.at(-1);
    if (last && last.style === part.style) last.text += part.text;
    else if (part.text) out.push({ ...part });
  };
  let at = 0;
  while (at < s.length) {
    const start = s.indexOf("{@", at);
    const end = start < 0 ? -1 : tagEnd(s, start);
    const found = end < 0 ? null : /^(\w+)(?:\s+([\s\S]*))?$/.exec(s.slice(start + 2, end));
    if (!found) {
      const until = start < 0 ? s.length : start + 2;
      add({ text: s.slice(at, until) });
      at = until;
      continue;
    }
    add({ text: s.slice(at, start) });
    tagParts(found[1], found[2] || "").forEach(add);
    at = end + 1;
  }
  return out;
}

const plainText = (s) => parseText(s).map((p) => p.text).join("");
const textBlock = (s) => ({ kind: "text", parts: parseText(s) });
const blocks = (list) => (Array.isArray(list) ? list : []).map(blockOf).filter(Boolean);
const named = (e) => ({
  ...(e.name ? { name: plainText(e.name) } : {}),
  ...(e.minLevel ? { minLevel: e.minLevel } : {}),
});

const abilityNames = (ids) =>
  (Array.isArray(ids) ? ids : [])
    .map((id) => capital(ability(String(id))))
    .join(" or ");

function cell(c) {
  if (c?.roll) {
    const { exact, min, max } = c.roll;
    return textBlock(exact ?? `${min}–${max}`);
  }
  return blockOf(c?.type === "cell" ? c.entry : c) || textBlock("");
}

// One entry as { kind: "text" | "group" | "list" | "table" | "quote", … }, or null for nothing.
export function blockOf(e) {
  if (typeof e === "string" || typeof e === "number") return textBlock(e);
  if (!e || typeof e !== "object" || Array.isArray(e)) return null;
  switch (e.type) {
    case "list":
      return { kind: "list", ...named(e), items: blocks(e.items) };
    case "table":
      return {
        kind: "table",
        ...(e.caption ? { name: plainText(e.caption) } : {}),
        head: (e.colLabels || []).map(plainText),
        rows: (e.rows || []).map((r) => (Array.isArray(r) ? r : r?.row || []).map(cell)),
        ...(e.footnotes ? { notes: blocks(e.footnotes) } : {}),
      };
    case "inset":
    case "insetReadaloud":
    case "quote":
      return { kind: "quote", ...named(e), items: blocks(e.entries) };
    case "abilityDc":
      return textBlock(`${e.name} save DC = 8 + proficiency bonus + ${abilityNames(e.attributes)} modifier`);
    case "abilityAttackMod":
      return textBlock(`${e.name} attack modifier = proficiency bonus + ${abilityNames(e.attributes)} modifier`);
    default: {
      const inside = e.entries ?? (e.entry === undefined ? undefined : [e.entry]);
      if (inside) return { kind: "group", ...named(e), items: blocks(inside) };
      return e.name ? textBlock(e.name) : null;
    }
  }
}
