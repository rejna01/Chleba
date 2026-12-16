// Rules data for the new sheet's windows and boxes, prepared by BE_dnd/rules/fetch.js.
const express = require("express");
const fs = require("fs");
const path = require("path");
const { rulesDir } = require("../rules/dir");
const { classFile } = require("../rules/features");

const router = express.Router();
const NO_DATA = { error: "Data pravidel nejsou nahraná" };

router.get("/index", (req, res, next) => {
  const options = { root: rulesDir(), cacheControl: false, headers: { "Cache-Control": "no-cache" } };
  res.sendFile("index.json", options, (err) => {
    if (!err) return;
    if (res.headersSent) return next(err);
    if (err.code !== "ENOENT" && err.status !== 404) return next(err);
    res.status(404).json(NO_DATA);
  });
});

// One class and, if asked for, one of its subclasses, with the text of their features.
router.get("/class", async (req, res) => {
  const { name, source, sub, subSource } = req.query;
  const dir = path.join(rulesDir(), "class");
  if (!fs.existsSync(dir)) return res.status(404).json(NO_DATA);
  let found = null;
  if (typeof name === "string" && typeof source === "string") {
    try {
      found = JSON.parse(await fs.promises.readFile(path.join(dir, classFile(name, source)), "utf8"));
    } catch (err) {
      if (err.code !== "ENOENT" && err.code !== "ENAMETOOLONG") throw err;
    }
  }
  if (!found || found.name !== name || found.source !== source) return res.status(404).json({ error: "Povolání není v datech" });
  const { subclasses, ...rest } = found;
  const subclass = subclasses.find((s) => s.name === sub && s.source === subSource) || null;
  res.set("Cache-Control", "no-cache").json({ ...rest, subclass });
});

// One feat with its text.
router.get("/feat", async (req, res) => {
  const { name, source } = req.query;
  let texts;
  try {
    texts = JSON.parse(await fs.promises.readFile(path.join(rulesDir(), "feats.json"), "utf8"));
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
    return res.status(404).json(NO_DATA);
  }
  const id = typeof name === "string" && typeof source === "string" ? `${name}|${source}` : "";
  if (!Object.hasOwn(texts, id)) return res.status(404).json({ error: "Feat není v datech" });
  res.set("Cache-Control", "no-cache").json({ name, source, entries: texts[id] });
});

module.exports = router;
