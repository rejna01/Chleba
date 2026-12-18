// Test helpers: a stub of the friend's server, a running journal app, and an SSE reader.
const http = require("http");

function stubFriend() {
  const requests = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      requests.push({ method: req.method, url: req.url, bodyLength: body.length });
      res.setHeader("Content-Type", "application/json");
      if (req.method === "GET" && req.url === "/api/col?p=chars") {
        res.end(JSON.stringify([{ id: "shade", data: { s: "{}" } }]));
        return;
      }
      if (req.method === "GET" && req.url === "/api/doc?p=chars/theirs") {
        res.end(JSON.stringify({ exists: true, data: { s: "{}" } }));
        return;
      }
      res.end(
        JSON.stringify({ friend: true, method: req.method, url: req.url, bodyLength: body.length }),
      );
    });
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () =>
      resolve({
        url: "http://127.0.0.1:" + server.address().port,
        requests,
        close: () => new Promise((r) => server.close(r)),
      }),
    ),
  );
}

function listen(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () =>
      resolve({
        url: "http://127.0.0.1:" + server.address().port,
        close: () => {
          server.closeAllConnections();
          return new Promise((r) => server.close(r));
        },
      }),
    );
  });
}

// Open /api/events and collect parsed events; next(pred) waits for a matching one.
async function openEvents(baseUrl) {
  const controller = new AbortController();
  const res = await fetch(baseUrl + "/api/events", { signal: controller.signal });
  const events = [];
  const waiters = [];
  (async () => {
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      for await (const chunk of res.body) {
        buffer += decoder.decode(chunk, { stream: true });
        let i;
        while ((i = buffer.indexOf("\n\n")) >= 0) {
          const block = buffer.slice(0, i);
          buffer = buffer.slice(i + 2);
          const line = block.split("\n").find((l) => l.startsWith("data:"));
          if (!line) continue;
          const ev = JSON.parse(line.slice(5).trim());
          events.push(ev);
          for (const w of [...waiters]) {
            if (w.pred(ev)) {
              waiters.splice(waiters.indexOf(w), 1);
              w.resolve(ev);
            }
          }
        }
      }
    } catch {
      // aborted
    }
  })();
  return {
    events,
    next(pred, ms = 2000) {
      const found = events.find(pred);
      if (found) return Promise.resolve(found);
      return new Promise((resolve, reject) => {
        const w = { pred, resolve };
        waiters.push(w);
        setTimeout(() => reject(new Error("no matching event")), ms).unref();
      });
    },
    close: () => controller.abort(),
  };
}

module.exports = { stubFriend, listen, openEvents };
