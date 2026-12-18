// Short texts for a spell's row, from its data. What the code doesn't know gives an empty text.

const UNITS = { action: "Action", bonus: "Bonus", reaction: "Reaction" };
const many = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const LONG = { round: (n) => many(n, "round"), minute: (n) => `${n} min`, hour: (n) => `${n} h`, day: (n) => many(n, "day") };
const PLACES = { self: "Self", touch: "Touch", sight: "Sight", unlimited: "Unlimited" };
const AREAS = new Set(["cone", "cube", "cylinder", "emanation", "hemisphere", "line", "radius", "sphere"]);

const amountOf = (known, unit, n) => (Object.hasOwn(known, unit ?? "") ? known[unit](n) : "");
const timeText = ({ number, unit }) => (Object.hasOwn(UNITS, unit) ? UNITS[unit] : amountOf(LONG, unit, number));

function rangeText({ type, distance = {} }) {
  if (type === "special") return "Special";
  const unit = { feet: "ft", miles: "mile" }[distance.type];
  if (AREAS.has(type)) return unit ? `Self (${distance.amount}-${unit} ${type})` : "";
  if (unit) return unit === "ft" ? `${distance.amount} ft` : many(distance.amount, unit);
  return PLACES[distance.type] ?? "";
}

function durationText({ type, duration }) {
  if (type === "permanent") return "Until dispelled";
  return type === "timed" ? amountOf(LONG, duration?.type, duration?.amount) : "";
}

export const SCHOOLS = { A: "Abjuration", C: "Conjuration", D: "Divination", E: "Enchantment", V: "Evocation", I: "Illusion", N: "Necromancy", T: "Transmutation" };
export const levelText = (level) => (level ? `Level ${level}` : "Cantrip");
export const abilityShort = (ability) => ability.charAt(0).toUpperCase() + ability.slice(1, 3);

export function spellDetails(spell) {
  const { time, range, components, duration, meta, savingThrow, spellAttack } = spell;
  return {
    castingTime: (time || []).map(timeText).filter(Boolean).join(" / "),
    range: range ? rangeText(range) : "",
    concentration: Boolean(duration?.some((d) => d.concentration)),
    ritual: Boolean(meta?.ritual),
    material: Boolean(components?.m),
    notes: [
      duration?.[0] && durationText(duration[0]),
      spellAttack?.length && "Spell attack",
      savingThrow?.length && `${savingThrow.map(abilityShort).join(" / ")} save`,
    ]
      .filter(Boolean)
      .join(" · "),
  };
}

const CELLS = { CastingTime: "castingTime", Range: "range", Concentration: "concentration", Ritual: "ritual", Material: "material", Notes: "notes" };

// { field: text or true } for the cells of the row `id` nothing is stored in. A mark switched off is stored.
export function shown(values, id, spell) {
  if (!spell) return {};
  const details = spellDetails(spell);
  return Object.fromEntries(
    Object.entries(CELLS)
      .map(([cell, name]) => [`${id}${cell}`, details[name]])
      .filter(([field, detail]) => detail && !String(values[field] ?? "").trim()),
  );
}
