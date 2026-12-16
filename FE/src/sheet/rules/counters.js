// Changes of `_used` and `_counters` as functions of the stored text, so they can run again on
// what another device saved (see saveCompared.js). What they don't understand stays there.

function parse(raw, fits, empty) {
  try {
    const stored = JSON.parse(raw);
    return fits(stored) ? stored : empty;
  } catch {
    return empty;
  }
}

export const setUsed = (id, n) => (raw) => {
  const all = parse(raw, (v) => v && typeof v === "object" && !Array.isArray(v), {});
  if ((all[id] ?? 0) === n) return raw ?? "";
  const { [id]: _, ...others } = all;
  return JSON.stringify(n ? { ...all, [id]: n } : others);
};

// `change` gets the stored list and returns the new one, or the same one for no change
const changing = (change) => (raw) => {
  const list = parse(raw, Array.isArray, []);
  const next = change(list);
  return next === list ? raw ?? "" : JSON.stringify(next);
};
const without = (list, fits) => (list.some(fits) ? list.filter((c) => !fits(c)) : list);

export const addCounter = (counter) =>
  changing((list) => (list.some((c) => c?.id === counter.id) ? list : [...list, counter]));

export const editCounter = (id, part) =>
  changing((list) => (list.some((c) => c?.id === id) ? list.map((c) => (c?.id === id ? { ...c, ...part } : c)) : list));

export const removeCounter = (id) => changing((list) => without(list, (c) => c?.id === id));

// `part`: { max, rest, hidden }, the whole correction of a calculated resource
export const correct = (of, part) =>
  changing((list) => {
    const others = without(list, (c) => c?.of === of);
    return Object.keys(part).length ? [...others, { id: `of:${of}`, of, ...part }] : others;
  });
