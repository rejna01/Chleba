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

// The three default views a player can open, by their layout.
export const DEFAULT_VIEWS = {
  phb2014: { name: "PHB 2014", look: "phb2014" },
  phb2024: { name: "PHB 2024", look: "phb2024" },
  cards: { name: "Diary", look: "diary" },
};

// Makes a default view active, adding it if the character has no unchanged one yet.
// Other views (also arranged ones of the same layout) are never changed or removed.
export function openDefault(state, base) {
  const { name, look } = DEFAULT_VIEWS[base];
  const existing = state.views.find((v) => v.base === base && v.look === look && !v.pages);
  if (existing) return { ...state, active: existing.id };
  const taken = new Set(state.views.map((v) => v.id));
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return { ...state, active: id, views: [...state.views, { id, name, look, base, history: [] }] };
}

const BUILT = { looks: ["phb2014", "phb2024", "diary"], bases: ["phb2014", "phb2024", "cards"] };

// What to draw for the active view. Unknown looks and layouts are shown as PHB 2024;
// nothing is saved, so the stored view stays as it is.
export function displayView(state, built = BUILT) {
  const view = state.views.find((v) => v.id === state.active) || state.views[0];
  const look = built.looks.includes(view.look) ? view.look : "phb2024";
  const baseBuilt = built.bases.includes(view.base);
  const base = baseBuilt ? view.base : "phb2024";
  const pages = baseBuilt && Array.isArray(view.pages) ? view.pages : DEFAULT_LAYOUTS[base].pages;
  return { look, pages };
}
