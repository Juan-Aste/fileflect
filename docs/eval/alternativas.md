# Alternativas y comparación (tarea 21.6)

Fecha: 2026-12-11. Es investigación: no se cambió `src/` ni `package.json`. Las librerías candidatas se instalaron aparte, en `/tmp/eval-alt` (fuera del repo), y se midieron con los mismos archivos del banco de 21.2.

## Herramientas regulares (21.6a)

### Cómo se midió

- Scripts en `scripts/eval/alt/` (sin dependencias nuevas; cada uno dice en su cabecera cómo instalar la librería candidata y cómo correrlo): `markdown.ts`, `xml.ts`, `dxf-pdf.ts`, `compress-pdf.ts`, `pptx.ts`, `ocr.ts` y el auxiliar `common.ts`.
- Resultados crudos en `docs/eval/resultados/alternativas-{markdown,xml,dxf-pdf,compress-pdf,pptx,ocr}.json`.
- Se corren desde la raíz del repo, por ejemplo: `ALT_DIR=/tmp/eval-alt npx vite-node --config vitest.config.ts scripts/eval/alt/xml.ts`.
- Entorno: Node 22, contenedor Linux sin carga, Chrome del sistema (`/usr/bin/google-chrome`) para las mediciones en navegador y LibreOffice local (`soffice`). Igual que en 21.3, los tiempos sirven para comparar variantes entre sí y no como tiempos absolutos en el equipo del usuario.
- Licencias: se leyeron con `npm view <paquete> license` y, si el modelo no viene en un paquete, con el `LICENSE` del repositorio. La regla es la de `docs/dependencies.md` (líneas 3-11).
- **No verificado** marca lo que no se pudo comprobar acá: se dice qué falta para comprobarlo.

Resumen corto: en 5 de las 7 herramientas el arreglo **no necesita una librería nueva**. Alcanza con un ajuste del código actual, medido en esta tarea. Las librerías nuevas solo aportan de verdad en Comprimir PDF (Ghostscript, AGPL) y en PDF a PowerPoint con texto editable (LibreOffice en el servidor). Las dos tienen costos que decide el dueño.

---

### 1. DXF → PDF (falla con ~20.000 líneas)

**Problema medido.** `large-20k-lines.dxf` da `RangeError: Maximum call stack size exceeded` por `page.pushOperators(...ops)` en `src/lib/cad/pdf.ts:81` (`docs/eval/datos-y-otros.md`, hallazgo 3).

**Prueba de la solución sin librería nueva** (`scripts/eval/alt/dxf-pdf.ts`). El script copia `src/lib/cad/pdf.ts` a un archivo temporal y le cambia **solo esa línea** por tandas de 5.000 operadores: `for (i…) page.pushOperators(...ops.slice(i, i + 5000))`. Después corre las dos versiones y lee la salida con pdf.js (`alternativas-dxf-pdf.json`):

| Líneas | Sitio | Con tandas | Salida | Lectura con pdf.js |
|---|---|---|---|---|
| 5.000 | ok, 115 ms | ok, 125 ms | 60 KB | 1 pág., 5.007 operaciones |
| 20.000 | **RangeError** | ok, 187 ms | 233 KB | 1 pág., 20.007 operaciones |
| 50.000 | **RangeError** | ok, 358 ms | 585 KB | 1 pág., 50.007 operaciones |
| 200.000 | **RangeError** | ok, 1,5 s | 2,3 MB | 1 pág., 200.007 operaciones |

**Alternativas de librería.** No hacen falta. pdf-lib (MIT) sigue sirviendo: el límite viene del operador `...` de JavaScript y no de la librería.

**Recomendación.** Mandar los operadores en tandas (esfuerzo **S**, una línea y un test con 50.000 líneas; riesgo bajo). Conviene además bajar `MAX_DXF_POINTS` (5.000.000) a un tope que se haya medido en el navegador. **No verificado:** el tiempo y la memoria con 200.000 líneas en Chromium o en un celular (acá se midió en Node). El dueño no tiene nada que decidir.

---

### 2. JSON → XML (error crudo con anidado profundo)

**Problema medido.** `rare-nested.json` (150 niveles) da `Error: Maximum nested tags exceeded`, que no es un `ConversionError` (`datos-y-otros.md`, hallazgo 2).

**Causa exacta** (`scripts/eval/alt/xml.ts`, `alternativas-xml.json`). El error no lo tira `fast-xml-parser` sino `fast-xml-builder` 1.3.2 (MIT), su dependencia para escribir XML. Su opción `maxNestedTags` vale **100** por defecto (`node_modules/fast-xml-builder/src/fxb.js:41`). El `MAX_DEPTH = 200` de `src/lib/data/xml.ts:13` nunca llega a actuar. El `XMLParser` de la vuelta (XML → JSON) tiene el mismo tope de 100, pero ahí el error se ataja y sale como `invalidData`, un error limpio.

| Variante | Profundidad máxima que anda | Tiempo |
|---|---|---|
| Sitio (`jsonToXml`, con fast-xml-parser 5.12.1 del lock) | **98 niveles** | — |
| Mismo builder con `maxNestedTags: 210` | 208 | 23 ms con 208 niveles |
| Mismo builder con `maxNestedTags: 1000` | 998 | **2,7 s** con 998 niveles (crece más que lineal) |
| Sitio, XML → JSON (vuelta) | 99 (después `invalidData`) | — |
| `xmlbuilder2` 5.1.1 (MIT) | 1.561 (después se desborda la pila) | 101 ms con 1.000 niveles; 3 ms con 150 |

**Alternativas.** `xmlbuilder2` (MIT, corre en el navegador) aguanta más anidado y es más rápido a mucha profundidad. Pero cambiarlo obliga a rehacer las convenciones `@atributo` y `#text` y los tests, y ningún archivo real necesita más de 200 niveles.

**Recomendación.** Sin librería nueva. Pasarle `maxNestedTags: MAX_DEPTH + 2` al `XMLBuilder`, y si se quiere también al `XMLParser` y a `src/lib/data/format.ts`, que usa el mismo parser. Además, envolver `builder.build` en un `try` que devuelva `invalidData`, para que cualquier otro límite de la librería también salga como error limpio. Esfuerzo **S**, riesgo bajo. No hace falta subir de 200: con 1.000 niveles el builder ya tarda 2,7 s. El dueño no tiene nada que decidir.

---

### 3. Markdown → HTML (2,8 MB = 20 s y +1,3 GB)

**Problema medido.** `large.md` (2,8 MB) tardó 20,2 s y usó +1.301 MB en el banco de Node (`datos-y-otros.md`, hallazgo 1).

**Dónde se va el tiempo** (`scripts/eval/alt/markdown.ts`, `alternativas-markdown.json`). Cada variante corre en un proceso aparte y la memoria es el pico de RSS de ese proceso.

| Etapa o variante | Node (jsdom hace de página) | Chromium real |
|---|---|---|
| `marked.parse` (18.1.1) | 1,1 s, +150 MB | 1,1 s |
| `DOMPurify.sanitize` (3.4.17) sobre los 5,8 MB de HTML | **17,9 s, +1.490 MB** | **5,9 s** |
| Título: `DOMParser` del HTML entero para buscar el `<h1>` | **11,5 s, +1.350 MB** | 0,35 s |
| Total del sitio | 20 s, +1,3 GB (21.3); en un proceso con el heap por defecto **se quedó sin memoria** | **7,4 s** |
| Sin DOMPurify: `marked` con el HTML crudo escapado y enlaces filtrados | — | 0,9 s (+1,0 s del título sacado de los tokens; ver abajo) |
| `markdown-it` 15.0.3 (MIT) con `html: false` | 2,2 s, +251 MB | no medido |
| `micromark` 4.0.3 + `micromark-extension-gfm` 3.0.0 (MIT) | **360 s**, +1.782 MB | no medido |

Lo que muestran los números:
- **La causa es DOMPurify, más el `DOMParser` del título, y no el parser de Markdown.** En jsdom las dos etapas que necesitan un DOM explican el 95 % del tiempo y casi toda la memoria. En Chromium el DOM nativo es mucho más rápido, pero DOMPurify igual se lleva 5,9 de los 7,4 s. Los 1,3 GB de 21.3 son en buena parte un efecto de jsdom. En el navegador real el heap de JS quedó en ~100 MB, pero **la memoria del DOM que arma DOMPurify no se ve en `performance.memory` y no está medida**.
- Ninguna librería de Markdown mejora a marked: markdown-it es 2 veces más lento y micromark con tablas GFM, unas 300 veces.
- La variante «escapada» se probó con el archivo malicioso del banco y con casos de `javascript:` en mayúsculas o con espacios (prueba manual, no forma parte del script). `<script>`, `<img onerror>`, `<div onclick>`, `javascript:` y `data:` salen como texto inerte. Las casillas de tareas se conservan.

**Alternativas.**
1. **Quitar DOMPurify del camino de Markdown → HTML.** marked se configura para escapar el HTML crudo (`renderer.html`) y solo deja pasar enlaces e imágenes `http(s)`, `mailto`, relativos y `#`. Es más rápido (7,4 s → ~1–2 s) y no necesita librería nueva. **Cambia el comportamiento**: el HTML que hoy se mantiene saneado (`<br>`, `<sup>`, `<details>`) pasaría a verse como texto. Lo tiene que decidir el dueño.
2. **Mantener DOMPurify y sacar el título de los tokens de marked** (`marked.lexer` una sola vez y `parser(tokens)`), en vez de parsear de nuevo todo el HTML. Ahorra 0,35 s en Chromium (11,5 s en jsdom) y una copia entera del DOM. En la medición el título se sacó con un segundo `lexer` (1,0 s): **lexear una sola vez**, sin lexear dos veces, es lo que hay que hacer y no está medido.
3. Un tope de tamaño en la interfaz (por ejemplo 1–2 MB) con un aviso claro, como tienen otras herramientas.

**Recomendación.** Primero la opción 2 junto con un tope o aviso a partir de ~1 MB (esfuerzo **S**, riesgo bajo, sin cambiar el resultado). Si el dueño acepta que el HTML incrustado en el Markdown se muestre como texto, la opción 1 deja la herramienta en ~1 s (esfuerzo **S/M**; riesgo medio, porque es seguridad: hacen falta tests de XSS con los vectores de DOMPurify). **No verificado:** memoria real del DOM en Chromium y comportamiento en un celular.

---

### 4. PDF a PowerPoint (129 MB con 300 páginas)

**Problema medido.** `large-300-pages.pdf` (413 KB de texto) dio un .pptx de 129,2 MB y +1.746 MB de memoria, porque cada página va como un JPEG (`src/lib/pdf/pptx.ts`, 150 DPI, `canvasToBlob(…, "image/jpeg", 0.9)` en `PdfToPowerPointTool.tsx`) (`pdf.md`, hallazgo 1).

**Medición** (`scripts/eval/alt/pptx.ts`, `alternativas-pptx.json`). Se renderizaron 12 páginas repartidas con pdf.js + `@napi-rs/canvas` y se codificaron con sharp. El tamaño del .pptx se estima como promedio × páginas. La estimación con JPEG q90 a 150 DPI dio **124 MB**, contra 129 MB medidos en el sitio, así que el método reproduce el problema.

| Archivo | Imagen de la diapositiva | KB por diapositiva | .pptx estimado |
|---|---|---|---|
| 300 págs. de texto | JPEG q90, 150 DPI (sitio) | 424 | **124 MB** |
| | JPEG q75, 150 DPI | 221 | 65 MB |
| | JPEG q75, 110 DPI | 151 | 44 MB |
| | PNG en gris sin pérdida, 150 DPI | 305 | 89 MB |
| | **PNG con paleta de 16 colores, 150 DPI** | **13** | **3,9 MB** |
| | LibreOffice `impress_pdf_import` → pptx (texto editable) | — | **0,6 MB** en 15,7–18,9 s, 300 diapositivas, 16.500 textos editables, 0 imágenes |
| 12 fotos de 3000×2000 | JPEG q90, 150 DPI (sitio) | 914 | 10,7 MB |
| | JPEG q75, 150 DPI | 457 | 5,4 MB |
| | PNG con paleta de 16 colores | 448 | 5,2 MB (con fotos se ve mal: no sirve) |
| `scan.pdf` (escaneo) | LibreOffice | — | 9 KB, 1 imagen, 0 textos (no hace OCR) |

**Alternativas.**
1. **Elegir el formato por página, en el navegador y sin librería nueva.** Si la página tiene pocos colores (texto o gráficos planos, se detecta contando colores en una miniatura), va como PNG con paleta. Si no, va como JPEG con calidad ~75–80. Con texto baja de 124 MB a ~4 MB, unas 30 veces menos. Para cuantizar hace falta un cuantizador en el navegador: `@jsquash/png` y `@jsquash/oxipng` ya están en el proyecto, pero **no cuantizan** (oxipng solo reduce a paleta si la imagen ya tiene ≤256 colores exactos, y un texto suavizado los supera). Habría que agregar uno, por ejemplo UPNG.js o image-q (**licencias no verificadas en esta tarea**), o escribir una cuantización simple de 16 niveles de gris. La memoria (+1,7 GB) no baja con esto: viene del render y de juntar todo en memoria (`zipSync`). Habría que generar el zip por partes o liberar cada canvas, y eso **no está medido**.
2. **Texto editable con LibreOffice en el servidor** (MPL-2.0). Es lo que la gente espera de «PDF a PowerPoint» y lo que ofrece la competencia: pesa 0,6 MB y el texto se puede editar. Los costos: (a) **el archivo sale del navegador**, contra la identidad del sitio, aunque ya pasa con PDF → Word y oficina → PDF; (b) Gotenberg, que es lo que corre hoy, **no convierte a .pptx**, solo a PDF, así que haría falta un servicio LibreOffice propio con `--infilter=impress_pdf_import` (**no verificado** en el despliegue); (c) 16–19 s y CPU del servidor con 300 páginas; (d) la fidelidad visual de la importación de LibreOffice con PDF reales (fuentes, columnas) **no se midió**: solo se contaron textos.
3. Bajar a JPEG q75 sin más: es trivial y la mitad del peso, pero 65 MB sigue siendo demasiado.

**Recomendación.** La opción 1 (esfuerzo **M**; riesgo bajo, porque la imagen de las páginas de texto queda igual o más nítida) con un aviso de peso estimado antes de empezar. La opción 2 decide el dueño: es un producto distinto (privacidad, costo de servidor) y conviene que sea una salida aparte, «PowerPoint editable (en el servidor)», y no un reemplazo.

---

### 5. Comprimir PDF (solo recomprime ciertas imágenes)

**Problema medido.** El sitio solo toca imágenes de 8 bits RGB o gris, DCT o Flate **sin predictor**. Con PDF de texto devuelve el original (`pdf.md`, hallazgo 2).

**Medición** (`scripts/eval/alt/compress-pdf.ts`, `alternativas-compress-pdf.json`). Se usaron los PDF del banco y 5 archivos generados con lo que el sitio no toca. pdf.js comprobó en todas las salidas que se conservan las páginas y el texto.

| Archivo | Sitio («Recomendado») | qpdf (sin pérdida) | mupdf (sin pérdida) | Ghostscript `/ebook` |
|---|---|---|---|---|
| `large-12-photos.pdf` (54,7 MB) | **6 %**, 1,7 s | 100 % | 100 % | 8 %, 4,9 s |
| `document-images.pdf` | **31 %** | 98 % | 100 % | 114 % |
| `large-300-pages.pdf` (texto) | 100 % | 98 % | 190 % | **49 %**, 3,1 s |
| `form-sample.pdf` | 63 % | 63 % | 91 % | **49 %** |
| CMYK: foto JPEG CMYK 2400×1800 | **100 % (no la toca)** | 100 % | 100 % | **3 %**, 2,7 s |
| Flate con predictor PNG (foto) | **100 % (no la toca)** | 167 % | 100 % | **2 %** |
| Escaneo A4 de 1 bit, Flate | 100 % | 99 % | 100 % | 85 % |
| `document-images.pdf` unido 10 veces (imágenes repetidas) | 30 % | 100 % | 102 % | **16 %** |
| `document.docx` exportado con LibreOffice | 91 % | 89 % | 97 % | 100 % |
| `document.pdf`, `scan.pdf`, `form-xfa.pdf` (chicos) | 65–78 % | 68–98 % | 92–99 % | 128–293 % (agranda) |

Los porcentajes son tamaño de salida sobre entrada. El sitio nunca devuelve algo más grande que el original; las otras herramientas sí (ver la última fila).

Candidatos y licencias:
- **qpdf** (`@neslinesli93/qpdf-wasm` 0.3.0, ISC; qpdf es Apache-2.0; ya está en el proyecto para Proteger/Desbloquear). Sin pérdida: con estos archivos no gana casi nada (pdf-lib ya guarda con object streams) y con el predictor **agranda**. No sirve como solución.
- **mupdf.js** (`mupdf` 1.28.6, **AGPL-3.0-or-later**, WASM de 10,4 MB, corre en el navegador). La API JS **no expone el remuestreo de imágenes** (en `mupdf.d.ts` solo están `saveToBuffer` con opciones sin pérdida y `subsetFonts`). Con estas opciones no mejora nada y con el texto de pdf-lib duplica el tamaño. No sirve tal como está.
- **Ghostscript** (`@jspawn/ghostscript-wasm` 0.0.2, **AGPL-3.0**, Ghostscript **9.56.0**, WASM de 16,2 MB, última publicación 2022-08-25, https://github.com/jsscheller/ghostscript-wasm). Es la única que trata CMYK, el predictor, los duplicados y el PDF de texto (49 %). Sus contras: (a) agranda los PDF chicos o ya optimizados, así que habría que quedarse con el menor de los resultados; (b) 16 MB de descarga; (c) 3–5 s; (d) **versión vieja sin mantenimiento**: Ghostscript tuvo CVE graves después de la 9.56. En WASM sin sistema de archivos ni shell, el alcance de esas CVE **no se verificó**, y habría que compilar una versión actual nosotros (el script de compilación sería obligatorio por la regla de GPL/AGPL de `scripts/licenses/embedded.mjs`); (e) AGPL: aceptable con el código fuente enlazado (`docs/dependencies.md`).

**Alternativas sin librería nueva** (extender `sourceImage` en `src/lib/pdf/compress.ts`). **No están prototipadas**; el resultado de Ghostscript en las mismas filas da una idea de lo que se puede ganar:
1. **Flate con predictor PNG**: deshacer el filtro de cada fila (unas 40 líneas, el algoritmo de PNG). Ghostscript dejó ese caso en el 2 %. Lo escriben muchos programas de oficina.
2. **Imágenes repetidas**: unificar los streams idénticos (hash del contenido) antes de guardar. El caso de unir el mismo PDF 10 veces bajaría de 30 % a cerca de 16 %.
3. **CMYK**: convertir a RGB con la fórmula simple, o dejar que el navegador decodifique el JPEG CMYK. Hay riesgo de color: la conversión sin perfil ICC cambia los tonos. **No verificado** cómo decodifica cada navegador un JPEG CMYK o Adobe invertido.
4. Escaneos de 1 bit y fuentes: Ghostscript solo ganó 15 % en el de 1 bit; recomprimir a JBIG2 o CCITT es trabajo grande y no lo justifica.

**Recomendación.** Implementar las alternativas 1 y 2, y la 3 solo con un PDF CMYK real para comparar los colores. Esfuerzo **M**, riesgo bajo; no agregan dependencias. Ghostscript queda como opción que decide el dueño: «compresión fuerte» opcional, que se carga solo si se pide, con build propio de una versión actual. Esfuerzo **L**, por la compilación, la licencia y la seguridad. **No verificado:** PDF reales de oficina y de escáner (todos los de esta tabla son sintéticos).

---

### 6. Comprimir video (agranda los videos chicos)

**Problema medido.** Con los clips del banco (15–22 KB, 320×240, 2 s) la salida pesa +62 % a +252 %. El 1080p de 30 s baja 88 % (`audio-video.md`, hallazgo 1, `video.json`).

**Causa** (leída en el código; **sin medición nueva**). `src/lib/video/convert.ts:184` usa `new Quality("high" | "medium" | "low")` de mediabunny 1.62.0. En `node_modules/mediabunny/dist/modules/src/encode.js`, cuando el códec y el navegador lo permiten, esa calidad se traduce en un **cuantizador fijo**: calidad constante, sin tope de bitrate (`VIDEO_CODEC_QUANTIZER_SUPPORT`, avc 16–41). Si no lo permiten, se traduce en un **bitrate por resolución** (`computeVideoBitrate`: 3 Mbps a 1080p × (píxeles/1080p)^0,95 × factor del códec × factor de calidad). Para 320×240 en H.264 con «medium» da unos 140 kbps, y el clip original tiene ~80 kbps (20 KB en 2 s). En ningún caso se mira el bitrate del original.

**Alternativas sin librería nueva** (mediabunny ya tiene todo lo que hace falta: `Quality({ bitrate })`, y `getBitrate()` y `computePacketStats()` en la pista de entrada):
1. **Devolver el original si la salida no es más chica**, como hacen Comprimir imagen y Comprimir PDF. Hoy `CompressVideoTool` avisa «notSmaller» pero igual ofrece el archivo más grande. Esfuerzo **S**.
2. **Ponerle tope al bitrate según el original**: `bitrate = min(preset, k × bitrate_original × píxeles_salida/píxeles_entrada)` con k ≈ 0,7, pasado como `new Quality({ bitrate })`. Esfuerzo **S/M**.
3. Otro codificador (ffmpeg.wasm con x264): es GPL, más lento que WebCodecs y no está justificado por este problema. Queda descartado.

**Recomendación.** 1 + 2. **No verificado:** el efecto de 2 en la calidad visual y en el tamaño con videos reales de baja tasa (una descarga de redes sociales, por ejemplo). Hay que medirlo en Chromium con el banco de `media.ts` y, además de los clips sintéticos, un video real con licencia libre. El dueño no tiene nada que decidir.

---

### 7. OCR (candidato de `documentos.md`, sección 5)

**Situación.** tesseract.js 7.0.0 con **tessdata_best cuantizado a enteros** (`4.0.0_best_int`, `src/lib/ocr/assets.ts:7`). Nota: no es el modelo `fast`, como se pensaba en el pedido de esta tarea. Con el banco: 98,7–100 % de parecido, 0,6 s por página y +315 MB con 15 páginas (`documentos.md`, hallazgo 5).

**Medición** (`scripts/eval/alt/ocr.ts`, `alternativas-ocr.json`; tesseract.js en Node, el mismo motor WASM que usa la página):

| Imagen | best_int (sitio) | tessdata_fast |
|---|---|---|
| `ocr-es.png`, `ocr-es.tiff` (1 bit), `ocr-en.jpg` | 98,7 / 98,7 / 100 % | 98,7 / 98,7 / 100 % |
| Página densa de 60 líneas (~200 dpi) | 100 %, **6,4 s** | 100 %, **4,2 s** |
| Esa página degradada (~100 dpi, desenfoque, JPEG 40) | 99,3 %, 3,4 s | 98,6 %, 2,3 s |
| Esa página a ~70 dpi | **65,9 %** | **59,8 %** |
| La de ~70 dpi **ampliada ×2,5 antes del OCR** | **82,7 %** | 78,3 % |
| Peso del modelo de español | 2,1 MB (gz) | 1,1 MB (gz, medido con `gzip`) |

Candidatos y licencias:
- **tessdata_fast** (Apache-2.0, `LICENSE` de https://github.com/tesseract-ocr/tessdata_fast). Es 30–35 % más rápido y pesa la mitad, a cambio de algo de precisión con imágenes malas. No conviene como reemplazo: el cuello de botella con fotos malas es la resolución, no el modelo.
- **PaddleOCR / PP-OCRv5** en ONNX: el código es Apache-2.0 y las tarjetas de Hugging Face declaran Apache-2.0 (https://huggingface.co/PaddlePaddle/PP-OCRv5_server_rec). Hay envoltorios para el navegador en npm (`@gutenye/ocr-browser` 1.4.9 MIT, `ppu-paddle-ocr` 6.11.0 MIT, `esearch-ocr` 8.5.2 Apache-2.0), y `onnxruntime-web` ya está en el proyecto. **No verificado:** (a) los **datos de entrenamiento** y si permiten uso comercial, porque la tarjeta no los describe y la regla exige que lo hagan; (b) la calidad en español: el modelo general cubre chino, inglés y japonés, y el español necesita el modelo «latin»; (c) tamaño y velocidad en el navegador. No se instaló por falta de tiempo y por (a).
- ocrad.js: GPL, sin LSTM, muy inferior a Tesseract. Queda descartado.

**Recomendación.** Mantener Tesseract `best_int`. La mejora barata y medida es **ampliar las imágenes de baja resolución antes del OCR**, cuando el texto queda chico (por ejemplo, a ~300 dpi equivalentes): 65,9 % → 82,7 % (esfuerzo **S**, riesgo bajo, más tiempo solo en esas imágenes). Para evaluar PaddleOCR primero hay que aclarar la procedencia de sus datos de entrenamiento: lo decide el dueño, solo si con fotos reales Tesseract queda corto, y eso todavía no se midió.

---

### Resumen de la sección, ordenado por impacto y esfuerzo

| # | Herramienta | Qué cambiar | Evidencia | Esfuerzo | Riesgo | Librería nueva | Decide el dueño |
|---|---|---|---|---|---|---|---|
| 1 | DXF → PDF | `pushOperators` en tandas de 5.000 | Medido: 20.000–200.000 líneas pasan a funcionar (antes fallaban) | S | Bajo | No | — |
| 2 | JSON → XML | `maxNestedTags` = `MAX_DEPTH` y `try` → `invalidData` | Medido: el límite real es 98 niveles, con el arreglo 208 | S | Bajo | No | — |
| 3 | Comprimir video | Devolver el original si no achica y poner tope al bitrate según el original | Causa leída en mediabunny; **efecto no medido** | S/M | Bajo | No | — |
| 4 | Markdown → HTML | Título desde los tokens, tope o aviso de tamaño; opcional: sin DOMPurify y con HTML escapado | Medido: DOMPurify 5,9 de 7,4 s en Chromium; la variante escapada tarda ~1–2 s | S (S/M opcional) | Bajo (medio opcional) | No | Si el HTML incrustado pasa a verse como texto |
| 5 | PDF a PowerPoint | PNG con paleta en páginas de pocos colores y JPEG q75–80 en el resto; aviso de peso | Medido: 124 MB → ~4 MB (texto) | M | Bajo | Un cuantizador chico (a elegir) | — |
| 6 | OCR | Ampliar imágenes de baja resolución antes del OCR | Medido: 65,9 % → 82,7 % | S | Bajo | No | — |
| 7 | Comprimir PDF | Predictor PNG, imágenes duplicadas y CMYK en el motor propio | Cota con Ghostscript: 2–16 % en esos casos; **sin prototipo** | M | Bajo (CMYK: color) | No | — |
| 8 | PDF a PowerPoint | Salida «editable» con LibreOffice en el servidor | Medido: 0,6 MB, 16.500 textos editables, 16–19 s; fidelidad visual no medida | L | Medio (privacidad, servidor) | LibreOffice (servicio propio, no Gotenberg) | Sí: el archivo sale del navegador |
| 9 | Comprimir PDF | Ghostscript WASM como «compresión fuerte» opcional | Medido: PDF de texto 49 %, CMYK 3 %, pero agranda los chicos | L | Medio/alto (versión vieja, 16 MB) | Ghostscript (AGPL, build propio) | Sí: AGPL, descarga de 16 MB, mantenimiento |
| — | OCR | PaddleOCR (ONNX) | Sin medir; datos de entrenamiento sin aclarar | L | Alto (licencia del modelo) | Sí | Sí, solo si Tesseract queda corto con fotos reales |

## Comparación con la competencia — pendiente (21.6b)
