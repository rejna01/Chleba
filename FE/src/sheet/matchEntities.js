// Splits text into plain parts and parts matching a known spell, feat, item, … (for tooltips).
// matchers: [{ regex, ...entity }] as built by FE/src/dnd/fields/*Matcher.js.
export function matchEntities(text, matchers) {
  let parts = [{ text: String(text ?? ""), entity: null }];
  for (const { regex, ...entity } of matchers || []) {
    const next = [];
    for (const part of parts) {
      if (part.entity) {
        next.push(part);
        continue;
      }
      const re = new RegExp(regex.source, regex.flags.includes("g") ? regex.flags : regex.flags + "g");
      let last = 0;
      let m;
      while ((m = re.exec(part.text)) !== null) {
        if (m[0] === "") {
          re.lastIndex++;
          continue;
        }
        if (m.index > last) next.push({ text: part.text.slice(last, m.index), entity: null });
        next.push({ text: m[0], entity });
        last = m.index + m[0].length;
      }
      if (last < part.text.length) next.push({ text: part.text.slice(last), entity: null });
    }
    parts = next;
  }
  return parts.length ? parts : [{ text: "", entity: null }];
}
