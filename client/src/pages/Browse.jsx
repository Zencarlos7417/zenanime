import React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  History,
  Layers3,
  Flame,
  Bookmark,
  Compass,
  Search,
  SlidersHorizontal,
  X,
  ChevronDown,
} from "lucide-react";
import { fold, useLibrary } from "../library";
import Hero from "../components/Hero";
import { Shelf, AnimeCard, ResumeCard } from "../components/Cards";
export function Empty({ title, children }) {
  return (
    <div className="empty">
      <Layers3 size={26} />
      <h2>{title}</h2>
      {children}
    </div>
  );
}
const recentEpisodes = (anime) =>
  anime
    .flatMap((a) => a.episodes.map((ep) => ({ a, ep })))
    .sort((x, y) => y.ep.created - x.ep.created || y.ep.id - x.ep.id);
export function Home() {
  const { anime, continuing } = useLibrary(),
    featured = anime
      .filter((a) => a.featured)
      .sort((a, b) => a.featured - b.featured);
  if (!anime.length)
    return (
      <main className="frame subpage">
        <Empty title="Tu catálogo está listo para empezar">
          <Link className="btn primary" to="/admin">
            Crear el primer anime
          </Link>
        </Empty>
      </main>
    );
  return (
    <main>
      <Hero items={featured.length ? featured : anime.slice(0, 4)} />
      <div className="frame home-library">
        {continuing.length > 0 && (
          <Shelf
            title="Continuar viendo"
            icon={History}
            link="/continuar"
            kind="resume-shelf"
          >
            {continuing.map((item) => (
              <ResumeCard key={item.a.id} item={item} />
            ))}
          </Shelf>
        )}
        <Shelf
          title="Recién subidos"
          icon={Flame}
          link="/recientes"
          kind="recent-shelf"
        >
          {recentEpisodes(anime)
            .slice(0, 12)
            .map(({ a, ep }) => (
              <AnimeCard key={ep.id} a={a} ep={ep} group="new" />
            ))}
        </Shelf>
        <Shelf
          title="Catálogo completo"
          icon={Layers3}
          link="/catalogo"
          kind="catalog-shelf"
        >
          {anime.map((a) => (
            <AnimeCard key={a.id} a={a} group="home" />
          ))}
        </Shelf>
      </div>
    </main>
  );
}
export function Browse({ mode = "catalogo" }) {
  const { anime, saved, continuing } = useLibrary(),
    [params, setParams] = useSearchParams();
  const q = params.get("q") || "",
    genre = params.get("genero") || "",
    status = params.get("estado") || "";
  const set = (key, val) => {
    const next = new URLSearchParams(window.location.search);
    if (val) next.set(key, val);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const genres = [...new Set(anime.flatMap((a) => a.genres))].sort();
  const list = anime.filter(
    (a) =>
      (mode !== "lista" || saved.includes(a.id)) &&
      (!genre || a.genres.includes(genre)) &&
      (!status || a.status === status) &&
      fold(a.title + " " + a.genres.join(" ")).includes(fold(q)),
  );
  const heading = {
    catalogo: "Catálogo completo",
    lista: "Mi lista",
    recientes: "Recién subidos",
    continuar: "Continuar viendo",
  }[mode];
  const Icon = {
    catalogo: Compass,
    lista: Bookmark,
    recientes: Flame,
    continuar: History,
  }[mode];
  return (
    <main className="frame subpage">
      <div className="page-kicker">
        <Icon size={16} />
        BIBLIOTECA
      </div>
      <h1 className="page-title">{heading}</h1>
      {mode === "continuar" ? (
        continuing.length ? (
          <div className="resume-grid">
            {continuing.map((item) => (
              <ResumeCard key={item.a.id} item={item} group="continue" />
            ))}
          </div>
        ) : (
          <Empty title="Aún no tienes episodios en curso">
            <Link to="/catalogo" className="btn secondary">
              Explorar catálogo
            </Link>
          </Empty>
        )
      ) : mode === "recientes" ? (
        <div className="catalog-grid">
          {recentEpisodes(anime).map(({ a, ep }) => (
            <AnimeCard key={ep.id} a={a} ep={ep} group="latest" />
          ))}
        </div>
      ) : (
        <>
          <div className="filter-bar">
            <label className="input-icon">
              <Search size={18} />
              <input
                aria-label="Buscar en el catálogo"
                value={q}
                onChange={(e) => set("q", e.target.value)}
                placeholder="Buscar por título o género"
              />
              {q && (
                <button
                  aria-label="Limpiar búsqueda"
                  onClick={() => set("q", "")}
                >
                  <X size={16} />
                </button>
              )}
            </label>
            <label className="select-wrap">
              <SlidersHorizontal size={16} />
              <select
                aria-label="Filtrar por estado"
                value={status}
                onChange={(e) => set("estado", e.target.value)}
              >
                <option value="">Todos los estados</option>
                {["En emisión", "Finalizado", "Próximamente"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <ChevronDown size={15} />
            </label>
          </div>
          <div className="filters">
            {["", ...genres].map((g) => (
              <button
                key={g}
                className={genre === g ? "active" : ""}
                aria-pressed={genre === g}
                onClick={() => set("genero", g)}
              >
                {genre === g && <motion.span layoutId="genre-active" />}
                <span>{g || "Todos"}</span>
              </button>
            ))}
          </div>
          <div className="result-count">
            {list.length} {list.length === 1 ? "serie" : "series"}
          </div>
          {list.length ? (
            <motion.div layout className="catalog-grid">
              <AnimatePresence>
                {list.map((a) => (
                  <motion.div
                    layout
                    key={a.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                  >
                    <AnimeCard a={a} group={mode} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </motion.div>
          ) : (
            <Empty
              title={
                mode === "lista" && !saved.length
                  ? "Guarda aquí tus series favoritas"
                  : "Ninguna serie coincide"
              }
            >
              {mode === "lista" && !saved.length ? (
                <Link to="/catalogo" className="btn secondary">
                  Explorar catálogo
                </Link>
              ) : (
                <button className="btn secondary" onClick={() => setParams({})}>
                  Limpiar filtros
                </button>
              )}
            </Empty>
          )}
        </>
      )}
    </main>
  );
}
