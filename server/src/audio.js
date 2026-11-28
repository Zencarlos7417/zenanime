import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { randomUUID } from "node:crypto";
import ffmpeg from "ffmpeg-static";
import ffprobe from "ffprobe-static";
import { discard, fail } from "./files.js";
import { audioDir, subtitlesDir, videos } from "./paths.js";

const run = promisify(execFile);

const INCOMPATIBLE_AUDIO = new Set([
  "eac3",
  "ac3",
  "dts",
  "truehd",
  "mlp",
  "mp2",
]);

const TEXT_SUB_CODECS = new Set([
  "subrip",
  "srt",
  "ass",
  "ssa",
  "webvtt",
  "mov_text",
  "text",
]);

const LANG_NAMES = {
  spa: "Español",
  es: "Español",
  lat: "Español Latino",
  eng: "Inglés",
  en: "Inglés",
  jpn: "Japonés",
  ja: "Japonés",
  por: "Portugués",
  pt: "Portugués",
  fra: "Francés",
  fre: "Francés",
  fr: "Francés",
  deu: "Alemán",
  ger: "Alemán",
  de: "Alemán",
  ita: "Italiano",
  it: "Italiano",
  kor: "Coreano",
  ko: "Coreano",
  zho: "Chino",
  chi: "Chino",
  zh: "Chino",
};

const LANG_ISO2 = {
  spa: "es",
  lat: "es",
  eng: "en",
  jpn: "ja",
  por: "pt",
  fra: "fr",
  fre: "fr",
  deu: "de",
  ger: "de",
  ita: "it",
  kor: "ko",
  zho: "zh",
  chi: "zh",
};

function shortLang(raw) {
  const code = String(raw || "").trim().toLowerCase();
  if (!code || code === "und") return "";
  return LANG_ISO2[code] || code.slice(0, 3);
}

function trackTitle(stream, pos, fallbackPrefix) {
  const tagged = stream.tags?.title?.trim();
  if (tagged) return tagged;
  const rawLang = stream.tags?.language?.trim().toLowerCase() || "";
  if (LANG_NAMES[rawLang]) return LANG_NAMES[rawLang];
  return `${fallbackPrefix} ${pos + 1}`;
}

export async function prepareMedia(file) {
  let metadata;
  try {
    const result = await run(
      process.env.FFPROBE_PATH || ffprobe.path,
      ["-v", "error", "-show_streams", "-of", "json", file.path],
      { maxBuffer: 4 * 1024 * 1024 },
    );
    metadata = JSON.parse(result.stdout);
  } catch {
    throw fail(
      "No se pudo analizar el video. Comprueba que el archivo sea válido.",
      422,
    );
  }

  const streams = metadata.streams || [];
  const video = streams.find((s) => s.codec_type === "video");
  if (!video) throw fail("El archivo no contiene una pista de video.");

  const audio = streams.filter((s) => s.codec_type === "audio");
  const subs = streams.filter(
    (s) => s.codec_type === "subtitle" && TEXT_SUB_CODECS.has(s.codec_name),
  );
  const primary =
    audio.find((s) => s.disposition?.default) || audio[0] || null;
  const ext = path.extname(file.filename).toLowerCase();
  const videoNeedsEncode = !["h264", "vp8", "vp9", "av1"].includes(
    video.codec_name,
  );
  const audioNeedsTranscode = audio.some((s) =>
    INCOMPATIBLE_AUDIO.has(s.codec_name),
  );
  const needsMainRemux =
    videoNeedsEncode ||
    audioNeedsTranscode ||
    (ext === ".mkv" && (audio.length > 1 || subs.length > 0));

  if (!needsMainRemux && audio.length <= 1 && subs.length === 0) {
    return {
      file: file.filename,
      audioTracks: audio.map((s, i) => ({
        idx: i,
        lang: shortLang(s.tags?.language),
        title: trackTitle(s, i, "Audio"),
        file: "",
        isPrimary: true,
      })),
      subtitles: [],
    };
  }

  const createdPaths = [];
  const args = ["-nostdin", "-v", "error", "-y", "-i", file.path];
  let mainName = file.filename;

  if (needsMainRemux) {
    mainName = randomUUID() + ".mp4";
    const mainPath = path.join(videos, mainName);
    createdPaths.push(mainPath);
    args.push("-map", "0:" + video.index);
    if (primary) {
      args.push("-map", "0:" + primary.index);
      args.push(
        "-dn",
        "-sn",
        "-c:v",
        video.codec_name === "h264" ? "copy" : "libx264",
        "-af",
        "aresample=async=1:first_pts=0",
        "-c:a",
        "aac",
        "-ac",
        "2",
        "-b:a",
        "192k",
      );
    } else {
      args.push(
        "-dn",
        "-sn",
        "-c:v",
        video.codec_name === "h264" ? "copy" : "libx264",
        "-an",
      );
    }
    args.push("-movflags", "+faststart", mainPath);
  }

  const audioTracks = audio.map((s, i) => {
    const isPrimary = primary && s.index === primary.index;
    let outName = "";
    if (!isPrimary) {
      outName = randomUUID() + ".m4a";
      const outPath = path.join(audioDir, outName);
      createdPaths.push(outPath);
      args.push(
        "-map",
        "0:" + s.index,
        "-vn",
        "-dn",
        "-sn",
        "-af",
        "aresample=async=1:first_pts=0",
        "-c:a",
        "aac",
        "-ac",
        "2",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        outPath,
      );
    }
    return {
      idx: i,
      lang: shortLang(s.tags?.language),
      title: trackTitle(s, i, "Audio"),
      file: outName,
      isPrimary: Boolean(isPrimary),
    };
  });

  const subtitles = subs.map((s, i) => {
    const outName = randomUUID() + ".vtt";
    const outPath = path.join(subtitlesDir, outName);
    createdPaths.push(outPath);
    args.push("-map", "0:" + s.index, "-c:s", "webvtt", outPath);
    return {
      idx: i,
      lang: shortLang(s.tags?.language),
      title: trackTitle(s, i, "Subtítulo"),
      file: outName,
    };
  });

  try {
    await run(process.env.FFMPEG_PATH || ffmpeg, args, {
      maxBuffer: 4 * 1024 * 1024,
    });
    return { file: mainName, audioTracks, subtitles };
  } catch {
    createdPaths.forEach(discard);
    throw fail(
      "No se pudo procesar el video, sus pistas de audio o sus subtítulos.",
      422,
    );
  }
}
