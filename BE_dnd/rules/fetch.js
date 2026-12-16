// Downloads the rules data once:  node BE_dnd/rules/fetch.js
// The commit is fixed, so the data changes only when someone changes it here.

const fs = require("fs");
const path = require("path");
const { prepareIndex } = require("./prepare");
const { rulesDir } = require("./dir");

const COMMIT = "01b77a4f43acd1de2822250d1046f1a4d83334ec";
const BASE = `https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/${COMMIT}/data/`;
const AT_ONCE = 6;

async function download(file) {
  const res = await fetch(BASE + file, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  return res.text();
}

async function fetchRules({ dir = rulesDir(), get = download } = {}) {
  const raw = path.join(dir, "raw");
  const load = async (file) => {
    const text = await get(file);
    const data = JSON.parse(text); // a damaged download stops here, before anything is replaced
    const target = path.join(raw, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
    return data;
  };

  const classNames = Object.values(await load("class/index.json"));
  if (!classNames.every((n) => /^[\w-]+\.json$/.test(n))) throw new Error("class/index.json: unexpected file name");
  const files = [...classNames.map((n) => `class/${n}`), "feats.json", "books.json", "adventures.json"];
  const data = {};
  for (let i = 0; i < files.length; i += AT_ONCE) {
    const part = files.slice(i, i + AT_ONCE);
    const loaded = await Promise.all(part.map(load));
    part.forEach((f, j) => (data[f] = loaded[j]));
  }

  const index = {
    commit: COMMIT,
    ...prepareIndex({
      classFiles: classNames.map((n) => data[`class/${n}`]),
      feats: data["feats.json"],
      books: data["books.json"],
      adventures: data["adventures.json"],
    }),
  };
  // written aside and renamed, so a reader never sees half a file
  const target = path.join(dir, "index.json");
  fs.writeFileSync(target + ".new", JSON.stringify(index));
  fs.renameSync(target + ".new", target);
  return index;
}

if (require.main === module) {
  fetchRules().then(
    (index) => {
      const size = fs.statSync(path.join(rulesDir(), "index.json")).size;
      const subs = index.classes.reduce((n, c) => n + c.subclasses.length, 0);
      console.log(`${rulesDir()}: index ${Math.round(size / 1024)} kB`);
      console.log(`${index.classes.length} classes, ${subs} subclasses, ${index.books.length} books`);
    },
    (err) => {
      console.error("Rules data not updated:", err.message);
      process.exitCode = 1;
    },
  );
}

module.exports = { fetchRules };
