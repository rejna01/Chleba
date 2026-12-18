import { useEffect, useMemo, useState } from "react";
import { SPELL_MATCHERS } from "../../dnd/fields/spellMatcher";
import { spellMatchers } from "./matchers.js";
import { spellBook } from "./names.js";

// the 2024 spells the journal always has; without the classes that have them
const BASIC = SPELL_MATCHERS.map((m) => ({ ...m.entity, edition: "2024" }));

// Spells of all books, the same for every character: kept once loaded.
let cached = null;

async function load() {
  try {
    const res = await fetch("/api/rules/spells");
    if (res.status === 404) return { state: "missing", lines: BASIC };
    if (!res.ok) return { state: "failed", lines: BASIC };
    cached = { state: "ready", lines: (await res.json()).spells };
    return cached;
  } catch {
    return { state: "failed", lines: BASIC };
  }
}

// { state, retry, lines, book, matchers, full }. Until the list is loaded (only when `needed`), and
// without it, there are the 2024 spells; `full` says the list is here.
export function useSpells({ needed, old2014 }) {
  const [result, setResult] = useState(cached || { state: "loading", lines: BASIC });
  const [attempt, setAttempt] = useState(0);
  const full = result.state === "ready";
  useEffect(() => {
    if (!needed || full) return undefined;
    let current = true;
    load().then((r) => current && setResult(r));
    return () => {
      current = false;
    };
  }, [needed, full, attempt]);
  const retry = () => {
    setResult({ state: "loading", lines: BASIC });
    setAttempt((n) => n + 1);
  };
  const { lines } = result;
  const book = useMemo(() => spellBook(lines, old2014), [lines, old2014]);
  const matchers = useMemo(() => spellMatchers(SPELL_MATCHERS, book), [book]);
  return { state: result.state, retry, lines, book, matchers, full };
}
