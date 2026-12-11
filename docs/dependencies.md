# Dependencias, motores y licencias

## Política de licencias (desde la fase 12)

Fileflect se distribuye bajo **AGPL-3.0-or-later** con el código público, así que una dependencia (paquete, motor WASM, modelo, voz o dataset) puede usar:

- **Permisivas o copyleft débil**: MIT, Apache-2.0, BSD, ISC, Zlib, MPL-2.0, LGPL, OFL, CC-BY-4.0, CC0, etc. Son las preferidas cuando hay alternativa de calidad parecida (en una expresión `A OR B` se elige la permisiva).
- **Copyleft fuerte compatible** (aprobado por el dueño el 2026-10-31): GPL-3.0(-only/-or-later), AGPL-3.0(-only/-or-later) y GPL-2.0-or-later (se usa bajo la GPL-3.0). Cada componente así debe tener una entrada `gpl: true` en `scripts/licenses/embedded.mjs` con el **código fuente exacto de la versión usada** (`source`) y **cómo se compila** (`build`; si lo compilamos nosotros, el script reproducible), que la página de créditos muestra en «Componentes bajo GPL y AGPL».
- **Prohibidas**: GPL-2.0-only (incompatible con la (A)GPL-3.0), GPL-1.0, licencias no comerciales (CC-BY-NC*, PolyForm Noncommercial…), SSPL, BUSL y cualquier licencia con restricciones que no podamos cumplir.

Cada modelo o voz tiene su propia licencia (y la de su dataset): se revisa una por una antes de usarla.

`npm run licenses` (`scripts/licenses/generate.mjs`, regla en `chooseLicense` de `scripts/licenses/production.mjs`) regenera los créditos y falla si una dependencia de producción no tiene entrada aquí, si su licencia está prohibida o es desconocida, o si un componente GPL/AGPL no enlaza su código fuente; `tests/licenses.test.ts` comprueba lo mismo.

Historia: hasta la fase 11 no se agregaban dependencias GPL/AGPL sin aprobación del dueño. Licencias leídas del `package.json` de cada paquete instalado (2026-10-20).

## Producción (se distribuyen al navegador o corren en el servidor)

| Paquete | Versión | Licencia | Uso | Dónde |
|---|---|---|---|---|
| next | 15.5.28 | MIT | framework | S + N |
| react, react-dom | 19.1.0 | MIT | interfaz | S + N |
| next-intl | 4.14.9 | MIT | idiomas | S + N |
| next-auth | 5.0.0-beta.32 | ISC | login | S |
| @auth/mongodb-adapter | 3.11.3 | ISC | sesiones en MongoDB | S |
| mongodb | 6.21.0 | Apache-2.0 | driver | S |
| mongoose | 9.11.2 | MIT | modelos | S |
| nodemailer | 8.0.11 | MIT-0 | emails de login | S |
| server-only | 0.0.1 | MIT | guarda de módulos de servidor | S |
| lucide-react | 1.59.0 | ISC | íconos | N |
| @fontsource-variable/bricolage-grotesque, @fontsource-variable/figtree, @fontsource/bricolage-grotesque | 5.3.0 | OFL-1.1 | tipografías | N |
| @jsquash/jpeg, png, webp, avif | 1.6.0 / 3.1.1 / 1.5.0 / 2.1.1 | Apache-2.0 | códecs de imagen WASM | N (worker) |
| gifenc | 1.0.3 | MIT | codificador GIF (imágenes y "Video a GIF") | N (worker) |
| @jsquash/oxipng (+ wasm-feature-detect) | 2.3.0 / 1.9.0 | Apache-2.0 (oxipng: MIT) | optimización PNG sin pérdida en "Comprimir imagen"; se importa directo el build de un hilo (el multihilo necesita COOP/COEP) | N (worker de herramientas de imagen) |
| exifr | 7.1.3 | MIT | lee qué metadatos tiene una foto (GPS, cámara, fecha) para mostrar qué se quita; el borrado es propio | N (worker de herramientas de imagen) |
| utif2 | 4.1.0 | MIT | lector/escritor TIFF | N (worker) |
| libheif-js | 1.23.5 | LGPL-3.0 (incluye libheif 1.23.5 y libde265 1.0.15, ambos LGPL-3.0) | lector HEIC/HEIF | N (worker, carga diferida, archivo aparte: cumple la LGPL al poder reemplazarse) |
| woff2-encoder | 2.0.0 | MIT (google/woff2 y Brotli: MIT) | comprimir y descomprimir WOFF2 (codificador de referencia de Google en WASM incrustado, ~1 MB) | N (worker de datos, import diferido: solo el conversor de fuentes) |
| libarchive-wasm | 1.2.0 | MIT (envoltorio de ofk) | solo su envoltorio JavaScript (`wrapLibarchiveWasm`, `ArchiveReader`); su WASM (libarchive 3.7.7) ya no se usa | N (worker de datos, import diferido) |
| libarchive (build propio) | 3.8.10 con zlib 1.3.2, bzip2 1.0.8, xz/liblzma 5.8.4; Emscripten 6.0.13 | BSD-2-Clause (zlib: Zlib; bzip2: tipo BSD; liblzma: 0BSD; BLAKE2 incluido: CC0/Apache-2.0) | extraer 7Z y RAR 4/5 (solo lectura; ~490 KB de WASM en `src/vendor/libarchive/`), con locale UTF-8 al iniciar para los nombres no ASCII y las correcciones de seguridad de 2025; generado por `scripts/libarchive/build.sh` (fuentes con sha256 fijado) | N (worker de datos, import diferido: solo al abrir un 7Z o RAR) |
| mediabunny | 1.62.0 | MPL-2.0 (copyleft por archivo: no se modifica) | leer y escribir contenedores de audio y video (WAV, MP3, FLAC, OGG, MP4/M4A, MOV, WebM/MKV, ADTS) y convertir con WebCodecs | N (import diferido al ejecutar las herramientas de audio y "Convertir video") |
| three | 0.186.1 | MIT | leer (STLLoader, OBJLoader, PLYLoader, GLTFLoader, 3MFLoader, ColladaLoader, FBXLoader) y escribir (STLExporter, OBJExporter, PLYExporter, GLTFExporter) modelos 3D en "Convertir modelo 3D" | N (worker 3D, import diferido: solo esa herramienta) |
| linkedom | 0.18.14 | ISC (dependencias: htmlparser2 MIT, css-select/css-what/nth-check/domhandler/domutils/entities BSD-2-Clause, @acemir/cssom MIT, html-escaper MIT, uhyphen ISC, boolbase ISC) | `DOMParser` en el worker 3D para que 3MFLoader y ColladaLoader lean XML (los workers no tienen DOM); `canvas` y `cssstyle` opcionales ignorados en el build | N (worker 3D, import diferido: solo al abrir un 3MF o un COLLADA) |
| dxf-parser | 1.1.2 | MIT (dependencia: loglevel MIT) | leer DXF de texto (entidades, bloques, capas, encabezado) en "Convertir DXF"; la geometría (bulges, splines, bloques anidados, colores) y el SVG son propios | N (worker CAD, import diferido: solo esa herramienta) |
| @mediabunny/mp3-encoder | 1.62.0 | MPL-2.0; incluye **LAME 3.100** compilado a WASM (**LGPL-2.0**) | codificar MP3 (los navegadores no lo hacen con WebCodecs) | N (ídem, solo al elegir MP3) |
| @mediabunny/flac-encoder | 1.62.0 | MPL-2.0; incluye **libFLAC** (BSD-3-Clause) en WASM | codificar FLAC | N (ídem, solo al elegir FLAC) |
| @ffmpeg/core | 0.12.10 (FFmpeg n5.1.4, un solo hilo) | **GPL-2.0-or-later** (build con `--enable-gpl`: x264 y x265 GPL; LAME y FriBidi LGPL; libvpx, Opus, Vorbis, Ogg, Theora, libwebp BSD; zlib; FreeType FTL; HarfBuzz MIT; libass ISC; zimg WTFPL) | respaldo para formatos viejos (AVI, WMV, FLV, MPG, VOB, 3GP, RM, TS, WMA, AMR, AC-3, MP2) cuando mediabunny/WebCodecs no pueden: los reescribe como WebM (VP8 + Opus) o WAV y sigue el camino normal (`docs/formatos-viejos.md`) | N (31 MB, se copia a `public/ffmpeg/` al construir y se descarga solo al convertir un archivo viejo) |
| @mediabunny/aac-encoder | 1.62.0 | MPL-2.0; incluye el codificador AAC nativo de **FFmpeg** (LGPL-2.1, compilado con `--disable-everything` y sin `--enable-gpl`) en WASM | codificar AAC/M4A cuando el navegador no tiene codificador AAC | N (ídem, solo al elegir M4A) |
| tesseract.js | 7.0.0 | Apache-2.0 (dependencias: bmp-js MIT, idb-keyval Apache-2.0, is-url MIT, node-fetch MIT, opencollective-postinstall MIT, regenerator-runtime MIT, wasm-feature-detect Apache-2.0, zlibjs MIT) | OCR de imágenes ("Imagen a texto"); lanza su propio worker | N (import diferido; el worker se sirve desde `/ocr/`, nunca desde un CDN) |
| tesseract.js-core | 7.0.0 | Apache-2.0 (Tesseract 5 y Leptonica: Apache-2.0 / BSD-2) | motor OCR en WASM; se copian solo las 3 variantes LSTM (~3,9 MB c/u, el worker elige una según SIMD) | N (`/ocr/`, copiado por `scripts/copy-ocr-assets.mjs` antes de cada build) |
| onnxruntime-web | 1.30.0 | MIT (dependencias: onnxruntime-common MIT, protobufjs BSD-3-Clause, long Apache-2.0, flatbuffers Apache-2.0, guid-typescript ISC, platform MIT) | ejecutar en WASM (CPU, un hilo: sin COOP/COEP) los modelos de la transcripción (Whisper) y de «Mejorar foto» (Real-ESRGAN); build `onnxruntime-web/wasm` y el bundler emite su `.wasm` (~14 MB, ~3,5 MB comprimido) junto al worker. «Mejorar foto» usa además `onnxruntime-web/webgpu` cuando el navegador tiene un adaptador WebGPU (su `.wasm` asyncify, 26,8 MB sin comprimir, solo se baja en ese caso) | N (workers `tts`, `transcribe` y `enhance`, import diferido) |
| @mediapipe/tasks-vision | 1.1.1 (exacta) | Apache-2.0 (sin dependencias) | modo «Personas» de «Quitar fondo»: corre MediaPipe Selfie Segmenter en un worker (delegado CPU, un hilo: sin SharedArrayBuffer ni COOP/COEP). Se copian los builds de script clásico del WASM, SIMD (`vision_wasm_internal`, 13,5 MB, ~3,9 MB con gzip) y sin SIMD (`vision_wasm_nosimd_internal`, 12,6 MB, solo para navegadores sin SIMD); MediaPipe elige uno | N (worker `people`, import diferido solo al elegir «Personas»; el WASM se copia a `public/mediapipe/` con `scripts/copy-mediapipe-assets.mjs`, que verifica versión y sha256; nunca desde un CDN) |
| Modelo MediaPipe **Selfie Segmenter** «square», float16, versión 1 (Google) | `storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite`, 249 537 B, sha256 `191ac952…6658b`; copia en el repo `public/models/selfie_segmenter-float16-v1.tflite` | Apache-2.0 ([model card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Selfie%20Segmentation.pdf)). **Excepción a la regla estricta aceptada por el dueño el 2026-11-02** (datos de entrenamiento no verificables; ver `docs/licencia-agpl.md`) | máscara de la persona que inicia el recorte GrabCut del modo «Personas» | N (desde nuestro dominio; el build y el worker verifican el sha256) |
| Modelo **Real-ESRGAN `realesr-general-x4v3`** (xinntao/Real-ESRGAN, SRVGGNetCompact) | `.pth` oficial de la release v0.2.5.0 (sha256 `8dc7edb9…96292`), convertido a ONNX con `scripts/enhance/convert-realesrgan.py`; copia en el repo `public/models/realesr-general-x4v3.onnx`, 4 866 414 B, sha256 `70514693…1ef23` | BSD-3-Clause (Copyright (c) 2021, Xintao Wang). **Excepción a la regla estricta aprobada por el dueño el 2026-11-03**, solo para «Mejorar foto» (datos de entrenamiento DIV2K, Flickr2K y OST; ver `docs/licencia-agpl.md` y `docs/mejorar-foto-modelo.md`) | modo «Ampliar con IA» (×2 y ×4) de «Mejorar foto», con onnxruntime-web (WebGPU o WASM) | N (desde nuestro dominio, solo al ampliar; el build y el worker verifican tamaño y sha256; Cache API) |
| Modelos Whisper `tiny` y `base` (OpenAI; exportación ONNX de onnx-community) | Hugging Face `onnx-community/whisper-tiny` @ `ff417702…` y `onnx-community/whisper-base` @ `1846881b…`, SHA-256 de cada archivo en `src/lib/transcribe/model.ts` | MIT (Copyright (c) 2022 OpenAI; la ficha de Hugging Face dice Apache-2.0, también permisiva) | «Transcribir audio a texto» (~43 MB el rápido, ~79 MB el preciso, descargados desde Hugging Face al primer uso y guardados en la Cache API; no se sirven desde nuestro dominio). Inferencia propia sobre onnxruntime-web (`src/lib/transcribe/whisper.ts`). Detalle en `docs/transcripcion.md` | N (descarga diferida, solo al pulsar «Transcribir») |
| @tesseract.js-data/{eng,spa,por,fra,chi_sim} | 1.0.0 | MIT (paquete); modelos tessdata_best de Tesseract: Apache-2.0 | modelos de idioma `4.0.0_best_int` (2–4 MB c/u en gzip); se descarga solo el elegido | N (`/ocr/`) |
| xlsx (SheetJS CE) | 0.20.3 | Apache-2.0 | Lectura de XLSX/XLS/ODS y escritura de XLSX/ODS en "Convertir hoja de cálculo". Instalada desde el **tarball oficial** `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` (la versión de npm, 0.18.5, está abandonada y tiene CVE-2023-30533 y CVE-2024-22363, corregidas desde 0.20.2) | N (worker de datos, import diferido) |
| parse5 | 8.0.1 | MIT | Parser HTML5 en el servidor: sanea el HTML de "HTML a PDF" antes de imprimirlo | S |
| marked | 18.1.1 | MIT | Markdown (CommonMark + GFM) → HTML (en el navegador para Markdown → HTML; en el servidor para Markdown → PDF) | N + S (en el navegador, chunk de la herramienta con import diferido) |
| dompurify | 3.4.17 | MPL-2.0 OR Apache-2.0 (se usa bajo Apache-2.0) | sanea el HTML generado (sin scripts, eventos, formularios ni `javascript:`) | N (ídem) |
| diff (jsdiff) | 9.0.0 | BSD-3-Clause (sin dependencias) | diferencias por línea y por palabra (con `Intl.Segmenter`, también en chino) y el parche unificado `.diff` en "Comparar textos" | N (chunk de la herramienta con import diferido) |
| turndown, turndown-plugin-gfm | 7.2.4 / 1.0.2 | MIT (dep. @mixmark-io/domino BSD-2-Clause, solo en Node: el build del navegador la excluye) | HTML → Markdown con tablas, tachado y listas de tareas | N (ídem) |
| pdf-lib | 1.17.1 | MIT | crear y editar PDF | N (worker) |
| @neslinesli93/qpdf-wasm | 0.3.0 | ISC (motor qpdf 12.2: Apache-2.0) | cifrar (AES-256) y descifrar PDF con contraseña; WASM de 1,3 MB que solo descargan "Proteger PDF" y "Quitar contraseña" | N (worker de PDF, import diferido) |
| pdfjs-dist | 6.4.299 | Apache-2.0 | leer y rasterizar PDF; decodificar las imágenes de "Extraer imágenes de PDF" | N + S |
| fflate | 0.8.3 | MIT | ZIP / DOCX | N + S |
| docx | 9.12.0 | MIT | PDF → Word | S |
| papaparse | 5.5.3 | MIT | leer y escribir CSV/TSV (JSON ↔ CSV) | N (worker de datos) |
| yaml | 2.9.1 | ISC | leer y escribir YAML (límite de alias contra "billion laughs") | N (worker de datos) |
| smol-toml | 1.9.0 | BSD-3-Clause | leer y escribir TOML | N (worker de datos) |
| fast-xml-parser | 5.11.2 | MIT | leer y escribir XML (sin entidades DTD); contenedor y paquete OPF de los EPUB | N (worker de datos) |
| qrcode | 1.5.4 | MIT | generar códigos QR (matriz; SVG/PNG propios). Sus dependencias pngjs/yargs solo las usa la versión de Node/CLI | N (chunk de la herramienta) |
| jsqr | 1.4.0 | Apache-2.0 | leer códigos QR en imágenes | N (worker de QR) |
| hash-wasm | 4.12.0 | MIT | MD5, SHA-1, SHA-256 y SHA-512 por bloques (WASM incrustado) | N (worker de datos) |
| sharp | 0.35.5 | Apache-2.0 | respaldo de imágenes | S |
| └ @img/sharp-libvips-* | 1.3.4 | LGPL-3.0-or-later | libvips 8.18.7 precompilada por sharp-libvips 1.3.4 (biblioteca dinámica, sin modificar; incluye GLib, cairo, Pango, FriBidi, librsvg, libexif, libheif y proxy-libintl, LGPL, y otras permisivas: ver `scripts/licenses/embedded.mjs`) | S |

## Servicios externos propios (no son paquetes npm)

| Servicio | Licencia | Uso |
|---|---|---|
| veraPDF (imagen Docker `verapdf/cli`, solo tests) | GPL-3.0+ / MPL-2.0 (doble licencia) | validador de referencia de PDF/A en `src/lib/server/pdfa.test.ts` con `VERAPDF_DOCKER=1`; no se distribuye ni se ejecuta en producción |
| EPUBCheck 5.2.1 (W3C, jar descargado aparte, solo tests) | BSD-3-Clause | validador de referencia de EPUB en `src/lib/ebook/build.test.ts` y `tests/e2e/ebook-tools.spec.ts` con `EPUBCHECK_JAR=<ruta al jar>` (necesita Java); no se distribuye ni se ejecuta en producción |
| ffmpeg/ffprobe del sistema (solo tests y fixtures) | LGPL/GPL según el build de la distribución | `scripts/fixtures/audio.sh` genera los fixtures de audio y `tests/e2e/audio-tools.spec.ts` valida las salidas (códec, frecuencia, canales, duración y tono de cada canal); la prueba se salta si no está instalado. No se distribuye ni se ejecuta en producción |
| Gotenberg 8 (imagen Docker) | MIT | API HTTP de conversión de oficina; corre como servicio aparte en la red privada |
| └ LibreOffice | MPL-2.0 | motor dentro de Gotenberg (oficina → PDF y PDF → PDF/A) |
| └ Chromium | BSD-3-Clause (y otras) | motor HTML → PDF dentro de Gotenberg (Markdown → PDF y HTML → PDF; sin JavaScript ni red) |
| MongoDB 7 | SSPL (servidor, no se distribuye) | base de datos (Railway o Atlas) |

## Desarrollo (no se distribuyen)

| Paquete | Versión | Licencia |
|---|---|---|
| typescript | 5.9.3 | Apache-2.0 |
| eslint, eslint-config-next, @eslint/eslintrc | 9.39.5 / 15.5.28 / 3.3.7 | MIT |
| tailwindcss, @tailwindcss/postcss | 4.3.3 | MIT |
| vitest | 3.2.7 | MIT |
| mongodb-memory-server | 11.3.0 | MIT |
| playwright-core, @playwright/test | 1.56.0 | Apache-2.0 |
| axe-core (auditoría de accesibilidad en `tests/e2e/a11y.spec.ts`) | 4.14.0 | MPL-2.0 |
| @next/bundle-analyzer | 15.5.4 | MIT |
| @formatjs/icu-messageformat-parser | 3.5.21 | MIT |
| @types/* (incluido @types/papaparse) | — | MIT |
| fontkit (lector de fuentes independiente en los tests; deps brotli, restructure, unicode-* … MIT) | 2.0.4 | MIT |
| opentype.js (genera el fixture `font.otf`) | 2.0.0 | MIT |
| jsdom, @types/jsdom (DOM de los tests de Markdown/HTML y lector independiente en los de navegador) | 29.1.1 | MIT |
| @types/turndown | 5.0.6 | MIT |

## Candidatas evaluadas para la fase 3 (todavía no instaladas)

Ver `docs/audit.md`. Resumen de licencias (`npm view`, 2026-10-20):

| Paquete | Licencia | Estado |
|---|---|---|
| hash-wasm, qrcode, marked, turndown, three, dxf-parser, exifr, wawoff2, libarchive.js, onnxruntime-web, exceljs | MIT | aceptable |
| @zip.js/zip.js | BSD-3-Clause | aceptable |
| epubjs | BSD-2-Clause | aceptable |
| jsqr, tesseract.js, @mediapipe/tasks-vision, SheetJS CE (tarball oficial 0.20.x) | Apache-2.0 | aceptable |
| @neslinesli93/qpdf-wasm, libraw-wasm | ISC (motores qpdf Apache-2.0, LibRaw LGPL-2.1/CDDL) | aceptable |
| mediabunny | MPL-2.0 | aceptable (copyleft por archivo) |
| dompurify | MPL-2.0 o Apache-2.0 | aceptable |
| jszip | MIT o GPL-3.0 (a elección) | aceptable bajo MIT; preferir fflate (ya instalado) |
| fonteditor-core | MIT (el registro no informa el campo; confirmar el archivo LICENSE al instalar) | a confirmar |
| occt-import-js | LGPL-2.1 | aceptable si hiciera falta STEP/IGES (no planificado) |
| 7z-wasm | 7-Zip LGPL + restricción unRAR | evitar; usar libarchive.js |
| @ffmpeg/core | GPL-2.0-or-later (según el build) | aceptable desde la fase 12 (con código fuente enlazado) |
| @imgly/background-removal | AGPL-3.0 (ver su LICENSE.md; revisar la licencia de sus modelos) | aceptable desde la fase 12 (con código fuente enlazado) |
| Calibre (MOBI/AZW) | GPL-3.0 | aceptable desde la fase 12 (no planificado) |
| LibreDWG (DWG) | GPL-3.0 | aceptable desde la fase 12 (no planificado) |
