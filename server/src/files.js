import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { images, videos } from "./paths.js";

export function fail(message, status = 400) {
  return Object.assign(new Error(message), { status });
}
const imageExt = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const videoExt = new Set([".mp4", ".webm", ".mkv"]);
function uploader(dir, extensions, limit) {
  return multer({
    storage: multer.diskStorage({
      destination: dir,
      filename: (_req, file, cb) =>
        cb(null, randomUUID() + path.extname(file.originalname).toLowerCase()),
    }),
    limits: { fileSize: limit, fields: 12, fieldSize: 32 * 1024, parts: 16 },
    fileFilter: (_req, file, cb) =>
      extensions.has(path.extname(file.originalname).toLowerCase())
        ? cb(null, true)
        : cb(fail("Formato de archivo no admitido.")),
  });
}
export const receiveImages = uploader(images, imageExt, 12 * 1024 ** 2).fields([
  { name: "cover", maxCount: 1 },
  { name: "banner", maxCount: 1 },
]);
export const receiveVideo = uploader(videos, videoExt, 8 * 1024 ** 3).single(
  "video",
);

export function verifyHeader(file) {
  if (!file) return;
  const header = Buffer.alloc(16),
    fd = fs.openSync(file.path, "r");
  try {
    fs.readSync(fd, header, 0, 16, 0);
  } finally {
    fs.closeSync(fd);
  }
  const ext = path.extname(file.filename);
  const valid = {
    ".png": header.subarray(0, 8).toString("hex") === "89504e470d0a1a0a",
    ".jpg": header.readUIntBE(0, 3) === 0xffd8ff,
    ".jpeg": header.readUIntBE(0, 3) === 0xffd8ff,
    ".webp":
      header.toString("ascii", 0, 4) === "RIFF" &&
      header.toString("ascii", 8, 12) === "WEBP",
    ".mp4": header.toString("ascii", 4, 8) === "ftyp",
    ".webm": header.readUInt32BE(0) === 0x1a45dfa3,
    ".mkv": header.readUInt32BE(0) === 0x1a45dfa3,
  };
  if (!valid[ext])
    throw fail("El contenido del archivo no corresponde a su extensión.");
}
export function discard(filePath) {
  if (!filePath) return;
  try {
    fs.unlinkSync(filePath);
  } catch (e) {
    if (e.code !== "ENOENT")
      console.warn("No se pudo retirar el archivo", path.basename(filePath));
  }
}
export function removeImage(url) {
  if (url?.startsWith("/uploads/images/"))
    discard(path.join(images, path.basename(url)));
}
export function removeVideo(ep) {
  if (ep && !ep.demo) discard(path.join(videos, path.basename(ep.file)));
}
