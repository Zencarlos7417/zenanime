import path from "node:path";
import { queryOne } from "./db.js";
import { audioDir, samples, videos } from "./paths.js";
import { fail } from "./files.js";
import {
  serveSubtitleFile,
  streamHfMedia,
  streamLocalMedia,
  useHfStorage,
} from "./storage.js";

export async function streamEpisode(req, res, next) {
  const ep = await queryOne("SELECT file,demo FROM episodes WHERE id=?", [
    req.params.episodeId,
  ]);
  if (!ep) throw fail("Episodio no encontrado.", 404);
  const name = path.basename(ep.file);
  if (!ep.demo && useHfStorage) {
    await streamHfMedia("videos/" + name, req, res, next);
    return;
  }
  streamLocalMedia(path.join(ep.demo ? samples : videos, name), req, res, next);
}

export async function streamAudioTrack(req, res, next) {
  const track = await queryOne("SELECT file FROM audio_tracks WHERE id=?", [
    req.params.trackId,
  ]);
  if (!track || !track.file)
    throw fail("Pista de audio no encontrada.", 404);
  const name = path.basename(track.file);
  if (useHfStorage) {
    await streamHfMedia("audio/" + name, req, res, next);
    return;
  }
  streamLocalMedia(path.join(audioDir, name), req, res, next);
}

export async function streamSubtitle(req, res, next) {
  const sub = await queryOne("SELECT file FROM subtitles WHERE id=?", [
    req.params.subId,
  ]);
  if (!sub || !sub.file) throw fail("Subtítulo no encontrado.", 404);
  await serveSubtitleFile(sub.file, req, res, next);
}
