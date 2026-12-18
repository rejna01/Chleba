// The friend's small API (/api/col, /api/doc, /api/events), served by the journal.
// Journal characters are answered here; everything else is passed through to the
// friend's server unchanged, so the friend's own diaries keep working.

const express = require("express");
const {
  getFieldsMap,
  isJournalCharacter,
  isTrashed,
  listJournalIds,
  writeFields,
} = require("../adapter/characters");
const { buildS, isOurChip, toDoc } = require("../adapter/toDoc");
const { fromDoc } = require("../adapter/fromDoc");

const BODY_LIMIT = "6mb"; // above the friend's own 5 MB, so its error message reaches the page

function cleanPath(p) {
  return String(p || "").replace(/^\/+|\/+$/g, "");
}

// party: journal ids the DM Screen lists, in order (it draws only the first 4).
// Empty = every journal character. Others still open directly by id.
function createDmApiRouter({ db, hub, friendUrl, party = [] }) {
  const partyIds = () => {
    if (!party.length) return listJournalIds(db);
    return party.filter((id) => isJournalCharacter(db, id));
  };
  const router = express.Router();
  const raw = express.raw({ type: () => true, limit: BODY_LIMIT });

  const insertNotice = db.prepare(
    "INSERT INTO notices (entity_id, kind, text, sticky, ref, created_at, dismissed_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  );

  async function passThrough(req, res) {
    const hasBody = Buffer.isBuffer(req.body) && req.body.length > 0;
    try {
      const upstream = await fetch(friendUrl + req.originalUrl, {
        method: req.method,
        headers: req.headers["content-type"] ? { "Content-Type": req.headers["content-type"] } : {},
        body: hasBody ? req.body : undefined,
      });
      const body = Buffer.from(await upstream.arrayBuffer());
      res.status(upstream.status);
      const type = upstream.headers.get("content-type");
      if (type) res.set("Content-Type", type);
      res.set("Cache-Control", "no-store");
      res.send(body);
    } catch {
      res.status(502).json({ error: "friend server unavailable" });
    }
  }

  const askedId = (req) => cleanPath(req.query.p).match(/^chars\/([^/]+)$/)?.[1] ?? null;

  function journalId(req) {
    const id = askedId(req);
    return id && isJournalCharacter(db, id) ? id : null;
  }

  const openNotice = db.prepare(
    "SELECT id FROM notices WHERE entity_id = ? AND kind = 'msg' AND ref = ? AND dismissed_at IS NULL",
  );
  const dismissNotice = db.prepare("UPDATE notices SET dismissed_at = ? WHERE id = ?");

  function saveDmWrite(id, data) {
    const fields = getFieldsMap(db, id);
    const newS = JSON.parse(data.s);
    const { changes, notices, removed } = fromDoc(newS, data.sum, fields);
    if (!Object.keys(changes).length && !notices.length) {
      // nothing changed, but the DM Screen may have lost a chip of ours: it loads the character again
      const chips = (cd) => JSON.stringify((Array.isArray(cd) ? cd : []).filter(isOurChip).map((c) => c.n));
      if (chips(newS.cd) !== chips(buildS(fields).cd)) hub.broadcast({ p: "chars/" + id, source: "player", fields: {} });
      return;
    }
    const now = Date.now();
    const sent = [];
    const dismissed = [];
    db.transaction(() => {
      writeFields(db, id, changes);
      // toasts of messages that are gone
      for (const ref of removed) {
        for (const { id: noticeId } of openNotice.all(id, ref)) {
          dismissNotice.run(now, noticeId);
          dismissed.push(noticeId);
        }
      }
      for (const n of notices) {
        const info = insertNotice.run(
          id,
          n.kind,
          n.text,
          n.sticky ? 1 : 0,
          n.ref,
          now,
          n.sticky ? null : now,
        );
        sent.push({ ...n, id: Number(info.lastInsertRowid), createdAt: now });
      }
    })();
    // the messages themselves are fetched by the sheet, not sent to every open page
    const { _dmMessages, ...fieldsOut } = changes;
    hub.broadcast({
      p: "chars/" + id,
      source: "dm",
      fields: fieldsOut,
      notices: sent,
      ...(_dmMessages !== undefined && { messages: true }),
      ...(dismissed.length && { dismissed }),
    });
  }

  router.get("/events", (req, res) => hub.add(res));

  router.all("/col", raw, (req, res) => {
    if (cleanPath(req.query.p) !== "chars") return passThrough(req, res);
    if (req.method !== "GET") return res.status(405).json({ error: "method" });
    res.set("Cache-Control", "no-store");
    res.json(partyIds().map((id) => ({ id, data: toDoc(getFieldsMap(db, id)) })));
  });

  router.all("/doc", raw, (req, res) => {
    const id = journalId(req);
    // ours in the trash (the DM sees only those with a name): the friend's server would make another one of it
    const asked = askedId(req);
    if (!id && asked && isTrashed(db, asked) && getFieldsMap(db, asked).characterName?.trim()) {
      res.set("Cache-Control", "no-store");
      return req.method === "GET" ? res.json({ exists: false }) : res.status(410).json({ error: "character is in the trash" });
    }
    if (!id) return passThrough(req, res);
    res.set("Cache-Control", "no-store");
    if (req.method === "GET") return res.json({ exists: true, data: toDoc(getFieldsMap(db, id)) });
    if (req.method !== "PUT") return res.status(405).json({ error: "method" });
    let data;
    try {
      data = JSON.parse(Buffer.isBuffer(req.body) ? req.body.toString("utf8") : "");
      if (!data || typeof data.s !== "string") throw new Error("bad");
      saveDmWrite(id, data);
    } catch {
      return res.status(400).json({ error: "bad document" });
    }
    res.json({ ok: true });
  });

  return router;
}

module.exports = { createDmApiRouter };
