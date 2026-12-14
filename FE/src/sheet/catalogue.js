// The field catalogue shared with the backend (shared/sheetCatalogue.json).
import data from "../../../shared/sheetCatalogue.json" with { type: "json" };

export const FIELDS = new Map(data.fields.map((f) => [f.id, f]));
const PATTERNS = data.patterns.map((p) => ({ re: new RegExp(p.pattern), type: p.type }));

export function fieldType(id) {
  const f = FIELDS.get(id);
  if (f) return f.type;
  const p = PATTERNS.find((x) => x.re.test(id));
  return p ? p.type : "text";
}

// A field the sheet knows (catalogue id or a list-row pattern); "_" names are never fields.
export const isSheetField = (id) => FIELDS.has(id) || PATTERNS.some((x) => x.re.test(id));
