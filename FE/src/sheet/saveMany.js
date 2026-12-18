// Saves several fields at once, all or none: each change is { nameOfField, expected, value } and
// counts only while the server still has `expected`. After a conflict, `current` has what it has. `first`: these changes
// weren't sent before, so the same text on the server is somebody else's change.

import { checkGone } from "../players/gone.js";

const TIMEOUT_MS = 15000;

export async function saveMany({ char, changes, first, fetchFn = fetch, timeout = TIMEOUT_MS }) {
  try {
    const res = await fetchFn("/api/fields/many", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: char, changes, first }),
      signal: AbortSignal.timeout(timeout),
    });
    checkGone(res);
    if (res.ok) return { ok: true };
    if (res.status === 409) return { ok: false, current: (await res.json()).current };
  } catch (err) {
    console.error(err);
  }
  return { ok: false };
}
