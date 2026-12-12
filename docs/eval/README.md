# Banco de pruebas de la Fase 21

Cómo correrlo (no agrega dependencias; usa `vite-node`, que viene con vitest):

```
npx vite-node --config vitest.config.ts scripts/eval/run.ts pdf
```

- `scripts/eval/lib.ts`: ejecuta cada caso, mide tiempo y pico de memoria (aprox.), valida la salida y escribe el JSON.
- `scripts/eval/fixtures.ts`: arma los archivos de prueba por familia: **común, grande, raro y roto**. Los chicos se reusan de `tests/fixtures/` o se guardan en `tests/fixtures/eval/` (solo los rotos); los grandes se generan en cada corrida y no se suben.
- `scripts/eval/families/<familia>.ts`: los casos (la misma función del motor que usa el sitio, sin interfaz).
- Resultados: `docs/eval/resultados/<familia>.json`. Cada fila trae herramienta, archivo, tamaño de entrada, `outcome` (`ok` o `error`), tiempo en ms, tamaño de salida, memoria extra, y `validation` (`valid` + detalle).

## Cómo leer los resultados
- El validador es **independiente del motor**: las salidas de PDF se abren con pdf.js (el motor usa pdf-lib) y se renderizan sus listas de operaciones; las imágenes de origen se decodifican con sharp.
- En los archivos rotos, `error` es lo esperado; lo que importa es **cómo** falla: `cleanError: true` es un `ConversionError` con mensaje para el usuario; `false` es una excepción cruda de la librería (el sitio la tiene que traducir en la capa del cliente).
- Los tiempos son de Node en un contenedor sin carga; sirven para comparar entre herramientas, no como medida absoluta del navegador del usuario. Las herramientas que solo existen en el navegador (WASM, Web Workers, canvas) van con Playwright (tarea 21.2c).

## Familias cubiertas
| Familia | Estado |
|---|---|
| `pdf` | 9 herramientas × 9 archivos + Imágenes a PDF × 3 imágenes (21.2a) |
| `datos` | formateadores JSON/XML/YAML, 8 conversiones de datos, Markdown ↔ HTML; 100.000 registros como archivo grande (21.2b) |
| `subtitulos` | convertir a SRT/VTT/ASS/SSA y sincronizar (desfase y fps) (21.2b) |
| `fuentes` | TTF/OTF/WOFF/WOFF2 → sfnt, WOFF y WOFF2 (21.2b) |
| `cad` | DXF → SVG y PDF (21.2b; DXF → PNG usa canvas: va en 21.2c) |
| `modelos3d` | 9 formatos de entrada → STL, OBJ, PLY y GLB, con ida y vuelta (21.2b) |
| `comprimidos` | extraer ZIP/TAR/TAR.GZ y crear ZIP/TAR/TAR.GZ (21.2b; 7z y RAR usan libarchive en WASM: van en 21.2c) |
| `imagenes` | solo lo que corre en Node: quitar metadatos, chequeo de imagen dañada, BMP y TIFF (21.2b). Convertir, comprimir, redimensionar y recortar usan códecs WASM (@jsquash) que no cargan en Node: van en 21.2c |
| `utilidades` | QR, comparar textos, contador de texto y claves (21.2b) |
| `imagenes-navegador` | Comprimir, redimensionar (400 px de ancho) y convertir a WEBP/PNG/JPG/AVIF desde la portada (códecs @jsquash y HEIC) con Chromium: JPG, PNG, WEBP, AVIF, HEIC, PNG con alfa, JPG de 12 MP y 5 archivos rotos (21.2c1) |
| `comprimidos-navegador` | Extraer 7z y RAR (libarchive WASM): 7z, RAR4, RAR5, RAR5 Unicode; cortados y con contraseña. Sin archivo grande: no hay `7z`/`rar` en el entorno para generarlo (21.2c1) |
| `cad-png` | DXF → PNG de 4.000 px (canvas): plano común, 20.000 líneas, capas ocultas, cortado, binario y no-DXF (21.2c1) |
| `oficina` | Word/Excel/PowerPoint/OpenDocument/RTF/CSV/TXT → PDF con **LibreOffice 24.2 local** (`soffice --headless`), 18 archivos: 12 comunes, 1 raro, 3 grandes generados (Word de 6.000 párrafos, Excel de 50.000 filas, CSV de 200.000 filas) y 3 rotos (21.2c2). **No mide Gotenberg**: ver abajo |
| `archivos-vacios` (script `scripts/eval/empty-files.ts`, 22.18) | un archivo de 0 bytes en Comprimir imagen, Redimensionar imagen, Crear EPUB e Imagen a texto: anota el aviso que muestra la página y guarda una captura en `capturas/vacio-*.png` |
| `libros` | EPUB → HTML y TXT (7 EPUB: común, EPUB 2, grande de 400 capítulos, DRM, cortado, sin container, entidades XML) y Crear EPUB (Markdown, HTML, TXT, Markdown de 400 capítulos, HTML con solo un script, vacío), en Chromium (21.2c2) |
| `ocr-escaneo` | Imagen a texto (9 archivos: PNG/TIFF/JPG de foto en es/en, chino, sin texto, página densa de 60 líneas, PNG cortado, basura y vacío; el validador mide el parecido con el texto real), OCR de PDF escaneado (→ PDF con texto y → .txt; 5 PDF: escaneo de 3 págs., PDF que ya tiene texto, escaneo de 15 págs. generado, cortado y basura) y Escanear documento (5 fotos, con las esquinas por defecto), en Chromium (21.2c3) |
| `pdf-imagenes` | PDF a PowerPoint y Extraer imágenes de PDF con 8 PDF (3 págs., con foto, 300 págs. de texto, 12 fotos de 3000×2000, escaneo, XFA, cortado y basura), en Chromium (21.2c3) |
| `audio` | Convertir (a MP3 y a M4A), Recortar (25 %–75 %), Ajustar (mono, 22,05 kHz), Normalizar (pico) y Unir (+ `audio.mp3`) con 10 archivos: WAV, MP3, WAV de 10 min (~106 MB, generado), M4A, AIFF de 24 bits, silencio, M4A y AIFF cortados, texto con extensión .mp3 y vacío (21.2c4) |
| `video` | Convertir (a MP4), Extraer audio, Comprimir, Recortar (25 %–75 %), Video a GIF, Cambiar velocidad (2×) y Unir (+ `video.webm`) con 11 archivos: MP4, WebM, MP4 1080p de 30 s (generado), MP4 rotado, WebM sin audio y a 60 fps, MKV, cortado, texto con extensión .mp4 y vacío (21.2c4) |
| `pdf-editar` | Editar PDF (texto y resaltado; y girar/eliminar páginas), Firmar PDF (firma dibujada tocada sobre la página) y Rellenar formulario (editable y aplanado) por la interfaz con 14 PDF: comunes, escaneo, página girada, formularios (8 y 180 campos), XFA, 300 págs., 12 fotos de 56 MB, con contraseña de apertura, rotos y vacío; validadores pdf.js y poppler (22.17) |
| `formatos-viejos` | Convertir a MP4, Extraer audio (por defecto y a MP3), Recortar (25 %–75 %) y Convertir audio a MP3 con formatos viejos (ffmpeg.wasm): WMV, MPEG-1, AVI, FLV, 3GP, WMA, un AVI de 720p y 60 s (generado), texto con extensión .wmv (22.14) |
| `quitar-fondo` | Quitar fondo en modo «Personas» con el retrato de `tests/fixtures/people` (original, ampliado a 1920 y 4000 px de ancho), un paisaje sin personas y un JPG cortado: tiempo, memoria, IoU contra la máscara de referencia y ancho de la banda de transición del borde; guarda un recorte ampliado del borde en `docs/eval/capturas/` (21.2c4) |
| `quitar-fondo-mejoras` | **no usa `run.ts`**: `npx vite-node --config vitest.config.ts scripts/eval/families/fondo-mejoras.ts` (~12 min). Diagnóstico de los bordes de Quitar fondo y prototipos sin modelo nuevo (filtro guiado, isocontorno, matting en la banda) sobre 19 escenas sintéticas con alfa exacto (`families/fondo-scenes.ts`) + `person.jpg`; métricas de error de alfa en `matting.ts`; capturas `docs/eval/capturas/quitar-fondo-mejoras-*.png`; informe `docs/eval/quitar-fondo.md` (21.4a) |
| `hojas` | Convertir (a CSV, JSON, XLSX y ODS), Excel → CSV, Excel → JSON, JSON → Excel, Unir (una hoja por hoja con `table.csv`, y apilando dos copias con el encabezado una vez) y Separar (a XLSX y CSV), con 1.000.000 y 2.000.000 de celdas (el tope `MAX_CELLS`), uno de 2.000.005 que debe fallar con aviso, y un libro con fórmulas (B×C, SUM y una que apunta a otra hoja) y fechas reales (22.19). Necesita SheetJS 0.20.3 (`cdn.sheetjs.com`, bloqueado en el entorno del agente; con la 0.18.5 el motor lee 0 filas): lo corre el workflow `eval-prod` |
| `servidor-oficina` | Word, Excel, PowerPoint y OpenDocument (ODT, ODS, ODP) → PDF **por la interfaz del sitio, con Gotenberg real**: 10 archivos de `oficina` (Word común, de 6.000 párrafos y cortado; 2 Excel comunes y uno de 50.000 filas; PPTX; ODT, ODS y ODP); validan pdf.js y `qpdf --check`. Solo en `eval-prod` (22.19) |
| `servidor-markup` | Markdown, HTML y EPUB → PDF con Gotenberg real, 3 archivos por herramienta (común, grande y raro o roto). Solo en `eval-prod` (22.19) |
| `servidor-pdfa` | PDF a PDF/A con Gotenberg real: `document.pdf`, `document-images.pdf` y uno cortado; valida pdf.js, `qpdf --check`, la marca `pdfaid` del XMP y veraPDF si su imagen de Docker arrancó (si no, dice «veraPDF no disponible»). Solo en `eval-prod` (22.19) |
| `transcribir` | Transcribir audio con 3 audios de voz `espeak-ng` generados en cada corrida con texto conocido (inglés de 6 s, español de 34 s e inglés de ~37 s; el español también con el modelo «Preciso»): WER (`scripts/eval/wer.ts`), ms por minuto de audio, memoria, bytes del modelo bajados (medidos en la red) y el aviso previo de la página. Solo en `eval-prod` (22.19) |

## Cómo correr las familias de 21.2b
```
export NODE_OPTIONS=--max-old-space-size=6000   # Markdown de 3 MB y JSON de 24 MB necesitan memoria
npx vite-node --config vitest.config.ts scripts/eval/run.ts datos subtitulos fuentes cad modelos3d comprimidos imagenes utilidades
npx vite-node --config vitest.config.ts scripts/eval/run.ts hojas   # solo con SheetJS 0.20.3 instalado (lo corre eval-prod)
```
Aclaraciones del entorno de prueba (no son fallas del sitio):
- Markdown ↔ HTML (DOMPurify, DOMParser) y los cargadores de three.js (FileReader, Blob, ProgressEvent) necesitan un DOM: el script instala `jsdom` como reemplazo de la página.
- `rssDeltaMb` es el pico de memoria del proceso de Node; en el navegador el límite por pestaña es otro.

## Banco en el navegador (21.2c)
Corre contra el sitio compilado con Chromium (`scripts/eval/browser.ts` maneja la página como una persona: elige el archivo, aprieta el botón, espera el enlace de descarga o el mensaje; `run-browser.ts` lo ejecuta):
```
npm run build
CHROME_PATH=/usr/bin/google-chrome npx vite-node --config vitest.config.ts scripts/eval/run-browser.ts imagenes-navegador comprimidos-navegador cad-png
# BASE_URL=http://localhost:3123 usa un sitio ya levantado; EVAL_ONLY=photo.jpg,dxf filtra casos/archivos (pisa el JSON de esa familia: usarlo solo para pruebas)
```
- Mismo formato de JSON que el banco de Node. `ms` es del clic a la descarga lista (incluye el motor WASM y su carga); `rssDeltaMb` es el pico de memoria **de todos los procesos de Chromium** (muestreo cada 250 ms: sirve para comparar, no es exacto).
- `cleanError: true` = la página mostró un mensaje legible; `false` = no respondió o la página tiró una excepción.
- Los motores se prueban por la interfaz, así que un fallo del banco (`Error del banco`) significaría que cambió la página, no el motor.
- Entorno: sin red salvo los paquetes; el sitio se compila con SheetJS 0.18.5 local (solo afecta hojas).

## Oficina y libros (21.2c2): qué se mide y qué no
- `oficina` corre `soffice --convert-to pdf` directo, con el mismo nombre neutro (`document.<ext>`) y el mismo tope de 90 s que usa la ruta `/api/convert/document` con Gotenberg. Es el **mismo motor** (LibreOffice) pero **no mide**: la cola ni el salto HTTP de Gotenberg, la conversión PDF → Word (`pdfToDocx`, que no usa LibreOffice), los límites por plan ni el mensaje que el sitio le muestra a la persona (en el banco los fallos son `ConversionError` armados por el script, no los reales de la ruta). Tampoco se midió Markdown/HTML → PDF, PDF/A ni EPUB → PDF, que imprimen con el Chromium de Gotenberg: **no medibles acá** (no hay Docker daemon ni red hacia la imagen). Para medirlos hay que levantar `docker compose up gotenberg`, poner `GOTENBERG_URL` y correr `tests/e2e/gotenberg-tools.spec.ts`.
- `libros` va por la interfaz con Chromium como el resto de las familias del navegador: `ms` incluye lectura del EPUB, armado y enlace de descarga.
- Comando: `npx vite-node --config vitest.config.ts scripts/eval/run.ts oficina` (necesita `soffice` instalado) y `CHROME_PATH=/usr/bin/google-chrome npx vite-node --config vitest.config.ts scripts/eval/run-browser.ts libros` (con `npm run build` hecho).

## OCR, escaneo y PDF a imágenes (21.2c3): qué se mide y qué no
- **No existe una herramienta «PDF a imágenes»** (no está en `src/config/tools.ts`): se midieron las dos que más se le parecen, PDF a PowerPoint (dibuja cada página como imagen) y Extraer imágenes de PDF.
- Imagen a texto y OCR de PDF corren tesseract.js con el motor y los modelos servidos por el propio sitio; `ms` incluye cargar el motor la primera vez en cada archivo (cada caso abre un navegador limpio), así que los tiempos son «en frío». El parecido es la similitud de Levenshtein contra el texto que se renderizó al generar la imagen (`scripts/fixtures/ocr.mjs`); en fotos reales con otro texto o letra manuscrita no se midió.
- Escanear documento se midió con las esquinas que propone la página (sin arrastrarlas), así que solo comprueba que arma un PDF de 1 página; la calidad del enderezado manual la cubre `scan-tools.spec.ts`, no el banco.
- Los archivos de más de 40 MB se pasan a Chromium por una ruta temporal (Playwright no acepta buffers de más de 50 MB).
- Comando: `CHROME_PATH=/usr/bin/google-chrome npx vite-node --config vitest.config.ts scripts/eval/run-browser.ts ocr-escaneo pdf-imagenes` (con `npm run build` hecho).

## Audio, video y Quitar fondo (21.2c4): qué se mide y qué no
- Las herramientas de audio y video **no usan ffmpeg.wasm**: corren mediabunny + WebCodecs en la página (el plan decía ffmpeg.wasm; lo comprobé en el código y en `audio-tools.spec.ts`/`video-tools.spec.ts`). Los validadores sí son el `ffmpeg`/`ffprobe` del sistema: abren la salida, la decodifican entera (`ffmpeg -v error … -f null -`, cualquier aviso invalida el caso), comparan duración (±0,3 s o ±0,5 % en los largos), pistas, canales y frecuencia; Normalizar mide el pico con `volumedetect`.
- Las opciones que se usan están en el nombre de cada caso (`tool`); lo no indicado es lo que viene por defecto en la página. Los archivos grandes (WAV de 10 min, MP4 1080p de 30 s) se generan con `ffmpeg` en cada corrida (hace falta tenerlo instalado) y no se suben.
- «Unir audio» y «Unir videos» siempre agregan un segundo archivo (`audio.mp3`, `video.webm`) para probar formatos mezclados; el tiempo y la salida son de esa unión.
- Los campos de tiempo de Recortar tardan en aparecer mientras la página lee la duración: con archivos rotos nunca aparecen (el banco espera 20 s y lo anota como «la página no muestra los campos»: ahí el usuario ve el mensaje de la página, no un cuelgue; el texto de la página queda en el JSON).
- **Transcribir audio** (`audio-to-text`, modelo Whisper que se baja al navegador; ver `src/lib/transcribe/`) no se midió acá: necesita el modelo (red bloqueada en este entorno) y su medición de calidad (WER) es otra prueba. Lo cubre `tests/e2e/transcribe.spec.ts`; 21.3d lo tiene que decir en su informe como «no medido». Desde 22.19 lo mide la familia `transcribir` en el workflow `eval-prod` (ver abajo).
- Quitar fondo: solo modo «Personas» (el modo rectángulo necesita arrastrar un recuadro). La **banda de transición** es el promedio de píxeles ni opacos ni transparentes por cada píxel de borde (cruce al 50 %): ~1 px o menos es un borde duro (lo que se ve como sierra), 3 px o más es un borde difuso. El diagnóstico es 21.4; acá solo están los números y `docs/eval/capturas/quitar-fondo-borde-person.png` (borde ampliado 4× sobre magenta).
- En los casos con error, `ms` incluye lo que el banco espera antes de rendirse (8 s a que aparezca el botón, 20 s a que aparezcan los campos de tiempo): no es lo que tarda la página en mostrar el mensaje, que en los archivos rotos sale en menos de 0,5 s.
- Comando: `CHROME_PATH=/usr/bin/google-chrome npx vite-node --config vitest.config.ts scripts/eval/run-browser.ts audio video quitar-fondo` (con `npm run build` hecho; ~25 min).

## Medición contra fileflect.com: workflow `eval-prod` (22.19)
Lo que el entorno del agente no puede medir (Gotenberg, la descarga del modelo de Transcribir, SheetJS 0.20.3) se corre desde GitHub Actions contra el sitio real. **Solo lo lanza el dueño, a mano**; nunca corre en push, pull request ni programado.

Cómo lanzarlo:
1. En GitHub: **Actions → eval-prod → Run workflow**.
2. `base_url` viene con `https://fileflect.com`; se puede poner otro sitio, pero solo `https://dominio` (sin ruta). Cualquier otra cosa corta la corrida.
3. **Run workflow**. Tarda unos 30–60 minutos (tope: 90).
4. El resumen de la corrida muestra una tabla (familia, herramienta, archivo, ok/MAL/error/429, ms). Los JSON y las capturas quedan en el artefacto `eval-prod-<id>` (30 días); 22.20 los baja con `gh api` y los califica.

Qué corre (`.github/workflows/eval-prod.yml`):
- `run-browser.ts servidor-oficina servidor-markup servidor-pdfa transcribir` con `BASE_URL` = el sitio, y `run.ts hojas` (Node, sin servidor).
- Cuidado con el servidor real (`scripts/eval/families/produccion.ts`): como mucho 3 archivos por herramienta, uno detrás del otro con 4 s de pausa (la ruta permite 20 por minuto por IP), nada de más de 20 MB (el plan gratis acepta 15 MB; los archivos son mucho más chicos). Si el sitio responde 429 («rateLimited»), queda anotado en el JSON (`error: "rateLimited (429, Retry-After …)"`), el banco espera lo que pide `Retry-After` (hasta 60 s) y sigue.
- Sin claves ni secretos (el sitio es público); permisos `contents: read`. `base_url` solo llega a los scripts por la variable `BASE_URL`.
- Los resultados van a `EVAL_OUT` (una carpeta del runner), no a `docs/eval/resultados/`, así que no pisan los del repo. Las capturas quedan en `EVAL_OUT/capturas/prod-<herramienta>-<archivo>.png`.
- veraPDF (licencia GPLv3+ o MPLv2+, a elección) corre como programa aparte en su imagen de Docker `verapdf/cli`; no se enlaza ni se distribuye con el sitio. Si la imagen no arranca, PDF/A se valida solo con pdf.js, `qpdf --check` y la marca `pdfaid` del XMP, y el JSON lo dice.
- Transcribir: el tiempo es del clic a la transcripción, y se separa en descarga del modelo (hasta el último byte del modelo) y transcripción; «ms por minuto de audio» divide por la duración. Cada caso abre un navegador limpio, así que el modelo se baja siempre (en frío). El caso es válido con WER ≤ 30 % (voz sintética de `espeak-ng`, peor que una voz real).

Para probarlo sin tocar el sitio real, contra un `next start` local (sin Gotenberg, las herramientas del servidor dan «El servicio no está disponible», que es lo esperado):
```
npm run build && npx next start -p 3123 &
BASE_URL=http://localhost:3123 EVAL_OUT=/tmp/eval-prod CHROME_PATH=/usr/bin/google-chrome npx vite-node --config vitest.config.ts scripts/eval/run-browser.ts servidor-pdfa
node scripts/eval/summary.mjs /tmp/eval-prod
```
