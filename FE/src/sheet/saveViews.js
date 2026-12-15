// Saves a change of the character's views on top of what is stored now. `update` is a pure
// function of the views; when another device saved meanwhile (409), it runs again on the
// newer state, so both changes stay.
import { readViews } from "./views.js";

const TRIES = 5;
const TIMEOUT_MS = 15000;

export async function saveViews({ char, raw, update, fetchFn = fetch, timeout = TIMEOUT_MS }) {
  let stored = raw ?? "";
  try {
    for (let i = 0; i < TRIES; i++) {
      const before = readViews(stored);
      const after = update(before);
      // nothing to change here, but another device may have changed it: the server checks
      const value = after === before ? stored : JSON.stringify(after);
      const res = await fetchFn("/api/fields", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: char, nameOfField: "_layout", value, expected: stored }),
        signal: AbortSignal.timeout(timeout),
      });
      if (res.ok) return { ok: true, raw: value };
      if (res.status !== 409) return { ok: false };
      stored = (await res.json()).current ?? "";
    }
  } catch (err) {
    console.error(err);
  }
  return { ok: false };
}
