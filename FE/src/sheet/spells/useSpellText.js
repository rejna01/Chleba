import { useEffect, useState } from "react";

// Whole spells with their texts, kept once loaded: { the request: the spell }.
const loaded = new Map();

// the spell, or what went wrong: "unknown" (not in the data), "missing" (no data), "failed"
async function load(request) {
  try {
    const res = await fetch(`/api/rules/spell?${request}`);
    if (res.ok) {
      const spell = await res.json();
      loaded.set(request, spell);
      return spell;
    }
    if (res.status !== 404) return "failed";
    return (await res.json()).error === "Kouzlo není v datech" ? "unknown" : "missing";
  } catch {
    return "failed";
  }
}

// The text of a spell; one that doesn't have it with it is loaded.
export function useSpellText(spell) {
  const [answer, setAnswer] = useState(null); // { request, result }, so a late one never lands elsewhere
  const [attempt, setAttempt] = useState(0);
  const request = spell.entries ? "" : new URLSearchParams({ name: spell.name, source: spell.source }).toString();
  useEffect(() => {
    if (!request || loaded.has(request)) return undefined;
    let current = true;
    load(request).then((result) => current && setAnswer({ request, result }));
    return () => {
      current = false;
    };
  }, [request, attempt]);

  const result = request ? loaded.get(request) || (answer?.request === request ? answer.result : "loading") : spell;
  const retry = () => {
    setAnswer(null);
    setAttempt((n) => n + 1);
  };
  if (typeof result === "string") return { entries: null, state: result, retry };
  return { entries: [...result.entries, ...(result.entriesHigherLevel || [])], state: "ready", retry };
}
