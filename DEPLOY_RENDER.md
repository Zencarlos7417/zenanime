# Desplegar ZenAnime gratis sin tarjeta (Render Free + Turso + Hugging Face Dataset)

Con esta arquitectura:
- **Render Free** sirve la página web y la API (sin tarjeta).
- **Turso** guarda el catálogo (series, sinopsis y episodios) en texto (5 GB gratis, sin tarjeta).
- **Tu Dataset privado de Hugging Face** guarda portadas, banners y videos. Al reproducir un episodio, Render redirige (`302`) directo al CDN de Hugging Face, así que **el video no pasa por Render** ni consume su límite mensual de 5 GB.

---

## 1. Subir el proyecto a GitHub

1. Crea un repositorio nuevo en [github.com/new](https://github.com/new) (puede ser **Private** o **Public**).
2. En la carpeta `ZenAnime`, inicializa Git y súbelo (el `.gitignore` ya excluye `node_modules`, `.env`, `server/data` y `server/uploads`):

```sh
git init -b main
git add .
git commit -m "ZenAnime listo para Render"
git remote add origin https://github.com/TU_USUARIO/zenanime.git
git push -u origin main
```

---

## 2. Crear el servicio en Render (sin tarjeta)

1. Entra en [dashboard.render.com](https://dashboard.render.com/) (inicia sesión con tu cuenta de GitHub).
2. Puedes hacerlo de dos formas:
   - **Con Blueprint (automático con `render.yaml`):** **New + → Blueprint** → selecciona tu repositorio `zenanime`.
   - **Manual:** **New + → Web Service** → selecciona tu repositorio `zenanime`, plan **Free**, Build Command `npm ci --include=dev && npm run build`, Start Command `npm start`.
3. En **Environment Variables** configura estas variables:
   - `NODE_ENV` = `production`
   - `HOST` = `0.0.0.0`
   - `ZEN_DATA_DIR` = `/tmp/zenanime/data`
   - `ZEN_UPLOAD_DIR` = `/tmp/zenanime/uploads`
   - `ZEN_ADMIN_PASSWORD` = tu contraseña para entrar a `/admin`
   - `ZEN_SESSION_SECRET` = cualquier texto largo aleatorio
   - `TURSO_DATABASE_URL` = tu URL `libsql://...` de Turso
   - `TURSO_AUTH_TOKEN` = tu token de Turso
   - `HF_DATASET_REPO` = `tu-usuario/zenanime-media`
   - `HF_TOKEN` = tu token `hf_...` con permiso **Write**
4. Pulsa **Deploy**. En unos minutos tendrás tu URL `https://zenanime-xxxx.onrender.com` para compartir con tus amigos.

> Nota: en el plan Free de Render, el servidor se duerme tras 15 minutos sin visitas; la siguiente persona que entre esperará ~30–60 segundos mientras despierta.

---

## 3. Cómo subir capítulos pesados (recomendado)

Como Render Free tiene 512 MB de RAM y 5 GB/mes de tráfico:
- Para **crear/editar series, portadas o episodios pequeños**, puedes usar `https://tu-app.onrender.com/admin` directamente.
- Para **subir episodios pesados (500 MB – varios GB)** sin gastar tráfico ni RAM de Render, arranca ZenAnime temporalmente en tu PC conectado a las **mismas** credenciales de Turso y Hugging Face (por ejemplo en PowerShell):

```powershell
$env:ZEN_ADMIN_PASSWORD="tu-contraseña"
$env:TURSO_DATABASE_URL="libsql://..."
$env:TURSO_AUTH_TOKEN="..."
$env:HF_DATASET_REPO="tu-usuario/zenanime-media"
$env:HF_TOKEN="hf_..."
npm start
```

Luego abre `http://127.0.0.1:4317/admin`, sube el episodio desde tu PC y al terminar cierra la terminal: el anime aparecerá automáticamente en tu web de Render.
