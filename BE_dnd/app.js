const express = require("express");
const path = require("path");

const db = require("./db/db");
const { hub } = require("./live/hub");
const { createDmApiRouter } = require("./routes/dmApi");
const fieldsRouter = require("./routes/fields");
const fileUploadRouter = require("./routes/filesUpload");
const { createMessagesRouter } = require("./routes/messages");
const { createNoticesRouter } = require("./routes/notices");
const { createPlayersRouter } = require("./routes/players");
const rulesRouter = require("./routes/rules");

function createApp() {
  const app = express();
  // e.g. DM_PARTY=Z33v14n,keryth,Shade
  const party = (process.env.DM_PARTY || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const friendUrl = process.env.FRIEND_API_URL || "http://127.0.0.1:8080";

  // DM Screen API first: it reads raw bodies (up to 6 MB) itself,
  // so it must come before express.json() and its 100 kB limit.
  app.use(
    "/api",
    createDmApiRouter({
      db,
      hub,
      friendUrl,
      party,
    }),
  );

  // ===== middleware =====
  app.use(express.json({ limit: "16mb" })); // saved views with their history can be large

  // ⚠️ multer si řeší multipart sám, NEDÁVAT express.urlencoded pro upload
  app.use(express.urlencoded({ extended: false }));

  // ===== API routes =====
  app.use("/api/fields", fieldsRouter);
  app.use("/api/rules", rulesRouter);
  app.use("/api/fileUpload", fileUploadRouter);
  app.use("/api/notices", createNoticesRouter({ db, hub }));
  app.use("/api/messages", createMessagesRouter({ db, hub, party }));

  app.use("/api", createPlayersRouter({ db, hub, friendUrl }));

  app.use("/uploads", express.static(path.join(__dirname, "uploads")));

  // ===== built sheet (when no nginx serves it) =====
  const frontendDir = process.env.FRONTEND_DIR;
  if (frontendDir) {
    app.use(express.static(frontendDir));
    // React routes (/:char) get the page; /api and /uploads keep their 404s
    app.get(/^\/(?!api\/|uploads\/).*/, (req, res) =>
      res.sendFile(path.join(path.resolve(frontendDir), "index.html")),
    );
  }

  // ===== error handler (multer atd.) =====
  app.use((err, req, res, next) => {
    if (err.message?.includes("Pouze obrázky")) {
      return res.status(400).json({ error: err.message });
    }
    console.error(err);
    res.status(500).json({ error: "Interní chyba serveru" });
  });

  return app;
}

module.exports = { createApp };
