import React, { useEffect, useState } from "react";
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Play,
  Check,
  Plus,
  Layers3,
  MonitorPlay,
  CheckCircle2,
} from "lucide-react";
import { useLibrary, nextPlayable, clock } from "../library";
import Player from "../components/Player";
import { Empty } from "./Browse";
export default function Detail() {
  const { id } = useParams(),
    [params, setParams] = useSearchParams(),
    loc = useLocation();
  const { anime, progress, saved, toggle } = useLibrary(),
    [cinema, setCinema] = useState(false);
  const a = anime.find((x) => x.id === Number(id)),
    ep =
      a?.episodes.find((x) => x.id === Number(params.get("ep"))) ||
      (a && nextPlayable(a, progress));
  const playing = Boolean(ep && params.get("play") === "1");
  const choose = (e) => {
    setParams({ ep: String(e.id), play: "1" });
  };
  useEffect(() => {
    document.body.classList.toggle("cinema", cinema);
    const key = (e) => {
      if (e.key === "Escape") setCinema(false);
    };
    window.addEventListener("keydown", key);
    return () => {
      document.body.classList.remove("cinema");
      window.removeEventListener("keydown", key);
    };
  }, [cinema]);
  useEffect(() => {
    if (a) document.title = a.title + " · ZenAnime";
  }, [a]);
  if (!a)
    return (
      <main className="frame subpage">
        <Empty title="Serie no encontrada">
          <Link className="btn secondary" to="/catalogo">
            Volver al catálogo
          </Link>
        </Empty>
      </main>
    );
  const next = a.episodes[a.episodes.findIndex((e) => e.id === ep?.id) + 1];
  return (
    <main className="frame detail subpage">
      <Link to="/catalogo" className="back">
        <ArrowLeft size={16} />
        Catálogo
      </Link>
      {playing ? (
        <>
          <div className="page-kicker">
            <MonitorPlay size={16} />
            ZENPLAYER
          </div>
          <h1 className="detail-name">{a.title}</h1>
          <div className="watch-grid">
            <div className="watch-area">
              <Player
                key={ep.id}
                a={a}
                ep={ep}
                autoPlay
                next={next}
                onNext={() => next && choose(next)}
                cinema={cinema}
                setCinema={setCinema}
              />
              <div className="watch-caption">
                <div>
                  <div className="page-kicker">
                    EPISODIO {String(ep.number).padStart(2, "0")}
                  </div>
                  <h2>{ep.title}</h2>
                </div>
                <button
                  className="btn secondary"
                  aria-pressed={saved.includes(a.id)}
                  onClick={() => toggle(a.id)}
                >
                  {saved.includes(a.id) ? <Check /> : <Plus />}Mi lista
                </button>
              </div>
            </div>
            <EpisodeList {...{ a, ep, playing, choose, progress }} />
          </div>
          <div className="synopsis">
            <h2>Sinopsis</h2>
            <p>{a.synopsis}</p>
          </div>
        </>
      ) : (
        <>
          <motion.div
            className="detail-banner"
            layoutId={loc.state?.shared}
            style={{ backgroundImage: 'url("' + a.banner + '")' }}
          >
            <div className="detail-overlay" />
            <div className="detail-copy">
              <div className="page-kicker">{a.genres.join(" · ")}</div>
              <h1>{a.title}</h1>
              {a.original && (
                <div className="original-title" lang="ja">
                  {a.original}
                </div>
              )}
              <div className="hero-meta">
                <span>{a.year}</span>
                <i />
                {a.status}
                <i />
                {a.episodes.length}{" "}
                {a.episodes.length === 1 ? "episodio" : "episodios"}
              </div>
              <p>{a.synopsis}</p>
              <div className="hero-actions">
                {ep && (
                  <button className="btn primary" onClick={() => choose(ep)}>
                    <Play size={18} fill="currentColor" />
                    {progress[ep.id]?.time && !progress[ep.id]?.done
                      ? "Continuar viendo"
                      : "Reproducir"}
                  </button>
                )}
                <button
                  className="btn secondary"
                  aria-pressed={saved.includes(a.id)}
                  onClick={() => toggle(a.id)}
                >
                  {saved.includes(a.id) ? (
                    <Check size={17} />
                  ) : (
                    <Plus size={17} />
                  )}
                  Mi lista
                </button>
              </div>
            </div>
          </motion.div>
          <EpisodeList {...{ a, ep, playing, choose, progress }} />
        </>
      )}
    </main>
  );
}
function EpisodeList({ a, ep, playing, choose, progress }) {
  return (
    <aside className="episode-list">
      <h2>
        <Layers3 size={19} />
        Episodios <span>{a.episodes.length}</span>
      </h2>
      {a.episodes.length ? (
        a.episodes.map((e) => {
          const p = progress[e.id],
            current = playing && ep.id === e.id;
          return (
            <button
              className={current ? "current" : ""}
              onClick={() => choose(e)}
              key={e.id}
              aria-current={current ? "true" : undefined}
            >
              <div className="ep-thumb">
                <img src={a.cover} alt="" />
                <Play size={14} fill="currentColor" />
              </div>
              <span>
                <small>Episodio {e.number}</small>
                <strong>{e.title}</strong>
                {p && (
                  <small className="progress-text">
                    {p.done ? "Visto" : "Guardado en " + clock(p.time)}
                  </small>
                )}
              </span>
              {p?.done && <CheckCircle2 size={16} />}
            </button>
          );
        })
      ) : (
        <p>
          Esta serie aún no tiene episodios. Puedes subir el primero en{" "}
          <Link to="/admin">ZenStudio</Link>.
        </p>
      )}
    </aside>
  );
}
