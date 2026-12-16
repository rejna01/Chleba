// The player's changes of the cheat sheet, as functions of the stored text (see saveCompared.js).
// What they don't understand stays there.

export const KINDS = { action: "Action", bonus: "Bonus Action", reaction: "Reaction" };
export const TABS = { turn: "Můj tah", conditions: "Conditions" };

const text = (v) => typeof v === "string" && Boolean(v.trim());
const isLine = (l) => Boolean(l) && text(l.id) && text(l.name) && Object.hasOwn(KINDS, l.kind);

function parse(raw) {
  try {
    const stored = JSON.parse(raw);
    return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
  } catch {
    return {};
  }
}
const listOf = (stored, key) => (Array.isArray(stored[key]) ? stored[key] : []);

export function readCheat(raw) {
  const stored = parse(raw);
  return {
    pinned: listOf(stored, "pinned").filter(text),
    hidden: listOf(stored, "hidden").filter(text),
    own: listOf(stored, "own").filter(isLine).map(({ id, kind, name, note }) => ({ id, kind, name, note: text(note) ? note : "" })),
  };
}

// `change` gets { pinned, hidden, own } as stored and returns what is new in them
const changing = (change) => (raw) => {
  const stored = parse(raw);
  const lists = { pinned: listOf(stored, "pinned"), hidden: listOf(stored, "hidden"), own: listOf(stored, "own") };
  const next = { ...lists, ...change(lists) };
  return JSON.stringify(next) === JSON.stringify(lists) ? raw ?? "" : JSON.stringify({ ...stored, ...next });
};
const without = (list, id) => list.filter((x) => x !== id);
const withIt = (list, id) => (list.includes(id) ? list : [...list, id]);

export const pin = (id) => changing(({ pinned, hidden }) => ({ pinned: withIt(pinned, id), hidden: without(hidden, id) }));
export const unpin = (id) => changing(({ pinned }) => ({ pinned: without(pinned, id) }));
export const hide = (id) => changing(({ pinned, hidden }) => ({ pinned: without(pinned, id), hidden: withIt(hidden, id) }));
export const show = (id) => changing(({ hidden }) => ({ hidden: without(hidden, id) }));
export const addOwn = (line) => changing(({ own }) => (isLine(line) && !own.some((l) => l?.id === line.id) ? { own: [...own, line] } : {}));
export const removeOwn = (id) =>
  changing(({ pinned, hidden, own }) => ({ pinned: without(pinned, id), hidden: without(hidden, id), own: own.filter((l) => l?.id !== id) }));
