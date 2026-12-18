// The player's side of the conversation with the DM. Each request changes one thing in the stored
// list, so the player and the DM writing at the same moment never lose each other's messages.

const express = require("express");
const { getFieldsMap, isJournalCharacter, writeFields } = require("../adapter/characters");
const { MAX_MESSAGES, MAX_TEXT, REACTIONS, readMessages, addOwn, react, markSeen } = require("../adapter/messages");

const ID = /^[a-z0-9]{6,40}$/i;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// closes the sticky toasts of these messages; returns the notice ids
function dismissMessageNotices(db, char, refs, now) {
  const open = db.prepare(
    "SELECT id FROM notices WHERE entity_id = ? AND kind = 'msg' AND ref = ? AND dismissed_at IS NULL",
  );
  const close = db.prepare("UPDATE notices SET dismissed_at = ? WHERE id = ?");
  const ids = [];
  for (const ref of refs) {
    for (const { id } of open.all(char, ref)) {
      close.run(now, id);
      ids.push(id);
    }
  }
  return ids;
}

function createMessagesRouter({ db, hub, party = [] }) {
  const router = express.Router();
  const inParty = (char) => !party.length || party.includes(char);
  const read = (char) => readMessages(getFieldsMap(db, char)._dmMessages);
  const answer = (res, char, messages) => {
    res.set("Cache-Control", "no-store");
    res.json({ messages, dm: inParty(char) });
  };

  router.param("char", (req, res, next, char) => {
    if (!isJournalCharacter(db, char)) return res.status(404).json({ error: "Postava neexistuje" });
    next();
  });

  // change(list, now) -> { list, refs? } | { status, error }; stores and tells others only what changed
  function update(req, res, change) {
    const { char } = req.params;
    const now = Date.now();
    const result = db.transaction(() => {
      const before = read(char);
      const out = change(before, now);
      if (out.status) return out;
      const changed = !same(out.list, before);
      if (changed) writeFields(db, char, { _dmMessages: JSON.stringify(out.list) });
      const dismissed = dismissMessageNotices(db, char, out.refs || [], now);
      return { list: out.list, changed, dismissed };
    })();
    if (result.status) return res.status(result.status).json({ error: result.error });
    if (result.changed || result.dismissed.length) {
      hub.broadcast({
        p: "chars/" + char,
        source: "player",
        messages: true,
        ...(result.dismissed.length && { dismissed: result.dismissed }),
      });
    }
    answer(res, char, result.list);
  }

  router.get("/:char", (req, res) => answer(res, req.params.char, read(req.params.char)));

  router.post("/:char", (req, res) => {
    const { i, t } = req.body || {};
    const text = typeof t === "string" ? t.trim() : "";
    if (typeof i !== "string" || !ID.test(i) || !text || text.length > MAX_TEXT) {
      return res.status(400).json({ error: "Neplatná zpráva" });
    }
    update(req, res, (list, now) => ({ list: addOwn(list, { i, t: text }, now) }));
  });

  router.post("/:char/seen", (req, res) => {
    const { ids } = req.body || {};
    if (!Array.isArray(ids) || ids.length > MAX_MESSAGES || !ids.every((x) => typeof x === "string")) {
      return res.status(400).json({ error: "Neplatný seznam" });
    }
    update(req, res, (list) => ({ list: markSeen(list, ids), refs: ids }));
  });

  router.post("/:char/:i/react", (req, res) => {
    const { r } = req.body || {};
    if (!REACTIONS.includes(r)) return res.status(400).json({ error: "Neplatná reakce" });
    update(req, res, (list, now) => {
      if (!list.some((m) => m.i === req.params.i && m.f === "dm")) return { status: 404, error: "Zpráva neexistuje" };
      return { list: react(list, req.params.i, r, now), refs: [req.params.i] };
    });
  });

  return router;
}

module.exports = { createMessagesRouter, dismissMessageNotices };
