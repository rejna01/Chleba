// One request: { ok, status, data }; `error` is what to tell the player.
export async function ask(method, path, body) {
  try {
    const res = await fetch(`/api${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json();
    return res.ok ? { ok: true, status: res.status, data } : { ok: false, status: res.status, data, error: data.error || "Nepovedlo se to." };
  } catch {
    return { ok: false, status: 0, error: "Server neodpověděl. Zkus to znovu." };
  }
}

export const playerPath = (name) => `/players/${encodeURIComponent(name)}`;
export const listedPath = (name, id) => `${playerPath(name)}/characters/${encodeURIComponent(id)}`;
export const characterPath = (id) => `/characters/${encodeURIComponent(id)}`;
