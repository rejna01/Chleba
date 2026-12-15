// A character's saved views (hidden field _layout): which look and layout the sheet shows.
// Format (see the design): { active, views: [{ id, name, look, base, pages?, history: [] }] }
// `unreadable` keeps anything we couldn't read, so saving never throws it away.
// Every change below is pure and returns the same state object when there is nothing to change.
import { DEFAULT_LAYOUTS } from "./layouts/index.js";
import { textOf } from "./values.js";

export const HISTORY_MAX = 30;
const NAME_MAX = 60;

const defaultState = () => ({
  active: "default",
  views: [{ id: "default", name: "PHB 2014", look: "phb2014", base: "phb2014", history: [] }],
});

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const isView = (v) => isObj(v) && typeof v.id === "string" && v.id !== "";
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// A repeated id gets a free one, so changing one view never changes another.
function withOwnIds(views) {
  const all = new Set(views.map((v) => v.id));
  const seen = new Set();
  return views.map((v) => {
    let id = v.id;
    for (let n = 2; seen.has(id) || (id !== v.id && all.has(id)); n++) id = `${v.id}-${n}`;
    seen.add(id);
    return id === v.id ? v : { ...v, id };
  });
}

export function readViews(raw) {
  if (raw == null || raw === "" || raw === "null") return defaultState();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = null;
  }
  if (!isObj(data)) return { ...defaultState(), unreadable: [raw] };

  const stored = Array.isArray(data.views) ? data.views : [];
  const unreadable = [
    ...(Array.isArray(data.unreadable) ? data.unreadable : []),
    ...(data.views === undefined || Array.isArray(data.views) ? [] : [data.views]),
    ...stored.filter((v) => !isView(v)),
  ];
  const views = withOwnIds(stored.filter(isView)).map((v) => {
    const history = Array.isArray(v.history) ? v.history.filter(isObj) : [];
    const damaged = Array.isArray(v.history) ? v.history.filter((h) => !isObj(h)) : v.history;
    if (damaged !== undefined && damaged?.length !== 0) unreadable.push({ view: v.id, history: damaged });
    const name = textOf(v.name) || v.id;
    if (v.name != null && typeof v.name === "object") unreadable.push({ view: v.id, name: v.name });
    return { ...v, name, history };
  });
  const state = views.length
    ? { ...data, active: views.some((v) => v.id === data.active) ? data.active : views[0].id, views }
    : { ...data, ...defaultState() };
  if (unreadable.length) state.unreadable = unreadable;
  return state;
}

// The three default views a player can open, by their layout.
export const DEFAULT_VIEWS = {
  phb2014: { name: "PHB 2014", look: "phb2014" },
  phb2024: { name: "PHB 2024", look: "phb2024" },
  cards: { name: "Diary", look: "diary" },
};

// How the looks are called in menus.
export const LOOK_NAMES = { phb2014: "PHB 2014", phb2024: "PHB 2024", diary: "Deník" };

export const lookName = (look) =>
  typeof look !== "string" ? "?" : Object.hasOwn(LOOK_NAMES, look) ? LOOK_NAMES[look] : look;

const findView = (state, id) => state.views.find((v) => v.id === id);
const withView = (state, id, change) => ({
  ...state,
  views: state.views.map((v) => (v.id === id ? change(v) : v)),
});

function freeId(state, wanted) {
  const taken = new Set(state.views.map((v) => v.id));
  let id = wanted;
  for (let n = 2; taken.has(id); n++) id = `${wanted}-${n}`;
  return id;
}

// Makes a default view active, adding it if the character has no unchanged one yet.
// Other views (also arranged ones of the same layout) are never changed or removed.
export function openDefault(state, base) {
  const { name, look } = DEFAULT_VIEWS[base];
  const existing = state.views.find((v) => v.base === base && v.look === look && !v.pages);
  if (existing) return pickView(state, existing.id);
  const id = freeId(state, base);
  return { ...state, active: id, views: [...state.views, { id, name, look, base, history: [] }] };
}

export function pickView(state, id) {
  return state.active === id || !findView(state, id) ? state : { ...state, active: id };
}

export function renameView(state, id, name) {
  const clean = String(name ?? "").trim().slice(0, NAME_MAX);
  const view = findView(state, id);
  if (!view || !clean || view.name === clean) return state;
  return withView(state, id, (v) => ({ ...v, name: clean }));
}

// The last view can't be deleted; deleting the open one opens the first that is left.
export function deleteView(state, id) {
  if (!findView(state, id) || state.views.length < 2) return state;
  const views = state.views.filter((v) => v.id !== id);
  return { ...state, active: state.active === id ? views[0].id : state.active, views };
}

// Opens a copy (with its own, empty history), as it is or in another look.
export function duplicateView(state, id, { name, look } = {}) {
  const view = findView(state, id);
  if (!view) return state;
  const suffix = look && look !== view.look ? ` – ${lookName(look)}` : " (kopie)";
  const copy = {
    ...view,
    id: freeId(state, id),
    name: name || `${view.name}${suffix}`,
    look: look || view.look,
    history: [],
  };
  return { ...state, active: copy.id, views: [...state.views, copy] };
}

const versionOf = ({ look, base, pages }) => (pages === undefined ? { look, base } : { look, base, pages });

// Changes a view's look, base or pages; what it looked like before goes to its history.
// `pages: undefined` goes back to the base's default pages.
export function changeView(state, id, changes, now) {
  const view = findView(state, id);
  if (!view) return state;
  const before = versionOf(view);
  const after = versionOf({ ...before, ...changes });
  if (same(before, after)) return state;
  return withView(state, id, (v) => {
    const changed = { ...v, ...after, history: [{ savedAt: now, ...before }, ...v.history].slice(0, HISTORY_MAX) };
    if (after.pages === undefined) delete changed.pages;
    return changed;
  });
}

export const restoreVersion = (state, id, version, now) =>
  changeView(state, id, { look: version.look, base: version.base, pages: version.pages }, now);

// Stores an arrangement made from `view`. If that view was deleted meanwhile (on another
// device), it comes back with the new arrangement.
export function saveArranged(state, view, pages, now) {
  if (findView(state, view.id)) return pickView(changeView(state, view.id, { pages }, now), view.id);
  const { pages: _old, ...rest } = view;
  const back = { ...rest, history: [], ...(pages === undefined ? {} : { pages }) };
  return { ...state, active: view.id, views: [...state.views, back] };
}

const BUILT = {
  looks: Object.values(DEFAULT_VIEWS).map((v) => v.look),
  bases: Object.keys(DEFAULT_VIEWS),
};

// What to draw for the active view. Unknown looks and layouts are shown as PHB 2024 (`known` is
// false); nothing is saved, so the stored view stays as it is.
export function displayView(state) {
  const view = findView(state, state.active) || state.views[0];
  const lookBuilt = BUILT.looks.includes(view.look);
  const baseBuilt = BUILT.bases.includes(view.base);
  const look = lookBuilt ? view.look : "phb2024";
  const base = baseBuilt ? view.base : "phb2024";
  const pages = baseBuilt && Array.isArray(view.pages) ? view.pages : DEFAULT_LAYOUTS[base].pages;
  return { id: view.id, name: view.name, look, base, pages, known: lookBuilt && baseBuilt };
}
