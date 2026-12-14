// Loads a character's values for the new sheet. A failed request is reported as such:
// an empty sheet must never look like a loaded one (saving from it would overwrite data).
export async function loadValues(char, fetchFn = fetch) {
  try {
    const res = await fetchFn(`/api/fields/${encodeURIComponent(char)}/values`);
    if (!res.ok) return { ok: false };
    return { ok: true, values: await res.json() };
  } catch {
    return { ok: false };
  }
}
