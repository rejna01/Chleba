// Rules data for the new sheet's windows and boxes, prepared by BE_dnd/rules/fetch.js.
const express = require("express");
const fs = require("fs");
const path = require("path");
const { rulesDir } = require("../rules/dir");
const { classFile } = require("../rules/features");

const GROWTH = require("../rules/growth.json"); // how some companions grow with the class

const router = express.Router();
const NO_DATA = { error: "Data pravidel nejsou nahraná" };

function sendPrepared(file, res, next) {
  const options = { root: rulesDir(), cacheControl: false, headers: { "Cache-Control": "no-cache" } };
  res.sendFile(file, options, (err) => {
    if (!err) return;
    if (res.headersSent) return next(err);
    if (err.code !== "ENOENT" && err.status !== 404) return next(err);
    res.status(404).json(NO_DATA);
  });
}

// the file's data, or null if there is no such file
async function readPrepared(file) {
  try {
    return JSON.parse(await fs.promises.readFile(path.join(rulesDir(), file), "utf8"));
  } catch (err) {
    if (err.code !== "ENOENT" && err.code !== "ENAMETOOLONG") throw err;
    return null;
  }
}

router.get("/index", (req, res, next) => {
  sendPrepared("index.json", res, next);
});

// One class and, if asked for, one of its subclasses, with the text of their features.
router.get("/class", async (req, res) => {
  const { name, source, sub, subSource } = req.query;
  const dir = path.join(rulesDir(), "class");
  if (!fs.existsSync(dir)) return res.status(404).json(NO_DATA);
  const found = typeof name === "string" && typeof source === "string" ? await readPrepared(path.join("class", classFile(name, source))) : null;
  if (!found || found.name !== name || found.source !== source) return res.status(404).json({ error: "Povolání není v datech" });
  const { subclasses, ...rest } = found;
  const subclass = subclasses.find((s) => s.name === sub && s.source === subSource) || null;
  res.set("Cache-Control", "no-cache").json({ ...rest, subclass });
});

// One feat with its text.
router.get("/feat", async (req, res) => {
  const { name, source } = req.query;
  const texts = await readPrepared("feats.json");
  if (!texts) return res.status(404).json(NO_DATA);
  const id = typeof name === "string" && typeof source === "string" ? `${name}|${source}` : "";
  if (!Object.hasOwn(texts, id)) return res.status(404).json({ error: "Feat není v datech" });
  res.set("Cache-Control", "no-cache").json({ name, source, entries: texts[id] });
});

// What species and backgrounds give, without their texts; then the text of one.
router.get("/origins", (req, res, next) => {
  sendPrepared("origins.json", res, next);
});

router.get("/origin", async (req, res) => {
  const { kind, name, source } = req.query;
  const texts = await readPrepared("originTexts.json");
  if (!texts) return res.status(404).json(NO_DATA);
  const id = [kind, name, source].every((x) => typeof x === "string") ? `${kind}|${name}|${source}` : "";
  if (!Object.hasOwn(texts, id)) return res.status(404).json({ error: "Není v datech" });
  res.set("Cache-Control", "no-cache").json({ name, source, entries: texts[id] });
});

// Rules texts of conditions and of the actions everyone has.
router.get("/conditions", (req, res, next) => {
  sendPrepared("conditions.json", res, next);
});

// Ordinary weapons, with the texts of their properties and masteries.
router.get("/weapons", (req, res, next) => {
  sendPrepared("weapons.json", res, next);
});

router.get("/creatures", (req, res, next) => {
  sendPrepared("creatures.json", res, next);
});

// Spells of all books without their texts; then one with it.
router.get("/spells", (req, res, next) => {
  sendPrepared("spells.json", res, next);
});

router.get("/spell", async (req, res) => {
  const { name, source } = req.query;
  if (!fs.existsSync(path.join(rulesDir(), "spells.json"))) return res.status(404).json(NO_DATA);
  const ones = typeof name === "string" && typeof source === "string" ? await readPrepared(path.join("spell", classFile("spells", source))) : null;
  if (!ones || !Object.hasOwn(ones, name) || ones[name].source !== source) return res.status(404).json({ error: "Kouzlo není v datech" });
  res.set("Cache-Control", "no-cache").json(ones[name]);
});

// One creature's statblock.
router.get("/creature", async (req, res) => {
  const { name, source } = req.query;
  if (!fs.existsSync(path.join(rulesDir(), "creatures.json"))) return res.status(404).json(NO_DATA);
  const ones = typeof name === "string" && typeof source === "string" ? await readPrepared(path.join("creature", classFile("creatures", source))) : null;
  if (!ones || !Object.hasOwn(ones, name) || ones[name].source !== source) return res.status(404).json({ error: "Příšera není v datech" });
  res.set("Cache-Control", "no-cache").json({ ...ones[name], growth: GROWTH[`${name}|${source}`] });
});

module.exports = router;
