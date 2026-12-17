// What a form brings to the cheat sheet's turn: { name, lines, noSpells }, null without a form.
// `noSpells` says why spells are off, null when the druid can cast.

import { parseText } from "../rules/text.js";

const KINDS = { Actions: "action", "Bonus Actions": "bonus", Reactions: "reaction" };

export const LEAVE = "form:leave";

// `statblock` from formStatblock, null when it isn't loaded or for a constellation
export function turnForm({ form, statblock, druid }) {
  if (!form) return null;
  const { name, kind } = form;
  if (kind === "star") return { name, lines: [], noSpells: null };
  const lines = (statblock?.sections || []).flatMap(({ title, entries }) => {
    const of = KINDS[title];
    if (!of) return [];
    const named = entries.filter((e) => e && typeof e === "object" && e.name);
    return named.map((e) => ({ kind: of, id: `form:${name}:${e.name}:${of}`, name: parseText(e.name).map((part) => part.text).join(""), from: name, entries: e.entries || [] }));
  });
  return {
    name,
    lines: [...lines, { kind: "bonus", id: LEAVE, name: "Vrátit se", from: name, leave: true, entries: [] }],
    noSpells: druid?.casts ? null : druid?.circleSpells ? "jen z Circle of the Moon" : "v této formě nekouzlíš",
  };
}
