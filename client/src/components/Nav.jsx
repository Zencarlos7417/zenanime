import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  House,
  Compass,
  Bookmark,
  Clapperboard,
  Search,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { fold, useLibrary } from "../library";
export function Brand() {
  return (
    <span className="brand">
      <svg
        className="brand-mark"
        viewBox="0 0 46 40"
        aria-hidden="true"
        fill="none"
      >
        <g stroke="currentColor" strokeWidth="3.8" strokeLinejoin="round">
          <path d="M3 6q20 7.5 40 0M6 17h34M14 10 11 35m20-25 3 25M23 12v6" />
        </g>
      </svg>
      <span>
        Zen<span className="brand-soft">Anime</span>
      </span>
    </span>
  );
}
export default function Nav() {
  const { anime } = useLibrary(),
    location = useLocation(),
    navigate = useNavigate();
  const [small, setSmall] = useState(false),
    [open, setOpen] = useState(false),
    [q, setQ] = useState("");
  const input = useRef(null),
    wrap = useRef(null);
  const close = () => {
    setOpen(false);
    setQ("");
  };
  useEffect(() => {
    close();
  }, [location.pathname, location.search]);
  useEffect(() => {
    const scroll = () => setSmall(window.scrollY > 35);
    const keys = (e) => {
      if (
        (e.key === "/" &&
          !["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) ||
        ((e.metaKey || e.ctrlKey) && e.key === "k")
      ) {
        e.preventDefault();
        setOpen(true);
        requestAnimationFrame(() => input.current?.focus());
      }
      if (e.key === "Escape") close();
    };
    const outside = (e) => {
      if (!wrap.current?.contains(e.target)) close();
    };
    scroll();
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("keydown", keys);
    document.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("keydown", keys);
      document.removeEventListener("pointerdown", outside);
    };
  }, []);
  const hits = anime
    .filter((a) =>
      fold(a.title + " " + a.genres.join(" ")).includes(fold(q.trim())),
    )
    .slice(0, 5);
  const links = [
    ["/", House, "Inicio"],
    ["/catalogo", Compass, "Catálogo"],
    ["/lista", Bookmark, "Mi lista"],
  ];
  return (
    <header className={"navbar " + (small ? "compact" : "")}>
      <div className="nav-inner">
        <Link to="/" className="brand-link" aria-label="ZenAnime, inicio">
          <Brand />
        </Link>
        <nav className="nav-links" aria-label="Navegación principal">
          {links.map(([to, Icon, label]) => (
            <NavLink key={to} to={to} end>
              <Icon size={16} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="nav-right">
          <div className={"nav-search " + (open ? "opened" : "")} ref={wrap}>
            <button
              className="mobile-search icon-btn"
              aria-label="Abrir buscador"
              onClick={() => {
                setOpen(!open);
                setTimeout(() => input.current?.focus(), 0);
              }}
            >
              <Search size={20} />
            </button>
            <form
              className="search-form"
              onSubmit={(e) => {
                e.preventDefault();
                navigate("/catalogo?q=" + encodeURIComponent(q));
                close();
                input.current?.blur();
              }}
            >
              <Search size={16} />
              <input
                ref={input}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onFocus={() => setOpen(true)}
                aria-label="Buscar anime"
                placeholder="Buscar anime…"
              />
              {q ? (
                <button
                  type="button"
                  aria-label="Borrar búsqueda"
                  onClick={() => {
                    setQ("");
                    input.current?.focus();
                  }}
                >
                  <X size={14} />
                </button>
              ) : (
                <kbd>/</kbd>
              )}
            </form>
            <AnimatePresence>
              {open && (
                <motion.div
                  className="search-pop glass"
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                >
                  <div className="micro">
                    {q ? "RESULTADOS" : "EXPLORAR SERIES"}
                  </div>
                  {hits.map((a) => (
                    <Link to={"/anime/" + a.id} key={a.id}>
                      <img src={a.cover} alt="" />
                      <span>
                        <strong>{a.title}</strong>
                        <small>{a.genres.join(" · ")}</small>
                      </span>
                    </Link>
                  ))}
                  {!hits.length && (
                    <p>Ninguna serie coincide con tu búsqueda.</p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <span className="nav-divider" />
          <NavLink to="/admin" className="studio-link">
            <Clapperboard size={17} />
            <span>ZenStudio</span>
          </NavLink>
        </div>
      </div>
    </header>
  );
}
