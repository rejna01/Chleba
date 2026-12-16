// Changing a view's pages in layout mode. Pure; a change that does nothing returns the same array.
import { SECTIONS, SECTION_KEYS, sectionHolds } from "./sections/registry.js";
import { DEFAULT_LAYOUTS } from "./layouts/index.js";
import { validatePages } from "./pages.js";
import { textOf } from "./values.js";
import { freeSpot, tidySections, COLUMNS } from "./arrange.js";

const PAGE_NAME_MAX = 40;
const isSheet = (p) => p.type === "sheet";
const emptyPage = (id, title) => ({ id, title, type: "sheet", columns: COLUMNS, sections: [] });

const SIZES = new Map();
for (const layout of Object.values(DEFAULT_LAYOUTS))
  for (const page of layout.pages)
    for (const { key, w, h } of page.sections) if (!SIZES.has(key)) SIZES.set(key, { w, h });

export const defaultSize = (key) => ({ ...(SIZES.get(key) || { w: 4, h: 3 }) });

function freeId(pages) {
  const taken = new Set(pages.map((p) => p.id));
  let n = 1;
  while (taken.has(`page-${n}`)) n++;
  return `page-${n}`;
}

// a title that isn't text can't be drawn
function withTextTitle(item) {
  if (item.title === undefined || typeof item.title === "string") return item;
  const { title, ...rest } = item;
  return textOf(title) ? { ...rest, title: textOf(title) } : rest;
}

export const pageTitle = (page) => textOf(page.title) || textOf(page.id) || "?";

// What the sheet draws: known boxes once, all inside the grid, every page with its own id.
export function cleanPages(pages) {
  const valid = validatePages(pages, SECTION_KEYS).pages;
  if (!valid.length) return [emptyPage("main", "Stránka 1")];
  // pages of other types stay untouched, so their ids are taken first
  const seen = new Set(valid.filter((p) => !isSheet(p)).map((p) => p.id));
  return valid.map((p) => {
    if (!isSheet(p)) return p;
    const id = typeof p.id === "string" && p.id && !seen.has(p.id) ? p.id : freeId([...valid, ...[...seen].map((s) => ({ id: s }))]);
    seen.add(id);
    const sections = tidySections(p.sections.map(withTextTitle), defaultSize);
    return { ...withTextTitle(p), id, sections };
  });
}

const UNTITLED = { header: "Character", details: "Details", spellcasting: "Spellcasting" };

export function listTitle(key) {
  const plain = key.replace(/2014$|Cards$/, "");
  const title = SECTIONS[key].title || UNTITLED[plain] || plain;
  if (key.includes("2014")) return `${title} (2014)`;
  return key.endsWith("Cards") ? `${title} (Deník)` : title;
}

// Boxes on no page. `covered`: everything in it is already shown by other boxes.
export function hiddenSections(pages) {
  const placed = pages.filter(isSheet).flatMap((p) => p.sections.map((s) => SECTIONS[s.key]));
  return validatePages(pages, SECTION_KEYS)
    .hidden.map((key) => ({
      key,
      title: listTitle(key),
      covered: SECTIONS[key].fields.length > 0 && SECTIONS[key].fields.every((id) => placed.some((def) => sectionHolds(def, id))),
    }))
    .sort((a, b) => a.title.localeCompare(b.title));
}

const pageOf = (pages, key) => pages.find((p) => isSheet(p) && p.sections.some((s) => s.key === key));
const without = (pages, key) =>
  pages.map((p) =>
    isSheet(p) && p.sections.some((s) => s.key === key)
      ? { ...p, sections: tidySections(p.sections.filter((s) => s.key !== key), defaultSize) }
      : p,
  );
const bottomOf = (sections) => Math.max(0, ...sections.map((s) => s.y + s.h));
// into the first hole that is big enough, otherwise to the bottom
const append = (pages, pageId, section) =>
  pages.map((p) =>
    p.id === pageId ? { ...p, sections: [...p.sections, { ...section, ...freeSpot(p.sections, section) }] } : p,
  );
const sheetPage = (pages, id) => pages.find((p) => p.id === id && isSheet(p));

export const hideSection = (pages, key) => (pageOf(pages, key) ? without(pages, key) : pages);

export function showSection(pages, pageId, key) {
  if (!SECTION_KEYS.has(key) || pageOf(pages, key) || !sheetPage(pages, pageId)) return pages;
  return append(pages, pageId, { key, x: 0, y: 0, ...defaultSize(key) });
}

export function moveToPage(pages, key, pageId) {
  const from = pageOf(pages, key);
  if (!from || from.id === pageId || !sheetPage(pages, pageId)) return pages;
  return append(without(pages, key), pageId, from.sections.find((s) => s.key === key));
}

export const addPage = (pages, title) => [...pages, emptyPage(freeId(pages), title)];

export function renamePage(pages, id, title) {
  const clean = String(title ?? "").trim().slice(0, PAGE_NAME_MAX);
  const page = pages.find((p) => p.id === id);
  if (!page || !clean || page.title === clean) return pages;
  return pages.map((p) => (p.id === id ? { ...p, title: clean } : p));
}

export function movePage(pages, id, step) {
  const from = pages.findIndex((p) => p.id === id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= pages.length) return pages;
  const out = [...pages];
  out.splice(to, 0, ...out.splice(from, 1));
  return out;
}

export const canDeletePage = (pages, id) => Boolean(sheetPage(pages, id)) && pages.filter(isSheet).length > 1;

// Its boxes become hidden ones; their values stay (and show under "Other fields").
export const deletePage = (pages, id) => (canDeletePage(pages, id) ? pages.filter((p) => p.id !== id) : pages);

export function mergePages(pages) {
  const sheets = pages.filter(isSheet);
  if (sheets.length < 2) return pages;
  const sections = [];
  for (const p of sheets) {
    const offset = bottomOf(sections);
    sections.push(...p.sections.map((s) => ({ ...s, y: s.y + offset })));
  }
  return pages.filter((p) => !isSheet(p) || p === sheets[0]).map((p) => (p === sheets[0] ? { ...p, sections } : p));
}

// An arrangement equal to the default is stored as no pages, so it follows later improvements.
export function pagesToStore(base, pages) {
  const standard = cleanPages(DEFAULT_LAYOUTS[base].pages);
  return JSON.stringify(pages) === JSON.stringify(standard) ? undefined : pages;
}
