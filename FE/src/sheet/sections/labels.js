import { FIELDS } from "../catalogue.js";

// A field's label in a section: the section's own wording, else the catalogue's.
export const labelOf = (p, id) => p.section.props?.labels?.[id] ?? FIELDS.get(id)?.label ?? id;
