// Which spell the name of a row means: its whole name, alone or with a note behind it.

// "Hunter’s Mark" and "hunters mark" are the same; invisible characters come with pasted texts
const plain = (text) =>
  String(text ?? "").normalize("NFD").replace(/[\p{M}\p{Cf}'’`´]/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// from here on it is a note: "(1x free)", " - Elf", " + int mod", "! …", ", 60 ft", " 1x day"
const NOTE = /[([!;:,+]|\s[-–—]\s|\s\d+\s*x\b/i;
const MARKS = /(?:[\s/]+[CRM])+$/; // concentration, ritual, material

export function nameIn(text) {
  const whole = String(text ?? "").replace(/\p{Cf}/gu, "");
  const at = whole.search(NOTE);
  return plain((at < 0 ? whole : whole.slice(0, at)).trimEnd().replace(MARKS, ""));
}

const CORE = ["XPHB", "PHB"];

// name -> spell, one for a name: the edition of the character first, then the Player's Handbooks
export function spellBook(lines, old2014) {
  const edition = old2014 ? "2014" : "2024";
  const order = (s) => (s.edition === edition ? 0 : 2) + (CORE.includes(s.source) ? 0 : 1);
  const sorted = [...lines].sort((a, b) => order(a) - order(b));
  const book = new Map();
  const add = (name, spell) => {
    const key = plain(name);
    if (key && !book.has(key)) book.set(key, spell);
  };
  sorted.forEach((s) => add(s.name, s));
  sorted.forEach((s) => (s.alias || []).forEach((name) => add(name, s)));
  return book;
}

export const recogniseSpell = (text, book) => book?.get(plain(text)) ?? book?.get(nameIn(text)) ?? null;

export const spellKey = plain;
