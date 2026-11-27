import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import {
  Play,
  Plus,
  Check,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Pause,
  Expand,
  Shrink,
} from "lucide-react";
import { useLibrary, nextPlayable, playLink } from "../library";
export default function Hero({ items }) {
  const [index, setIndex] = useState(0),
    [paused, setPaused] = useState(false),
    [hover, setHover] = useState(false);
  const stage = useRef(null),
    [full, setFull] = useState(false);
  useEffect(() => {
    const update = () => setFull(document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  const { progress, saved, toggle } = useLibrary(),
    reduced = useReducedMotion();
  const { scrollY } = useScroll(),
    y = useTransform(scrollY, [0, 750], [0, reduced ? 0 : 62]);
  const a = items[index % items.length];
  useEffect(() => {
    if (paused || hover || reduced || items.length < 2) return;
    const id = setTimeout(() => setIndex((i) => (i + 1) % items.length), 14000);
    return () => clearTimeout(id);
  }, [index, paused, hover, reduced, items.length]);
  const change = (direction) =>
    setIndex((i) => (i + direction + items.length) % items.length);
  const selected = saved.includes(a.id);
  return (
    <section
      ref={stage}
      className="hero"
      aria-label="Animes destacados"
      style={{ "--ambient": a.color }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocusCapture={() => setHover(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setHover(false);
      }}
    >
      {document.fullscreenEnabled && (
        <button
          className="hero-expand"
          aria-label={
            full
              ? "Salir de portada a pantalla completa"
              : "Ver portada a pantalla completa"
          }
          onClick={() => {
            if (full) document.exitFullscreen().catch(() => {});
            else stage.current?.requestFullscreen().catch(() => {});
          }}
        >
          {full ? <Shrink size={16} /> : <Expand size={16} />}
        </button>
      )}
      <motion.div className="hero-art" style={{ y }}>
        <AnimatePresence initial={false}>
          <motion.img
            key={a.id}
            src={a.banner}
            alt=""
            fetchPriority="high"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.85 }}
          />
        </AnimatePresence>
      </motion.div>
      <div className="hero-shade" />
      <div className="ambient" />
      <div className="embers" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <i
            key={i}
            style={{
              left: 15 + i * 8 + "%",
              animationDelay: -i * 1.3 + "s",
              animationDuration: 8 + (i % 4) + "s",
            }}
          />
        ))}
      </div>
      <div className="hero-inner frame">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            className="hero-copy"
            key={a.id}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 8 }}
            transition={{ duration: 0.24 }}
          >
            <div className="hero-kicker">
              <span className="kicker-line" />
              <Sparkles size={13} />
              <span>SELECCIÓN DESTACADA</span>
            </div>
            <Link to={"/anime/" + a.id} className="hero-title">
              <h1 className={a.title.length > 30 ? "long-title" : undefined}>
                {a.demo_key === "hero" && a.title === "Rōnin del Eclipse" ? (
                  <>
                    Rōnin del <br />
                    Eclipse
                  </>
                ) : (
                  a.title
                )}
              </h1>
            </Link>
            {a.original && (
              <div className="original-title" lang="ja">
                {a.original}
              </div>
            )}
            <div className="hero-meta">
              <span>{a.year}</span>
              <i /> <span>{a.genres.slice(0, 2).join(" · ")}</span>
              <i />
              <span className="status">
                <b className={a.status === "En emisión" ? "live" : ""} />
                {a.status}
              </span>
            </div>
            <p>{a.synopsis}</p>
            <div className="hero-actions">
              <motion.div whileTap={{ scale: 0.97 }}>
                <Link
                  className="btn primary"
                  to={playLink(a, nextPlayable(a, progress))}
                >
                  <Play size={17} fill="currentColor" />
                  {a.episodes.length ? "Reproducir" : "Ver serie"}
                </Link>
              </motion.div>
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                aria-pressed={selected}
                className={"btn secondary " + (selected ? "selected" : "")}
                onClick={() => toggle(a.id)}
              >
                {selected ? <Check size={19} /> : <Plus size={19} />}Mi lista
              </motion.button>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
      {items.length > 1 && (
        <div className="hero-controls frame">
          <div className="segments">
            {items.map((s, i) => (
              <button
                aria-label={"Mostrar " + s.title}
                aria-pressed={index === i}
                key={s.id}
                onClick={() => setIndex(i)}
                className={i === index ? "on" : ""}
              />
            ))}
          </div>
          <div className="carousel-nav">
            <span className="count">
              <strong>{String(index + 1).padStart(2, "0")}</strong>
              <em>/</em>
              {String(items.length).padStart(2, "0")}
            </span>
            <button aria-label="Destacado anterior" onClick={() => change(-1)}>
              <ChevronLeft />
            </button>
            <button aria-label="Siguiente destacado" onClick={() => change(1)}>
              <ChevronRight />
            </button>
            <button
              className="cycle-toggle"
              aria-label={paused ? "Reanudar carrusel" : "Pausar carrusel"}
              onClick={() => setPaused(!paused)}
            >
              {paused ? <Play size={12} /> : <Pause size={12} />}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
