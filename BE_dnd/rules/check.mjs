// Checks the downloaded rules data as the sheet would show it. Run by hand after fetch.js:
//   node BE_dnd/rules/check.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { featureLevels } from "../../FE/src/sheet/rules/features.js";
import { needsText } from "../../FE/src/sheet/rules/feats.js";
import { blockOf } from "../../FE/src/sheet/rules/text.js";

const { rulesDir } = createRequire(import.meta.url)("./dir.js");
const dir = path.join(rulesDir(), "class");
const KNOWN = new Set(["entries", "options", "item", "list", "table", "cell", "row", "inset", "insetReadaloud", "quote", "abilityDc", "abilityAttackMod", "statblock", "section"]);
const problems = new Map(); // problem -> first place
const problem = (what, where) => problems.has(what) || problems.set(what, where);

function checkRaw(e, where) {
  if (Array.isArray(e)) return e.forEach((x) => checkRaw(x, where));
  if (!e || typeof e !== "object") return undefined;
  if (e.type && !KNOWN.has(e.type)) problem(`unknown block ${e.type}`, where);
  if (e.unresolved) problem(`unresolved reference ${e.name}`, where);
  return Object.values(e).forEach((x) => checkRaw(x, where));
}
function checkShown(b, where) {
  if (Array.isArray(b)) return b.forEach((x) => checkShown(x, where));
  if (typeof b === "string" && /\{@|undefined|\[object/.test(b)) problem(`raw text "${b.slice(0, 60)}"`, where);
  if (b && typeof b === "object") Object.values(b).forEach((x) => checkShown(x, where));
  return undefined;
}

let classes = 0;
let subclasses = 0;
const longest = { kb: 0 };
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
  const { subclasses: subs, ...cls } = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
  classes += 1;
  for (const subclass of [null, ...subs]) {
    const where = `${cls.name} ${cls.source}${subclass ? ` / ${subclass.name} ${subclass.source}` : ""}`;
    if (subclass) subclasses += 1;
    const detail = { ...cls, subclass };
    const kb = JSON.stringify(detail).length / 1024;
    if (kb > longest.kb) Object.assign(longest, { kb, where });
    if (subclass && !subclass.features.length) problem(`no features`, where);
    if (subclass?.features.some((f) => f.level < cls.subclassLevel)) problem(`a feature before the subclass: ${where}`, where);
    for (let level = 1; level <= 20; level++) {
      const items = featureLevels(detail, { level }, null).filter((l) => !l.ahead).flatMap((l) => l.items);
      if (!items.length && level > 1) problem(`nothing at level ${level}`, where);
      if (level < 20) continue;
      if (new Set(items.map((i) => i.id)).size !== items.length) problem(`repeated features: ${where}`, where);
      for (const item of items) {
        checkRaw(item.entries, `${where}: ${item.name}`);
        checkShown(item.entries.map(blockOf), `${where}: ${item.name}`);
        if (!item.entries.length) problem(`no text: ${item.id}`, where);
      }
    }
  }
}
const { feats } = JSON.parse(fs.readFileSync(path.join(rulesDir(), "index.json"), "utf8"));
const texts = JSON.parse(fs.readFileSync(path.join(rulesDir(), "feats.json"), "utf8"));
const raw = JSON.parse(fs.readFileSync(path.join(rulesDir(), "raw", "feats.json"), "utf8")).feat;
const CATEGORIES = new Set([null, "General", "Origin", "Epic Boon", "Dragonmark", "Dark Gift", "Fighting Style"]);
for (const f of feats) {
  const where = `${f.name} ${f.source}`;
  const text = texts[`${f.name}|${f.source}`];
  if (!text?.length) problem(`no text: ${where}`, where);
  checkRaw(text, where);
  checkShown((text || []).map(blockOf), where);
  if (!CATEGORIES.has(f.category)) problem(`unknown category ${f.category}`, where);
  if (/Special|undefined|\{@|\[object/.test(needsText(f))) problem(`prerequisite "${needsText(f)}"`, where);
  const gains = raw.find((r) => r.name === f.name && r.source === f.source).ability?.some((a) => !a.hidden);
  if (Boolean(gains) !== (text?.[0]?.name === "Ability Score Increase")) problem(`ability increase: ${where}`, where);
}
console.log(`largest answer: ${Math.round(longest.kb)} kB (${longest.where})`);
for (const [what, where] of problems) console.log(`- ${what}  (${where})`);
console.log(`${classes} classes, ${subclasses} subclasses, ${feats.length} feats: ${problems.size ? `${problems.size} problems` : "OK"}`);
process.exitCode = problems.size ? 1 : 0;
