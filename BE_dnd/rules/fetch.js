// Downloads the rules data once:  node BE_dnd/rules/fetch.js
// The commit is fixed, so the data changes only when someone changes it here.

const fs = require("fs");
const path = require("path");
const { prepareIndex } = require("./prepare");
const { prepareClasses, classFile } = require("./features");
const { prepareFeats } = require("./feats");
const { prepareCreatures } = require("./creatures");
const { rulesDir } = require("./dir");

const COMMIT = "01b77a4f43acd1de2822250d1046f1a4d83334ec";
const BASE = `https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/${COMMIT}/data/`;
const AT_ONCE = 6;

async function download(file) {
  const res = await fetch(BASE + file, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  return res.text();
}

// instead of a download: the files an earlier one left in `raw`
const savedIn = (dir) => async (file) => fs.readFileSync(path.join(dir, "raw", file), "utf8");

// written aside and renamed, so a reader never sees half a file
function replaceFile(target, data) {
  fs.writeFileSync(target + ".new", JSON.stringify(data));
  fs.renameSync(target + ".new", target);
}

const fileName = /^[\w-]+\.json$/;

// Files are loaded a few at a time: { the file: its data }.
async function loadAll(files, load) {
  const data = {};
  for (let i = 0; i < files.length; i += AT_ONCE) {
    const part = files.slice(i, i + AT_ONCE);
    const loaded = await Promise.all(part.map(load));
    part.forEach((f, j) => (data[f] = loaded[j]));
  }
  return data;
}

// null when an earlier download had none: everything else can still be prepared again
async function loadCreatures(load, optional) {
  let names;
  try {
    names = Object.values(await load("bestiary/index.json"));
  } catch (err) {
    if (optional && err.code === "ENOENT") return null;
    throw err;
  }
  if (!names.every((n) => fileName.test(n))) throw new Error("bestiary/index.json: unexpected file name");
  const data = await loadAll(["bestiary/template.json", ...names.map((n) => `bestiary/${n}`)], load);
  const { "bestiary/template.json": templates, ...books } = data;
  return prepareCreatures(Object.values(books).flatMap((b) => b.monster || []), templates.monsterTemplate || []);
}

// what the last preparation left, for the index
function creaturesBefore(dir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, "creatures.json"), "utf8")).creatures;
  } catch {
    return [];
  }
}

async function fetchRules({ dir = rulesDir(), get = download, local = false } = {}) {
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
  if (!classNames.every((n) => fileName.test(n))) throw new Error("class/index.json: unexpected file name");
  const files = [...classNames.map((n) => `class/${n}`), "optionalfeatures.json", "feats.json", "books.json", "adventures.json"];
  const data = await loadAll(files, load);
  const creatures = await loadCreatures(load, local);

  const classFiles = classNames.map((n) => data[`class/${n}`]);
  const details = prepareClasses({ classFiles, optionalFeatures: data["optionalfeatures.json"] });
  const feats = prepareFeats(data["feats.json"].feat || []);
  const index = {
    commit: COMMIT,
    ...prepareIndex({
      classFiles,
      feats: data["feats.json"],
      books: data["books.json"],
      adventures: data["adventures.json"],
      creatures: creatures?.list || creaturesBefore(dir),
    }),
    feats: feats.list,
  };
  fs.mkdirSync(path.join(dir, "class"), { recursive: true });
  for (const [file, detail] of details) replaceFile(path.join(dir, "class", file), detail);
  replaceFile(path.join(dir, "feats.json"), feats.texts);
  if (creatures) {
    fs.mkdirSync(path.join(dir, "creature"), { recursive: true });
    for (const [source, ones] of creatures.bySource) replaceFile(path.join(dir, "creature", classFile("creatures", source)), ones);
    replaceFile(path.join(dir, "creatures.json"), { creatures: creatures.list });
    creatures.failed.forEach((c) => console.warn(`left out: ${c.name} ${c.source}: ${c.why}`));
  }
  replaceFile(path.join(dir, "index.json"), index);
  return index;
}

if (require.main === module) {
  // --local: prepare again from the last download, after a change of the code
  fetchRules(process.argv.includes("--local") ? { get: savedIn(rulesDir()), local: true } : {}).then(
    (index) => {
      const size = fs.statSync(path.join(rulesDir(), "index.json")).size;
      const subs = index.classes.reduce((n, c) => n + c.subclasses.length, 0);
      console.log(`${rulesDir()}: index ${Math.round(size / 1024)} kB`);
      console.log(`${index.classes.length} classes, ${subs} subclasses, ${index.feats.length} feats, ${index.books.length} books`);
      const creatures = index.books.reduce((n, b) => n + b.creatures, 0);
      console.log(creatures ? `${creatures} creatures` : "no creatures: run it once without --local");
    },
    (err) => {
      console.error("Rules data not updated:", err.message);
      process.exitCode = 1;
    },
  );
}

module.exports = { fetchRules, savedIn };
