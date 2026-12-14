// Server-Sent Events: one stream for the journal and the friend's DM Screen.

const PING_MS = 25000;

function createHub() {
  const clients = new Set();
  const write = (chunk) => {
    for (const res of clients) {
      try {
        res.write(chunk);
      } catch {
        clients.delete(res);
      }
    }
  };
  const ping = setInterval(() => write(": ping\n\n"), PING_MS);
  ping.unref();

  return {
    add(res) {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-store",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });
      res.write(": hello\n\n");
      clients.add(res);
      res.on("close", () => clients.delete(res));
    },
    broadcast(obj) {
      write("data: " + JSON.stringify(obj) + "\n\n");
    },
    sendRaw(data) {
      write("data: " + data + "\n\n");
    },
    size() {
      return clients.size;
    },
  };
}

module.exports = { createHub, hub: createHub() };
