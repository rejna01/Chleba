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
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "fe-"));
  fs.writeFileSync(path.join(dir, "index.html"), "<!doctype html><title>sheet</title>");
  fs.mkdirSync(path.join(dir, "assets"));
  fs.writeFileSync(path.join(dir, "assets", "app.js"), "console.log(1)");
  process.env.FRONTEND_DIR = dir;
  app = await listen(createApp());
});

after(async () => {
  delete process.env.FRONTEND_DIR;
  await app.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test("serves built files", async () => {
  const res = await fetch(app.url + "/assets/app.js");
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "console.log(1)");
});

test("a character address gets the sheet page", async () => {
  const res = await fetch(app.url + "/parnbeck");
  assert.equal(res.status, 200);
  assert.match(await res.text(), /<title>sheet<\/title>/);
});

test("unknown API paths are not answered with the page", async () => {
  const res = await fetch(app.url + "/api/nothing-here");
  assert.equal(res.status, 404);
  assert.doesNotMatch(await res.text(), /<title>sheet/);
});

test("API still answers", async () => {
  const res = await fetch(app.url + "/api/fields/nobody");
  assert.match(res.headers.get("content-type"), /json/);
});
