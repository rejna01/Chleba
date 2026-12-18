const db = require("../db/db");
const { isTrashed } = require("../adapter/characters");

// A sheet left open elsewhere must not change a character in the trash.
const refuseTrashed = (req, res, next) =>
  req.body?.id && isTrashed(db, req.body.id) ? res.status(410).json({ error: "Postava je v koši" }) : next();

module.exports = { refuseTrashed };
