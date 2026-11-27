import express from "express";
import path from "node:path";
import fs from "node:fs";
import multer from "multer";
import { images, clientDir } from "./paths.js";
import { authRouter, serverHost } from "./auth.js";
import { library } from "./library.js";
import { streamAudioTrack, streamEpisode, streamSubtitle } from "./stream.js";
import { discard } from "./files.js";
import { serveHfImage, useHfStorage } from "./storage.js";
const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use((_req, res, next) => {
  res.set("X-Content-Type-Options", "nosniff");
  next();
});
app.use("/api", (req, res, next) => {
  // Vite proxies API traffic on the same origin as the page.
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.get("origin");
    if (origin && new URL(origin).host !== req.get("host"))
      return res.status(403).json({ error: "Origen no permitido." });
  }
  next();
});
if (useHfStorage) {
  app.get("/uploads/images/:name", serveHfImage);
} else {
  app.use(
    "/uploads/images",
    express.static(images, { index: false, fallthrough: false }),
  );
}
app.get("/api/stream/:episodeId", streamEpisode);
app.get("/api/audio/:trackId", streamAudioTrack);
app.get("/api/subtitles/:subId", streamSubtitle);
app.use("/api/auth", authRouter);
app.use("/api", library);
app.use("/api", (_req, res) =>
  res.status(404).json({ error: "Ruta no encontrada." }),
);
const dist = path.join(clientDir, "dist");
app.use(express.static(dist));
app.get("/{*page}", (req, res) => {
  if (path.extname(req.path) || !fs.existsSync(path.join(dist, "index.html")))
    return res.sendStatus(404);
  res.sendFile(path.join(dist, "index.html"));
});
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (req.file) discard(req.file.path);
  for (const item of Object.values(req.files || {}).flat()) discard(item.path);
  const isUpload = err instanceof multer.MulterError;
  const status = isUpload
    ? err.code === "LIMIT_FILE_SIZE"
      ? 413
      : 400
    : err.status || 500;
  if (status >= 500) console.error(err);
  const message = isUpload
    ? status === 413
      ? "El archivo supera el tamaño permitido."
      : "Comprueba los archivos enviados."
    : status >= 500
      ? "No se pudo completar la operación."
      : err.message;
  res.status(status).json({ error: message });
});
const port = Number(process.env.PORT || 4317);
const server = app.listen(port, serverHost, () =>
  console.log(`ZenAnime · http://${serverHost}:${server.address().port}`),
);
// Local uploads can exceed the default five-minute request timeout.
server.requestTimeout = 0;
