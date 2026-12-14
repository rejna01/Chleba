// Pages of a layout: cleaning a saved layout, reading order, and which page holds a field.
import { SECTIONS, sectionHolds } from "./sections/registry.js";

// Drops unknown and repeated sections; keeps pages of other types as they are;
// `hidden` lists known sections that are on no page, so nothing is lost for good.
export function validatePages(pages, knownKeys) {
  const seen = new Set();
  const out = (Array.isArray(pages) ? pages : [])
    .filter((p) => p && typeof p === "object")
    .map((p) => {
      if (p.type !== "sheet") return p;
      const sections = (Array.isArray(p.sections) ? p.sections : []).filter((s) => {
        if (!s || !knownKeys.has(s.key) || seen.has(s.key)) return false;
        seen.add(s.key);
        return true;
      });
      return { ...p, sections };
    });
  const hidden = [...knownKeys].filter((k) => !seen.has(k)).sort();
  return { pages: out, hidden };
}

export const readingOrder = (sections) =>
  [...sections].sort((a, b) => a.y - b.y || a.x - b.x);

export const resolvePage = (pages, id) => pages.find((p) => p.id === id) || pages[0];

export function pagesForFields(pages, fieldIds, sections = SECTIONS) {
  const out = new Set();
  for (const page of pages) {
    if (page.type !== "sheet") continue;
    const holds = page.sections.some((s) => {
      const def = sections[s.key];
      return def && fieldIds.some((id) => sectionHolds(def, id));
    });
    if (holds) out.add(page.id);
  }
  return out;
}
