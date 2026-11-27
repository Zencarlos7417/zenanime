# Desplegar ZenAnime gratis sin tarjeta (Hugging Face Spaces + Turso)

Con esta configuración:
- **Hugging Face Spaces (Docker)** ejecuta la web y el servidor gratis (sin tarjeta).
- **Turso** guarda el catálogo (series, sinopsis y episodios) gratis (5 GB, sin tarjeta).
- **Un Dataset privado de Hugging Face** guarda tus portadas, banners y videos sin borrarse cuando el Space se reinicie o duerma (sin tarjeta).

> Nota: cuando el Space no recibe visitas durante ~48 h se duerme y al entrar de nuevo tarda ~30–60 s en despertar, pero tus datos y videos siguen intactos en Turso y en el Dataset privado.

---

## 1. Crear la base de datos en Turso (sin tarjeta)

1. Crea una cuenta gratuita en [turso.tech](https://turso.tech/) (con GitHub, sin tarjeta).
2. Crea una base de datos (por ejemplo `zenanime`).
3. Copia dos valores desde el panel de tu base de datos (**Connect / Create Token**):
   - **`TURSO_DATABASE_URL`** (empieza por `libsql://...`)
   - **`TURSO_AUTH_TOKEN`**

---

## 2. Crear el Dataset privado y token en Hugging Face (sin tarjeta)

1. Crea una cuenta gratuita en [huggingface.co](https://huggingface.co/).
2. Ve a **New → Dataset**:
   - Nombre: por ejemplo `zenanime-media`
   - Visibilidad: **Private** (importante, así nadie ve los archivos crudos por fuera de tu web).
   - Copia el nombre completo `tu-usuario/zenanime-media` (ese será `HF_DATASET_REPO`).
3. Ve a **Settings → Access Tokens → Create new token**:
   - Tipo: **Write** (para que ZenStudio pueda subir y borrar videos/portadas en ese dataset).
   - Copia el token `hf_...` (ese será `HF_TOKEN`).

---

## 3. Crear el Space en Hugging Face

1. Ve a **New → Space**:
   - Nombre: por ejemplo `zenanime`
   - License: cualquiera (ej. `mit`)
   - **Select the Space SDK:** **Docker** → plantilla **Blank**
   - Hardware: **CPU basic (Free)**
   - Visibilidad: **Public** (si quieres que tus amigos entren directo al enlace sin tener cuenta en Hugging Face; **ZenStudio `/admin` seguirá protegido con tu contraseña**).
2. En el Space ve a **Settings → Variables and secrets → New secret** y agrega estos **6 secrets**:
   - `ZEN_ADMIN_PASSWORD`: tu contraseña para entrar a `/admin`
   - `ZEN_SESSION_SECRET`: una frase/cadena larga aleatoria (para mantener tu sesión tras reinicios)
   - `TURSO_DATABASE_URL`: tu URL `libsql://...` de Turso
   - `TURSO_AUTH_TOKEN`: tu token de Turso
   - `HF_DATASET_REPO`: `tu-usuario/zenanime-media`
   - `HF_TOKEN`: tu token `hf_...` con permiso Write

---

## 4. Subir el código al Space

Clona el repositorio vacío de tu Space (o sube los archivos por Git) asegurándote de:
1. **No subir** `node_modules/`, `.env`, `server/data/` ni `server/uploads/` (ya están en `.gitignore`).
2. Dejar en el `README.md` del Space el encabezado YAML de Hugging Face arriba del todo:

```yaml
---
title: ZenAnime
emoji: 🎬
colorFrom: indigo
colorTo: purple
sdk: docker
app_port: 7860
---
```

3. Haz `git push` al Space. Hugging Face construirá el `Dockerfile` automáticamente y en unos minutos te dará tu enlace `https://tu-usuario-zenanime.hf.space`.

- **Tus amigos** entran al enlace principal y ven el catálogo y los videos sin contraseña.
- **Tú** entras a `/admin` con `ZEN_ADMIN_PASSWORD` para crear series y subir capítulos directo a tu Dataset privado.
