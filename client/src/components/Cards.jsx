import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronRight, ChevronLeft, Play, Clock3 } from "lucide-react";
import { playLink } from "../library";
export function Shelf({ title, icon: Icon, link, children, kind = "" }) {
  const track = useRef(null),
    [position, setPosition] = useState([false, false]);
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () =>
      setPosition([
        el.scrollLeft > 3,
        el.scrollLeft + el.clientWidth < el.scrollWidth - 3,
      ]);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, [React.Children.count(children)]);
  const scroll = (dir) =>
    track.current.scrollBy({
      left:
        dir *
        (track.current.firstElementChild?.getBoundingClientRect().width + 16 ||
          250),
      behavior: "smooth",
    });
  return (
    <section className={"shelf " + kind}>
      <div className="section-head">
        <h2>
          <Icon />
          {title}
        </h2>
        <div className="shelf-tools">
          {link && (
            <Link to={link}>
              Ver todo <ChevronRight size={14} />
            </Link>
          )}
          {position.some(Boolean) && (
            <>
              <button
                aria-label={"Anterior en " + title}
                disabled={!position[0]}
                onClick={() => scroll(-1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                aria-label={"Siguiente en " + title}
                disabled={!position[1]}
                onClick={() => scroll(1)}
              >
                <ChevronRight size={16} />
              </button>
            </>
          )}
        </div>
      </div>
      <div ref={track} className="rail">
        {children}
      </div>
    </section>
  );
}
export function AnimeCard({ a, group = "catalog", ep }) {
  const ref = useRef(null),
    reduced = useReducedMotion();
  const tilt = (e) => {
    if (reduced || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    ref.current.style.setProperty(
      "--rx",
      (0.5 - (e.clientY - r.top) / r.height) * 4 + "deg",
    );
    ref.current.style.setProperty(
      "--ry",
      ((e.clientX - r.left) / r.width - 0.5) * 4 + "deg",
    );
    ref.current.style.setProperty(
      "--mx",
      ((e.clientX - r.left) / r.width - 0.5) * 12 + "px",
    );
    ref.current.style.setProperty(
      "--my",
      ((e.clientY - r.top) / r.height - 0.5) * 10 + "px",
    );
  };
  const shared = group + "-" + a.id + (ep ? "-" + ep.id : "");
  return (
    <Link
      to={ep ? playLink(a, ep) : "/anime/" + a.id}
      state={{ shared }}
      className="poster-card"
      ref={ref}
      onPointerMove={tilt}
      onPointerLeave={() => {
        ref.current.style.setProperty("--rx", "0deg");
        ref.current.style.setProperty("--ry", "0deg");
      }}
    >
      <motion.div
        layoutId={shared}
        className="poster"
        transition={{ type: "spring", stiffness: 280, damping: 32 }}
      >
        <img loading="lazy" src={a.cover} alt="" />
        <div className="poster-shade" />
        <span className="poster-tag">
          {ep ? "EP. " + String(ep.number).padStart(2, "0") : a.status}
        </span>
        <div className="hover-play">
          <Play size={20} fill="currentColor" />
        </div>
        <div className="preview-genres">
          {a.genres.slice(0, 2).map((g) => (
            <span key={g}>{g}</span>
          ))}
        </div>
      </motion.div>
      <h3>{a.title}</h3>
      <p>{ep ? ep.title : a.genres[0] + " · " + a.year}</p>
    </Link>
  );
}
export function ResumeCard({ item: { a, ep, p }, group = "resume" }) {
  const shared = group + "-" + a.id;
  const remaining = Math.max(1, Math.ceil(p.duration - p.time));
  return (
    <Link to={playLink(a, ep)} state={{ shared }} className="resume-card">
      <motion.div layoutId={shared} className="resume-art">
        <img src={a.banner} alt="" />
        <div className="resume-shade" />
        <span className="episode-chip">
          EP. {String(ep.number).padStart(2, "0")}
        </span>
        <span className="round-play">
          <Play size={16} fill="currentColor" />
        </span>
        <span className="remaining">
          <Clock3 size={12} />
          {remaining >= 60
            ? Math.ceil(remaining / 60) + " min"
            : remaining + " s"}{" "}
          restantes
        </span>
        <div
          role="progressbar"
          aria-label={"Progreso de " + a.title}
          aria-valuenow={Math.round((100 * p.time) / p.duration)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="resume-progress"
        >
          <i
            style={{ width: Math.min(100, (p.time / p.duration) * 100) + "%" }}
          />
        </div>
      </motion.div>
      <div className="resume-text">
        <h3>{a.title}</h3>
        <p>
          Episodio {ep.number}
          <span>·</span>
          {ep.title}
        </p>
      </div>
    </Link>
  );
}
