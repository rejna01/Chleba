import { useEffect, useMemo, useState } from "react";
import { ITEM_MATCHERS } from "../../dnd/fields/itemMatcher";
import { monkOf, stylesOf } from "./attack.js";

const ITEMS = ITEM_MATCHERS.map((m) => m.entity);

// Ordinary weapons of the rules data, the same for every character: kept once loaded.
let cached = null;

async function load() {
  try {
    const res = await fetch("/api/rules/weapons");
    if (res.status === 404) return { state: "missing", rules: null };
    if (!res.ok) return { state: "failed", rules: null };
    cached = { state: "ready", rules: await res.json() };
    return cached;
  } catch {
    return { state: "failed", rules: null };
  }
}

// What weapon rows are calculated from (see weaponRow); `data` is null until the rules are there.
// Loads only when `needed`. `spells` from useSpells, `turn`: the picked classes with their details.
export function useWeapons({ needed, values, old2014, feats, turn, spells }) {
  const [result, setResult] = useState(cached || { state: "loading", rules: null });
  const [attempt, setAttempt] = useState(0);
  const ready = result.state === "ready";
  useEffect(() => {
    if (!needed || ready) return undefined;
    let current = true;
    load().then((r) => current && setResult(r));
    return () => {
      current = false;
    };
  }, [needed, ready, attempt]);
  const retry = () => {
    setResult({ state: "loading", rules: null });
    setAttempt((n) => n + 1);
  };
  const { rules } = result;
  const { picks, details, index } = turn;
  const { lines, book } = spells;
  const names = useMemo(() => new Set(lines.map((s) => s.name)), [lines]); // "Thorn Whip" is no whip
  const data = useMemo(
    () =>
      needed && rules
        ? { values, weapons: rules.weapons, items: ITEMS, spells: names, lines, book, picks, details, old2014, monk: monkOf(values, old2014), styles: stylesOf({ values, feats, index }) }
        : null,
    [needed, rules, values, old2014, feats, index, names, lines, book, picks, details],
  );
  return { state: result.state, retry, data, properties: rules?.properties, masteries: rules?.masteries };
}
