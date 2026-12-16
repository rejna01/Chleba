import { useEffect, useState } from "react";

// Texts of conditions and basic actions, the same for every character: kept once loaded.
let cached = null;

async function load() {
  try {
    const res = await fetch("/api/rules/conditions");
    if (res.status === 404) return { state: "missing", texts: null };
    if (!res.ok) return { state: "failed", texts: null };
    cached = { state: "ready", texts: await res.json() };
    return cached;
  } catch {
    return { state: "failed", texts: null };
  }
}

export function useRuleTexts() {
  const [result, setResult] = useState(cached || { state: "loading", texts: null });
  const [attempt, setAttempt] = useState(0);
  const ready = result.state === "ready";
  useEffect(() => {
    if (ready) return undefined;
    let current = true;
    load().then((r) => current && setResult(r));
    return () => {
      current = false;
    };
  }, [ready, attempt]);
  const retry = () => {
    setResult({ state: "loading", texts: null });
    setAttempt((n) => n + 1);
  };
  return { ...result, retry };
}
