import { Router } from "express";
import { prepareAudio } from "./audio.js";
import { execute, listAnime, queryAll, queryOne, runBatch } from "./db.js";
import { requireAdmin } from "./auth.js";
import {
  discard,
  fail,
  receiveImages,
  receiveVideo,
  verifyHeader,
} from "./files.js";
import { removeMedia, saveImage, saveVideo } from "./storage.js";

export const library = Router();

function textValue(value, name, max) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw fail("Revisa el campo «" + name + "».");
  return value.trim();
}

function integer(value, name, min, max) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max)
    throw fail("Revisa el campo «" + name + "».");
  return n;
}

async function getAnime(id) {
  const a = await queryOne("SELECT * FROM anime WHERE id=?", [id]);
  if (!a) throw fail("Anime no encontrado.", 404);
  return a;
}

async function getEpisode(id) {
  const ep = await queryOne("SELECT * FROM episodes WHERE id=?", [id]);
  if (!ep) throw fail("Episodio no encontrado.", 404);
  return ep;
}

library.get("/anime", async (_req, res) => res.json(await listAnime()));

async function saveAnime(req, res) {
  const old = req.params.id ? await getAnime(req.params.id) : null;
  const form = req.body || {};
  const title = textValue(form.title, "Título", 140);
  const synopsis = textValue(form.synopsis, "Sinopsis", 4000);
  const year = integer(form.year, "Año", 1900, 2200);
  const genres = [
    ...new Set(
      textValue(form.genres, "Géneros", 300)
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ];
  if (!genres.length || genres.length > 12)
    throw fail("Indica entre uno y doce géneros.");
  if (!["En emisión", "Finalizado", "Próximamente"].includes(form.status))
    throw fail("Selecciona un estado válido.");
  const coverFile = req.files?.cover?.[0];
  const bannerFile = req.files?.banner?.[0];
  for (const file of [coverFile, bannerFile]) verifyHeader(file);
  if ((!coverFile && !old?.cover) || (!bannerFile && !old?.banner))
    throw fail("Añade una portada y un banner.");

  const featured =
    form.featured === undefined
      ? old?.featured || 0
      : form.featured === "1"
        ? old?.featured || Date.now()
        : 0;

  let cover = old?.cover || "";
  let banner = old?.banner || "";
  const uploaded = [];
  let id = old?.id;
  try {
    if (coverFile) {
      cover = await saveImage(coverFile);
      uploaded.push({ kind: "image", url: cover });
    }
    if (bannerFile) {
      banner = await saveImage(bannerFile);
      uploaded.push({ kind: "image", url: banner });
    }
    const fields = [
      title,
      synopsis,
      year,
      JSON.stringify(genres),
      form.status,
      cover,
      banner,
      featured,
    ];
    if (old) {
      await execute(
        "UPDATE anime SET title=?,synopsis=?,year=?,genres=?,status=?,cover=?,banner=?,featured=? WHERE id=?",
        [...fields, id],
      );
    } else {
      const info = await execute(
        "INSERT INTO anime(title,synopsis,year,genres,status,cover,banner,featured,created) VALUES (?,?,?,?,?,?,?,?,?)",
        [...fields, Date.now()],
      );
      id = info.lastInsertRowid;
    }
  } catch (err) {
    await removeMedia(uploaded);
    throw err;
  }

  if (old) {
    await removeMedia([
      coverFile ? { kind: "image", url: old.cover } : null,
      bannerFile ? { kind: "image", url: old.banner } : null,
    ]);
  }
  res.status(old ? 200 : 201).json({ id: Number(id) });
}

library.post("/anime", requireAdmin, receiveImages, saveAnime);
library.put("/anime/:id", requireAdmin, receiveImages, saveAnime);
library.delete("/anime/:id", requireAdmin, async (req, res) => {
  const a = await getAnime(req.params.id);
  const episodes = await queryAll("SELECT * FROM episodes WHERE anime_id=?", [
    a.id,
  ]);
  await runBatch([
    { sql: "DELETE FROM episodes WHERE anime_id=?", args: [a.id] },
    { sql: "DELETE FROM anime WHERE id=?", args: [a.id] },
  ]);
  await removeMedia([
    ...episodes.map((ep) => ({ kind: "video", ep })),
    { kind: "image", url: a.cover },
    { kind: "image", url: a.banner },
  ]);
  res.sendStatus(204);
});

async function saveEpisode(req, res) {
  const old = req.params.episodeId
    ? await getEpisode(req.params.episodeId)
    : null;
  const anime = await getAnime(old?.anime_id || req.params.id);
  const { title, number } = req.body || {};
  const name = textValue(title, "Título del episodio", 180);
  const n = integer(number, "Número del episodio", 1, 99999);
  if (
    await queryOne(
      "SELECT id FROM episodes WHERE anime_id=? AND number=? AND id!=?",
      [anime.id, n, old?.id || 0],
    )
  )
    throw fail("Ya existe un episodio con ese número.", 409);
  verifyHeader(req.file);
  if (!old && !req.file) throw fail("Selecciona un video.");

  let file = old?.file || "";
  if (req.file) {
    const prepared = await prepareAudio(req.file);
    if (prepared !== req.file.filename) discard(req.file.path);
    file = await saveVideo(prepared);
  }

  let id = old?.id;
  try {
    if (old) {
      const changed = await execute(
        "UPDATE episodes SET title=?,number=?,file=?,demo=? WHERE id=? AND file=?",
        [name, n, file, req.file ? 0 : old.demo, id, old.file],
      );
      if (!changed.changes)
        throw fail(
          "El episodio cambió durante el procesamiento. Inténtalo de nuevo.",
          409,
        );
    } else {
      const info = await execute(
        "INSERT INTO episodes(anime_id,title,number,file,created) VALUES (?,?,?,?,?)",
        [anime.id, name, n, file, Date.now()],
      );
      id = info.lastInsertRowid;
    }
  } catch (error) {
    if (req.file)
      await removeMedia([{ kind: "video", ep: { file, demo: 0 } }]);
    throw error;
  }

  if (old && req.file) await removeMedia([{ kind: "video", ep: old }]);
  res.status(old ? 200 : 201).json({ id: Number(id) });
}

library.post("/anime/:id/episodes", requireAdmin, receiveVideo, saveEpisode);
library.put("/episodes/:episodeId", requireAdmin, receiveVideo, saveEpisode);
library.delete("/episodes/:episodeId", requireAdmin, async (req, res) => {
  const ep = await getEpisode(req.params.episodeId);
  await execute("DELETE FROM episodes WHERE id=?", [ep.id]);
  await removeMedia([{ kind: "video", ep }]);
  res.sendStatus(204);
});
