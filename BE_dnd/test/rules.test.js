process.env.DB_FILE = ":memory:";

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { createApp } = require("../app");
const { listen } = require("./helpers/server");

let app, dir;
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "rules-api-"));
  process.env.RULES_DIR = dir;
  app = await listen(createApp());
});
after(async () => {
  delete process.env.RULES_DIR;
  await app.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
const write = (data) => fs.writeFileSync(path.join(dir, "index.json"), JSON.stringify(data));
const get = () => fetch(app.url + "/api/rules/index");

test("no rules data: 404 with a message", async () => {
  const res = await get();
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: "Data pravidel nejsou nahraná" });
});

test("serves the index, and new data without a restart", async () => {
  write({ books: [], classes: [] });
  const res = await get();
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /application\/json/);
  assert.equal(res.headers.get("cache-control"), "no-cache");
  assert.deepEqual(await res.json(), { books: [], classes: [] });
  write({ books: [{ code: "PHB" }], classes: [] });
  assert.deepEqual(await (await get()).json(), { books: [{ code: "PHB" }], classes: [] });
});

const RANGER = {
  name: "Ranger", source: "XPHB", edition: "2024", subclassLevel: 3, features: [{ name: "Tracking", level: 1 }],
  subclasses: [
    { name: "Drakewarden", short: "Drakewarden", source: "FTD", features: [{ name: "Drake", level: 3 }] },
    { name: "Hunter", short: "Hunter", source: "XPHB", features: [{ name: "Prey", level: 3 }] },
  ],
};
const getClass = (query) => fetch(`${app.url}/api/rules/class?${new URLSearchParams(query)}`);
const drakewarden = { name: "Ranger", source: "XPHB", sub: "Drakewarden", subSource: "FTD" };

test("an index without class files: the class request says the data isn't there", async () => {
  write({ books: [], classes: [] });
  const res = await getClass(drakewarden);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: "Data pravidel nejsou nahraná" });
  assert.equal((await get()).status, 200);
});

test("one class with its one subclass", async () => {
  fs.mkdirSync(path.join(dir, "class"));
  fs.writeFileSync(path.join(dir, "class", "ranger-xphb.json"), JSON.stringify(RANGER));
  const res = await getClass(drakewarden);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-cache");
  const { subclasses, ...rest } = RANGER;
  assert.deepEqual(await res.json(), { ...rest, subclass: subclasses[0] });
  assert.equal((await (await getClass({ name: "Ranger", source: "XPHB" })).json()).subclass, null);
  assert.equal((await (await getClass({ ...drakewarden, sub: "Nobody" })).json()).subclass, null);
});

test("a class that isn't in the data", async () => {
  for (const query of [
    { name: "Blood Hunter", source: "X" },
    { name: "../../x", source: "" },
    { name: "ranger!", source: "xphb" }, // the same file name, another class
    [["name", "Ranger"], ["name", "Druid"], ["source", "XPHB"]],
    {},
    { name: "x".repeat(300), source: "XPHB" },
  ]) {
    const res = await getClass(query);
    assert.equal(res.status, 404, JSON.stringify(query));
    assert.deepEqual(await res.json(), { error: "Povolání není v datech" });
  }
});

const getFeat = (query) => fetch(`${app.url}/api/rules/feat?${new URLSearchParams(query)}`);

test("an index without feats: the feat request says the data isn't there", async () => {
  const res = await getFeat({ name: "Quick", source: "XPHB" });
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: "Data pravidel nejsou nahraná" });
});

test("one feat, from its own book", async () => {
  const texts = { "Quick|XPHB": ["You run."], "Quick|PHB": ["You ran."] };
  fs.writeFileSync(path.join(dir, "feats.json"), JSON.stringify(texts));
  const res = await getFeat({ name: "Quick", source: "XPHB" });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-cache");
  assert.deepEqual(await res.json(), { name: "Quick", source: "XPHB", entries: ["You run."] });
  assert.deepEqual((await (await getFeat({ name: "Quick", source: "PHB" })).json()).entries, ["You ran."]);
});

test("a feat that isn't in the data", async () => {
  for (const query of [
    { name: "Slow", source: "XPHB" },
    { name: "__proto__", source: "" },
    [["name", "Quick"], ["name", "Slow"], ["source", "XPHB"]],
    {},
  ]) {
    const res = await getFeat(query);
    assert.equal(res.status, 404, JSON.stringify(query));
    assert.deepEqual(await res.json(), { error: "Feat není v datech" });
  }
});

const getCreature = (query) => fetch(`${app.url}/api/rules/creature?${new URLSearchParams(query)}`);

test("creatures: no data, the list, one statblock, unknown ones", async () => {
  const cat = { name: "Cat", source: "X-y" };
  for (const res of [await fetch(app.url + "/api/rules/creatures"), await getCreature(cat)]) {
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: "Data pravidel nejsou nahraná" });
  }
  fs.writeFileSync(path.join(dir, "creatures.json"), JSON.stringify({ creatures: [cat] }));
  fs.mkdirSync(path.join(dir, "creature"));
  fs.writeFileSync(path.join(dir, "creature", "creatures-x-y.json"), JSON.stringify({ Cat: { ...cat, size: ["T"] } }));
  const list = await fetch(app.url + "/api/rules/creatures");
  assert.deepEqual(await list.json(), { creatures: [cat] });
  assert.equal(list.headers.get("cache-control"), "no-cache");
  const one = await getCreature(cat);
  assert.deepEqual(await one.json(), { ...cat, size: ["T"] });
  assert.equal(one.headers.get("cache-control"), "no-cache");
  fs.writeFileSync(path.join(dir, "creature", "creatures-ftd.json"), JSON.stringify({ "Drake Companion": { name: "Drake Companion", source: "FTD" } }));
  assert.equal((await (await getCreature({ name: "Drake Companion", source: "FTD" })).json()).growth.class, "Ranger");
  const unknown = [{ name: "Dog", source: "X-y" }, { name: "Cat", source: "X.y" }, { name: "constructor", source: "X-y" }, { name: "Cat", source: "../../x" }, { name: "Cat", source: "x".repeat(5000) }, { name: "Cat" }];
  for (const query of unknown) {
    const res = await getCreature(query);
    assert.equal(res.status, 404, JSON.stringify(query).slice(0, 60));
    assert.deepEqual(await res.json(), { error: "Příšera není v datech" });
  }
});

test("conditions and actions", async () => {
  const ask = () => fetch(app.url + "/api/rules/conditions");
  assert.equal((await ask()).status, 404);
  const data = { conditions: [{ name: "Dizzy", source: "X", entries: [] }], actions: [] };
  fs.writeFileSync(path.join(dir, "conditions.json"), JSON.stringify(data));
  assert.deepEqual(await (await ask()).json(), data);
});

test("weapons: the data isn't there, then it is", async () => {
  const file = path.join(dir, "weapons.json");
  const weapons = () => fetch(app.url + "/api/rules/weapons");
  assert.equal((await weapons()).status, 404);
  assert.deepEqual(await (await weapons()).json(), { error: "Data pravidel nejsou nahraná" });
  fs.writeFileSync(file, '{"weapons":[]}');
  assert.deepEqual(await (await weapons()).json(), { weapons: [] });
});

test("spells: the list without texts, one with its text, unknown ones", async () => {
  const ask = (query) => fetch(`${app.url}/api/rules/spell?${new URLSearchParams(query)}`);
  const glow = { name: "Glow", source: "X-y" };
  for (const res of [await fetch(app.url + "/api/rules/spells"), await ask(glow)]) {
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: "Data pravidel nejsou nahraná" });
  }
  assert.equal((await get()).status, 200);
  fs.writeFileSync(path.join(dir, "spells.json"), JSON.stringify({ spells: [glow] }));
  fs.mkdirSync(path.join(dir, "spell"));
  fs.writeFileSync(path.join(dir, "spell", "spells-x-y.json"), JSON.stringify({ Glow: { ...glow, entries: ["It glows."] } }));
  assert.deepEqual(await (await fetch(app.url + "/api/rules/spells")).json(), { spells: [glow] });
  assert.deepEqual(await (await ask(glow)).json(), { ...glow, entries: ["It glows."] });
  for (const query of [{ name: "Glow", source: "X.y" }, { name: "Glow" }, { name: "__proto__", source: "X-y" }, { name: "Glow", source: "../../x" }]) {
    const res = await ask(query);
    assert.equal(res.status, 404, JSON.stringify(query));
    assert.deepEqual(await res.json(), { error: "Kouzlo není v datech" });
  }
});

test("species and backgrounds: no data, the lists, one text, unknown ones", async () => {
  const origin = (query) => fetch(`${app.url}/api/rules/origin?${new URLSearchParams(query)}`);
  const elf = { kind: "species", name: "Elfkin (Wood)", source: "XPHB" };
  for (const res of [await fetch(app.url + "/api/rules/origins"), await origin(elf)]) {
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: "Data pravidel nejsou nahraná" });
  }
  const lists = { species: [{ name: elf.name, source: "XPHB" }], backgrounds: [] };
  fs.writeFileSync(path.join(dir, "origins.json"), JSON.stringify(lists));
  fs.writeFileSync(path.join(dir, "originTexts.json"), JSON.stringify({ "species|Elfkin (Wood)|XPHB": ["Fast."] }));
  assert.deepEqual(await (await fetch(app.url + "/api/rules/origins")).json(), lists);
  assert.deepEqual(await (await origin(elf)).json(), { name: elf.name, source: "XPHB", entries: ["Fast."] });
  for (const query of [{ ...elf, kind: "background" }, { ...elf, name: "Orc" }, { kind: "__proto__", name: "", source: "" }, [["kind", "species"], ["kind", "x"], ["name", "a"], ["source", "b"]], {}])
    assert.equal((await origin(query)).status, 404, JSON.stringify(query));
});
