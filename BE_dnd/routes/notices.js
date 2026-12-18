// Sticky DM notices: the player's toasts that stay until closed, on every device.

const express = require("express");
const { getFieldsMap, isTrashed, writeFields } = require("../adapter/characters");
const { markSeen, readMessages } = require("../adapter/messages");

function createNoticesRouter({ db, hub }) {
  const router = express.Router();

  router.get("/:char", (req, res) => {
    const rows = db
      .prepare(
        "SELECT id, kind, text, ref, created_at FROM notices WHERE entity_id = ? AND sticky = 1 AND dismissed_at IS NULL ORDER BY id",
      )
      .all(req.params.char);
    res.set("Cache-Control", "no-store");
    res.json(
      rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        text: r.text,
        sticky: true,
        ref: r.ref,
        createdAt: r.created_at,
      })),
    );
  });

  router.post("/:noticeId/dismiss", (req, res) => {
    const row = db.prepare("SELECT * FROM notices WHERE id = ?").get(Number(req.params.noticeId));
    if (!row) return res.status(404).json({ error: "not found" });
    if (isTrashed(db, row.entity_id)) return res.status(410).json({ error: "Postava je v koši" });

    let read = false; // a message became read
    db.transaction(() => {
      db.prepare("UPDATE notices SET dismissed_at = ? WHERE id = ? AND dismissed_at IS NULL").run(
        Date.now(),
        row.id,
      );
      if (row.kind === "msg" && row.ref) {
        const messages = readMessages(getFieldsMap(db, row.entity_id)._dmMessages);
        const seen = markSeen(messages, [row.ref]);
        if (JSON.stringify(seen) !== JSON.stringify(messages)) {
          writeFields(db, row.entity_id, { _dmMessages: JSON.stringify(seen) });
          read = true;
        }
      }
    })();

    hub.broadcast({
      p: "chars/" + row.entity_id,
      source: "player",
      dismissed: [row.id],
      ...(read && { messages: true }),
    });
    res.json({ ok: true });
  });

  return router;
}

module.exports = { createNoticesRouter };
