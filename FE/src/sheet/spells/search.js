// Spells to pick from: by level and name, of the books and classes asked for.

import { spellBook, spellKey } from "./names.js";

const MOST = 100;
const WIZARDS = new Set(["Eldritch Knight", "Arcane Trickster"]);

// Classes whose spells the character is offered; none means all of them.
export function spellClasses(picks, details) {
  const names = picks.flatMap((pick, i) => {
    const detail = details[i];
    if (detail?.slots || detail?.pact) return [detail.name];
    return detail && WIZARDS.has(pick.sub) ? ["Wizard"] : [];
  });
  return [...new Set(names)];
}

// { lines: [{ spell, have }], more, hidden }: `hidden` are the ones only in books that aren't ticked.
// `level` null, `school` "", `classes` [] and `ticked` null mean all. `have` says what the character has.
export function spellLines({ lines, old2014, ticked, classes, level, school, search, have }) {
  const text = spellKey(search);
  const once = (list) => new Map([...spellBook(list, old2014).values()].map((s) => [s.name, s]));
  const fits = (s) =>
    (level === null || s.level === level) &&
    (!school || s.school === school) &&
    (!classes.length || s.classes?.some((c) => classes.includes(c))) &&
    [s.name, ...(s.alias || [])].some((name) => spellKey(name).includes(text));
  const asked = lines.filter(fits);
  const shown = once(ticked ? asked.filter((s) => ticked.has(s.source)) : asked);
  const later = (s) => (text && !spellKey(s.name).startsWith(text) ? 1 : 0);
  const sorted = [...shown.values()].sort((a, b) => a.level - b.level || later(a) - later(b) || a.name.localeCompare(b.name));
  return {
    lines: sorted.slice(0, MOST).map((spell) => ({ spell, have: have(spell) })),
    more: Math.max(0, sorted.length - MOST),
    hidden: [...once(asked).keys()].filter((name) => !shown.has(name)).length,
  };
}
