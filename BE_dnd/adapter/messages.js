// The conversation with the DM (hidden field `_dmMessages`), in the friend's form:
// { i, f: "dm" | "pl" | "ses", t, at, sn?, r?, ra? }. Pure functions; none changes its input.

const MAX_MESSAGES = 200;
const MAX_TEXT = 2000;
const REACTIONS = ["u", "d", "q"];

const SENDERS = ["dm", "pl", "ses"];
// what both the sheet and the DM Screen can show: an id, a known sender and a text
const valid = (list) =>
  (Array.isArray(list) ? list : []).filter(
    (m) => m && typeof m === "object" && typeof m.i === "string" && m.i && SENDERS.includes(m.f) && typeof m.t === "string",
  );

function readMessages(raw) {
  try {
    return valid(JSON.parse(raw));
  } catch {
    return [];
  }
}

const cap = (list) => list.slice(-MAX_MESSAGES);

// the player's own message; the same id again is the same message, sent twice
function addOwn(list, { i, t }, now) {
  if (list.some((m) => m.i === i)) return list;
  return cap([...list, { i, f: "pl", t, at: now }]);
}

const fromDm = (m) => m.f === "dm";

function react(list, i, r, now) {
  return list.map((m) => (m.i === i && fromDm(m) ? { ...m, sn: true, r, ra: now } : m));
}

function markSeen(list, ids) {
  const named = new Set(ids);
  return list.map((m) => (named.has(m.i) && fromDm(m) ? { ...m, sn: true } : m));
}

// The DM Screen sends its whole list. Only what differs from the list it got (`seen`) is the DM's
// change: messages new to it are added, messages it dropped are deleted; the rest stays as it is now,
// because the player may have written, read or reacted meanwhile.
function mergeMessages(current, seen, sent) {
  const ids = (list) => new Set(valid(list).map((m) => m.i));
  const before = ids(seen);
  const after = ids(sent);
  const now = ids(current);
  const kept = valid(current).filter((m) => !before.has(m.i) || after.has(m.i));
  const added = valid(sent).filter((m) => !before.has(m.i) && !now.has(m.i));
  return cap([...kept, ...added]);
}

module.exports = { MAX_MESSAGES, MAX_TEXT, REACTIONS, readMessages, addOwn, react, markSeen, mergeMessages };
