import { test } from "node:test";
import assert from "node:assert/strict";
import { REACTIONS, timeText, unread, unreadIds } from "./chat.js";

const list = [
  { i: "a", f: "dm", t: "a", at: 1 },
  { i: "b", f: "dm", t: "b", at: 2, sn: true },
  { i: "c", f: "pl", t: "c", at: 3 },
  { i: "d", f: "ses", t: "Session 4", at: 4 },
  { i: "e", f: "dm", t: "e", at: 5 },
];

test("only unread messages from the DM count", () => {
  assert.equal(unread(list), 2);
  assert.deepEqual(unreadIds(list), ["a", "e"]);
  assert.equal(unread([]), 0);
});

test("a time from today is only the time, an older one has its date", () => {
  const now = new Date(2026, 11, 18, 20, 0).getTime();
  assert.equal(timeText(new Date(2026, 11, 18, 9, 5).getTime(), now), "09:05");
  assert.equal(timeText(new Date(2026, 11, 17, 18, 3).getTime(), now), "17. 12. 18:03");
  assert.equal(timeText(new Date(2025, 11, 18, 18, 3).getTime(), now), "18. 12. 2025 18:03");
});

test("reactions as the DM Screen shows them", () => {
  assert.deepEqual(REACTIONS, { u: "👍", d: "👎", q: "❓" });
});
