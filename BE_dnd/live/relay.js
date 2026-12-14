// Follow the friend's /api/events stream and re-send each event to our clients,
// so the friend's diaries keep getting live updates through the journal backend.

function relayFriendEvents(friendUrl, hub, { retryMs = 3000 } = {}) {
  let stopped = false;
  let controller = null;
  let timer = null;

  async function connect() {
    if (stopped) return;
    controller = new AbortController();
    try {
      const res = await fetch(friendUrl + "/api/events", { signal: controller.signal });
      if (!res.ok || !res.body) throw new Error("HTTP " + res.status);
      const decoder = new TextDecoder();
      let buffer = "";
      for await (const chunk of res.body) {
        buffer += decoder.decode(chunk, { stream: true });
        let nl;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).replace(/\r$/, "");
          buffer = buffer.slice(nl + 1);
          if (line.startsWith("data:")) hub.sendRaw(line.slice(5).trim());
        }
      }
    } catch {
      // friend server down or stream broken: retry below
    }
    if (!stopped) timer = setTimeout(connect, retryMs);
  }

  connect();
  return function stop() {
    stopped = true;
    clearTimeout(timer);
    if (controller) controller.abort();
  };
}

module.exports = { relayFriendEvents };
