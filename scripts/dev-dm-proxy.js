// Local stand-in for nginx on the DM Screen's site:
//   /api/*  -> journal backend (3000), which serves the DM Screen's API
//   else    -> friend's server.js (8080), which serves the DM Screen page
// Usage: node scripts/dev-dm-proxy.js   then open http://localhost:8081/#dm

const http = require("http");

const PORT = +process.env.DEV_PROXY_PORT || 8081;
const JOURNAL = { host: "127.0.0.1", port: 3000 };
const FRIEND = { host: "127.0.0.1", port: 8080 };

http
  .createServer((req, res) => {
    const target = req.url.startsWith("/api/") ? JOURNAL : FRIEND;
    const upstream = http.request(
      { ...target, method: req.method, path: req.url, headers: req.headers },
      (up) => {
        res.writeHead(up.statusCode, up.headers);
        up.pipe(res); // streams, so SSE works
      },
    );
    upstream.on("error", () => {
      if (!res.headersSent) res.writeHead(502, { "Content-Type": "text/plain" });
      res.end("upstream unavailable");
    });
    req.pipe(upstream);
    res.on("close", () => upstream.destroy());
  })
  .listen(PORT, () => console.log("DM proxy on http://localhost:" + PORT));
