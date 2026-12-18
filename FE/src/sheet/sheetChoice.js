// The old picture sheet, or the new one at ?sheet=new. Nothing is remembered: a plain address is always the old one.
export const sheetChoice = (params) => (params.get("sheet") === "new" ? "new" : "old");
