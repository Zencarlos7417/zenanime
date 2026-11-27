# ZenAnime

Videoteca de anime para uso local con catálogo, reproductor y estudio de gestión. Incluye siete series ficticias, ilustraciones originales y ocho clips de demostración de 24 segundos con música ambiental. Al abrirla por primera vez, tres clips tienen posiciones de ejemplo en «Continuar viendo».

## Ejecutar

Instala Node.js 22.13 o superior con npm. Desde la carpeta que contiene este README, ejecuta:

```sh
npm ci
npm run dev
```

Abre [ZenAnime](http://127.0.0.1:5173/) o [ZenStudio](http://127.0.0.1:5173/admin). El comando inicia Vite y Express. El proxy de Vite conserva el origen de las solicitudes. Puedes detener ambos procesos con Ctrl+C.

Para usar la versión compilada:

```sh
npm run build
npm start
```

Con la versión compilada, el inicio y ZenStudio están en [el servidor local](http://127.0.0.1:4317/). Finaliza primero el modo de desarrollo para liberar el puerto. Los recursos visuales, las fuentes y los clips están incluidos en el proyecto.

## Subir y organizar

1. En ZenStudio, selecciona **Crear anime**. Introduce los datos de la serie y arrastra una portada y un banner JPG, PNG o WebP de hasta 12 MiB cada uno. Puedes destacar la serie en el carrusel.
2. Selecciona **Subir episodio** y elige una serie, un número de episodio y un archivo MP4, WebM o MKV de hasta 8 GiB. La barra muestra los bytes enviados. Al guardar, el episodio aparece en «Recién subidos».
3. Despliega la serie para reproducir, editar, reemplazar o eliminar episodios. Eliminar una serie también elimina sus episodios y sus archivos subidos.

## ZenPlayer

| Control | Acción |
| --- | --- |
| Espacio | Reproducir o pausar con el reproductor enfocado |
| Flechas izquierda y derecha | Retroceder o avanzar diez segundos |
| F | Alternar pantalla completa |
| Modo Cine | Ampliar el reproductor y atenuar el resto de la interfaz |
| Escape | Salir de la vista inmersiva |
| Línea de tiempo | Ver una miniatura y saltar a ese momento |

El reproductor conserva la posición con precisión de subsegundo al pausar, buscar o salir. «Mi lista» y el historial se guardan en el navegador para el origen utilizado. El catálogo y los archivos pertenecen al servidor. La reproducción de un contenedor MKV depende de los códecs que admita el navegador. Los clips de demostración utilizan MP4 con H.264 y AAC.

Al subir un episodio con audio E-AC-3, ZenAnime prepara un MP4 con la pista de audio predeterminada convertida a AAC estéreo. Si el archivo tiene varias pistas, se utiliza la predeterminada o, si ninguna está marcada, la primera. La versión preparada contiene esa pista y no incorpora las demás pistas de audio ni los subtítulos del archivo original. El formulario permanece abierto mientras se procesa el video. Espera a que confirme que se guardó antes de borrar tu copia original.

## Estructura

- **client/** contiene React, Vite, Tailwind CSS, Framer Motion, Lucide y los recursos visuales.
- **server/src/** contiene Express, las operaciones de catálogo, Multer y el streaming.
- **server/seed/** contiene los datos y videos que inicializan la videoteca una única vez.
- **server/data/zenanime.sqlite** guarda la biblioteca mediante better-sqlite3.
- **server/uploads/videos/** y **server/uploads/images/** conservan los archivos propios.

El servidor escucha en la interfaz local 127.0.0.1. ZenStudio está disponible para quien tenga acceso local. Puedes cambiar el almacenamiento con las variables de entorno `ZEN_DATA_DIR` y `ZEN_UPLOAD_DIR`. Para hacer una copia completa, detén el servidor y copia los dos directorios.

## Streaming y comprobación

`GET /api/stream/:episodeId` sirve el archivo desde disco. Las peticiones con un rango válido reciben `206 Partial Content`, `Content-Range` y la longitud exacta. Se admiten rangos abiertos y sufijos. Los rangos imposibles reciben `416`. `HEAD` devuelve las cabeceras.

```sh
npm test
```

La prueba usa una base temporal independiente. Comprueba creación, edición, eliminación, persistencia tras reiniciar, limpieza de archivos y contenido exacto de los fragmentos.

## Arte de demostración

La portada de *Rōnin del Eclipse* muestra un rōnin a contraluz frente a un torii y un eclipse carmesí. Las seis ilustraciones restantes recorren una ciudad neón, un bosque espiritual, una órbita azul, una estación al atardecer, un mar de estrellas y una invocación dorada. Las imágenes originales de ImageGen están en `client/public/art/`. Los clips de `server/seed/media/` animan estas ilustraciones con movimientos de cámara y música sintetizada original.

