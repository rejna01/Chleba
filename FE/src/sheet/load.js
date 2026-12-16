// A load that overlapped a save of these fields may have read them before the save: keep ours.
export const mergeLoaded = (shown, loaded, savedMeanwhile) =>
  shown ? { ...loaded, ...Object.fromEntries(savedMeanwhile.map((id) => [id, shown[id]])) } : loaded;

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
