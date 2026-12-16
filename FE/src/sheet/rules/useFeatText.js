import { useEffect, useState } from "react";

// Feats with their texts, kept once loaded: { the request: the entries }.
const loaded = new Map();

// the text, or what went wrong: "unknown" (not in the data), "missing" (no data), "failed"
async function load(request) {
  try {
    const res = await fetch(`/api/rules/feat?${request}`);
    if (res.ok) {
      const { entries } = await res.json();
      loaded.set(request, entries);
      return entries;
    }
    if (res.status !== 404) return "failed";
    return (await res.json()).error === "Feat není v datech" ? "unknown" : "missing";
  } catch {
    return "failed";
  }
}

// One feat's text, loaded when it is first opened.
export function useFeatText({ name, source }, open) {
  const [answer, setAnswer] = useState(null); // { request, result }, so a late one never lands elsewhere
  const [attempt, setAttempt] = useState(0);
  const request = new URLSearchParams({ name, source: source || "" }).toString();
  useEffect(() => {
    if (!open || !source || loaded.has(request)) return undefined;
    let current = true;
    load(request).then((result) => current && setAnswer({ request, result }));
    return () => {
      current = false;
    };
  }, [open, source, request, attempt]);

  const result = loaded.get(request) || (answer?.request === request ? answer.result : "loading");
  const retry = () => {
    setAnswer(null);
    setAttempt((n) => n + 1);
  };
  return Array.isArray(result) ? { entries: result, state: "ready" } : { entries: null, state: result, retry };
}
