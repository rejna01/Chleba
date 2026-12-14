const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const { createHub } = require("../live/hub");
const { relayFriendEvents } = require("../live/relay");

function fakeRes() {
  const res = { written: [], headers: null, handlers: {} };
  res.writeHead = (code, headers) => {
    res.code = code;
    res.headers = headers;
  };
  res.write = (chunk) => res.written.push(String(chunk));
  res.on = (event, fn) => {
    res.handlers[event] = fn;
  };
  return res;
}

function waitFor(check, ms = 2000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => {
      if (check()) return resolve();
      if (Date.now() - start > ms) return reject(new Error("timed out"));
      setTimeout(tick, 10);
    };
    tick();
  });
}

function stubFriend() {
  let connections = 0;
  const server = http.createServer((req, res) => {
    if (req.url === "/api/events") {
      connections++;
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.end('data: {"p":"chars/shade"}\n\n');
      return;
    }
    res.writeHead(404).end();
  });
  return new Promise((resolve) =>
    server.listen(0, () =>
      resolve({
        url: "http://127.0.0.1:" + server.address().port,
        connections: () => connections,
        close: () => server.close(),
      }),
    ),
  );
}

test("hub sends SSE headers and broadcasts to clients", () => {
  const hub = createHub();
  const res = fakeRes();
  hub.add(res);
  assert.equal(res.headers["Content-Type"], "text/event-stream");
  assert.equal(res.headers["X-Accel-Buffering"], "no");
  hub.broadcast({ p: "x" });
  assert.ok(res.written.includes('data: {"p":"x"}\n\n'));
  assert.equal(hub.size(), 1);
  res.handlers.close();
  assert.equal(hub.size(), 0);
});

test("relays the friend's events unchanged", async () => {
  const friend = await stubFriend();
  const sent = [];
  const stop = relayFriendEvents(friend.url, { sendRaw: (d) => sent.push(d) }, { retryMs: 5000 });
  await waitFor(() => sent.length >= 1);
  stop();
  friend.close();
  assert.equal(sent[0], '{"p":"chars/shade"}');
});

test("reconnects after the friend's stream ends", async () => {
  const friend = await stubFriend();
  const sent = [];
  const stop = relayFriendEvents(friend.url, { sendRaw: (d) => sent.push(d) }, { retryMs: 50 });
  await waitFor(() => friend.connections() >= 2 && sent.length >= 2);
  stop();
  friend.close();
  assert.deepEqual(sent.slice(0, 2), ['{"p":"chars/shade"}', '{"p":"chars/shade"}']);
});
