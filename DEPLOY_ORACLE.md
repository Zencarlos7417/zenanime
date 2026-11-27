# Desplegar ZenAnime en Oracle Cloud (Always Free)

Esta guía deja ZenAnime corriendo 24/7 en una VM Ubuntu de Oracle Cloud Infrastructure (OCI), usando el disco del servidor en la nube (hasta 200 GB gratis en *Always Free*) y con **ZenStudio (`/admin`) protegido por contraseña**.

## 1. Crear la VM en Oracle Cloud

1. En la consola de OCI ve a **Compute → Instances → Create Instance**.
2. Imagen: **Ubuntu 24.04** (o 22.04).
3. Shape (*Always Free*): **VM.Standard.A1.Flex** (ARM Ampere, ej. 2–4 OCPUs y 12–24 GB RAM; si no hay capacidad en tu región, prueba **VM.Standard.E2.1.Micro**).
4. **Boot Volume**: en la configuración de almacenamiento puedes asignar hasta **200 GB** (dentro del límite gratuito total de tu cuenta *Always Free*).
5. Descarga tu clave SSH privada (`.key`) para conectarte.

## 2. Abrir puertos en Oracle Cloud y Ubuntu

En OCI ve a tu **VCN → Subnet → Security List → Add Ingress Rules** y abre TCP para:
- **Puerto `80`** y **`443`** (si usarás dominio + HTTPS con Caddy — recomendado), o **`4317`** (si entrarás directo por IP sin HTTPS).

Dentro de la VM por SSH (`ssh -i tu-clave.key ubuntu@TU_IP_PUBLICA`), abre también el firewall de Ubuntu (`iptables`):

```bash
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save
```

*(Si no instalas Caddy y vas directo por el puerto 4317, abre el `4317` en lugar de 80/443, aunque para proteger la contraseña de ZenStudio al viajar por internet es muy recomendable usar HTTPS con Caddy).*

## 3. Instalar Node.js 22 y ffmpeg en la VM

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get update && sudo apt-get install -y nodejs ffmpeg build-essential
```

## 4. Subir el proyecto y compilarlo

Copia la carpeta `ZenAnime` a `/opt/zenanime` (sin `node_modules`, `server/data` ni `server/uploads`, o copiando también `server/data` y `server/uploads` si quieres conservar los animes que ya subiste en tu PC):

```bash
cd /opt/zenanime
npm ci
npm run build
```

Crea el archivo de entorno `/opt/zenanime/.env` (ver `.env.example`):

```ini
HOST=127.0.0.1
PORT=4317
ZEN_ADMIN_PASSWORD=pon-aqui-una-contrasena-fuerte
FFMPEG_PATH=/usr/bin/ffmpeg
FFPROBE_PATH=/usr/bin/ffprobe
```

*(Si NO usas Caddy/Nginx delante y tus amigos entran directo a `http://TU_IP:4317`, cambia `HOST=0.0.0.0`.)*

## 5. Mantenerlo encendido 24/7 con `systemd`

Crea `/etc/systemd/system/zenanime.service`:

```ini
[Unit]
Description=ZenAnime Server
After=network.target

[Service]
Type=simple
User=ubuntu
WorkingDirectory=/opt/zenanime
EnvironmentFile=/opt/zenanime/.env
ExecStart=/usr/bin/node server/src/index.js
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

Actívalo e inícialo:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now zenanime
sudo systemctl status zenanime
```

## 6. HTTPS automático con Caddy (recomendado si tienes dominio)

Si tienes un dominio (o subdominio gratuito tipo DuckDNS apuntando a `TU_IP_PUBLICA`):

```bash
sudo apt-get install -y caddy
```

Edita `/etc/caddy/Caddyfile`:

```caddyfile
tu-subdominio.duckdns.org {
    reverse_proxy 127.0.0.1:4317 {
        flush_interval -1
    }
}
```

Recarga Caddy:

```bash
sudo systemctl reload caddy
```

Listo:
- Tus amigos entran a `https://tu-subdominio.duckdns.org/` y ven todo el catálogo sin contraseña.
- Tú entras a `https://tu-subdominio.duckdns.org/admin`, inicias sesión con tu `ZEN_ADMIN_PASSWORD` y subes series y episodios directo al disco de Oracle Cloud.
