// Splits text into plain parts and parts matching a known spell, feat, item, … (for tooltips).
// matchers: [{ regex, name, ...entity }] as built by FE/src/dnd/fields/*Matcher.js; where names
// overlap, the first one in the list wins. There are thousands of them, so each word of the text
// only tries the names that start with it. Pass the same array every time: it is indexed once.

const WORD = /\w+/g;
const indexes = new WeakMap();

function indexOf(matchers) {
  let index = indexes.get(matchers);
  if (!index) {
    index = new Map(); // first word of a name -> its matchers
    matchers.forEach(({ regex, ...entity }, order) => {
      const first = /\w+/.exec(entity.name ?? "");
      if (!first) return;
      const here = new RegExp(regex.source, regex.flags.replace(/[gy]/g, "") + "y");
      const key = first[0].toLowerCase();
      if (!index.has(key)) index.set(key, []);
      index.get(key).push({ here, before: first.index, order, entity });
    });
    indexes.set(matchers, index);
  }
  return index;
}

export function matchEntities(value, matchers) {
  const text = String(value ?? "");
  const index = indexOf(matchers || []);
  const found = [];
  for (const word of text.matchAll(WORD)) {
    for (const { here, before, order, entity } of index.get(word[0].toLowerCase()) || []) {
      const start = word.index - before;
      if (start < 0) continue;
      here.lastIndex = start;
      const m = here.exec(text);
      if (m?.[0]) found.push({ start, end: start + m[0].length, order, entity });
    }
  }
  found.sort((a, b) => a.order - b.order || a.start - b.start);
  const taken = new Uint8Array(text.length);
  const kept = found.filter(({ start, end }) => {
    if (taken.subarray(start, end).includes(1)) return false;
    taken.fill(1, start, end);
    return true;
  });
  kept.sort((a, b) => a.start - b.start);

  const parts = [];
  let last = 0;
  for (const { start, end, entity } of kept) {
    if (start > last) parts.push({ text: text.slice(last, start), entity: null });
    parts.push({ text: text.slice(start, end), entity });
    last = end;
  }
  if (last < text.length || !parts.length) parts.push({ text: text.slice(last), entity: null });
  return parts;
}
