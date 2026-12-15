// A load that overlapped a save of the views may have read them before the save: keep ours.
export const mergeLoaded = (shown, loaded, viewsSavedMeanwhile) =>
  shown && viewsSavedMeanwhile ? { ...loaded, _layout: shown._layout } : loaded;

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
