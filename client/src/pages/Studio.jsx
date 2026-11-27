import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Clapperboard,
  Plus,
  UploadCloud,
  Pencil,
  Trash2,
  Film,
  ChevronDown,
  Play,
  Search,
  Lock,
  LogOut,
} from "lucide-react";
import { useLibrary, api, fold, playLink } from "../library";
import StudioForm from "../components/StudioForm";
import Dialog from "../components/Dialog";
import { Empty } from "./Browse";
export default function Studio() {
  const { anime, reload } = useLibrary(),
    [auth, setAuth] = useState(null),
    [password, setPassword] = useState(""),
    [authBusy, setAuthBusy] = useState(false),
    [authError, setAuthError] = useState(""),
    [form, setForm] = useState(null),
    [removing, setRemoving] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [open, setOpen] = useState(null),
    [q, setQ] = useState(""),
    [notice, setNotice] = useState("");
  const checkAuth = useCallback(async () => {
    try {
      const { data } = await api.get("/auth/session");
      setAuth(data);
      setAuthError("");
    } catch {
      setAuthError("No se pudo comprobar la sesión de ZenStudio.");
      setAuth({ required: true, configured: true, authenticated: false });
    }
  }, []);
  useEffect(() => {
    checkAuth();
  }, [checkAuth]);
  async function login(e) {
    e.preventDefault();
    if (authBusy || !password) return;
    setAuthBusy(true);
    setAuthError("");
    try {
      await api.post("/auth/login", { password });
      setPassword("");
      setNotice("");
      await checkAuth();
    } catch (err) {
      setAuthError(
        err.response?.data?.error || "No se pudo iniciar sesión.",
      );
    } finally {
      setAuthBusy(false);
    }
  }
  async function logout() {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      await api.post("/auth/logout");
      setForm(null);
      setRemoving(null);
      setNotice("");
      await checkAuth();
    } finally {
      setAuthBusy(false);
    }
  }
  async function remove() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api.delete(removing.url);
      await reload();
      setRemoving(null);
      setNotice("Se eliminó «" + removing.name + "».");
    } catch (err) {
      if (err.response?.status === 401) {
        setRemoving(null);
        setAuthError(
          err.response?.data?.error ||
            "Inicia sesión en ZenStudio para continuar.",
        );
        await checkAuth();
      } else {
        setError(
          err.response?.data?.error ||
            "No se pudo eliminar. Inténtalo de nuevo.",
        );
      }
    } finally {
      setBusy(false);
    }
  }
  const ask = (url, name, series = false) => {
    setError("");
    setRemoving({ url, name, series });
  };
  if (!auth) {
    return (
      <main className="frame subpage studio">
        <div className="page-kicker">
          <Clapperboard size={16} />
          GESTIÓN DE VIDEOTECA
        </div>
        <div className="skeleton" />
      </main>
    );
  }
  if (auth.required && !auth.configured) {
    return (
      <main className="frame subpage studio">
        <div className="page-kicker">
          <Clapperboard size={16} />
          GESTIÓN DE VIDEOTECA
        </div>
        <section className="auth-card">
          <h1 className="page-title">ZenStudio bloqueado</h1>
          <p className="dialog-message">
            El servidor está expuesto en red sin contraseña configurada. Define la
            variable de entorno <code>ZEN_ADMIN_PASSWORD</code> y reinicia el
            servidor para habilitar ZenStudio.
          </p>
        </section>
      </main>
    );
  }
  if (auth.required && !auth.authenticated) {
    return (
      <main className="frame subpage studio">
        <div className="page-kicker">
          <Lock size={16} />
          ACCESO PROTEGIDO
        </div>
        <section className="auth-card">
          <h1 className="page-title">ZenStudio</h1>
          <p className="dialog-message">
            Introduce la contraseña de administrador para subir, editar o eliminar
            series y episodios.
          </p>
          <form onSubmit={login} className="studio-form">
            <label className="field">
              <span>Contraseña</span>
              <input
                autoFocus
                required
                type="password"
                autoComplete="current-password"
                value={password}
                disabled={authBusy}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Contraseña de ZenStudio"
              />
            </label>
            {authError && (
              <p role="alert" className="error-note">
                {authError}
              </p>
            )}
            <div className="form-actions">
              <button
                className="btn primary"
                disabled={authBusy || !password}
              >
                <Lock size={16} />
                {authBusy ? "Verificando…" : "Entrar"}
              </button>
            </div>
          </form>
        </section>
      </main>
    );
  }
  const shown = anime.filter((a) => fold(a.title).includes(fold(q)));
  return (
    <main className="frame subpage studio">
      <div className="page-kicker">
        <Clapperboard size={16} />
        GESTIÓN DE VIDEOTECA
      </div>
      <div className="studio-heading">
        <div>
          <h1 className="page-title">ZenStudio</h1>
          <p>
            {anime.length} series <span>·</span>{" "}
            {anime.reduce((sum, a) => sum + a.episodes.length, 0)} episodios
          </p>
        </div>
        <div className="hero-actions">
          {auth.required && (
            <button
              className="btn secondary"
              disabled={authBusy}
              onClick={logout}
            >
              <LogOut size={16} />
              Cerrar sesión
            </button>
          )}
          <button
            className="btn secondary"
            disabled={!anime.length}
            onClick={() => setForm({ mode: "episode" })}
          >
            <UploadCloud size={17} />
            Subir episodio
          </button>
          <button
            className="btn primary"
            onClick={() => setForm({ mode: "anime" })}
          >
            <Plus size={18} />
            Crear anime
          </button>
        </div>
      </div>
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      <div className="studio-section-head">
        <h2>Tus series</h2>
        <label className="input-icon">
          <Search size={17} />
          <input
            value={q}
            aria-label="Buscar en ZenStudio"
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar serie…"
          />
        </label>
      </div>
      {!shown.length && (
        <Empty title={q ? "No hay coincidencias" : "Tu videoteca está vacía"} />
      )}
      <div className="management-list">
        {shown.map((a) => (
          <article key={a.id}>
            <div className="manage-row">
              <button
                className="manage-summary"
                aria-expanded={open === a.id}
                onClick={() => setOpen(open === a.id ? null : a.id)}
              >
                <img src={a.cover} alt="" />
                <span>
                  <strong>{a.title}</strong>
                  <small>
                    {a.year} · {a.episodes.length}{" "}
                    {a.episodes.length === 1 ? "episodio" : "episodios"}
                  </small>
                </span>
              </button>
              <div className="row-actions">
                <button
                  className="icon-btn"
                  aria-label={"Editar " + a.title}
                  title="Editar anime"
                  onClick={() => setForm({ mode: "anime", a })}
                >
                  <Pencil size={16} />
                </button>
                <button
                  className="icon-btn danger"
                  aria-label={"Eliminar " + a.title}
                  title="Eliminar anime"
                  onClick={() => ask("/anime/" + a.id, a.title, true)}
                >
                  <Trash2 size={16} />
                </button>
                <button
                  className={"icon-btn " + (open === a.id ? "flipped" : "")}
                  aria-label={"Ver episodios de " + a.title}
                  onClick={() => setOpen(open === a.id ? null : a.id)}
                >
                  <ChevronDown size={17} />
                </button>
              </div>
            </div>
            {open === a.id && (
              <div className="manage-episodes">
                {a.episodes.map((ep) => (
                  <div className="managed-ep" key={ep.id}>
                    <Film size={16} />
                    <span>
                      <small>EP. {ep.number}</small> {ep.title}
                    </span>
                    <div className="row-actions">
                      <Link
                        className="icon-btn"
                        aria-label={"Reproducir " + ep.title}
                        to={playLink(a, ep)}
                      >
                        <Play size={15} />
                      </Link>
                      <button
                        className="icon-btn"
                        aria-label={"Editar " + ep.title}
                        onClick={() => setForm({ mode: "episode", a, ep })}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        className="icon-btn danger"
                        aria-label={"Eliminar " + ep.title}
                        onClick={() => ask("/episodes/" + ep.id, ep.title)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
                <button
                  className="text-btn"
                  onClick={() => setForm({ mode: "episode", a })}
                >
                  <Plus size={16} />
                  Añadir episodio
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
      {form && (
        <StudioForm
          {...form}
          onClose={() => setForm(null)}
          onAuthExpired={(msg) => {
            setForm(null);
            setAuthError(msg || "Inicia sesión en ZenStudio para continuar.");
            checkAuth();
          }}
          onSuccess={(id) => {
            setOpen(id);
            setNotice("Cambios guardados en la videoteca.");
            setForm(null);
          }}
        />
      )}
      {removing && (
        <Dialog
          title={removing.series ? "Eliminar anime" : "Eliminar episodio"}
          busy={busy}
          onClose={() => setRemoving(null)}
        >
          <p className="dialog-message">
            Se eliminará «{removing.name}»
            {removing.series ? " junto con sus episodios" : ""} de tu videoteca.
            Esta acción es permanente.
          </p>
          {error && <p className="error-note">{error}</p>}
          <div className="form-actions">
            <button
              disabled={busy}
              className="btn secondary"
              onClick={() => setRemoving(null)}
            >
              Cancelar
            </button>
            <button
              disabled={busy}
              className="btn destructive"
              onClick={remove}
            >
              {busy ? "Eliminando…" : "Eliminar"}
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
