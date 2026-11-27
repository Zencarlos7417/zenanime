import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { randomUUID } from "node:crypto";
import ffmpeg from "ffmpeg-static";
import ffprobe from "ffprobe-static";
import { discard, fail } from "./files.js";
import { videos } from "./paths.js";

const run = promisify(execFile);

export async function prepareAudio(file) {
  let metadata;
  try {
    const result = await run(process.env.FFPROBE_PATH || ffprobe.path, [
      "-v", "error", "-show_streams", "-of", "json", file.path,
    ], { maxBuffer: 2 * 1024 * 1024 });
    metadata = JSON.parse(result.stdout);
  } catch {
    throw fail("No se pudo analizar el video. Comprueba que el archivo sea válido.", 422);
  }
  const audio = metadata.streams?.filter((stream) => stream.codec_type === "audio") || [];
  if (!audio.some((stream) => stream.codec_name === "eac3")) return file.filename;
  const video = metadata.streams.find((stream) => stream.codec_type === "video");
  if (!video) throw fail("El archivo no contiene una pista de video.");
  const name = randomUUID() + ".mp4";
  const output = path.join(videos, name);
  const selected = audio.find((stream) => stream.disposition?.default) || audio[0];
  try {
    await run(process.env.FFMPEG_PATH || ffmpeg, [
      "-nostdin", "-v", "error", "-y", "-i", file.path,
      "-map", "0:" + video.index, "-map", "0:" + selected.index,
      "-c:v", video.codec_name === "h264" ? "copy" : "libx264",
      "-c:a", "aac", "-ac", "2", "-b:a", "192k",
      "-movflags", "+faststart", output,
    ], { maxBuffer: 1024 * 1024 });
    return name;
  } catch {
    discard(output);
    throw fail("No se pudo convertir el audio del episodio. Comprueba el archivo y el espacio disponible.", 422);
  }
}
