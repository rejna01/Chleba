import { useEffect, useState } from "react";

// The rules index is the same for every character: kept once it has loaded.
let cached = null;

async function loadIndex() {
  try {
    const res = await fetch("/api/rules/index");
    if (res.status === 404) return { index: null, state: "missing" };
    if (!res.ok) return { index: null, state: "failed" };
    cached = { index: await res.json(), state: "ready" };
    return cached;
  } catch {
    return { index: null, state: "failed" };
  }
}

// Loads when a window first needs it, so the sheet itself never waits for the rules.
export function useRules(open) {
  const [result, setResult] = useState(cached || { index: null, state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const ready = result.state === "ready";
  useEffect(() => {
    if (!open || ready) return undefined;
    let current = true;
    loadIndex().then((r) => current && setResult(r));
    return () => {
      current = false;
    };
  }, [open, ready, attempt]);
  const retry = () => {
    setResult({ index: null, state: "loading" });
    setAttempt((n) => n + 1);
  };
  return { ...result, retry };
}
