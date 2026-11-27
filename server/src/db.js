import Database from "better-sqlite3";
import { createClient } from "@libsql/client";
import path from "node:path";
import { dataDir } from "./paths.js";
import { catalog } from "../seed/catalog.js";

const tursoUrl = process.env.TURSO_DATABASE_URL || "";
const tursoToken = process.env.TURSO_AUTH_TOKEN || "";
export const useTurso = Boolean(tursoUrl);

const client = useTurso
  ? createClient({
      url: tursoUrl,
      authToken: tursoToken || undefined,
    })
  : null;

const localDb = useTurso
  ? null
  : new Database(path.join(dataDir, "zenanime.sqlite"));

if (localDb) {
  localDb.pragma("journal_mode = WAL");
  localDb.pragma("foreign_keys = ON");
}

function normalizeRow(row) {
  if (!row) return row;
  const out = {};
  for (const [key, value] of Object.entries(row)) {
    out[key] = typeof value === "bigint" ? Number(value) : value;
  }
  return out;
}

export async function queryAll(sql, args = []) {
  if (client) {
    const res = await client.execute({ sql, args });
    return res.rows.map(normalizeRow);
  }
  return localDb.prepare(sql).all(...args);
}

export async function queryOne(sql, args = []) {
  if (client) {
    const res = await client.execute({ sql, args });
    return normalizeRow(res.rows[0]);
  }
  return localDb.prepare(sql).get(...args);
}

export async function execute(sql, args = []) {
  if (client) {
    const res = await client.execute({ sql, args });
    return {
      changes: Number(res.rowsAffected || 0),
      lastInsertRowid:
        res.lastInsertRowid === undefined ? 0 : Number(res.lastInsertRowid),
    };
  }
  const info = localDb.prepare(sql).run(...args);
  return {
    changes: info.changes,
    lastInsertRowid: Number(info.lastInsertRowid),
  };
}

export async function runBatch(statements) {
  if (client) {
    await client.batch(statements, "write");
    return;
  }
  localDb.transaction((items) => {
    for (const item of items) {
      if (typeof item === "string") localDb.prepare(item).run();
      else localDb.prepare(item.sql).run(...(item.args || []));
    }
  })(statements);
}

async function init() {
  await runBatch([
    "CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
    `CREATE TABLE IF NOT EXISTS anime (
      id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, original TEXT NOT NULL DEFAULT '',
      synopsis TEXT NOT NULL, year INTEGER NOT NULL, genres TEXT NOT NULL, status TEXT NOT NULL,
      cover TEXT NOT NULL, banner TEXT NOT NULL, color TEXT NOT NULL DEFAULT '#6366f1',
      featured INTEGER NOT NULL DEFAULT 0, demo_key TEXT UNIQUE, created INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS episodes (
      id INTEGER PRIMARY KEY AUTOINCREMENT, anime_id INTEGER NOT NULL REFERENCES anime(id) ON DELETE CASCADE,
      number INTEGER NOT NULL CHECK (number > 0), title TEXT NOT NULL, file TEXT NOT NULL,
      demo INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, UNIQUE(anime_id, number)
    )`,
    `CREATE TABLE IF NOT EXISTS audio_tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      episode_id INTEGER NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
      idx INTEGER NOT NULL, lang TEXT NOT NULL DEFAULT '', title TEXT NOT NULL,
      file TEXT NOT NULL DEFAULT '', is_primary INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS subtitles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      episode_id INTEGER NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
      idx INTEGER NOT NULL, lang TEXT NOT NULL DEFAULT '', title TEXT NOT NULL,
      file TEXT NOT NULL
    )`,
  ]);

  if (client) {
    const tx = await client.transaction("write");
    try {
      const done = await tx.execute(
        "SELECT value FROM settings WHERE key='seed-v1'",
      );
      if (!done.rows.length) {
        const start = Date.now() - 86400000;
        for (let i = 0; i < catalog.length; i++) {
          const a = catalog[i];
          const art = "/art/" + a.key + ".webp";
          const res = await tx.execute({
            sql: "INSERT INTO anime (title,original,synopsis,year,genres,status,cover,banner,color,featured,demo_key,created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            args: [
              a.title,
              a.original,
              a.synopsis,
              a.year,
              JSON.stringify(a.genres),
              a.status,
              art,
              art,
              a.color,
              a.featured,
              a.key,
              start + i,
            ],
          });
          const id = Number(res.lastInsertRowid);
          for (let j = 0; j < a.episodes.length; j++) {
            const [name, file] = a.episodes[j];
            await tx.execute({
              sql: "INSERT INTO episodes (anime_id,number,title,file,demo,created) VALUES (?,?,?,?,1,?)",
              args: [id, j + 1, name, file + ".mp4", start + i + j],
            });
          }
        }
        await tx.execute("INSERT INTO settings VALUES ('seed-v1','1')");
      }
      await tx.commit();
    } catch (err) {
      await tx.rollback();
      throw err;
    }
    return;
  }

  localDb.transaction(() => {
    if (localDb.prepare("SELECT value FROM settings WHERE key='seed-v1'").get())
      return;
    const add = localDb.prepare(
      "INSERT INTO anime (title,original,synopsis,year,genres,status,cover,banner,color,featured,demo_key,created) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    );
    const episode = localDb.prepare(
      "INSERT INTO episodes (anime_id,number,title,file,demo,created) VALUES (?,?,?,?,1,?)",
    );
    const start = Date.now() - 86400000;
    catalog.forEach((a, i) => {
      const art = "/art/" + a.key + ".webp";
      const id = add.run(
        a.title,
        a.original,
        a.synopsis,
        a.year,
        JSON.stringify(a.genres),
        a.status,
        art,
        art,
        a.color,
        a.featured,
        a.key,
        start + i,
      ).lastInsertRowid;
      a.episodes.forEach(([name, file], j) =>
        episode.run(id, j + 1, name, file + ".mp4", start + i + j),
      );
    });
    localDb.prepare("INSERT INTO settings VALUES ('seed-v1','1')").run();
  })();
}

await init();

function groupByEpisode(rows) {
  const map = new Map();
  for (const row of rows) {
    if (!map.has(row.episode_id)) map.set(row.episode_id, []);
    map.get(row.episode_id).push(row);
  }
  return map;
}

export async function listAnime() {
  const [rows, audioRows, subRows, items] = await Promise.all([
    queryAll(
      "SELECT id,anime_id,number,title,demo,created FROM episodes ORDER BY number,id",
    ),
    queryAll(
      "SELECT id,episode_id,idx,lang,title,is_primary FROM audio_tracks ORDER BY idx,id",
    ),
    queryAll(
      "SELECT id,episode_id,idx,lang,title FROM subtitles ORDER BY idx,id",
    ),
    queryAll("SELECT * FROM anime ORDER BY id"),
  ]);
  const audioByEp = groupByEpisode(audioRows);
  const subsByEp = groupByEpisode(subRows);
  const groups = new Map();
  for (const ep of rows) {
    if (!groups.has(ep.anime_id)) groups.set(ep.anime_id, []);
    groups.get(ep.anime_id).push({
      ...ep,
      audioTracks: audioByEp.get(ep.id) || [],
      subtitles: subsByEp.get(ep.id) || [],
    });
  }
  return items.map((a) => ({
    ...a,
    genres: JSON.parse(a.genres),
    episodes: groups.get(a.id) || [],
  }));
}
