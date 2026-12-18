// Turns 5etools class, feat, creature and book files into the one index the sheet's windows use.
// No rules text goes into it: only names, books, editions and counts.

const EDITIONS = { one: "2024", classic: "2014" };
const key = (x) => `${x.name}|${x.source}`;

// "Ranger Subclass|Ranger|XPHB|3" -> 3 (a fifth part, the feature's own book, may follow)
const featureLevel = (ref) => Number(ref.split("|")[3]) || null;

// All classes, and how to read them: a copied class takes what it doesn't say from the original.
function classValues(classFiles) {
  const all = classFiles.flatMap((f) => f.class || []);
  const byKey = new Map(all.map((c) => [key(c), c]));
  const value = (c, name) => {
    const seen = new Set();
    while (c && !seen.has(c)) {
      if (c[name] !== undefined) return c[name];
      seen.add(c);
      c = c._copy && byKey.get(key(c._copy));
    }
    return undefined;
  };
  return { all, value };
}

function prepareIndex({ classFiles, feats, books, adventures, creatures = [], spells = [], species = [], backgrounds = [] }) {
  const { all, value } = classValues(classFiles);
  const subclasses = classFiles.flatMap((f) => f.subclass || []);
  const classes = all
    .filter((c) => !value(c, "isSidekick"))
    .map((c) => {
      const gain = (value(c, "classFeatures") || []).find((f) => f.gainSubclassFeature);
      const own = subclasses.filter((s) => s.className === c.name && s.classSource === c.source);
      return {
        name: c.name,
        source: c.source,
        edition: EDITIONS[value(c, "edition")] || null,
        subclassLevel: gain ? featureLevel(gain.classFeature) : null,
        subclasses: [...new Map(own.map((s) => [key(s), s])).values()]
          .map((s) => ({ name: s.name, short: s.shortName || s.name, source: s.source }))
          .sort((a, b) => a.name.localeCompare(b.name) || a.source.localeCompare(b.source)),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.source.localeCompare(b.source));

  const info = new Map(
    [...(books.book || []), ...(adventures.adventure || [])].map((b) => [b.source || b.id, b]),
  );
  const counts = new Map();
  const count = (code, what) => {
    if (!counts.has(code)) counts.set(code, { classes: 0, subclasses: 0, feats: 0, spells: 0, creatures: 0 });
    counts.get(code)[what] = (counts.get(code)[what] || 0) + 1;
  };
  classes.forEach((c) => count(c.source, "classes"));
  // the same subclass listed for both editions of its class counts once
  new Map(classes.flatMap((c) => c.subclasses.map((s) => [`${c.name}|${key(s)}`, s.source]))).forEach((code) =>
    count(code, "subclasses"),
  );
  (feats.feat || []).forEach((f) => count(f.source, "feats"));
  spells.forEach((s) => count(s.source, "spells"));
  creatures.forEach((c) => count(c.source, "creatures"));
  species.forEach((s) => count(s.source, "species"));
  backgrounds.forEach((b) => count(b.source, "backgrounds"));

  return {
    books: [...counts]
      .map(([code, n]) => {
        const b = info.get(code);
        return { code, name: b?.name ?? null, year: Number(b?.published?.slice(0, 4)) || null, ...n };
      })
      .sort((a, b) => (b.year || 0) - (a.year || 0) || (a.name || a.code).localeCompare(b.name || b.code)),
    classes,
  };
}

module.exports = { prepareIndex, classValues, EDITIONS };
