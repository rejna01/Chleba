// Lists of characters of the players (/api/players/:name) and the trash (/api/characters/:id). There are
// no passwords: whoever knows the name sees the list. Nothing here lists the characters of everybody.

const express = require("express");
const { RESERVED, oneLine, playerKey } = require("../players/names");
const { createStore } = require("../players/store");

// spaces and capitals don't matter
const plain = (text) => oneLine(text).toLowerCase();

function createPlayersRouter({ db, hub }) {
  const router = express.Router();
  const store = createStore(db);

  router.use(["/players", "/characters"], (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  router.param("name", (req, res, next, name) => {
    req.key = playerKey(name);
    if (!req.key) return res.status(400).json({ error: "Takhle se hráč jmenovat nemůže." });
    const creating = req.method === "POST" && !req.params.id && !/\/characters\/?$/.test(req.path);
    if (!creating && !store.player(req.key)) return res.status(404).json({ error: "Hráč neexistuje", missing: true });
    next();
  });
  const answer = (req, res) => res.json(store.list(req.key));

  router.get("/players/:name", answer);
  router.post("/players/:name", (req, res) => {
    store.createPlayer(req.params.name);
    answer(req, res);
  });
  router.put("/players/:name", (req, res) => {
    if (typeof req.body?.newSheet !== "boolean") return res.status(400).json({ error: "Neplatná změna" });
    store.setNewSheet(req.key, req.body.newSheet);
    answer(req, res);
  });

  // { id } adds a character, { id, characterName } makes a new one
  router.post("/players/:name/characters", (req, res) => {
    const { id, characterName } = req.body ?? {};
    if (characterName !== undefined) {
      const made = store.create({ id, name: characterName, key: req.key });
      if (made.problem) return res.status(409).json({ error: made.problem });
      hub.broadcast({ p: "chars/" + id, source: "player", fields: { characterName: store.about(id).name } });
      return answer(req, res);
    }
    const found = store.find(id);
    if (found.problem) return res.status(found.missing ? 404 : 409).json({ error: found.problem, missing: Boolean(found.missing) });
    store.add(req.key, found.id);
    answer(req, res);
  });
  router.put("/players/:name/characters/:id", (req, res) => {
    const { label, move } = req.body ?? {};
    if (typeof label === "string") store.rename(req.key, req.params.id, label);
    else if (move === 1 || move === -1) store.move(req.key, req.params.id, move);
    else return res.status(400).json({ error: "Neplatná změna" });
    answer(req, res);
  });
  router.delete("/players/:name/characters/:id", (req, res) => {
    store.remove(req.key, req.params.id);
    answer(req, res);
  });

  router.get("/characters/:id", (req, res) => {
    const { id } = req.params;
    res.json(store.isTrashed(id) ? { trashed: true, name: store.about(id).name } : { trashed: false });
  });
  // `confirm`: the name of the character as the player typed it
  router.post("/characters/:id/trash", (req, res) => {
    const { id } = req.params;
    if (!store.exists(id) || RESERVED.has(id.toLowerCase())) return res.status(404).json({ error: "Tuhle postavu smazat nejde." });
    const typed = plain(req.body?.confirm);
    if (typed !== plain(store.about(id).name)) return res.status(400).json({ error: "Jméno nesedí." });
    store.trash(id);
    res.json({ trashed: true });
  });
  router.post("/characters/:id/restore", (req, res) => {
    if (!store.exists(req.params.id)) return res.status(404).json({ error: "Postava neexistuje" });
    store.restore(req.params.id);
    res.json({ trashed: false });
  });

  return router;
}

module.exports = { createPlayersRouter };
