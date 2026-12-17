// The hidden field `_wildShape`: { known: [{ name, source }], form: null or { kind, name, source,
// ac, speed, max, hp, id } }. `kind` is "beast" or "star". `ac` and `speed` are for the DM Screen;
// `max` (and `hp`, when it isn't full) is there only for a beast with its own HP (2014); `id` is the
// click that took the form. What isn't understood stays there.

const text = (v) => typeof v === "string" && Boolean(v.trim());
const object = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
const whole = (n, least) => Number.isInteger(n) && n >= least;

// the field as it is stored
export function storedForms(raw) {
  try {
    return object(JSON.parse(raw)) || {};
  } catch {
    return {};
  }
}

export const sameForm = (a, b) => a.name === b.name && a.source === b.source;

function readForm(form) {
  if (!object(form) || !text(form.name) || !["beast", "star"].includes(form.kind)) return null;
  const { kind, name, source, ac, speed, max, hp, id } = form;
  return {
    kind,
    name,
    ...(text(source) && { source }),
    ...(text(ac) && { ac }),
    ...(text(speed) && { speed }),
    ...(whole(max, 1) && { max, hp: whole(hp, 0) ? Math.min(hp, max) : max }),
    ...(text(id) && { id }),
  };
}

export function readForms(raw) {
  const stored = storedForms(raw);
  const known = (Array.isArray(stored.known) ? stored.known : []).filter((f) => f && text(f.name) && text(f.source));
  return {
    known: known.filter((f, i) => known.findIndex((o) => sameForm(o, f)) === i).map(({ name, source }) => ({ name, source })),
    form: readForm(stored.form),
  };
}

// `part`: { known } or { form }
export const withForms = (raw, part) => JSON.stringify({ ...storedForms(raw), ...part });
