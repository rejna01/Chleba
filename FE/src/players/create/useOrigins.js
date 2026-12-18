import { useEffect, useState } from "react";

// Loaded rules data, kept: { the address: the data }.
const loaded = new Map();

// the data, or what went wrong: "missing" (no data, or an older preparation of it), "failed"
async function load(address) {
  try {
    const res = await fetch(address);
    if (!res.ok) return res.status === 404 ? "missing" : "failed";
    const data = await res.json();
    loaded.set(address, data);
    return data;
  } catch {
    return "failed";
  }
}

function useLoaded(address) {
  const [answer, setAnswer] = useState(null); // { address, result }, so a late one never lands elsewhere
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (loaded.has(address)) return undefined;
    let current = true;
    load(address).then((result) => current && setAnswer({ address, result }));
    return () => {
      current = false;
    };
  }, [address, attempt]);
  const result = loaded.get(address) || (answer?.address === address ? answer.result : "loading");
  const retry = () => {
    setAnswer(null);
    setAttempt((n) => n + 1);
  };
  return typeof result === "string" ? { data: null, state: result, retry } : { data: result, state: "ready", retry };
}

// { species, backgrounds } of the rules data
export const useOrigins = () => useLoaded("/api/rules/origins");
// the text of one; `kind` is "species" or "background"
export const useOriginText = (kind, { name, source }) => useLoaded(`/api/rules/origin?${new URLSearchParams({ kind, name, source })}`);
