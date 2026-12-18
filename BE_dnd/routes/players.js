// Lists of characters of the players (/api/players/:name) and the trash (/api/characters/:id). There are
// no passwords: whoever knows the name sees the list. Nothing here lists the characters of everybody.

const express = require("express");
const { RESERVED, oneLine, playerKey } = require("../players/names");
const { createStore } = require("../players/store");

// spaces and capitals don't matter
const plain = (text) => oneLine(text).toLowerCase();

function createPlayersRouter({ db, hub, friendUrl }) {
  const router = express.Router();
  const store = createStore(db);

  router.use(["/players", "/characters"], (req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  router.param("name", (req, res, next, name) => {
    req.key = playerKey(name);
    if (!req.key) return res.status(400).json({ error: "Takhle se hráč jmenovat nemůže." });
    next();
  });
  const known = (req, res, next) => (store.player(req.key) ? next() : res.status(404).json({ error: "Hráč neexistuje", missing: true }));
  // ours would hide the friend's diary of the same id from the DM; when their server doesn't answer, it doesn't matter now
  const friendHas = (id) =>
    fetch(`${friendUrl}/api/doc?p=chars/${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(2000) })
      .then((r) => r.json())
      .then((doc) => doc.exists === true, () => false);
  const answer = (req, res) => res.json(store.list(req.key));

  router.get("/players/:name", known, answer);
  router.post("/players/:name", (req, res) => {
    store.createPlayer(req.params.name);
    answer(req, res);
  });
  router.put("/players/:name", known, (req, res) => {
    if (typeof req.body?.newSheet !== "boolean") return res.status(400).json({ error: "Neplatná změna" });
    store.setNewSheet(req.key, req.body.newSheet);
    answer(req, res);
  });

  // { id } adds a character, { id, characterName, fields } makes a new one
  router.post("/players/:name/characters", known, async (req, res) => {
    const { id, characterName, fields } = req.body ?? {};
    if (characterName !== undefined) {
      if (typeof id === "string" && (await friendHas(id))) return res.status(409).json({ error: "Tuhle adresu už má jiná postava, zkus jinou." });
      const made = store.create({ id, name: characterName, key: req.key, fields });
      if (made.problem) return res.status(made.bad ? 400 : 409).json({ error: made.problem });
      hub.broadcast({ p: "chars/" + id, source: "player", fields: store.fields(id) });
      return answer(req, res);
    }
    const found = store.find(id);
    if (found.problem) return res.status(found.missing ? 404 : 409).json({ error: found.problem, missing: Boolean(found.missing) });
    store.add(req.key, found.id);
    answer(req, res);
  });
  router.put("/players/:name/characters/:id", known, (req, res) => {
    const { label, move } = req.body ?? {};
    if (typeof label === "string") store.rename(req.key, req.params.id, label);
    else if (move === 1 || move === -1) store.move(req.key, req.params.id, move);
    else return res.status(400).json({ error: "Neplatná změna" });
    answer(req, res);
  });
  router.delete("/players/:name/characters/:id", known, (req, res) => {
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
    hub.broadcast({ p: "chars/" + id, source: "player", trashed: true });
    res.json({ trashed: true });
  });
  router.post("/characters/:id/restore", (req, res) => {
    if (!store.exists(req.params.id)) return res.status(404).json({ error: "Postava neexistuje" });
    store.restore(req.params.id);
    hub.broadcast({ p: "chars/" + req.params.id, source: "player", trashed: false });
    res.json({ trashed: false });
  });

  return router;
}

module.exports = { createPlayersRouter };
