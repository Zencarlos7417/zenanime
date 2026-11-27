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
} from "lucide-react";
import { clock, useLibrary } from "../library";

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
    box = useRef(null),
    preview = useRef(null);
  const initial = useRef(progress[ep.id]),
    lastSave = useRef(0),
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
  const src = "/api/stream/" + ep.id;
  const play = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };
  const seek = (seconds) => {
    const v = video.current;
    if (v && Number.isFinite(v.duration))
      v.currentTime = Math.max(0, Math.min(v.duration, seconds));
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
          setEnded(e.currentTarget.ended);
          saveCurrent(e.currentTarget, true);
        }}
        onTimeUpdate={(e) => {
          setTime(e.currentTarget.currentTime);
          saveCurrent(e.currentTarget);
        }}
        onPlay={() => {
          setPlaying(true);
          setEnded(false);
        }}
        onPause={(e) => {
          setPlaying(false);
          saveCurrent(e.currentTarget, true);
        }}
        onWaiting={() => setLoading(true)}
        onCanPlay={() => setLoading(false)}
        onPlaying={() => setLoading(false)}
        onEnded={(e) => {
          setEnded(true);
          saveCurrent(e.currentTarget, true);
        }}
        onError={() => {
          setFailure(
            "Este video no se puede reproducir aquí. Comprueba el archivo y la compatibilidad de su códec con tu navegador.",
          );
          setLoading(false);
        }}
      />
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
              }}
            />
          </div>
          <span className="play-clock">
            {clock(time)} <em>/</em> {clock(duration)}
          </span>
          <div className="control-spacer" />
          <label className="speed">
            <select
              aria-label="Velocidad de reproducción"
              value={rate}
              onChange={(e) => {
                const n = Number(e.target.value);
                setRate(n);
                video.current.playbackRate = n;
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
