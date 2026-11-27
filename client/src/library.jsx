import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import axios from "axios";
export const api = axios.create({ baseURL: "/api" });
const Context = createContext(null);
const progressKey = "zenanime.progress.v1",
  listKey = "zenanime.list.v1";
function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Playback remains available if browser storage is full. */
  }
}
export function LibraryProvider({ children }) {
  const [anime, setAnime] = useState([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [saved, setSaved] = useState(() => read(listKey, [])),
    [progress, setProgress] = useState(() => read(progressKey, {}));
  const entries = useRef(progress);
  const reload = useCallback(async () => {
    try {
      const { data } = await api.get("/anime");
      setAnime(data);
      setError("");
      if (read(progressKey, null) === null) {
        const demo = {};
        ["neon", "jardin", "orbita"].forEach((key, i) => {
          const ep = data.find((a) => a.demo_key === key)?.episodes[0];
          if (ep?.demo)
            demo[ep.id] = {
              time: [15, 9, 17][i],
              duration: 24,
              done: false,
              updated: 3 - i,
            };
        });
        entries.current = demo;
        setProgress(demo);
        save(progressKey, demo);
      }
    } catch {
      setError(
        "No pudimos cargar tu biblioteca. Comprueba que el servidor esté en marcha.",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  const toggle = useCallback(
    (id) =>
      setSaved((previous) => {
        const next = previous.includes(id)
          ? previous.filter((x) => x !== id)
          : [...previous, id];
        save(listKey, next);
        return next;
      }),
    [],
  );
  const record = useCallback((id, time, duration, done = false) => {
    if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(time))
      return;
    const next = {
      ...entries.current,
      [id]: { time, duration, done, updated: Date.now() },
    };
    entries.current = next;
    save(progressKey, next);
    setProgress(next);
  }, []);
  const continuing = useMemo(
    () =>
      anime
        .flatMap((a) => {
          const candidates = a.episodes
            .filter((ep) => progress[ep.id]?.time > 0 && !progress[ep.id]?.done)
            .sort((x, y) => progress[y.id].updated - progress[x.id].updated);
          return candidates.length
            ? [{ a, ep: candidates[0], p: progress[candidates[0].id] }]
            : [];
        })
        .sort((x, y) => y.p.updated - x.p.updated),
    [anime, progress],
  );
  return (
    <Context.Provider
      value={{
        anime,
        loading,
        error,
        reload,
        saved,
        toggle,
        progress,
        record,
        continuing,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useLibrary = () => useContext(Context);
export const fold = (value) =>
  String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export const clock = (seconds) => {
  const n = Math.max(0, Math.floor(seconds || 0)),
    h = Math.floor(n / 3600);
  return (
    (h ? h + ":" : "") +
    String(Math.floor(n / 60) % 60).padStart(h ? 2 : 1, "0") +
    ":" +
    String(n % 60).padStart(2, "0")
  );
};
export const playLink = (a, ep) =>
  "/anime/" + a.id + (ep ? "?ep=" + ep.id + "&play=1" : "");
export function nextPlayable(a, progress) {
  return (
    a.episodes
      .filter((ep) => progress[ep.id]?.time && !progress[ep.id].done)
      .sort((x, y) => progress[y.id].updated - progress[x.id].updated)[0] ||
    a.episodes.find((ep) => !progress[ep.id]?.done) ||
    a.episodes[0]
  );
}
