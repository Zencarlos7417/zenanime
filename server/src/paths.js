import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
export const serverDir = fileURLToPath(new URL("../", import.meta.url));
export const clientDir = path.resolve(serverDir, "../client");
export const dataDir = path.resolve(
  process.env.ZEN_DATA_DIR || path.join(serverDir, "data"),
);
export const uploads = path.resolve(
  process.env.ZEN_UPLOAD_DIR || path.join(serverDir, "uploads"),
);
export const images = path.join(uploads, "images");
export const videos = path.join(uploads, "videos");
export const audioDir = path.join(uploads, "audio");
export const subtitlesDir = path.join(uploads, "subtitles");
export const samples = path.join(serverDir, "seed/media");
for (const dir of [dataDir, images, videos, audioDir, subtitlesDir])
  fs.mkdirSync(dir, { recursive: true });
