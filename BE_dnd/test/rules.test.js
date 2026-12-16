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
