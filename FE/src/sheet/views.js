// A character's saved views (hidden field _layout): which look and layout the sheet shows.
// Format (see the design): { active, views: [{ id, name, look, base, pages?, history: [] }] }
import { DEFAULT_LAYOUTS } from "./layouts/index.js";

const defaultState = () => ({
  active: "default",
  views: [{ id: "default", name: "PHB 2014", look: "phb2014", base: "phb2014", history: [] }],
});

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

export function readViews(raw) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return defaultState();
  }
  if (!isObj(data) || !Array.isArray(data.views)) return defaultState();
  const views = data.views
    .filter((v) => isObj(v) && typeof v.id === "string" && v.id)
    .map((v) => ({ ...v, history: Array.isArray(v.history) ? v.history : [] }));
  if (!views.length) return defaultState();
  const active = views.some((v) => v.id === data.active) ? data.active : views[0].id;
  return { active, views };
}

// What to draw for the active view. Looks and layouts not built yet are shown as PHB 2024;
// nothing is saved, so the stored view stays as it is.
export function displayView(state, built = { looks: ["phb2024", "phb2014"], bases: ["phb2024", "phb2014"] }) {
  const view = state.views.find((v) => v.id === state.active) || state.views[0];
  const look = built.looks.includes(view.look) ? view.look : "phb2024";
  const baseBuilt = built.bases.includes(view.base);
  const base = baseBuilt ? view.base : "phb2024";
  const pages = baseBuilt && Array.isArray(view.pages) ? view.pages : DEFAULT_LAYOUTS[base].pages;
  return { look, pages };
}
