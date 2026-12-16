// The dataset's text as plain parts and a few kinds of blocks, for Entries.jsx to draw.

import { ABILITIES } from "../abilities.js";

// Where a tag keeps the words to show, if it has any; otherwise they are its first part.
const DISPLAY = { dice: 1, damage: 1, deity: 3, subclass: 4, quickref: 4, classFeature: 5, subclassFeature: 7, filter: 0, book: 0 };
const STYLES = { b: "b", bold: "b", i: "i", italic: "i" };

function tagParts(tag, body) {
  if (tag in STYLES) return [{ text: parseText(body).map((p) => p.text).join(""), style: STYLES[tag] }];
  if (tag === "note") return parseText(body);
  if (tag === "dc") return [{ text: `DC ${body}` }];
  if (tag === "hit") return [{ text: `+${body}` }];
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
    .map((id) => ABILITIES.find((a) => a.id.startsWith(id))?.id || String(id))
    .map((n) => n[0].toUpperCase() + n.slice(1))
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
