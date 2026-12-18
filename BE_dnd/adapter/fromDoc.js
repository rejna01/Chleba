// A DM Screen write (new state S) -> journal field changes + notices for the player.
// Only DM-writable keys are read, and a key counts as changed only if it differs
// from the snapshot the DM Screen last received (sum._dm), so stale values the DM
// Screen resends don't overwrite newer player edits.

const crypto = require("crypto");
const { isOurChip, buildS, pickDm } = require("./toDoc");
const { diffInventory } = require("./inventory");
const { mergeMessages } = require("./messages");

const randomId = () => "i" + crypto.randomBytes(6).toString("hex");
const str = (v) => (v == null ? "" : String(v));
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const parseJson = (v, fallback) => {
  try {
    return JSON.parse(v) ?? fallback;
  } catch {
    return fallback;
  }
};

function notice(kind, text, sticky, extra = {}) {
  return {
    kind,
    field: null,
    label: null,
    from: null,
    to: null,
    text,
    sticky,
    ref: null,
    ...extra,
  };
}

function countSaves(ds) {
  const list = Array.isArray(ds) ? ds : [];
  return {
    p: Math.min(3, list.filter((x) => x === "p").length),
    f: Math.min(3, list.filter((x) => x === "f").length),
  };
}

// The same condition in the DM Screen's form, which leaves out what it doesn't use.
const conditionForm = (c) =>
  c.n === "Exhaustion" ? `${Math.max(1, Number(c.l) || 1)}` : JSON.stringify([c.t || "", c.w ?? null]);

// The DM Screen sends the whole list: only what differs from the list it got (`seen`) is the DM's
// change, the rest stays as it is now, because the player may have changed it meanwhile.
function mergeConditions(current, seen, sent) {
  const named = (list) => new Map((Array.isArray(list) ? list : []).filter((c) => c && c.n).map((c) => [c.n, c]));
  const before = named(seen);
  const after = named(sent);
  const changed = (n) => !before.has(n) || conditionForm(before.get(n)) !== conditionForm(after.get(n));
  const kept = (Array.isArray(current) ? current : []).flatMap((c) => {
    if (!c || !c.n) return [c];
    if (!after.has(c.n)) return before.has(c.n) ? [] : [c];
    if (!changed(c.n)) return [c];
    const { t, l, w, ...others } = c;
    return [{ ...others, ...after.get(c.n) }];
  });
  const there = named(current);
  return [...kept, ...[...after.values()].filter((c) => !there.has(c.n) && changed(c.n))];
}

function fromDoc(newS, sentSum, fields, newIid = randomId) {
  const cur = buildS(fields);
  const snap = (sentSum && sentSum._dm) || pickDm(cur);
  // The DM Screen normalises hp/thp before resending them (blank hp = max,
  // text = 0, thp 0 = blank), so compare those in its form, not raw.
  // The maximum is the one it had then, the player may have changed it since.
  const hpm = (sentSum && sentSum.hpm) ?? cur.hpm;
  const normHp = (v) => String(v === "" || v == null ? hpm : +v || 0);
  const normThp = (v) => (+v ? String(+v) : "");
  const touched = (k) =>
    k === "hp"
      ? normHp(newS.hp) !== normHp(snap.hp)
      : k === "thp"
        ? normThp(newS.thp) !== normThp(snap.thp)
        : !same(newS[k], snap[k]);
  const changes = {};
  const notices = [];

  if (touched("hp")) {
    const to = str(newS.hp);
    if (to !== cur.hp) {
      changes.currentHitPoints = to;
      notices.push(
        notice("hp", `DM: HP ${cur.hp} → ${to}`, false, {
          field: "currentHitPoints",
          label: "HP",
          from: cur.hp,
          to,
        }),
      );
    }
  }

  if (touched("thp")) {
    let to = str(newS.thp).trim();
    if (to === "0") to = "";
    if (to !== cur.thp) {
      changes.temporaryHitPoints = to;
      const from = cur.thp || "0";
      notices.push(
        notice("hp", `DM: temp HP ${from} → ${to || "0"}`, false, {
          field: "temporaryHitPoints",
          label: "temp HP",
          from,
          to: to || "0",
        }),
      );
    }
  }

  if (touched("insp")) {
    const to = !!newS.insp;
    if (to !== cur.insp) {
      changes.inspiration = to ? "1" : "";
      notices.push(
        notice("insp", to ? "DM: you got Inspiration" : "DM: Inspiration used", false, {
          field: "inspiration",
        }),
      );
    }
  }

  if (touched("ds")) {
    const to = countSaves(newS.ds);
    const from = countSaves(cur.ds);
    if (to.p !== from.p || to.f !== from.f) {
      for (let i = 1; i <= 3; i++) {
        changes["deathSavesCheckboxSuccess" + i] = i <= to.p ? "1.0" : "0.0";
        changes["deathSavesCheckboxFailure" + i] = i <= to.f ? "1.0" : "0.0";
      }
      notices.push(
        notice("ds", `DM: death saves ${to.p} ✓ ${to.f} ✗`, false, { field: "deathSaves" }),
      );
    }
  }

  if (touched("inv")) {
    const hidden = parseJson(fields._inventory, []);
    const r = diffInventory(
      Array.isArray(hidden) ? hidden : [],
      snap.inv,
      Array.isArray(newS.inv) ? newS.inv : [],
      newIid,
    );
    if (r.events.length) {
      changes._inventory = JSON.stringify(r.hidden);
      for (const e of r.events) {
        const text =
          e.type === "add"
            ? `DM added: ${e.n}${e.q > 1 ? " ×" + e.q : ""}`
            : e.type === "remove"
              ? `DM removed: ${e.n}`
              : `DM: ${e.n} ×${e.from} → ×${e.to}`;
        notices.push(notice("item", text, true));
      }
    }
  }

  if (touched("cd")) {
    const own = (list) => (Array.isArray(list) ? list.filter((c) => !isOurChip(c)) : list);
    const now = own(cur.cd);
    const to = mergeConditions(now, own(snap.cd), own(newS.cd));
    if (!same(to, now)) {
      changes._conditions = JSON.stringify(to);
      const names = (list) => list.map((c) => c && c.n).filter((n) => n && n !== "Exhaustion");
      const before = names(now);
      const after = names(to);
      for (const n of after.filter((n) => !before.includes(n)))
        notices.push(notice("cond", `DM: you are ${n}`, true));
      for (const n of before.filter((n) => !after.includes(n)))
        notices.push(notice("cond", `DM: ${n} removed`, true));
    }
  }

  if (touched("conc") || touched("concs")) {
    const on = !!newS.conc;
    const spell = newS.concs == null ? cur.concs : str(newS.concs);
    if (on !== cur.conc || spell !== cur.concs) {
      changes._conc = JSON.stringify({ on, spell });
      if (on) notices.push(notice("conc", `DM: concentrating on ${spell}`, true));
      else if (cur.conc) notices.push(notice("conc", `DM: concentration on ${spell} ended`, true));
    }
  }

  if (touched("exh")) {
    const to = String(parseInt(newS.exh, 10) || 0);
    if (to !== cur.exh) {
      changes._exh = to;
      notices.push(notice("cond", `DM: exhaustion ${cur.exh} → ${to}`, true));
    }
  }

  const removed = [];
  if (touched("dmm")) {
    const to = mergeMessages(cur.dmm, snap.dmm, newS.dmm);
    if (!same(to, cur.dmm)) {
      changes._dmMessages = JSON.stringify(to);
      const known = new Set(cur.dmm.map((m) => m.i));
      for (const m of to) {
        if (m.f === "dm" && !known.has(m.i)) notices.push(notice("msg", `💬 DM: ${str(m.t)}`, true, { ref: m.i }));
      }
      const left = new Set(to.map((m) => m.i));
      removed.push(...cur.dmm.filter((m) => !left.has(m.i)).map((m) => m.i));
    }
  }

  // removed: ids of messages that are gone (deleted by the DM, or dropped from a full list)
  return { changes, notices, removed };
}

module.exports = { fromDoc, mergeConditions };
