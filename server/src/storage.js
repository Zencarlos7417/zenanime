import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pathToFileURL } from "node:url";
import { commit } from "@huggingface/hub";
import { audioDir, images, subtitlesDir, videos } from "./paths.js";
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

const MEDIA_TYPES = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".m4a": "audio/mp4",
};

const IMAGE_TYPES = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

function mediaLocation(item) {
  if (!item) return null;
  if (item.kind === "image" && item.url?.startsWith("/uploads/images/")) {
    const name = path.basename(item.url);
    return { repoPath: "images/" + name, localPath: path.join(images, name) };
  }
  if (item.kind === "video" && item.ep && !item.ep.demo) {
    const name = path.basename(item.ep.file);
    return { repoPath: "videos/" + name, localPath: path.join(videos, name) };
  }
  if (item.kind === "audio" && item.file) {
    const name = path.basename(item.file);
    return { repoPath: "audio/" + name, localPath: path.join(audioDir, name) };
  }
  if (item.kind === "subtitle" && item.file) {
    const name = path.basename(item.file);
    return {
      repoPath: "subtitles/" + name,
      localPath: path.join(subtitlesDir, name),
    };
  }
  return null;
}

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

export async function persistMediaFiles(items, title = "Upload media") {
  const locations = items.map(mediaLocation).filter(Boolean);
  if (!useHfStorage || !locations.length) return;
  try {
    await commit({
      repo: hfRepo,
      accessToken: hfToken,
      title,
      operations: locations.map(({ repoPath, localPath }) => ({
        operation: "addOrUpdate",
        path: repoPath,
        content: pathToFileURL(localPath),
      })),
    });
  } finally {
    locations.forEach(({ localPath }) => discard(localPath));
  }
}

export async function removeMedia(entries) {
  const locations = entries.map(mediaLocation).filter(Boolean);
  if (!locations.length) return;
  if (!useHfStorage) {
    locations.forEach(({ localPath }) => discard(localPath));
    return;
  }
  try {
    await commit({
      repo: hfRepo,
      accessToken: hfToken,
      title: "Remove media",
      operations: locations.map(({ repoPath }) => ({
        operation: "delete",
        path: repoPath,
      })),
    });
  } catch (err) {
    console.warn("No se pudo eliminar un archivo en Hugging Face:", err.message);
  }
}

export async function serveHfImage(req, res, next) {
  try {
    const name = path.basename(req.params.name || "");
    const ext = path.extname(name).toLowerCase();
    if (!name || !IMAGE_TYPES[ext]) return res.sendStatus(404);
    const upstream = await fetchHfResolve("images/" + name, {
      method: req.method === "HEAD" ? "HEAD" : "GET",
    });
    if (upstream.status === 404) return res.sendStatus(404);
    if (!upstream.ok)
      throw fail("No se pudo cargar la imagen desde almacenamiento.", 502);
    const length = upstream.headers.get("content-length");
    res.set({
      "Content-Type": upstream.headers.get("content-type") || IMAGE_TYPES[ext],
      "Cache-Control": "public, max-age=31536000, immutable",
      ...(length ? { "Content-Length": length } : {}),
    });
    if (req.method === "HEAD") return res.end();
    pipeWebStream(upstream, res, next);
  } catch (err) {
    next(err);
  }
}

export async function streamHfMedia(repoPath, req, res, next) {
  const ext = path.extname(repoPath).toLowerCase();
  const method = req.method === "HEAD" ? "HEAD" : "GET";
  const initial = await fetch(
    `https://huggingface.co/datasets/${hfRepoName}/resolve/main/${repoPath}`,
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
    ? await fetchHfResolve(repoPath, { method, range: req.headers.range })
    : initial;
  if (upstream.status === 404)
    throw fail("El archivo multimedia no está disponible.", 404);
  if (upstream.status === 416) {
    const contentRange = upstream.headers.get("content-range");
    if (contentRange) res.set("Content-Range", contentRange);
    return res.status(416).end();
  }
  if (!upstream.ok)
    throw fail("No se pudo reproducir el archivo desde almacenamiento.", 502);
  res.status(upstream.status);
  res.set({
    "Accept-Ranges": "bytes",
    "Content-Type": MEDIA_TYPES[ext] || "application/octet-stream",
    "Cache-Control": "private, no-cache",
  });
  const length = upstream.headers.get("content-length");
  const contentRange = upstream.headers.get("content-range");
  if (length) res.set("Content-Length", length);
  if (contentRange) res.set("Content-Range", contentRange);
  if (req.method === "HEAD") return res.end();
  pipeWebStream(upstream, res, next);
}

export function streamLocalMedia(file, req, res, next) {
  let size;
  try {
    size = fs.statSync(file).size;
  } catch {
    throw fail("El archivo multimedia no está disponible.", 404);
  }
  const ext = path.extname(file).toLowerCase();
  res.set({
    "Accept-Ranges": "bytes",
    "Content-Type": MEDIA_TYPES[ext] || "application/octet-stream",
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

export async function serveSubtitleFile(filename, req, res, next) {
  const name = path.basename(filename);
  if (useHfStorage) {
    const upstream = await fetchHfResolve("subtitles/" + name, {
      method: req.method === "HEAD" ? "HEAD" : "GET",
    });
    if (upstream.status === 404)
      throw fail("El subtítulo no está disponible.", 404);
    if (!upstream.ok)
      throw fail("No se pudo cargar el subtítulo desde almacenamiento.", 502);
    const length = upstream.headers.get("content-length");
    res.set({
      "Content-Type": "text/vtt; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, immutable",
      ...(length ? { "Content-Length": length } : {}),
    });
    if (req.method === "HEAD") return res.end();
    pipeWebStream(upstream, res, next);
    return;
  }
  const file = path.join(subtitlesDir, name);
  let size;
  try {
    size = fs.statSync(file).size;
  } catch {
    throw fail("El subtítulo no está disponible.", 404);
  }
  res.set({
    "Content-Type": "text/vtt; charset=utf-8",
    "Content-Length": String(size),
    "Cache-Control": "public, max-age=31536000, immutable",
  });
  if (req.method === "HEAD") return res.end();
  const readable = fs.createReadStream(file);
  readable.on("error", (err) =>
    res.headersSent ? res.destroy(err) : next(err),
  );
  res.on("close", () => readable.destroy());
  readable.pipe(res);
}
