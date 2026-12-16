// Rules data for the new sheet's windows, prepared by BE_dnd/rules/fetch.js.
const express = require("express");
const { rulesDir } = require("../rules/dir");

const router = express.Router();

router.get("/index", (req, res, next) => {
  const options = { root: rulesDir(), cacheControl: false, headers: { "Cache-Control": "no-cache" } };
  res.sendFile("index.json", options, (err) => {
    if (!err) return;
    if (res.headersSent) return next(err);
    if (err.code !== "ENOENT" && err.status !== 404) return next(err);
    res.status(404).json({ error: "Data pravidel nejsou nahraná" });
  });
});

module.exports = router;
