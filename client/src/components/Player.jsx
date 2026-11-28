import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  SkipForward,
  Clapperboard,
  ChevronDown,
  RotateCcw,
  Languages,
  Captions,
} from "lucide-react";
import { clock, useLibrary } from "../library";

const PREFS_KEY = "zenanime.prefs.v1";

function readPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY)) || {};
  } catch {
    return {};
  }
}

function savePrefs(patch) {
  try {
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({ ...readPrefs(), ...patch }),
    );
  } catch {
    /* Ignore storage errors. */
  }
}

export default function Player({
  a,
  ep,
  next,
  onNext,
  cinema,
  setCinema,
  autoPlay,
}) {
  const { progress, record } = useLibrary(),
    video = useRef(null),
    altAudio = useRef(null),
    box = useRef(null),
    preview = useRef(null);
  const initial = useRef(progress[ep.id]),
    lastSave = useRef(0),
    lastSyncAt = useRef(0),
    waitTimer = useRef(null),
    audioWaitTimer = useRef(null),
    pausedForAudio = useRef(false),
    attempt = useRef(false);
  const [time, setTime] = useState(0),
    [duration, setDuration] = useState(0),
    [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.75),
    [rate, setRate] = useState(1),
    [full, setFull] = useState(false);
  const [tip, setTip] = useState(null),
    [failure, setFailure] = useState(""),
    [ended, setEnded] = useState(false),
    [loading, setLoading] = useState(true);

  const audioTracks = ep.audioTracks || [];
  const subtitles = ep.subtitles || [];

  const [audioId, setAudioId] = useState(() => {
    if (!audioTracks.length) return "";
    const prefs = readPrefs();
    const matched =
      (prefs.audioTitle &&
        audioTracks.find((t) => t.title === prefs.audioTitle)) ||
      (prefs.audioLang && audioTracks.find((t) => t.lang === prefs.audioLang));
    const primary = audioTracks.find((t) => t.is_primary) || audioTracks[0];
    return String((matched || primary).id);
  });

  const [subId, setSubId] = useState(() => {
    if (!subtitles.length) return "";
    const prefs = readPrefs();
    if (!prefs.subLang || prefs.subLang === "off") return "";
    const matched =
      (prefs.subTitle && subtitles.find((s) => s.title === prefs.subTitle)) ||
      subtitles.find((s) => s.lang === prefs.subLang);
    return matched ? String(matched.id) : "";
  });

  const selectedAudio =
    audioTracks.find((t) => String(t.id) === audioId) ||
    audioTracks.find((t) => t.is_primary) ||
    audioTracks[0] ||
    null;
  const usingAltAudio = Boolean(selectedAudio && !selectedAudio.is_primary);
  const src = "/api/stream/" + ep.id;

  const syncSubtitles = useCallback(() => {
    const v = video.current;
    if (!v?.textTracks) return;
    const activeIndex = subtitles.findIndex((s) => String(s.id) === subId);
    for (let i = 0; i < v.textTracks.length; i++) {
      v.textTracks[i].mode = i === activeIndex ? "showing" : "disabled";
    }
  }, [subId, subtitles]);

  useEffect(() => {
    syncSubtitles();
  }, [syncSubtitles]);

  useEffect(() => {
    if (video.current) video.current.volume = volume;
    if (altAudio.current) altAudio.current.volume = volume;
  }, [volume]);

  useEffect(() => {
    if (video.current) video.current.playbackRate = rate;
    if (altAudio.current) altAudio.current.playbackRate = rate;
  }, [rate]);

  useEffect(() => {
    const v = video.current;
    const au = altAudio.current;
    if (!v) return;
    v.muted = usingAltAudio;
    if (!usingAltAudio) {
      pausedForAudio.current = false;
      au?.pause();
      return;
    }
    if (!au) return;
    au.volume = volume;
    au.playbackRate = rate;
    if (Number.isFinite(v.currentTime) && au.readyState >= 1) {
      const cap = au.duration ? Math.min(v.currentTime, au.duration) : v.currentTime;
      if (Math.abs(au.currentTime - cap) > 0.25) {
        lastSyncAt.current = performance.now();
        au.currentTime = cap;
      }
    }
    if (!v.paused && au.readyState >= 3) au.play().catch(() => {});
    // Only re-align audio position when switching tracks, never on volume/speed sliders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usingAltAudio, audioId]);

  const play = () => {
    const v = video.current;
    const au = altAudio.current;
    if (!v) return;
    if (v.paused) {
      pausedForAudio.current = false;
      if (usingAltAudio && au) {
        au.volume = volume;
        au.playbackRate = rate;
        if (au.readyState < 3) {
          pausedForAudio.current = true;
          setPlaying(true);
          setLoading(true);
          // Unlock iOS WebKit audio playback within the user gesture without playing early.
          au.muted = true;
          au.play()
            .then(() => {
              if (pausedForAudio.current) au.pause();
              au.muted = false;
            })
            .catch(() => {
              au.muted = false;
            });
          return;
        }
        if (Math.abs(au.currentTime - v.currentTime) > 0.05) {
          lastSyncAt.current = performance.now();
          au.currentTime = au.duration
            ? Math.min(v.currentTime, au.duration)
            : v.currentTime;
        }
        v.play().catch(() => {});
        au.play().catch(() => {});
        return;
      }
      v.play().catch(() => {});
    } else {
      pausedForAudio.current = false;
      setPlaying(false);
      v.pause();
      au?.pause();
    }
  };
  const seek = (seconds) => {
    const v = video.current;
    if (v && Number.isFinite(v.duration)) {
      const target = Math.max(0, Math.min(v.duration, seconds));
      v.currentTime = target;
      if (altAudio.current && usingAltAudio) {
        lastSyncAt.current = performance.now();
        altAudio.current.playbackRate = rate;
        altAudio.current.currentTime = altAudio.current.duration
          ? Math.min(target, altAudio.current.duration)
          : target;
      }
    }
  };
  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (box.current?.requestFullscreen)
      box.current.requestFullscreen().catch(() => {});
    else video.current?.webkitEnterFullscreen?.();
  };
  const saveCurrent = useCallback(
    (v, force = false) => {
      if (!v || v.readyState < 1 || !attempt.current) return;
      if (force || performance.now() - lastSave.current > 900) {
        lastSave.current = performance.now();
        record(ep.id, v.currentTime, v.duration, v.ended);
      }
    },
    [record, ep.id],
  );
  useEffect(() => {
    const v = video.current;
    v.volume = 0.75;
    const save = () => saveCurrent(v, true);
    const onFull = () => setFull(Boolean(document.fullscreenElement));
    const keys = (e) => {
      if (
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName) ||
        e.target.isContentEditable
      )
        return;
      if (e.code === "Space" && !["BUTTON", "A"].includes(e.target.tagName)) {
        e.preventDefault();
        play();
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        seek(v.currentTime + (e.key === "ArrowRight" ? 10 : -10));
      }
      if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        fullscreen();
      }
    };
    document.addEventListener("fullscreenchange", onFull);
    window.addEventListener("keydown", keys);
    window.addEventListener("pagehide", save);
    return () => {
      save();
      clearTimeout(waitTimer.current);
      clearTimeout(audioWaitTimer.current);
      document.removeEventListener("fullscreenchange", onFull);
      window.removeEventListener("keydown", keys);
      window.removeEventListener("pagehide", save);
    };
  }, [saveCurrent]);
  useEffect(() => {
    if (tip === null || !preview.current) return;
    const target = tip * duration;
    if (Number.isFinite(target) && preview.current.readyState >= 1)
      preview.current.currentTime = target;
  }, [tip, duration]);
  const point = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setTip(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
  };
  const percent = duration ? (time / duration) * 100 : 0;
  return (
    <div
      className={"player " + (playing ? "is-playing" : "")}
      ref={box}
      style={{ "--ambient": a.color }}
      tabIndex="0"
      aria-label={"ZenPlayer, " + ep.title}
    >
      <video
        ref={video}
        src={src}
        poster={a.banner}
        playsInline
        preload="metadata"
        onClick={play}
        onDoubleClick={fullscreen}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          setDuration(Number.isFinite(v.duration) ? v.duration : 0);
          syncSubtitles();
          if (!attempt.current) {
            attempt.current = true;
            if (initial.current && !initial.current.done)
              seek(initial.current.time);
            if (autoPlay) v.play().catch(() => {});
          }
          setLoading(false);
        }}
        onDurationChange={(e) => {
          if (Number.isFinite(e.currentTarget.duration))
            setDuration(e.currentTarget.duration);
        }}
        onSeeked={(e) => {
          const v = e.currentTarget;
          const au = altAudio.current;
          if (au && usingAltAudio && au.readyState >= 1) {
            const target = au.duration
              ? Math.min(v.currentTime, au.duration)
              : v.currentTime;
            if (Math.abs(au.currentTime - target) > 0.2) {
              lastSyncAt.current = performance.now();
              au.playbackRate = rate;
              au.currentTime = target;
            }
          }
          setEnded(v.ended);
          saveCurrent(v, true);
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          const au = altAudio.current;
          if (
            usingAltAudio &&
            au &&
            !v.paused &&
            !au.paused &&
            !au.seeking &&
            !au.ended &&
            au.readyState >= 3
          ) {
            const cap = au.duration ? au.duration - 0.2 : Infinity;
            if (
              v.currentTime < cap &&
              Math.abs(v.currentTime - au.currentTime) > 0.6 &&
              performance.now() - lastSyncAt.current > 6000
            ) {
              lastSyncAt.current = performance.now();
              au.currentTime = v.currentTime;
            }
          }
          setTime(v.currentTime);
          saveCurrent(v);
        }}
        onPlay={() => {
          pausedForAudio.current = false;
          setPlaying(true);
          setEnded(false);
          const v = video.current;
          const au = altAudio.current;
          if (au && usingAltAudio) {
            if (au.readyState < 3) {
              pausedForAudio.current = true;
              setLoading(true);
              v.pause();
              if (au.readyState >= 1) {
                lastSyncAt.current = performance.now();
                au.currentTime = au.duration
                  ? Math.min(v.currentTime, au.duration)
                  : v.currentTime;
              }
              au.play().catch(() => {});
              return;
            }
            if (Math.abs(au.currentTime - v.currentTime) > 0.06) {
              lastSyncAt.current = performance.now();
              au.currentTime = au.duration
                ? Math.min(v.currentTime, au.duration)
                : v.currentTime;
            }
            au.playbackRate = rate;
            au.play().catch(() => {});
          }
        }}
        onPause={(e) => {
          clearTimeout(waitTimer.current);
          altAudio.current?.pause();
          if (!pausedForAudio.current) setPlaying(false);
          saveCurrent(e.currentTarget, true);
        }}
        onWaiting={() => {
          setLoading(true);
          clearTimeout(waitTimer.current);
          waitTimer.current = setTimeout(() => {
            const v = video.current;
            if (v && v.readyState < 3 && !v.paused) altAudio.current?.pause();
          }, 450);
        }}
        onCanPlay={() => {
          clearTimeout(waitTimer.current);
          setLoading(false);
        }}
        onPlaying={() => {
          clearTimeout(waitTimer.current);
          setLoading(false);
          const au = altAudio.current;
          if (au && usingAltAudio && !video.current.paused && au.paused) {
            au.playbackRate = rate;
            au.play().catch(() => {});
          }
        }}
        onEnded={(e) => {
          pausedForAudio.current = false;
          setEnded(true);
          altAudio.current?.pause();
          saveCurrent(e.currentTarget, true);
        }}
        onError={() => {
          setFailure(
            "Este video no se puede reproducir aquí. Comprueba el archivo y la compatibilidad de su códec con tu navegador.",
          );
          setLoading(false);
        }}
      >
        {subtitles.map((s) => (
          <track
            key={s.id}
            kind="subtitles"
            src={"/api/subtitles/" + s.id}
            srcLang={s.lang || "es"}
            label={s.title}
          />
        ))}
      </video>
      {usingAltAudio && (
        <audio
          key={selectedAudio.id}
          ref={altAudio}
          src={"/api/audio/" + selectedAudio.id}
          preload="auto"
          onLoadedMetadata={(e) => {
            const au = e.currentTarget;
            au.volume = volume;
            au.playbackRate = rate;
            if (video.current) {
              const target = au.duration
                ? Math.min(video.current.currentTime, au.duration)
                : video.current.currentTime;
              lastSyncAt.current = performance.now();
              au.currentTime = target;
              if (!video.current.paused) au.play().catch(() => {});
            }
          }}
          onWaiting={() => {
            clearTimeout(audioWaitTimer.current);
            audioWaitTimer.current = setTimeout(() => {
              const v = video.current;
              const au = altAudio.current;
              if (v && au && au.readyState < 2 && !v.paused && !v.ended) {
                pausedForAudio.current = true;
                setLoading(true);
                v.pause();
              }
            }, 350);
          }}
          onCanPlay={() => {
            clearTimeout(audioWaitTimer.current);
            if (pausedForAudio.current && video.current) {
              const v = video.current;
              const au = altAudio.current;
              pausedForAudio.current = false;
              setLoading(false);
              if (au) {
                au.muted = false;
                if (Math.abs(au.currentTime - v.currentTime) > 0.05) {
                  lastSyncAt.current = performance.now();
                  au.currentTime = au.duration
                    ? Math.min(v.currentTime, au.duration)
                    : v.currentTime;
                }
                au.play().catch(() => {});
              }
              v.play().catch(() => {});
            }
          }}
        />
      )}
      {!playing && !failure && (
        <button
          className="center-play"
          aria-label={ended ? "Volver a reproducir" : "Reproducir episodio"}
          onClick={play}
        >
          {ended ? (
            <RotateCcw size={27} />
          ) : (
            <Play size={28} fill="currentColor" />
          )}
        </button>
      )}
      {loading && playing && (
        <span className="spinner" aria-label="Cargando video" />
      )}
      {failure && (
        <p className="player-error" role="alert">
          {failure}
        </p>
      )}
      {next && (
        <button
          className={
            "next-float " +
            (ended || (duration > 0 && duration - time < 6) ? "ready" : "")
          }
          onClick={onNext}
        >
          <SkipForward size={16} />
          Siguiente episodio
        </button>
      )}
      <div className="player-controls">
        <div
          className="timeline"
          onPointerMove={point}
          onPointerLeave={() => setTip(null)}
        >
          {tip !== null && duration > 0 && (
            <div
              className="time-preview"
              style={{
                left: "clamp(62px," + tip * 100 + "%,calc(100% - 62px))",
              }}
            >
              <video
                ref={preview}
                src={src}
                preload="metadata"
                muted
                playsInline
                onLoadedMetadata={(e) => {
                  e.currentTarget.currentTime = tip * duration;
                }}
              />
              <span>{clock(tip * duration)}</span>
            </div>
          )}
          <input
            type="range"
            aria-label="Posición del video"
            min="0"
            max={duration || 1}
            step=".01"
            value={Math.min(time, duration || 1)}
            style={{ "--fill": percent + "%" }}
            onChange={(e) => seek(Number(e.target.value))}
          />
        </div>
        <div className="controls-row">
          <button aria-label={playing ? "Pausar" : "Reproducir"} onClick={play}>
            {playing ? (
              <Pause fill="currentColor" />
            ) : (
              <Play fill="currentColor" />
            )}
          </button>
          <div className="volume">
            <button
              aria-label={volume ? "Silenciar" : "Activar volumen"}
              onClick={() => {
                const n = volume ? 0 : 0.75;
                video.current.volume = n;
                if (altAudio.current) altAudio.current.volume = n;
                setVolume(n);
              }}
            >
              {volume ? <Volume2 /> : <VolumeX />}
            </button>
            <input
              type="range"
              aria-label="Volumen"
              min="0"
              max="1"
              step=".01"
              value={volume}
              style={{ "--fill": volume * 100 + "%" }}
              onChange={(e) => {
                const n = Number(e.target.value);
                setVolume(n);
                video.current.volume = n;
                if (altAudio.current) altAudio.current.volume = n;
              }}
            />
          </div>
          <span className="play-clock">
            {clock(time)} <em>/</em> {clock(duration)}
          </span>
          <div className="control-spacer" />
          {audioTracks.length > 0 && (
            <label className="track-select" title="Pista de audio">
              <Languages size={14} />
              <select
                aria-label="Pista de audio"
                value={String(selectedAudio?.id || "")}
                onChange={(e) => {
                  const id = e.target.value;
                  const chosen = audioTracks.find((t) => String(t.id) === id);
                  setAudioId(id);
                  if (chosen)
                    savePrefs({
                      audioLang: chosen.lang || "",
                      audioTitle: chosen.title || "",
                    });
                }}
              >
                {audioTracks.map((t) => (
                  <option key={t.id} value={String(t.id)}>
                    {t.title}
                  </option>
                ))}
              </select>
              <ChevronDown size={13} />
            </label>
          )}
          {subtitles.length > 0 && (
            <label className="track-select" title="Subtítulos">
              <Captions size={15} />
              <select
                aria-label="Subtítulos"
                value={subId}
                onChange={(e) => {
                  const id = e.target.value;
                  const chosen = subtitles.find((s) => String(s.id) === id);
                  setSubId(id);
                  savePrefs({
                    subLang: chosen ? chosen.lang || "on" : "off",
                    subTitle: chosen ? chosen.title || "" : "",
                  });
                }}
              >
                <option value="">Sin subtítulos</option>
                {subtitles.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.title}
                  </option>
                ))}
              </select>
              <ChevronDown size={13} />
            </label>
          )}
          <label className="speed">
            <select
              aria-label="Velocidad de reproducción"
              value={rate}
              onChange={(e) => {
                const n = Number(e.target.value);
                setRate(n);
                video.current.playbackRate = n;
                if (altAudio.current) altAudio.current.playbackRate = n;
              }}
            >
              {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
            <ChevronDown size={13} />
          </label>
          <button
            className={cinema ? "on" : ""}
            aria-pressed={cinema}
            aria-label="Modo Cine"
            title="Modo Cine"
            onClick={() => setCinema(!cinema)}
          >
            <Clapperboard />
          </button>
          <button
            aria-label="Pantalla completa"
            title="Pantalla completa (F)"
            onClick={fullscreen}
          >
            {full ? <Minimize /> : <Maximize />}
          </button>
        </div>
      </div>
    </div>
  );
}
