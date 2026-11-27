import { queryOne } from "./db.js";
import { videos, samples } from "./paths.js";
import { fail } from "./files.js";
import { streamHfVideo, streamLocalVideo, useHfStorage } from "./storage.js";

export async function streamEpisode(req, res, next) {
  const ep = await queryOne("SELECT file,demo FROM episodes WHERE id=?", [
    req.params.episodeId,
  ]);
  if (!ep) throw fail("Episodio no encontrado.", 404);
  if (!ep.demo && useHfStorage) {
    await streamHfVideo(ep.file, req, res, next);
    return;
  }
  streamLocalVideo(ep, req, res, next, { videos, samples });
}
