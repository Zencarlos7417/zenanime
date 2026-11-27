import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
import { commit, uploadFile } from "@huggingface/hub";
import { images, videos } from "./paths.js";
import { discard, fail } from "./files.js";

const hfRepoName = (process.env.HF_DATASET_REPO || "").trim();
const hfToken = (process.env.HF_TOKEN || "").trim();

if ((hfRepoName && !hfToken) || (!hfRepoName && hfToken)) {
  throw new Error(
    "Configura tanto HF_DATASET_REPO como HF_TOKEN para usar almacenamiento en Hugging Face.",
  );
}

export const useHfStorage = Boolean(hfRepoName && hfToken);
const hfRepo = { type: "dataset", name: hfRepoName };

const videoTypes = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
};

const imageTypes = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

async function fetchHfResolve(repoPath, { method = "GET", range } = {}) {
  let url = `https://huggingface.co/datasets/${hfRepoName}/resolve/main/${repoPath}`;
  let sendAuth = true;
  for (let hops = 0; hops < 6; hops++) {
    const headers = {};
    if (sendAuth) headers.Authorization = `Bearer ${hfToken}`;
    if (range) headers.Range = range;
    const response = await fetch(url, {
      method,
      headers,
      redirect: "manual",
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) return response;
      const nextUrl = new URL(location, url);
      if (nextUrl.origin !== new URL(url).origin) sendAuth = false;
      url = nextUrl.toString();
      continue;
    }
    return response;
  }
  throw fail("Demasiadas redirecciones al acceder al archivo.", 502);
}

function pipeWebStream(upstream, res, next) {
  if (!upstream.body) return res.end();
  const readable = Readable.fromWeb(upstream.body);
  readable.on("error", (err) =>
    res.headersSent ? res.destroy(err) : next(err),
  );
  res.on("close", () => readable.destroy());
  readable.pipe(res);
}

export async function saveImage(file) {
  if (!useHfStorage) return "/uploads/images/" + file.filename;
  const repoPath = "images/" + file.filename;
  try {
    await uploadFile({
      repo: hfRepo,
      accessToken: hfToken,
      file: { path: repoPath, content: pathToFileURL(file.path) },
      commitTitle: "Upload image " + file.filename,
    });
    return "/uploads/images/" + file.filename;
  } finally {
    discard(file.path);
  }
}

export async function saveVideo(filename) {
  const localPath = path.join(videos, path.basename(filename));
  if (!useHfStorage) return path.basename(filename);
  const repoPath = "videos/" + path.basename(filename);
  try {
    await uploadFile({
      repo: hfRepo,
      accessToken: hfToken,
      file: { path: repoPath, content: pathToFileURL(localPath) },
      commitTitle: "Upload episode " + path.basename(filename),
    });
    return path.basename(filename);
  } finally {
    discard(localPath);
  }
}

export async function removeMedia(entries) {
  const localTargets = [];
  const hfOps = [];
  for (const item of entries) {
    if (!item) continue;
    if (item.kind === "image" && item.url?.startsWith("/uploads/images/")) {
      const name = path.basename(item.url);
      localTargets.push(path.join(images, name));
      hfOps.push({ operation: "delete", path: "images/" + name });
    } else if (item.kind === "video" && item.ep && !item.ep.demo) {
      const name = path.basename(item.ep.file);
      localTargets.push(path.join(videos, name));
      hfOps.push({ operation: "delete", path: "videos/" + name });
    }
  }
  if (!useHfStorage) {
    localTargets.forEach(discard);
    return;
  }
  if (!hfOps.length) return;
  try {
    await commit({
      repo: hfRepo,
      accessToken: hfToken,
      title: "Remove media",
      operations: hfOps,
    });
  } catch (err) {
    console.warn("No se pudo eliminar un archivo en Hugging Face:", err.message);
  }
}

export async function serveHfImage(req, res, next) {
  try {
    const name = path.basename(req.params.name || "");
    const ext = path.extname(name).toLowerCase();
    if (!name || !imageTypes[ext]) return res.sendStatus(404);
    const upstream = await fetchHfResolve("images/" + name, {
      method: req.method === "HEAD" ? "HEAD" : "GET",
    });
    if (upstream.status === 404) return res.sendStatus(404);
    if (!upstream.ok)
      throw fail("No se pudo cargar la imagen desde almacenamiento.", 502);
    const length = upstream.headers.get("content-length");
    res.set({
      "Content-Type": upstream.headers.get("content-type") || imageTypes[ext],
      "Cache-Control": "public, max-age=31536000, immutable",
      ...(length ? { "Content-Length": length } : {}),
    });
    if (req.method === "HEAD") return res.end();
    pipeWebStream(upstream, res, next);
  } catch (err) {
    next(err);
  }
}

export async function streamHfVideo(filename, req, res, next) {
  const name = path.basename(filename);
  const ext = path.extname(name).toLowerCase();
  const method = req.method === "HEAD" ? "HEAD" : "GET";
  const initial = await fetch(
    `https://huggingface.co/datasets/${hfRepoName}/resolve/main/videos/${name}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${hfToken}`,
        ...(req.headers.range ? { Range: req.headers.range } : {}),
      },
      redirect: "manual",
    },
  );
  if ([301, 302, 303, 307, 308].includes(initial.status)) {
    const location = initial.headers.get("location");
    if (location) {
      const target = new URL(location, "https://huggingface.co");
      if (target.origin !== "https://huggingface.co") {
        res.set("Cache-Control", "private, no-store");
        return res.redirect(302, target.toString());
      }
    }
  }
  const upstream = [301, 302, 303, 307, 308].includes(initial.status)
    ? await fetchHfResolve("videos/" + name, { method, range: req.headers.range })
    : initial;
  if (upstream.status === 404)
    throw fail("El archivo de video no está disponible.", 404);
  if (upstream.status === 416) {
    const contentRange = upstream.headers.get("content-range");
    if (contentRange) res.set("Content-Range", contentRange);
    return res.status(416).end();
  }
  if (!upstream.ok)
    throw fail("No se pudo reproducir el video desde almacenamiento.", 502);
  res.status(upstream.status);
  res.set({
    "Accept-Ranges": "bytes",
    "Content-Type": videoTypes[ext] || "video/mp4",
    "Cache-Control": "private, no-cache",
  });
  const length = upstream.headers.get("content-length");
  const contentRange = upstream.headers.get("content-range");
  if (length) res.set("Content-Length", length);
  if (contentRange) res.set("Content-Range", contentRange);
  if (req.method === "HEAD") return res.end();
  pipeWebStream(upstream, res, next);
}

export function streamLocalVideo(ep, req, res, next, dirs) {
  const file = path.join(
    ep.demo ? dirs.samples : dirs.videos,
    path.basename(ep.file),
  );
  let size;
  try {
    size = fs.statSync(file).size;
  } catch {
    throw fail("El archivo de video no está disponible.", 404);
  }
  res.set({
    "Accept-Ranges": "bytes",
    "Content-Type": videoTypes[path.extname(file)],
    "Cache-Control": "private, no-cache",
  });
  let range;
  if (req.headers.range) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(req.headers.range);
    if (!match || (!match[1] && !match[2]) || size === 0) range = null;
    else {
      const start = match[1]
        ? Number(match[1])
        : Math.max(0, size - Number(match[2]));
      const end =
        match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
      range =
        Number.isSafeInteger(start) &&
        Number.isSafeInteger(end) &&
        start <= end &&
        start < size
          ? { start, end }
          : null;
    }
    if (!range)
      return res
        .status(416)
        .set("Content-Range", "bytes */" + size)
        .end();
    res.status(206).set({
      "Content-Range": `bytes ${range.start}-${range.end}/${size}`,
      "Content-Length": String(range.end - range.start + 1),
    });
  } else res.set("Content-Length", String(size));
  if (req.method === "HEAD") return res.end();
  const readable = fs.createReadStream(file, range || {});
  readable.on("error", (err) =>
    res.headersSent ? res.destroy(err) : next(err),
  );
  res.on("close", () => readable.destroy());
  readable.pipe(res);
}
