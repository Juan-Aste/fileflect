# Informe final de la Fase 21: evaluación de las herramientas (tarea 21.7)

Fecha: 2026-12-11. Es un resumen: **no agrega mediciones nuevas**. Cada dato remite al informe de origen en `docs/eval/` (entre paréntesis, el archivo y el número de hallazgo o la sección). La demanda sale de `docs/seo/gsc-2026-11-27/rendimiento-paginas.csv` (suma de los 5 idiomas), un único corte tomado **después** de la caída de impresiones de noviembre (`docs/seo/gsc-2026-11-27/README.md`): sirve para ordenar, no como cifra estable.

Escala (la misma de todos los informes): **bien** = hace lo que promete con archivos comunes, grandes y raros y falla con un mensaje claro; **regular** = funciona con una limitación concreta y comprobable; **mal** = falla o se vuelve inusable en un caso realista; **sin medir** = el banco no la cubre.

La Fase 22 de abajo es una **propuesta**: no está en `PLAN.md` hasta que la apruebe el dueño.

## 1. Resumen ejecutivo

- **Ninguna herramienta salió «mal»** ni dio una salida corrupta sin avisar o un cuelgue con un archivo sano ([pdf.md](pdf.md), [imagenes.md](imagenes.md), [documentos.md](documentos.md), [audio-video.md](audio-video.md), [datos-y-otros.md](datos-y-otros.md)).
- **7 salieron regular**: DXF → PDF (falla con planos de 20.000 líneas), PDF a PowerPoint (129 MB con 300 páginas), Comprimir video (agranda los videos chicos), JSON → XML (error crudo con anidado profundo), Markdown → HTML (lento con 2,8 MB), Comprimir PDF (no toca CMYK, predictor ni 1 bit) y Quitar fondo (bordes con sierra y pelo fino perdido, el problema conocido). DXF → PDF, JSON → XML, Markdown → HTML y Comprimir video se arreglan sin librería nueva, con el arreglo medido o leído en el código; PDF a PowerPoint necesita un cuantizador chico; Comprimir PDF mejora en parte con el motor propio; Quitar fondo mejora los bordes sin modelo nuevo, pero no el pelo fino ([alternativas.md](alternativas.md), «Resumen de la sección»; [quitar-fondo.md](quitar-fondo.md)).
- **El hueco más grande no es de calidad sino de medición.** Las herramientas con más demanda dependen de motores que este entorno no pudo correr: Hojas de cálculo con SheetJS 0.20.3 (JSON → Excel, Excel → CSV y Excel → JSON suman 712 impresiones, [alternativas.md](alternativas.md) tabla de las 20), Office → PDF por Gotenberg (646) y WMA/MPG/WMV por ffmpeg.wasm (305). Además, nada se midió en un celular.
- Decisiones del dueño **ya tomadas** el 2026-12-11: Lector de voz con Google WaveNet más adelante, sin código nuevo ([lector-voz.md](lector-voz.md), «Decisión del dueño»); Markdown → HTML mantiene DOMPurify; PDF a PowerPoint sin LibreOffice en el servidor ([alternativas.md](alternativas.md), «Decisiones del dueño»).

### Las 3 decisiones más importantes que quedan para el dueño

| # | Decisión | Opciones | Costo / consecuencia | Fuente |
|---|---|---|---|---|
| D1 | **Quitar fondo: ¿modo opcional «Alta calidad (nube)»?** | (a) solo mejoras sin modelo nuevo; (b) además un botón opcional con **Bria API** (o Photoroom) | (a) US$0, el pelo fino sigue mal. (b) US$0,018 por imagen (Bria); con tope de 1.000 imágenes, **≤ US$18/mes**; 100 llamadas gratis. Rompe «la foto no sale del navegador» para quien lo elija: aviso junto al botón y política de privacidad ×5. Retención de datos de Bria **sin verificar**; pago con tarjeta argentina **sin verificar** | [quitar-fondo.md](quitar-fondo.md), «Recomendación final» y «Qué tiene que decidir el dueño» |
| D2 | **¿Dónde se miden las herramientas que este entorno no puede medir?** | Un equipo o CI con SheetJS 0.20.3 instalado, Docker para levantar Gotenberg, red para bajar el modelo de Transcribir, y un celular real | Sin esto, 712 + 646 + 305 impresiones quedan en herramientas **sin calificar** y el riesgo de memoria en celulares (hasta 1,2 GB con fotos de 12 MP) sigue siendo una extrapolación. Costo: tiempo del dueño o de un job de CI; no hay servicio pago | [datos-y-otros.md](datos-y-otros.md) #4, [documentos.md](documentos.md) #1, [audio-video.md](audio-video.md) #5–6, [imagenes.md](imagenes.md) #1 |
| D3 | **Comprimir PDF: ¿«compresión fuerte» con Ghostscript (AGPL)?** | (a) solo extender el motor propio (predictor PNG, imágenes duplicadas, CMYK con PDF real); (b) además Ghostscript WASM opcional | (a) M, sin dependencia. (b) L: AGPL (aceptable con código fuente enlazado), 16 MB de descarga, el paquete es de 2022 (Ghostscript 9.56.0, con CVE posteriores sin analizar) y habría que compilar una versión actual; agranda los PDF chicos | [alternativas.md](alternativas.md) §5 |

Otras decisiones menores están marcadas en cada tarea de la sección 4.

## 2. Todas las herramientas

### 2.1 Regulares (lo más urgente primero)

| # | Familia | Herramienta | Calificación | Motivo en una línea | Informe |
|---|---|---|---|---|---|
| 1 | CAD | DXF → PDF | regular | Con 20.000 líneas **falla** con `RangeError` por `pushOperators(...ops)`; SVG y PNG del mismo plano salen | [datos-y-otros.md](datos-y-otros.md) #3 |
| 2 | PDF | PDF a PowerPoint | regular (mal con PDF largos) | 300 págs. de texto → .pptx de 129 MB y ~1,7 GB de memoria: cada página va como JPEG | [pdf.md](pdf.md) #1 |
| 3 | Imágenes | Quitar fondo | regular (problema conocido) | Sierra confirmada que crece al ampliar; la causa es la máscara binaria de 480 px; el pelo fino se pierde | [quitar-fondo.md](quitar-fondo.md), «Diagnóstico» |
| 4 | Video | Comprimir video | regular | Los videos chicos salen +3 % a +252 % más grandes; el 1080p de 30 s baja −88 % | [audio-video.md](audio-video.md) #1 |
| 5 | Datos | JSON → XML | regular | Más de 98 niveles de anidado da un error crudo de `fast-xml-builder` (`maxNestedTags` 100) | [datos-y-otros.md](datos-y-otros.md) #2, [alternativas.md](alternativas.md) §2 |
| 6 | Datos | Markdown → HTML | regular | 2,8 MB: 7,4 s en Chromium (5,9 s de DOMPurify); 20 s y +1,3 GB en Node | [datos-y-otros.md](datos-y-otros.md) #1, [alternativas.md](alternativas.md) §3 |
| 7 | PDF | Comprimir PDF | regular | Excelente con fotos (56 MB → 3,1 MB); no toca CMYK, Indexed, 1 bit ni Flate con predictor; PDF de texto → 100 % | [pdf.md](pdf.md) #2, [alternativas.md](alternativas.md) §5 |

Quitar fondo no tiene calificación en un informe de familia ([imagenes.md](imagenes.md) la pasó a 21.4); la pongo «regular» con el diagnóstico de 21.4a: funciona, con una limitación medida.

### 2.2 Sin medir, ordenadas por demanda (con lo que falta)

| Familia | Herramienta | Qué hay | Qué falta para medirla | Informe |
|---|---|---|---|---|
| Hojas | Hojas de cálculo (Convertir, Unir, Separar; también JSON → Excel, Excel → CSV, Excel → JSON: todas usan SheetJS según `src/config/tools.ts`) | `sheet.test.ts` con LibreOffice como juez; banco `hojas.ts` escrito | Correr `hojas.ts` con SheetJS 0.20.3 (`cdn.sheetjs.com` bloqueado acá; con la 0.18.5 lee 0 filas). El banco no tiene caso JSON → Excel: sumarlo | [datos-y-otros.md](datos-y-otros.md) #4 |
| Documentos | Markdown, HTML y EPUB a PDF; PDF a PDF/A | e2e con servicio simulado o real | Gotenberg real (`docker compose up gotenberg`); para PDF/A, un validador (veraPDF) | [documentos.md](documentos.md) #1 |
| Audio/video | Formatos viejos por ffmpeg.wasm (WMA, MPG, WMV, AVI, FLV…) | código en `src/lib/legacy-media/` | Archivos de esos formatos generados con ffmpeg; 305 impresiones en WMA/MPG/WMV | [audio-video.md](audio-video.md) #6, [alternativas.md](alternativas.md) 21.6b |
| Documentos | PDF → Word | por código: párrafos y títulos, hasta 300 págs., sin OCR | Un PDF de dos columnas, uno con tabla y uno con imágenes (no necesita Gotenberg) | [documentos.md](documentos.md) #4 |
| Audio | Transcribir audio | 4 e2e | Red para bajar el modelo; WER, tiempo por minuto, memoria y peso del modelo (y si se avisa antes de bajarlo) | [audio-video.md](audio-video.md) #5 |
| PDF | PDF a Excel | `tables.test.ts` con 3 PDF sintéticos | Extractos, facturas y tablas sin líneas; «la herramienta con más riesgo de "mal" sin evidencia» | [pdf.md](pdf.md), «Herramientas sin medir» |
| PDF | Editar, Firmar, Rellenar formulario | unit tests y e2e | Banco por interfaz con formularios reales (XFA híbrido, firmas, fuentes no latinas) | [pdf.md](pdf.md) |
| PDF | Proteger, Desbloquear (qpdf WASM) | unit tests y e2e | Tiempo y memoria con 100–200 MB y AES-256 | [pdf.md](pdf.md) |
| PDF | Eliminar / Extraer páginas | e2e (misma pantalla que Organizar) | Tiempo y memoria aparte | [pdf.md](pdf.md) |
| Imágenes | Recortar, Rotar, Redondear, Marca de agua, Agregar texto | unit tests y e2e | Tiempo y memoria con 12 MP y EXIF real de celular | [imagenes.md](imagenes.md) |
| Imágenes | Mejorar foto (IA solo ≤ 1 MP) | 5 e2e | Calidad ×4 frente a bicúbico con fotos reales y tiempo por megapíxel | [imagenes.md](imagenes.md) #3 |
| Imágenes | Foto carnet, Convertir SVG, Favicon | e2e | Foto real de una cara; SVG reales de diseño | [imagenes.md](imagenes.md) |
| Audio | Escuchar | voces del dispositivo | Sin banco; la parte en la nube espera la decisión ya tomada (Google, más adelante) | [audio-video.md](audio-video.md), [lector-voz.md](lector-voz.md) |
| Otros | Litofanía, Lector de QR, Base64, URL, Hash, UUID, Marca de tiempo, Mayúsculas/minúsculas, Quitar duplicados, Lorem ipsum, Color, Unidades | unit tests | Banco propio; el lector de QR necesita fotos reales | [datos-y-otros.md](datos-y-otros.md) |

### 2.3 Bien

| Familia | Herramienta | Motivo en una línea | Informe |
|---|---|---|---|
| PDF | Unir | 9/9 válidos; 600 págs. en 0,3 s (con PDF roto, mensaje genérico) | [pdf.md](pdf.md) |
| PDF | Dividir, Rotar, Organizar | 300 págs. en 0,2 s; 56 MB en ~0,15 s; rotación verificada con pdf.js | [pdf.md](pdf.md) |
| PDF | PDF a texto | 300 págs. en 0,9 s; los escaneos avisan que hace falta OCR | [pdf.md](pdf.md) |
| PDF | Numerar, Marca de agua, Recortar | Válidos en los 7 PDF; Recortar avisa que el contenido sigue en el archivo | [pdf.md](pdf.md) |
| PDF | Imágenes a PDF, Extraer imágenes | JPG/PNG con alfa válidos; extrae los JPG originales sin recomprimir | [pdf.md](pdf.md) |
| PDF / Documentos | Escanear documento (con reserva) | Arma el PDF A4; el enderezado manual solo está en e2e | [pdf.md](pdf.md), [documentos.md](documentos.md) |
| Imágenes | Convertir, Comprimir, Redimensionar, Quitar metadatos | 21/21 conversiones válidas; JPG −92 %; dimensiones exactas; GPS fuera | [imagenes.md](imagenes.md) |
| Documentos | Word, Excel, PowerPoint, ODF, RTF, TXT, CSV → PDF (con reserva) | 15/15 válidos en LibreOffice local; **Gotenberg y fidelidad visual sin medir** | [documentos.md](documentos.md) |
| Documentos | EPUB a HTML/TXT, Crear EPUB | 400 capítulos en 1,6–2,6 s; DRM y rotos con mensaje claro; sin EPUBCheck | [documentos.md](documentos.md) |
| Documentos | Imagen a texto, OCR de PDF | 98,7–100 % de parecido; 15 págs. en 8–9 s | [documentos.md](documentos.md) |
| Audio | Convertir, Recortar, Ajustar, Normalizar (con reserva), Unir | Todas las salidas válidas; WAV de 10 min hasta +1,14 GB al normalizar | [audio-video.md](audio-video.md) |
| Video | Convertir, Extraer audio, Recortar (con reserva), GIF, Velocidad (con reserva), Unir | Válidos; dos avisos de dts de ffmpeg en clips de 60 fps y MKV | [audio-video.md](audio-video.md) #3 |
| Subtítulos | Convertir, Sincronizar | 28/28 válidas; 50.000 subtítulos en 0,35 s | [audio-video.md](audio-video.md) |
| Datos | Convertir datos, formateadores, HTML → Markdown | 100.000 registros en 0,2–0,7 s (YAML 16 s); XXE y bomba de alias con mensaje claro | [datos-y-otros.md](datos-y-otros.md) |
| Comprimidos | ZIP/TAR/TAR.GZ (extraer y crear), 7z y RAR (con reserva) | zip-slip, symlink y bombas cubiertos; sin 7z/RAR grande | [datos-y-otros.md](datos-y-otros.md) #6 |
| Fuentes, 3D, CAD | Convertir fuentes, modelos 3D, DXF → SVG y PNG | 12/12 fuentes; 36/36 modelos con ida y vuelta exacta; 20.000 líneas en 0,2–1,2 s | [datos-y-otros.md](datos-y-otros.md) #7 |
| Utilidades | QR (generar), contador, comparar textos (con reserva), contraseñas | Rápidos; el banco de comparar imprime mal las líneas cambiadas | [datos-y-otros.md](datos-y-otros.md) #5 |

## 3. Hallazgos urgentes por prioridad

**Prioridad 1: fallas reales con arreglo chico y medido**
1. **DXF → PDF falla con planos grandes** (S). En tandas de 5.000 operadores pasan 20.000, 50.000 y 200.000 líneas (1,5 s), leído de vuelta con pdf.js ([alternativas.md](alternativas.md) §1).
2. **JSON → XML con error crudo** (S). `maxNestedTags: MAX_DEPTH + 2` lleva el límite de 98 a 208 niveles; con un `try` el resto sale como `invalidData` ([alternativas.md](alternativas.md) §2).
3. **Comprimir video entrega un archivo más grande** (S). Hoy avisa «notSmaller» pero igual lo ofrece; Comprimir imagen y Comprimir PDF devuelven el original ([audio-video.md](audio-video.md) #1). El tope de bitrate según el original (S/M) **no está medido** ([alternativas.md](alternativas.md) §6).

**Prioridad 2: herramientas con demanda sin calificar**
4. **Hojas de cálculo** (M, medición): 712 impresiones entre JSON → Excel, Excel → CSV y Excel → JSON, ninguna medida ([datos-y-otros.md](datos-y-otros.md) #4).
5. **Office → PDF en Gotenberg** (M, medición): 646 impresiones; un CSV de 200.000 filas tarda 14,3 s en LibreOffice local y el tope es de 90 s; fidelidad visual sin medir ([documentos.md](documentos.md) #1–2).
6. **ffmpeg.wasm** (M, medición): 305 impresiones en WMA/MPG/WMV, el camino «más frágil» y sin banco ([audio-video.md](audio-video.md) #6).

**Prioridad 3: regulares con arreglo M o con costo**
7. **PDF a PowerPoint** (M): PNG con paleta en páginas de pocos colores lleva 124 MB a ~3,9 MB (estimado con 12 páginas); la memoria (+1,7 GB) **no baja** con eso ([alternativas.md](alternativas.md) §4). Decisión ya tomada: opción 1.
8. **Quitar fondo** (S + M): isocontorno suave (b3) MAD 0,117 → 0,106, transición 2,29 → 1,0 px, 4× más rápido, redondea esquinas; matting en la banda (c3) es la mejora grande pero **empeora la única foto real** y necesita fotos reales para calibrar ([quitar-fondo.md](quitar-fondo.md), «Recomendación y esfuerzo»).
9. **Markdown → HTML** (S): título desde los tokens de marked y aviso o tope desde ~1 MB (decisión ya tomada) ([alternativas.md](alternativas.md) §3).
10. **Comprimir PDF** (M): predictor PNG e imágenes duplicadas en el motor propio, **sin prototipo** (Ghostscript dejó esos casos en 2 % y 16 %) ([alternativas.md](alternativas.md) §5).

**Prioridad 4: mensajes y detalles (S)**
11. PDF roto da «No se pudo convertir este archivo.» en Unir, Numerar, Marca de agua, Recortar, PDF a texto y PDF a PowerPoint, en vez de «dañado» ([pdf.md](pdf.md) #3).
12. M4A cortado dice «no tiene pista de audio» ([audio-video.md](audio-video.md) #4); Crear EPUB con HTML sin contenido muestra el texto de JSON/YAML «comillas, comas y llaves» ([documentos.md](documentos.md) #3).
13. OCR: ampliar las imágenes de baja resolución antes del OCR sube el parecido de 65,9 % a 82,7 % ([alternativas.md](alternativas.md) §7).
14. Convertir a PNG siempre sale RGBA (JPG de 177 KB → PNG de 1,39 MB); cuánto ahorraría RGB **no se midió** ([imagenes.md](imagenes.md) #2).
15. Archivos vacíos: el banco no leyó el aviso en Comprimir/Redimensionar imagen, Crear EPUB e Imagen a texto; por código existe «El archivo está vacío». **No verificado en pantalla** ([imagenes.md](imagenes.md) #4, [documentos.md](documentos.md) #3).

## 4. Propuesta de Fase 22

Cada tarea es de ~1 h (una ejecución). Las marcadas **⏸ depende de D1/D2/D3** no se empiezan hasta que el dueño decida. Ninguna agrega dependencias salvo donde se dice. Todas terminan con lint, typecheck, unit y e2e de lo tocado en verde y su entrada en PROGRESS.md; si tocan textos, en los 5 idiomas (`messages/*.json`).

### Bloque A: arreglos chicos y medidos (sin decisiones pendientes)

- **22.1 [sonnet] DXF → PDF en tandas.** S · sin costo · decide: nada.
  Archivos: `src/lib/cad/pdf.ts` (línea 81) y un test con 50.000 líneas. Acepta: 20.000 y 50.000 líneas dan PDF que pdf.js lee con todas las operaciones; `run.ts cad` sin `RangeError`. Bajar `MAX_DXF_POINTS` queda para cuando se mida en el navegador.
- **22.2 [sonnet] JSON → XML: `maxNestedTags` y error limpio.** S · sin costo · decide: nada.
  Archivos: `src/lib/data/xml.ts`, `src/lib/data/format.ts`, `src/lib/data/xml.test.ts`. Acepta: 150 niveles → XML válido; 250 niveles → `invalidData`; `rare-nested.json` del banco con `cleanError: true`.
- **22.3 [sonnet] Comprimir video devuelve el original si no achica.** S · sin costo · decide: nada.
  Archivos: `src/components/tools/video/CompressVideoTool.tsx` y su e2e. Acepta: con `video.webm` y `video.mkv` del banco la descarga es el original y el aviso lo dice; el 1080p sigue achicando.
- **22.4 [sonnet] Markdown → HTML: título desde los tokens y aviso desde ~1 MB.** S · sin costo · decide: nada (decidido el 2026-12-11).
  Archivos: `src/lib/markup/markdown.ts` (lexear una sola vez, `parser(tokens)`), `src/components/tools/markup/MarkdownTools.tsx`, textos ×5. Acepta: misma salida que hoy en los tests; `large.md` sin el `DOMParser` del título; aviso visible con un archivo de más de 1 MB; volver a correr `scripts/eval/alt/markdown.ts`.
- **22.5 [sonnet] Mensajes de archivo roto.** S · sin costo · decide: nada.
  Archivos: `src/lib/pdf/client.ts` (revisar o mapear a `fileDamaged` en Unir, Numerar, Marca de agua, Recortar, PDF a texto y PDF a PowerPoint), detección de M4A cortado en `src/lib/audio/`, mensaje propio en Crear EPUB (`src/components/tools/ebook/CreateEpubTool.tsx`), textos ×5. Acepta: los rotos del banco de PDF y audio dicen «dañado o incompleto»; e2e de archivos rotos en verde.
- **22.6 [sonnet] OCR: ampliar imágenes de baja resolución.** S · sin costo · decide: nada.
  Archivos: `src/lib/ocr/text.ts` o `client.ts` (donde se prepara la imagen) y su test. Acepta: con `scripts/eval/alt/ocr.ts`, la página de ~70 dpi pasa de 65,9 % a ≥ 82 % y las de 200 dpi no empeoran ni tardan más.
- **22.7 [opus] Quitar fondo: isocontorno suave (b3) en `cutAlpha`.** S · sin costo · decide: nada.
  Archivos: `src/lib/bg-remove/cutout.ts`, test nuevo de `cutAlpha`, `paint.test.ts`. Acepta: `fondo-mejoras.ts` da MAD de borde ≤ 0,106 y transición ~1 px de media en modo Personas, como en 21.4a; e2e de Quitar fondo en verde; captura antes/después del cuadrado (esquinas) y de `person-1920`.

### Bloque B: regulares de esfuerzo M (decisiones ya tomadas)

- **22.8 [sonnet] PDF a PowerPoint: elegir el cuantizador.** S · sin costo · decide: nada (la regla de licencias decide).
  Verificar las licencias de UPNG.js e image-q (no verificadas en 21.6a) o prototipar una cuantización propia de 16 grises en `scripts/eval/alt/pptx.ts`. Acepta: elección escrita en `docs/eval/alternativas.md` con licencia citada y KB por diapositiva medidos.
- **22.9 [opus] PDF a PowerPoint: formato por página.** M · sin costo · decide: nada · depende de 22.8.
  Archivos: `src/lib/pdf/pptx.ts`, `src/components/tools/PdfToPowerPointTool.tsx`, `pptx.test.ts`. Pocos colores (contados en una miniatura) → PNG con paleta; resto → JPEG ~75–80. Acepta: `large-300-pages.pdf` en el banco `pdf-imagenes` da un .pptx de un orden de magnitud menos que 129 MB; las fotos no empeoran a la vista (captura).
- **22.10 [sonnet] PDF a PowerPoint: aviso de peso y memoria.** S/M · sin costo · decide: nada · después de 22.9.
  Aviso del peso estimado antes de empezar (textos ×5) y medir si liberar cada canvas o armar el zip por partes baja los +1,7 GB (hoy **no medido**). Acepta: aviso visible en e2e; memoria del banco anotada antes y después.
- **22.11 [opus] Comprimir PDF: Flate con predictor PNG.** M · sin costo · decide: nada.
  Archivos: `src/lib/pdf/compress.ts` (`sourceImage`), `compress.test.ts`. Acepta: el PDF «Flate con predictor PNG (foto)» de `scripts/eval/alt/compress-pdf.ts` baja de 100 %; el resto de la tabla no empeora y nunca agranda.
- **22.12 [sonnet] Comprimir PDF: imágenes repetidas.** S/M · sin costo · decide: nada.
  Unificar streams idénticos por hash antes de guardar. Acepta: `document-images.pdf` ×10 baja de 30 % (cota de Ghostscript: 16 %). CMYK queda fuera hasta tener un PDF CMYK real para comparar colores.
- **22.13 [sonnet] Comprimir video: tope de bitrate según el original.** S/M · sin costo · decide: nada · después de 22.3.
  Archivos: `src/lib/video/convert.ts`, `src/lib/video/options.ts`. `new Quality({ bitrate })` con `min(preset, k × bitrate original × píxeles)`. Acepta: banco `video` sin salidas mayores que la entrada y un video real con licencia libre medido (tamaño y captura).

### Bloque C: medir lo que falta (sin servicios pagos)

- **22.14 [sonnet] Banco de ffmpeg.wasm.** M · sin costo · decide: nada.
  Archivos: `scripts/eval/families/` (familia nueva en `run-browser.ts`), `docs/eval/audio-video.md`. WMA, MPG, WMV, AVI, FLV y 3GP generados con ffmpeg, más uno grande. Acepta: JSON en `docs/eval/resultados/` y calificación con motivo.
- **22.15 [sonnet] Banco de PDF → Word.** S · sin costo · decide: nada.
  Tres PDF generados (dos columnas, tabla, imágenes) contra `src/lib/server/pdf-to-docx.ts` en Node. Acepta: JSON y calificación en `docs/eval/documentos.md`.
- **22.16 [sonnet] Banco de PDF a Excel, Proteger y Desbloquear.** M · sin costo · decide: nada.
  Tablas sin líneas y extracto generado; qpdf con 100–200 MB y AES-256. Acepta: JSON y calificación en `docs/eval/pdf.md`.
- **22.17 [sonnet] Banco por interfaz de Editar, Firmar y Rellenar.** M · sin costo · decide: nada.
  Acepta: JSON y calificación en `docs/eval/pdf.md`.
- **22.18 [sonnet] Arreglos del banco.** S · sin costo · decide: nada.
  `text-diff` imprime `changed` y compara contra un parche conocido; JSON de tabla en la raíz para JSON → TOML; caso JSON → Excel en `hojas.ts`; captura de lo que muestra la página con archivos vacíos (cierra el punto 15).

### Bloque D: depende de decisiones pendientes

- **22.19 [sonnet] Correr el banco de Hojas de cálculo.** M · sin costo · **⏸ D2** (equipo o CI con SheetJS 0.20.3).
  Acepta: `docs/eval/resultados/hojas.json` con 1.000.000 y 2.000.000 de celdas, fórmulas y fechas; calificación en `docs/eval/datos-y-otros.md`.
- **22.20 [sonnet] Gotenberg real.** M · sin costo de servicio · **⏸ D2** (Docker).
  `oficina.ts` contra Gotenberg, Markdown/HTML/EPUB → PDF, PDF/A con veraPDF, 5–10 documentos con licencia libre comparados con captura. Acepta: calificaciones en `docs/eval/documentos.md`.
- **22.21 [sonnet] Transcribir audio.** S/M · sin costo · **⏸ D2** (red para el modelo).
  WER, tiempo por minuto, memoria y peso del modelo; ver si se avisa antes de bajarlo. Acepta: calificación en `docs/eval/audio-video.md`.
- **22.22 [sonnet] Medición en un celular.** M · sin costo · **⏸ D2** (dispositivo real).
  Fotos de 12 MP, WAV largo, 1080p, PDF a PowerPoint y Markdown → HTML. Acepta: tabla de memoria y si la pestaña se cierra, en `docs/eval/`.
- **22.23 [opus] Quitar fondo: banco de fotos reales con máscara.** M · sin costo · **⏸ decisión menor**: de dónde salen las fotos (propias del dueño o CC0 con procedencia verificable; acá no se alcanzaron).
  Requisito de 22.24. Acepta: ≥ 10 fotos con licencia y máscara, sumadas a `fondo-mejoras.ts`.
- **22.24 [opus] Quitar fondo: matting en la banda (c3) calibrado.** M (2–3 días según 21.4a: partirla en 2–3 ejecuciones al aprobarla) · sin costo · después de 22.23.
  Archivos: worker de export (`exportImage`), `cutout.ts`. Acepta: mejora la media **y** no empeora ninguna foto real frente a b3; memoria a 40 MP medida.
- **22.25 [opus] Quitar fondo en la nube: ruta del servidor.** M · **⏸ D1** · costo: US$0,018 por imagen (Bria), tope sugerido 1.000/mes ≈ US$18.
  Ruta `/api/...` copiando el patrón de `/api/tts`: clave en el servidor, token, límites por IP, tope mensual atómico en MongoDB, sin guardar ni registrar la foto; tests con servidor falso. Antes, el dueño crea la cuenta, lee términos y privacidad del proveedor y prueba la tarjeta.
- **22.26 [sonnet] Quitar fondo en la nube: botón, aviso y privacidad.** S/M · **⏸ D1** · después de 22.25.
  Botón opcional, aviso «Tu foto se envía a <proveedor>», política de privacidad ×5, e2e con servidor falso.
- **22.27 [opus] Comprimir PDF «fuerte» con Ghostscript.** L (varias ejecuciones) · **⏸ D3** · sin costo de servicio, 16 MB de descarga.
  Build propio de una versión actual, carga solo si se pide, quedarse con el menor resultado, script de compilación por la regla de AGPL (`scripts/licenses/embedded.mjs`).
- **22.28 [sonnet] Verificación final de la Fase 22.** S · sin costo.
  CI completo, volver a correr las familias del banco que se tocaron, actualizar las calificaciones de `docs/eval/` y resumen en PROGRESS.md.

### Candidatos que no entran en la propuesta (decide el dueño si suben)

- **CSV → PDF en el navegador** (M): sacaría el tope de 15 MB y la subida en la tercera página con más impresiones (280) ([alternativas.md](alternativas.md), candidato 4). Es un cambio de producto: decide el dueño.
- **Texto «el archivo no se sube y no hay límite diario»** en las 16 herramientas locales de la tabla de las 20 (S) ([alternativas.md](alternativas.md), candidato 3): necesita que el dueño apruebe el texto.
- **PNG sin alfa cuando la imagen es opaca** (S): primero medir cuánto ahorra ([imagenes.md](imagenes.md) #2).
- Resolución/calidad en Convertir video (revisar primero lo que ya existe), salida EOT en fuentes (prioridad baja), PaddleOCR (datos de entrenamiento sin aclarar), BEN3 (21.4b recomienda no por ahora), `WORK_SIDE` 960 en Quitar fondo (3,6× más lento; solo si no hay modelo ni nube).
- **Lector de voz**: nada de código. Pendiente del dueño: cuenta de Google Cloud, tarjeta (ver el prepago), clave en Railway según `docs/tts-nube.md`, con `TTS_MONTHLY_CHAR_LIMIT` debajo de la capa gratis ([lector-voz.md](lector-voz.md)).

**Cuenta**: 28 tareas (22.1–22.28); 19 se pueden empezar sin esperar decisiones (bloques A, B y C y la 22.28); 9 dependen de D1, D2, D3 o del banco de fotos (bloque D). Ninguna usa servicios pagos salvo 22.25–22.26.

## 5. Lo que no se pudo verificar y límites del banco

**Límites del banco** (por qué hay «sin medir»):
- **Sin celular**: toda la memoria es el pico de Chromium de escritorio en un contenedor; los riesgos de 1,2 GB (12 MP), 1,14 GB (WAV de 10 min) y 1,7 GB (PDF a PowerPoint) son extrapolaciones ([imagenes.md](imagenes.md) #1, [audio-video.md](audio-video.md) #2, [pdf.md](pdf.md) #1).
- **Sin Gotenberg** (no hay Docker): oficina → PDF se midió con LibreOffice local; Markdown/HTML/EPUB → PDF y PDF/A no ([README.md](README.md), «Oficina y libros»).
- **SheetJS bloqueado**: `cdn.sheetjs.com` da 403; con la 0.18.5 el motor lee 0 filas ([datos-y-otros.md](datos-y-otros.md) #4).
- **Sin red para modelos**: Transcribir audio no se midió ([README.md](README.md), «Audio, video y Quitar fondo»); MediaPipe real no corre en Node, el modo Personas usó una máscara ideal ([quitar-fondo.md](quitar-fondo.md)).
- **Archivos sintéticos**: PDF, videos, audios y escenas de Quitar fondo son generados; la única foto real es `person.jpg` con referencia aproximada; sin 7z/RAR grande ni formatos de ffmpeg.wasm.
- **Sin calidad percibida**: no hay SSIM, VMAF ni comparación auditiva; en oficina → PDF no hay fidelidad visual; Crear EPUB sin EPUBCheck.
- El banco corrió audio/video con la interfaz en inglés, y en los casos con error `ms` incluye la espera del banco ([README.md](README.md)).

**No verificado** (consolidado):
- Mensaje de archivo vacío en pantalla (Comprimir/Redimensionar imagen, Crear EPUB, Imagen a texto) y el genérico de JSON → XML en pantalla ([imagenes.md](imagenes.md) #4, [documentos.md](documentos.md) #3, [datos-y-otros.md](datos-y-otros.md) #2).
- DXF → PDF y la variante en tandas en Chromium; 200.000 líneas en un celular ([alternativas.md](alternativas.md) §1).
- Efecto del tope de bitrate en Comprimir video con videos reales; los avisos de dts con clips reales ([alternativas.md](alternativas.md) §6, [audio-video.md](audio-video.md) #3).
- Memoria real del DOM de DOMPurify en Chromium; lexear una sola vez en Markdown → HTML ([alternativas.md](alternativas.md) §3).
- Licencias de UPNG.js e image-q; memoria de PDF a PowerPoint con zip por partes; fidelidad de la importación de LibreOffice ([alternativas.md](alternativas.md) §4).
- Comprimir PDF con PDF reales de oficina y de escáner; decodificación de JPEG CMYK en cada navegador; alcance de las CVE de Ghostscript 9.56 en WASM ([alternativas.md](alternativas.md) §5).
- Calidad visual de AVIF/WEBP y del nivel «Fuerte» de Comprimir imagen; calidad de Mejorar foto ([imagenes.md](imagenes.md)).
- OCR en pt y fr, fotos reales y escritura a mano; datos de entrenamiento de PaddleOCR ([documentos.md](documentos.md) #5, [alternativas.md](alternativas.md) §7).
- Quitar fondo: pago con tarjeta argentina y retención de datos de Bria, Pixelcut, Slazzer, Picsart y Cloudinary; precio y fin de vida de Nova Canvas; tarjetas de RMBG-1.4/3.0; nada se probó con fotos ([quitar-fondo.md](quitar-fondo.md), «Qué no se pudo verificar»).
- Lector de voz: precio oficial y voces de Azure, monto del prepago de Google para Argentina, cuotas de Cloud TTS, calidad en es-AR/pt-BR, IVA a servicios digitales ([lector-voz.md](lector-voz.md), «No verificado»).
- Competencia: si exigen cuenta, límites de Smallpdf e iLovePDF, precios de Smallpdf y CloudConvert, marca de agua ([alternativas.md](alternativas.md), 21.6b «No verificado»).
- La demanda sale de un solo corte de Search Console posterior a la caída de noviembre: con datos nuevos el orden puede cambiar.
