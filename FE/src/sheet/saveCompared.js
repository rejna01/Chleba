// Saves a field that holds many things in one text (saved views, notes) without losing what
// another device stored meanwhile. `change` gets the stored text and returns the new one; when
// the server has something newer (409), it runs again on that, so both changes stay.

import { checkGone } from "../players/gone.js";

const TRIES = 5;
const TIMEOUT_MS = 15000;

export async function saveCompared({ char, field, raw, change, fetchFn = fetch, timeout = TIMEOUT_MS }) {
  let stored = raw ?? "";
  try {
    for (let i = 0; i < TRIES; i++) {
      const value = change(stored);
      const res = await fetchFn("/api/fields", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: char, nameOfField: field, value, expected: stored }),
        signal: AbortSignal.timeout(timeout),
      });
      checkGone(res);
      if (res.ok) return { ok: true, raw: value };
      if (res.status !== 409) return { ok: false };
      stored = (await res.json()).current ?? "";
    }
  } catch (err) {
    console.error(err);
  }
  return { ok: false };
}
