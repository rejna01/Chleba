import { useEffect, useState } from "react";

// The list of creatures and their statblocks, kept once loaded: { the address: the answer }.
const loaded = new Map();

const LIST = "/api/rules/creatures";

// the answer, or what went wrong: "unknown" (not in the data), "missing" (no data), "failed"
async function load(address) {
  try {
    const res = await fetch(address);
    if (res.ok) {
      const answer = await res.json();
      loaded.set(address, answer);
      return answer;
    }
    if (res.status !== 404) return "failed";
    return (await res.json()).error === "Příšera není v datech" ? "unknown" : "missing";
  } catch {
    return "failed";
  }
}

// `address` null: nothing to load, so it isn't in the data
function useLoaded(address) {
  const [answer, setAnswer] = useState(null); // { address, result }, so a late one never lands elsewhere
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!address || loaded.has(address)) return undefined;
    let current = true;
    load(address).then((result) => current && setAnswer({ address, result }));
    return () => {
      current = false;
    };
  }, [address, attempt]);

  const result = !address ? "unknown" : loaded.get(address) || (answer?.address === address ? answer.result : "loading");
  const retry = () => {
    setAnswer(null);
    setAttempt((n) => n + 1);
  };
  return typeof result === "string" ? { data: null, state: result, retry } : { data: result, state: "ready", retry };
}

export function useCreatureList() {
  const { data, ...rest } = useLoaded(LIST);
  return { list: data?.creatures || null, ...rest };
}

const addressOf = (creature) => (creature?.source ? `/api/rules/creature?${new URLSearchParams({ name: creature.name, source: creature.source })}` : null);

// the statblock, or what went wrong, see load()
export async function fetchCreature(creature) {
  const address = addressOf(creature);
  return address ? loaded.get(address) || load(address) : "unknown";
}

// One statblock; a companion typed by hand (without a source) has none to load.
export function useCreature(creature) {
  const address = addressOf(creature);
  const { data, ...rest } = useLoaded(address);
  return { creature: data, ...rest };
}
