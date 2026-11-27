import React, { useEffect, useRef, useState } from "react";
import { UploadCloud, ImagePlus, FileVideo, Save } from "lucide-react";
import { api, useLibrary } from "../library";
import Dialog from "./Dialog";
function DropFile({ label, type, file, onFile, existing, required }) {
  const ref = useRef(null),
    [over, setOver] = useState(false),
    [preview, setPreview] = useState("");
  const image = type === "image",
    Icon = image ? ImagePlus : FileVideo;
  useEffect(() => {
    if (!file || !image) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file, image]);
  return (
    <div className="field">
      <span>
        {label}
        {required ? " *" : ""}
      </span>
      <label
        className={"drop " + (over ? "over" : "")}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const item = e.dataTransfer.files[0];
          if (item) onFile(item);
        }}
      >
        {image && (preview || existing) ? (
          <img src={preview || existing} alt="Previsualización" />
        ) : (
          <Icon size={23} />
        )}
        <strong>
          {file
            ? file.name
            : existing
              ? "Cambiar archivo"
              : "Arrastra o selecciona"}
        </strong>
        <small>
          {image
            ? "JPG, PNG o WebP · máx. 12 MB"
            : "MP4, WebM o MKV · máx. 8 GB"}
        </small>
        <input
          ref={ref}
          aria-label={label}
          type="file"
          accept={image ? ".jpg,.jpeg,.png,.webp" : ".mp4,.webm,.mkv"}
          onChange={(e) => onFile(e.target.files[0] || null)}
        />
      </label>
    </div>
  );
}
export default function StudioForm({ mode, a, ep, onClose, onSuccess, onAuthExpired }) {
  const { anime, reload } = useLibrary(),
    isSeries = mode === "anime",
    existing = isSeries ? a : ep;
  const [series, setSeries] = useState(a?.id || anime[0]?.id || ""),
    [cover, setCover] = useState(null),
    [banner, setBanner] = useState(null),
    [video, setVideo] = useState(null);
  const [busy, setBusy] = useState(false),
    [pct, setPct] = useState(0),
    [error, setError] = useState("");
  const selected = anime.find((x) => x.id === Number(series)),
    nextNum =
      Math.max(0, ...(selected?.episodes || []).map((e) => e.number)) + 1;
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setError("");
    if (isSeries && !a && (!cover || !banner)) {
      setError("Selecciona una portada y un banner.");
      return;
    }
    if (!isSeries && !ep && !video) {
      setError("Selecciona el video del episodio.");
      return;
    }
    if (
      cover?.size > 12 * 1024 ** 2 ||
      banner?.size > 12 * 1024 ** 2 ||
      video?.size > 8 * 1024 ** 3
    ) {
      setError("El archivo supera el tamaño permitido.");
      return;
    }
    const form = new FormData(e.currentTarget);
    if (isSeries) form.set("featured", form.has("featured") ? "1" : "0");
    if (cover) form.set("cover", cover);
    if (banner) form.set("banner", banner);
    if (video) form.set("video", video);
    setBusy(true);
    setPct(0);
    const url = isSeries
      ? "/anime" + (a ? "/" + a.id : "")
      : ep
        ? "/episodes/" + ep.id
        : "/anime/" + series + "/episodes";
    try {
      const { data } = await api.request({
        method: existing ? "put" : "post",
        url,
        data: form,
        onUploadProgress: (event) => {
          if (event.total)
            setPct(Math.round((event.loaded / event.total) * 100));
        },
      });
      await reload();
      onSuccess(isSeries ? data.id : Number(series));
    } catch (err) {
      if (err.response?.status === 401 && onAuthExpired) {
        onAuthExpired(err.response?.data?.error);
        return;
      }
      setError(
        err.response?.data?.error ||
          "No se pudo guardar. Comprueba la conexión y vuelve a intentarlo.",
      );
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={
        isSeries
          ? a
            ? "Editar anime"
            : "Crear anime"
          : ep
            ? "Editar episodio"
            : "Subir episodio"
      }
      busy={busy}
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="studio-form">
          {!isSeries && (
            <label className="field">
              <span>Serie</span>
              <select
                value={series}
                disabled={Boolean(ep)}
                onChange={(e) => setSeries(Number(e.target.value))}
              >
                {anime.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="field">
            <span>
              {isSeries ? "Título del anime" : "Título del episodio"} *
            </span>
            <input
              autoFocus
              required
              maxLength={isSeries ? 140 : 180}
              name="title"
              defaultValue={existing?.title || ""}
            />
          </label>
          {isSeries ? (
            <>
              <label className="field">
                <span>Sinopsis *</span>
                <textarea
                  rows="3"
                  required
                  name="synopsis"
                  maxLength="4000"
                  defaultValue={a?.synopsis}
                />
              </label>
              <div className="form-grid">
                <label className="field">
                  <span>Año *</span>
                  <input
                    type="number"
                    min="1900"
                    max="2200"
                    required
                    name="year"
                    defaultValue={a?.year || new Date().getFullYear()}
                  />
                </label>
                <label className="field">
                  <span>Estado</span>
                  <select
                    name="status"
                    defaultValue={a?.status || "En emisión"}
                  >
                    {["En emisión", "Finalizado", "Próximamente"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="field">
                <span>Géneros, separados por comas *</span>
                <input
                  required
                  name="genres"
                  maxLength="300"
                  placeholder="Fantasía, Aventura"
                  defaultValue={a?.genres.join(", ")}
                />
              </label>
              <div className="form-grid">
                <DropFile
                  label="Portada"
                  type="image"
                  file={cover}
                  onFile={setCover}
                  existing={a?.cover}
                  required={!a}
                />
                <DropFile
                  label="Banner"
                  type="image"
                  file={banner}
                  onFile={setBanner}
                  existing={a?.banner}
                  required={!a}
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-violet-200">
                <input
                  type="checkbox"
                  name="featured"
                  className="accent-indigo-500"
                  defaultChecked={Boolean(a?.featured)}
                />
                Destacar en el carrusel de inicio
              </label>
            </>
          ) : (
            <>
              <label className="field">
                <span>Número de episodio *</span>
                <input
                  key={series}
                  type="number"
                  name="number"
                  min="1"
                  max="99999"
                  required
                  defaultValue={ep?.number || nextNum}
                />
              </label>
              <DropFile
                label={ep ? "Reemplazar video (opcional)" : "Archivo de video"}
                type="video"
                file={video}
                onFile={setVideo}
                required={!ep}
              />
            </>
          )}
        </fieldset>
        {error && (
          <p role="alert" className="error-note">
            {error}
          </p>
        )}
        {busy && (
          <div className="upload-meter" aria-live="polite">
            <span>
              {pct === 100 && video
                ? "Procesando el video y su audio. Esto puede tardar unos minutos…"
                : pct === 100 ? "Guardando…" : `Subiendo… ${pct}%`}
            </span>
            <progress max="100" value={pct} />
          </div>
        )}
        <div className="form-actions">
          <button
            className="btn secondary"
            type="button"
            disabled={busy}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button disabled={busy} className="btn primary">
            {isSeries || ep ? <Save size={16} /> : <UploadCloud size={17} />}{" "}
            {busy
              ? "Guardando…"
              : isSeries || ep
                ? "Guardar"
                : "Subir episodio"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
