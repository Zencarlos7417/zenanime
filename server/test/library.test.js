import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ffmpegPath from "ffmpeg-static";

const root = fileURLToPath(new URL("../../", import.meta.url));
const sourceVideo = await readFile(
  path.join(root, "server/seed/media/hero.mp4"),
);
const artwork = await readFile(path.join(root, "client/public/art/hero.webp"));
function animeForm(includeArt = true) {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    title: "Prueba local",
    year: "2026",
    synopsis: "Serie de prueba.",
    genres: "Fantasía, Acción",
    status: "Finalizado",
    featured: "1",
  }))
    form.append(key, value);
  if (includeArt)
    for (const key of ["cover", "banner"])
      form.set(key, new Blob([artwork]), key + ".webp");
  return form;
}
function episodeForm(number, withFile = true) {
  const form = new FormData();
  form.set("title", "Episodio de prueba");
  form.set("number", String(number));
  if (withFile) form.set("video", new Blob([sourceVideo]), "demo.mp4");
  return form;
}
test("biblioteca local, persistencia, archivos y rangos HTTP", async (t) => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "zenanime-test-"));
  const destinations = path.join(temporary, "uploads");
  const env = {
    ...process.env,
    PORT: "0",
    ZEN_DATA_DIR: path.join(temporary, "data"),
    ZEN_UPLOAD_DIR: destinations,
  };
  let child, url;
  async function launch() {
    child = spawn(process.execPath, ["server/src/index.js"], {
      cwd: root,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    url = await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("El servidor no respondió.")),
        12000,
      );
      child.once("exit", (code) => {
        clearTimeout(timer);
        reject(new Error("Salida del servidor: " + code));
      });
      child.once("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.stdout.on("data", (chunk) => {
        const address = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
        if (address) {
          clearTimeout(timer);
          resolve(address);
        }
      });
    });
  }
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
  }
  t.after(async () => {
    await stop();
    const checked = path.resolve(temporary);
    if (
      path.dirname(checked) === path.resolve(os.tmpdir()) &&
      path.basename(checked).startsWith("zenanime-test-")
    )
      await rm(checked, { recursive: true, force: true });
  });
  await launch();
  const request = (route, options) => fetch(url + "/api" + route, options);
  const readCatalog = async () => await (await request("/anime")).json();
  const seeded = await readCatalog();
  assert.equal(seeded.length, 7);
  assert.equal(seeded.flatMap((a) => a.episodes).length, 8);
  const created = await request("/anime", {
    method: "POST",
    body: animeForm(),
    headers: { origin: url },
  });
  assert.equal(created.status, 201);
  const { id } = await created.json();
  const epResponse = await request("/anime/" + id + "/episodes", {
    method: "POST",
    body: episodeForm(1),
  });
  assert.equal(epResponse.status, 201);
  const episode = (await epResponse.json()).id;
  const duplicate = await request("/anime/" + id + "/episodes", {
    method: "POST",
    body: episodeForm(1),
  });
  assert.equal(duplicate.status, 409);
  assert.equal((await readdir(path.join(destinations, "videos"))).length, 1);
  const resource = "/stream/" + episode;
  for (const [header, start, end] of [
    ["bytes=4-31", 4, 31],
    ["bytes=-8", sourceVideo.length - 8, sourceVideo.length - 1],
    [
      "bytes=" + String(sourceVideo.length - 4) + "-",
      sourceVideo.length - 4,
      sourceVideo.length - 1,
    ],
  ]) {
    const res = await request(resource, { headers: { range: header } });
    assert.equal(res.status, 206);
    assert.equal(
      res.headers.get("content-range"),
      `bytes ${start}-${end}/${sourceVideo.length}`,
    );
    assert.deepEqual(
      Buffer.from(await res.arrayBuffer()),
      sourceVideo.subarray(start, end + 1),
    );
  }
  const entire = await request(resource);
  assert.equal(entire.status, 200);
  assert.deepEqual(Buffer.from(await entire.arrayBuffer()), sourceVideo);
  const head = await request(resource, { method: "HEAD" });
  assert.equal(head.headers.get("accept-ranges"), "bytes");
  assert.equal(Number(head.headers.get("content-length")), sourceVideo.length);
  const invalid = await request(resource, {
    headers: { range: "bytes=" + sourceVideo.length + "-" },
  });
  assert.equal(invalid.status, 416);
  assert.equal(
    invalid.headers.get("content-range"),
    "bytes */" + sourceVideo.length,
  );
  const edit = animeForm(false);
  edit.set("title", "Serie editada");
  edit.set("featured", "0");
  assert.equal(
    (await request("/anime/" + id, { method: "PUT", body: edit })).status,
    200,
  );
  assert.equal(
    (
      await request("/episodes/" + episode, {
        method: "PUT",
        body: episodeForm(2, false),
      })
    ).status,
    200,
  );
  await stop();
  await launch();
  const saved = (await readCatalog()).find((a) => a.id === id);
  assert.equal(saved.title, "Serie editada");
  assert.equal(saved.episodes[0].number, 2);
  assert.equal(saved.featured, 0);
  assert.equal((await fetch(url + saved.cover)).status, 200);
  assert.equal(
    (await request("/episodes/" + episode, { method: "DELETE" })).status,
    204,
  );
  assert.equal((await request(resource)).status, 404);
  assert.equal(
    (
      await request("/anime/" + id + "/episodes", {
        method: "POST",
        body: episodeForm(3),
      })
    ).status,
    201,
  );
  assert.equal(
    (await request("/anime/" + id, { method: "DELETE" })).status,
    204,
  );
  assert.equal((await readCatalog()).length, 7);
  assert.deepEqual(await readdir(path.join(destinations, "images")), []);
  assert.deepEqual(await readdir(path.join(destinations, "videos")), []);
});

test("autenticación de ZenStudio y bloqueo en red sin contraseña", async (t) => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "zenanime-auth-"));
  const destinations = path.join(temporary, "uploads");
  const baseEnv = {
    ...process.env,
    PORT: "0",
    ZEN_DATA_DIR: path.join(temporary, "data"),
    ZEN_UPLOAD_DIR: destinations,
  };
  let child;
  async function startWith(extraEnv) {
    child = spawn(process.execPath, ["server/src/index.js"], {
      cwd: root,
      env: { ...baseEnv, ...extraEnv },
      stdio: ["ignore", "pipe", "pipe"],
    });
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("El servidor no respondió.")),
        12000,
      );
      child.once("exit", (code) => {
        clearTimeout(timer);
        reject(new Error("Salida del servidor: " + code));
      });
      child.once("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.stdout.on("data", (chunk) => {
        const port = String(chunk).match(/http:\/\/[^:\s]+:(\d+)/)?.[1];
        if (port) {
          clearTimeout(timer);
          resolve("http://127.0.0.1:" + port);
        }
      });
    });
  }
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
  }
  t.after(async () => {
    await stop();
    await rm(temporary, { recursive: true, force: true });
  });

  const url = await startWith({ ZEN_ADMIN_PASSWORD: "clave-super-secreta" });
  const catalogRes = await fetch(url + "/api/anime");
  assert.equal(catalogRes.status, 200);
  const seeded = await catalogRes.json();
  assert.equal(
    (await fetch(url + "/api/stream/" + seeded[0].episodes[0].id)).status,
    200,
  );
  assert.deepEqual(await (await fetch(url + "/api/auth/session")).json(), {
    required: true,
    configured: true,
    authenticated: false,
  });
  assert.equal(
    (
      await fetch(url + "/api/anime", {
        method: "POST",
        body: animeForm(),
      })
    ).status,
    401,
  );
  assert.deepEqual(await readdir(path.join(destinations, "images")), []);

  const wrong = await fetch(url + "/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: "incorrecta" }),
  });
  assert.equal(wrong.status, 401);

  const ok = await fetch(url + "/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ password: "clave-super-secreta" }),
  });
  assert.equal(ok.status, 200);
  const cookie = ok.headers.get("set-cookie")?.split(";")[0];
  assert.ok(cookie?.startsWith("zen_session="));

  assert.deepEqual(
    await (
      await fetch(url + "/api/auth/session", { headers: { cookie } })
    ).json(),
    { required: true, configured: true, authenticated: true },
  );

  const created = await fetch(url + "/api/anime", {
    method: "POST",
    headers: { cookie },
    body: animeForm(),
  });
  assert.equal(created.status, 201);
  const { id } = await created.json();

  assert.equal(
    (
      await fetch(url + "/api/anime/" + id, {
        method: "DELETE",
        headers: { cookie },
      })
    ).status,
    204,
  );
  assert.equal(
    (
      await fetch(url + "/api/auth/logout", {
        method: "POST",
        headers: { cookie },
      })
    ).status,
    204,
  );

  await stop();

  const openHostUrl = await startWith({
    HOST: "0.0.0.0",
    ZEN_ADMIN_PASSWORD: "",
  });
  assert.deepEqual(
    await (await fetch(openHostUrl + "/api/auth/session")).json(),
    { required: true, configured: false, authenticated: false },
  );
  assert.equal(
    (
      await fetch(openHostUrl + "/api/anime", {
        method: "POST",
        body: animeForm(),
      })
    ).status,
    403,
  );
});

test("adaptador libsql (Turso) conserva catálogo, creación y borrado en cascada", async (t) => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "zenanime-libsql-"));
  const destinations = path.join(temporary, "uploads");
  const libsqlFile = pathToFileURL(path.join(temporary, "turso.sqlite")).href;
  const child = spawn(process.execPath, ["server/src/index.js"], {
    cwd: root,
    env: {
      ...process.env,
      PORT: "0",
      TURSO_DATABASE_URL: libsqlFile,
      ZEN_DATA_DIR: path.join(temporary, "data"),
      ZEN_UPLOAD_DIR: destinations,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("El servidor no respondió.")),
      12000,
    );
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error("Salida del servidor: " + code));
    });
    child.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.stdout.on("data", (chunk) => {
      const address = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      if (address) {
        clearTimeout(timer);
        resolve(address);
      }
    });
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
    await rm(temporary, { recursive: true, force: true });
  });

  const seeded = await (await fetch(url + "/api/anime")).json();
  assert.equal(seeded.length, 7);

  const created = await fetch(url + "/api/anime", {
    method: "POST",
    body: animeForm(),
  });
  assert.equal(created.status, 201);
  const { id } = await created.json();

  const ep = await fetch(url + "/api/anime/" + id + "/episodes", {
    method: "POST",
    body: episodeForm(1),
  });
  assert.equal(ep.status, 201);

  assert.equal(
    (await fetch(url + "/api/anime/" + id, { method: "DELETE" })).status,
    204,
  );
  assert.equal((await (await fetch(url + "/api/anime")).json()).length, 7);
  assert.deepEqual(await readdir(path.join(destinations, "images")), []);
  assert.deepEqual(await readdir(path.join(destinations, "videos")), []);
});

test("extracción de múltiples pistas de audio, subtítulos VTT y limpieza", async (t) => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), "zenanime-tracks-"));
  const destinations = path.join(temporary, "uploads");
  const srtPath = path.join(temporary, "sub.srt");
  const mkvPath = path.join(temporary, "multi.mkv");
  await writeFile(
    srtPath,
    "1\n00:00:00,000 --> 00:00:01,000\nHola ZenAnime\n",
    "utf8",
  );
  execFileSync(process.env.FFMPEG_PATH || ffmpegPath, [
    "-nostdin",
    "-v",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "color=c=black:s=160x90:d=1",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=440:duration=1",
    "-f",
    "lavfi",
    "-i",
    "sine=frequency=660:duration=1",
    "-i",
    srtPath,
    "-map",
    "0:v",
    "-map",
    "1:a",
    "-map",
    "2:a",
    "-map",
    "3:s",
    "-metadata:s:a:0",
    "language=eng",
    "-metadata:s:a:0",
    "title=Audio English",
    "-metadata:s:a:1",
    "language=jpn",
    "-metadata:s:a:1",
    "title=Audio Japonés",
    "-metadata:s:s:0",
    "language=spa",
    "-metadata:s:s:0",
    "title=Sub Español",
    "-c:v",
    "libx264",
    "-c:a",
    "aac",
    "-c:s",
    "srt",
    mkvPath,
  ]);
  const mkvBytes = await readFile(mkvPath);

  const child = spawn(process.execPath, ["server/src/index.js"], {
    cwd: root,
    env: {
      ...process.env,
      PORT: "0",
      ZEN_DATA_DIR: path.join(temporary, "data"),
      ZEN_UPLOAD_DIR: destinations,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const url = await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("El servidor no respondió.")),
      12000,
    );
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error("Salida del servidor: " + code));
    });
    child.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.stdout.on("data", (chunk) => {
      const address = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      if (address) {
        clearTimeout(timer);
        resolve(address);
      }
    });
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
    await rm(temporary, { recursive: true, force: true });
  });

  const created = await fetch(url + "/api/anime", {
    method: "POST",
    body: animeForm(),
  });
  assert.equal(created.status, 201);
  const { id } = await created.json();

  const form = new FormData();
  form.set("title", "Episodio multi-pista");
  form.set("number", "1");
  form.set("video", new Blob([mkvBytes]), "multi.mkv");
  const epRes = await fetch(url + "/api/anime/" + id + "/episodes", {
    method: "POST",
    body: form,
  });
  assert.equal(epRes.status, 201);

  const catalog = await (await fetch(url + "/api/anime")).json();
  const ep = catalog.find((a) => a.id === id).episodes[0];
  assert.equal(ep.audioTracks.length, 2);
  assert.equal(ep.audioTracks[0].title, "Audio English");
  assert.equal(ep.audioTracks[0].is_primary, 1);
  assert.equal(ep.audioTracks[1].title, "Audio Japonés");
  assert.equal(ep.audioTracks[1].lang, "ja");
  assert.equal(ep.audioTracks[1].is_primary, 0);
  assert.equal(ep.subtitles.length, 1);
  assert.equal(ep.subtitles[0].title, "Sub Español");
  assert.equal(ep.subtitles[0].lang, "es");

  const audioRes = await fetch(url + "/api/audio/" + ep.audioTracks[1].id, {
    headers: { range: "bytes=0-15" },
  });
  assert.equal(audioRes.status, 206);
  assert.equal(audioRes.headers.get("accept-ranges"), "bytes");

  const subRes = await fetch(url + "/api/subtitles/" + ep.subtitles[0].id);
  assert.equal(subRes.status, 200);
  assert.match(subRes.headers.get("content-type"), /^text\/vtt/i);
  const vtt = await subRes.text();
  assert.match(vtt, /WEBVTT/);
  assert.match(vtt, /Hola ZenAnime/);

  assert.equal(
    (await fetch(url + "/api/anime/" + id, { method: "DELETE" })).status,
    204,
  );
  assert.deepEqual(await readdir(path.join(destinations, "images")), []);
  assert.deepEqual(await readdir(path.join(destinations, "videos")), []);
  assert.deepEqual(await readdir(path.join(destinations, "audio")), []);
  assert.deepEqual(await readdir(path.join(destinations, "subtitles")), []);
});
