// Downloads the rules data once:  node BE_dnd/rules/fetch.js
// The commit is fixed, so the data changes only when someone changes it here.

const fs = require("fs");
const path = require("path");
const { prepareIndex } = require("./prepare");
const { prepareClasses, classFile } = require("./features");
const { prepareFeats } = require("./feats");
const { prepareCreatures } = require("./creatures");
const { prepareConditions, prepareActions } = require("./conditions");
const { prepareWeapons } = require("./weapons");
const { prepareSpells } = require("./spells");
const { prepareOrigins } = require("./origins");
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

// only the files an earlier download didn't have yet
const missingFrom = (dir, get = download) => async (file) =>
  fs.existsSync(path.join(dir, "raw", file)) ? savedIn(dir)(file) : get(file);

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

async function loadCreatures(load) {
  const names = Object.values(await load("bestiary/index.json"));
  if (!names.every((n) => fileName.test(n))) throw new Error("bestiary/index.json: unexpected file name");
  const data = await loadAll(["bestiary/template.json", ...names.map((n) => `bestiary/${n}`)], load);
  const { "bestiary/template.json": templates, ...books } = data;
  return prepareCreatures(Object.values(books).flatMap((b) => b.monster || []), templates.monsterTemplate || []);
}

async function loadSpells(load, { books, adventures }) {
  const names = Object.values(await load("spells/index.json"));
  if (!names.every((n) => fileName.test(n))) throw new Error("spells/index.json: unexpected file name");
  const data = await loadAll(["spells/sources.json", ...names.map((n) => `spells/${n}`)], load);
  const { "spells/sources.json": sources, ...files } = data;
  return prepareSpells({ files: Object.values(files), sources, books, adventures });
}

// what the last preparation left, for the index
function before(dir, name) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), "utf8"))[name];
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
  // an earlier download without them: the rest can still be prepared again
  const ifThere = (loading) =>
    loading.catch((err) => {
      if (local && err.code === "ENOENT") return null;
      throw err;
    });
  const creatures = await ifThere(loadCreatures(load));
  const state = await ifThere(loadAll(["conditionsdiseases.json", "actions.json"], load));
  const items = await ifThere(load("items-base.json"));
  const originFiles = await ifThere(loadAll(["races.json", "backgrounds.json"], load));
  const spells = await ifThere(loadSpells(load, { books: data["books.json"], adventures: data["adventures.json"] }));

  const classFiles = classNames.map((n) => data[`class/${n}`]);
  const details = prepareClasses({ classFiles, optionalFeatures: data["optionalfeatures.json"] });
  const feats = prepareFeats(data["feats.json"].feat || []);
  const origins = originFiles && prepareOrigins({ races: originFiles["races.json"], backgrounds: originFiles["backgrounds.json"], feats: feats.list });
  const index = {
    commit: COMMIT,
    ...prepareIndex({
      classFiles,
      feats: data["feats.json"],
      books: data["books.json"],
      adventures: data["adventures.json"],
      creatures: creatures?.list || before(dir, "creatures"),
      spells: spells?.list || before(dir, "spells"),
      species: origins?.species,
      backgrounds: origins?.backgrounds,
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
  if (state)
    replaceFile(path.join(dir, "conditions.json"), {
      conditions: prepareConditions(state["conditionsdiseases.json"]),
      actions: prepareActions(state["actions.json"]),
    });
  if (items) replaceFile(path.join(dir, "weapons.json"), prepareWeapons(items));
  if (spells) {
    fs.mkdirSync(path.join(dir, "spell"), { recursive: true });
    for (const [source, ones] of spells.texts) replaceFile(path.join(dir, "spell", classFile("spells", source)), ones);
    replaceFile(path.join(dir, "spells.json"), { spells: spells.list });
  }
  if (origins) {
    const { texts, ...lists } = origins;
    replaceFile(path.join(dir, "originTexts.json"), texts);
    replaceFile(path.join(dir, "origins.json"), lists);
  }
  replaceFile(path.join(dir, "index.json"), index);
  return index;
}

if (require.main === module) {
  // --local: prepare again from the last download, after a change of the code
  // --missing: download only the files that aren't here yet, then prepare everything
  const options = process.argv.includes("--local")
    ? { get: savedIn(rulesDir()), local: true }
    : process.argv.includes("--missing")
      ? { get: missingFrom(rulesDir(), (file) => (console.log(`downloading ${file}`), download(file))) }
      : {};
  fetchRules(options).then(
    (index) => {
      const size = fs.statSync(path.join(rulesDir(), "index.json")).size;
      const subs = index.classes.reduce((n, c) => n + c.subclasses.length, 0);
      console.log(`${rulesDir()}: index ${Math.round(size / 1024)} kB`);
      console.log(`${index.classes.length} classes, ${subs} subclasses, ${index.feats.length} feats, ${index.books.length} books`);
      const creatures = index.books.reduce((n, b) => n + b.creatures, 0);
      const of = (what) => index.books.reduce((n, b) => n + (b[what] || 0), 0);
      console.log(`${of("species")} species, ${of("backgrounds")} backgrounds`);
      console.log(creatures ? `${creatures} creatures` : "no creatures: run it once without --local");
    },
    (err) => {
      console.error("Rules data not updated:", err.message);
      process.exitCode = 1;
    },
  );
}

module.exports = { fetchRules, savedIn, missingFrom };
