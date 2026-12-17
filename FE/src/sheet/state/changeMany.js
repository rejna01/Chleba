// One change of several fields, computed by change(values) => { field: new text }. If the server
// has something newer, it is computed again on that. Resolves to { ok, stored, from }: what the
// server has now and the values it was computed on. `unsure`: it may or may not have been stored,
// so counting it again could count it twice.

import { saveMany } from "../saveMany.js";

const TRIES = 5;

export async function changeMany({ char, values, change, fetchFn = fetch }) {
  let from = values;
  let newer = {};
  let lost = false;
  for (let i = 0; i < TRIES; i++) {
    const next = change(from);
    const fields = Object.keys(next);
    if (!fields.length) return { ok: true, stored: newer, from };
    const changes = fields.map((id) => ({ nameOfField: id, expected: String(from[id] ?? ""), value: next[id] }));
    let answered = false;
    const listening = async (...request) => {
      const res = await fetchFn(...request);
      answered = res.status < 500; // a proxy answers so when the server didn't
      return res;
    };
    const send = (first) => saveMany({ char, changes, first, fetchFn: listening });
    let result = await send(true);
    if (!result.ok && !answered) {
      lost = true;
      result = await send(); // what is already stored is no conflict, so it counts once
    }
    if (result.ok) return { ok: true, stored: { ...newer, ...next }, from };
    if (!result.current || lost) return { ok: false, unsure: !answered || lost };
    newer = { ...newer, ...result.current };
    from = { ...from, ...result.current };
  }
  return { ok: false, unsure: false };
}
