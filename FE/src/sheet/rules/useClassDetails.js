import { useEffect, useState } from "react";

// Classes with their features, kept once loaded: { the request: the answer }.
const loaded = new Map();

const requestOf = ({ name, source, sub, subSource }) =>
  new URLSearchParams({ name, source, ...(sub ? { sub, subSource: subSource || "" } : {}) }).toString();

// the class, or what went wrong: "unknown" (not in the data), "missing" (no data), "failed"
async function load(request) {
  try {
    const res = await fetch(`/api/rules/class?${request}`);
    if (res.ok) {
      const detail = await res.json();
      loaded.set(request, detail);
      return detail;
    }
    if (res.status !== 404) return "failed";
    return (await res.json()).error === "Povolání není v datech" ? "unknown" : "missing";
  } catch {
    return "failed";
  }
}

// The picked classes' features, in the same order as `picks`.
export function useClassDetails(picks) {
  const [answers, setAnswers] = useState({}); // by request, so a late one never lands elsewhere
  const [attempt, setAttempt] = useState(0);
  const requests = picks.map(requestOf);
  const wanted = requests.join("\n");
  useEffect(() => {
    let current = true;
    for (const request of wanted ? wanted.split("\n") : [])
      if (!loaded.has(request))
        load(request).then((answer) => current && setAnswers((prev) => ({ ...prev, [request]: answer })));
    return () => {
      current = false;
    };
  }, [wanted, attempt]);

  const details = requests.map((r) => loaded.get(r) || answers[r]);
  const state = ["missing", "failed"].find((s) => details.includes(s)) || (details.includes(undefined) ? "loading" : "ready");
  const retry = () => {
    setAnswers({});
    setAttempt((n) => n + 1);
  };
  return { details, state, retry };
}
