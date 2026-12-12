# Evaluación de Documentos de oficina, libros electrónicos y OCR (tarea 21.3c)

Fecha: 2026-12-11. Es investigación: no se cambió el código del sitio. La evidencia sale de:

- `docs/eval/resultados/oficina.json`: 18 archivos pasados por **LibreOffice 24.2 local** (`soffice --headless`, el mismo motor y el mismo tope de 90 s que la ruta `/api/convert/document`; **no mide Gotenberg**, ver `docs/eval/README.md`).
- `docs/eval/resultados/libros.json`: EPUB → HTML/TXT (7 libros) y Crear EPUB (6 entradas) con Chromium contra el sitio compilado.
- `docs/eval/resultados/ocr-escaneo.json`: Imagen a texto (9 archivos), OCR de PDF (5 PDF × 2 salidas) y Escanear documento (5 fotos) con Chromium. `pdf-imagenes.json` (PDF a PowerPoint, Extraer imágenes) ya se usó en `docs/eval/pdf.md`.
- El código (`src/app/api/convert/document/route.ts`, `src/lib/server/{gotenberg,pdf-to-docx}.ts`, `src/lib/ebook/*`, `src/lib/ocr/*`, `src/config/limits.ts`) y los e2e `gotenberg-tools`, `ebook-tools`, `ocr-tools` y `scan-tools`.
- Archivos de prueba: los que arma `scripts/eval/fixtures.ts` (los grandes se generan en cada corrida) y los de `tests/fixtures/eval/`.

Escala (la misma de 21.3a y 21.3b): **bien** = hace lo que promete con archivos comunes, grandes y raros y falla con un mensaje claro; **regular** = funciona pero con una limitación concreta y comprobable; **mal** = falla o se vuelve inusable en un caso realista; **sin medir** = el banco no la cubre (se dice qué hay y qué falta).

Caveats generales: el validador de oficina comprueba que el PDF **abre con pdf.js, cuenta páginas y tiene texto**; **no mide fidelidad visual** (tipografías, tablas, imágenes, saltos de página frente a Word). En libros comprueba estructura y cantidad de capítulos; en OCR mide el **parecido (Levenshtein)** contra el texto que se renderizó al generar la imagen, con texto limpio, no con fotos reales de documentos. Los tiempos del OCR son «en frío» (cada caso abre un navegador limpio y carga el motor), y la memoria es el pico de todos los procesos de Chromium de escritorio en un contenedor, sirve para comparar y no como medida absoluta.

## Resumen

| Herramienta | Calificación | Motivo en una línea |
|---|---|---|
| Word, Excel, PowerPoint, OpenDocument, RTF, TXT y CSV → PDF (portada, `/api/convert/document`) | bien (con reserva) | 15/15 archivos sanos dan PDF válido con texto (Word de 125 págs. en 1,6 s, Excel de 50.000 filas en 3 s); los dos rotos fallan con `conversionFailed`. **Gotenberg y la fidelidad visual no se midieron** |
| PDF → Word (`pdfToDocx`) | regular | Banco `pdfword` (22.15): conserva el 100 % de las palabras (300 págs. de texto en 1,2 s) pero **junta cada tabla en un solo párrafo, mezcla las dos columnas línea a línea y descarta las imágenes**; los escaneos dan `pdfHasNoText`. Sirve para texto corrido, no para maquetados |
| Markdown a PDF (`markdown-to-pdf`), HTML a PDF (`html-to-pdf`) | sin medir | Necesitan Gotenberg (Chromium); 5 e2e con servicio simulado o real, sin banco |
| PDF a PDF/A (`pdf-to-pdfa`) | sin medir | Gotenberg (LibreOffice); e2e comprueba PDF/A-1b y mismas páginas; sin validador (veraPDF) |
| EPUB a HTML o TXT (`epub-converter`) | bien | 400 capítulos en 1,6 s; DRM, cortados, sin container y con entidades XML dan mensaje claro |
| Crear EPUB (`create-epub`) | bien | EPUB 3 válido (mimetype primero) con Markdown, HTML y TXT; 400 capítulos en 2,6 s (+249 MB); dos mensajes de error a revisar (hallazgo 3) |
| EPUB a PDF (`epub-to-pdf`) | sin medir | Lee el libro en el navegador e imprime con Gotenberg; DRM/dañado se frenan antes de subir (e2e); sin banco |
| Imagen a texto (`image-to-text`) | bien | 98,7 %–100 % de parecido en es, en, chino y TIFF de 1 bit; página densa de 60 líneas en 4,9 s; imágenes de baja resolución (~70 dpi) se amplían antes del OCR (22.6: 21,4 % → 82,5 %); sin texto, rotos y vacío con mensaje claro |
| OCR de PDF (`ocr-pdf`) | bien | 15 págs. escaneadas en 8–9 s (+315 MB), 97,5 % de parecido; tope 100 págs. antes de empezar; PDF con texto y rotos con mensaje claro |
| Escanear documento (`scan-document`) | bien (con reserva) | Arma el PDF A4 con todas las fotos sanas (12 MP en 1,9 s); la calidad del enderezado manual solo está en e2e |

## Hallazgos concretos, lo más urgente primero

Nada salió **mal** ni se encontró una salida corrupta, un cuelgue o un resultado que falte sin avisar. Lo que sigue son riesgos y puntos a revisar, no fallas.

### 1. Gotenberg sin medir: la mitad de las herramientas de documentos depende de él
- Word, Excel, PowerPoint, OpenDocument, RTF, TXT, CSV, Markdown, HTML, PDF/A y EPUB a PDF pasan por un servicio aparte (`GOTENBERG_URL`, `src/lib/server/gotenberg.ts`) con tope de 95 s en el cliente (90 s del lado de Gotenberg). El entorno de esta fase no tiene Docker, así que se midió el **motor** (LibreOffice) y no la cola, el salto HTTP, el arranque en frío del servicio ni la memoria de la instancia.
- Dato que sí sirve para dimensionarlo: un CSV de **200.000 filas (7,1 MB)** tarda **14,3 s** en LibreOffice local y genera **3.774 páginas / 10,5 MB** (+231 MB de memoria). Una hoja de 50.000 filas: 3 s y 926 págs. Con el tope de 15 MB de archivo para el plan gratis (`limits.ts`: `serverMaxFileBytes`) un CSV o Excel un poco más grande, o una presentación con muchas imágenes, puede acercarse a los 90 s; **no hay datos con presentaciones pesadas ni con documentos con imágenes**.
- Falta: correr `scripts/eval/families/oficina.ts` contra un Gotenberg real (con la receta de `docs/eval/README.md`) y agregar PowerPoint con fotos grandes y un Word de 500 páginas con imágenes.

### 2. Fidelidad visual de oficina → PDF: no medida
- El validador solo confirma que el PDF abre, tiene páginas y texto. Un Word con tablas, columnas, encabezados, fuentes que no están instaladas (Calibri, Arial) o un PowerPoint con SmartArt puede salir con otro aspecto que en Microsoft Office; eso es propio de LibreOffice y no se vio con los archivos de prueba porque son simples (1–2 páginas con texto).
- Falta: 5–10 documentos reales redistribuibles (plantillas con licencia libre) y comparar a ojo con capturas. Para 21.6, ver si el servicio ya tiene las fuentes métricamente compatibles (Liberation, Carlito, Caladea) instaladas, algo que no se pudo comprobar sin el servicio.

### 3. Dos mensajes poco claros en Crear EPUB (el primero, arreglado en la Fase 22.5, 2026-12-11)
- **Después del arreglo:** un HTML sin contenido lanza el código nuevo `noBookContent` («No encontramos texto para el libro…», ×5 idiomas) en vez de `invalidData`; test unitario y e2e. El segundo punto (archivo vacío) quedó verificado en pantalla en 22.18. Lo que sigue es el hallazgo original.
- Un HTML con solo `<script>` (`script-only.html`) muestra «No pudimos leer el contenido. Revisa que el formato sea válido (comillas, comas y llaves).» (`messages/es.json:215`, clave `invalidData`): es el texto de los formatos de datos (JSON/YAML), no corresponde a un libro. Es un caso raro, pero el mensaje confunde.
- Un `.md` vacío (0 bytes): el banco no encontró el botón «Crear EPUB» y esperó 5 s. Por el código, el selector de archivos rechaza los archivos vacíos con «El archivo está vacío» (`shell/state.ts:42`, `FileList.tsx:117`). **Verificado en pantalla en 22.18** (`capturas/vacio-create-epub.png`: «empty.md: El archivo está vacío.»); el banco no leía ese aviso, por eso lo dio por faltante. Criterio original: no se debe dar por faltante hasta mirar una captura (igual criterio que en `docs/eval/imagenes.md`).

### 4. PDF → Word: conserva el texto, pierde la maqueta (medido en 22.15)
- `pdfToDocx` (`src/lib/server/pdf-to-docx.ts`) extrae el texto con pdf.js y rehace párrafos y títulos con la librería `docx`; hasta **300 páginas**, una página de Word por página del PDF. No hace OCR (un PDF escaneado da el error `pdfHasNoText`, que se muestra al usuario) y la propia herramienta avisa que simplifica columnas, tablas e imágenes.
- Banco `pdfword` (`scripts/eval/families/pdfword.ts`, resultados en `docs/eval/resultados/pdfword.json`): corre `pdfToDocx` en Node sobre PDF generados (`tests/fixtures/eval/pdfword/`) y abre el `.docx` con JSZip. Mide palabras del PDF presentes en el Word, párrafos, tablas reales, imágenes y orden de columnas. **No mide cómo se ve en Microsoft Word**, solo el XML.
- Resultados: texto simple (3 págs.) y 300 págs. de texto denso (247.500 palabras): 100 % de las palabras, 1,2 s para las 300. **Dos columnas** (2 págs.): 100 % de las palabras pero **mezcladas** (95 cambios de lado en 96 marcas): una línea de la izquierda, una de la derecha, y así. **Tabla** de 4 × 20 con líneas: las 21 filas quedan en **un solo párrafo** (sin tabla de Word, sin saltos entre filas). **Imágenes** (3 fotos): el Word sale con **0 imágenes**; solo queda el texto. **Escaneo**: `PdfHasNoTextError` (no es `ConversionError`, pero la ruta lo traduce al aviso «sin texto»).
- Motivo de la calificación «regular»: es útil si el PDF es texto corrido; en cuanto hay columnas, tablas o fotos el resultado exige rehacer el documento a mano, aunque la página lo avisa. Las mejoras posibles (agrupar por columnas con `text-layout.ts`, filas con tabs o tablas de `docx`, incrustar las imágenes) son tareas aparte que decide el dueño; no se agregaron a la fase.

### 5. OCR: memoria y alcance
- OCR de 15 páginas: **+315–326 MB** de memoria y 8–9 s (≈0,6 s por página, extrapolando linealmente 100 páginas serían ~1 min, **no medido**). El tope es 100 páginas (`OcrPdfTool.tsx:21`) y se avisa antes de empezar (e2e «more than 100 pages is refused before any OCR»).
- Idiomas: es, en, pt, fr y chino simplificado (`text.ts:8`), con modelo `tessdata_best` entero (4.0.0_best_int). Se midieron es, en y chino; **pt y fr no tienen medición** (solo el mismo motor). No hay japonés, coreano, árabe, ruso ni alemán.
- Fotos reales (inclinadas, con sombra, de celular) y escritura a mano: **no medidas**. El e2e usa un JPG inclinado y con ruido generado, no un documento real. Tesseract no reconoce escritura manuscrita bien por diseño; no se probó.
- Un PNG de 0 bytes en Imagen a texto quedó como «la página no ofrece el botón»: igual que en el hallazgo 3, el código lo frena con «El archivo está vacío»; verificado en pantalla en 22.18 (`capturas/vacio-image-to-text.png`).

### 6. Aviso engañoso menor en OCR de PDF
- OCR de PDF con un PDF que ya tiene texto: la salida «PDF con texto» responde «Todas las páginas de este PDF ya tienen texto: se puede buscar sin OCR. Usa “PDF a texto”.» (claro), pero la salida `.txt` sí lo procesa (197 caracteres en `document.pdf`). Son dos comportamientos distintos para el mismo archivo y conviene confirmar que es a propósito (el `.txt` extrae el texto digital sin OCR).

## Detalle por herramienta

### Oficina → PDF (LibreOffice local)
- **Comunes (12 archivos)**: DOCX, DOC, ODT, RTF, XLSX (dos), XLS, ODS, PPTX, ODP, CSV de 64 bytes y TXT con caracteres raros (`rare-unicode.txt`, 2.920 B). Todos dan PDF válido con texto en 0,3–0,9 s (la primera conversión tarda 0,7 s por arrancar LibreOffice); 1–2 páginas.
- **Grandes (generados)**: Word de 6.000 párrafos → 125 págs., 1,6 s (18 KB → 1,1 MB); Excel de 50.000 filas → 926 págs., 3,1 s (+13 MB); CSV de 200.000 filas → 3.774 págs., 14,3 s (+231 MB). Todos válidos.
- **Rotos**: basura con extensión `.docx` (1 KB) y `.docx` cortado (2,8 KB) → `ConversionError: conversionFailed` en 0,3–0,5 s (error limpio; la ruta lo devuelve como `conversionFailed`, no como «dañado»: mensaje menos específico que el de las otras familias).
- **Vacío (0 bytes)**: el motor devuelve un PDF de 1 página en blanco; en el sitio no llega porque el selector rechaza archivos vacíos (`checkInputs`), como confirma `FileRow.tsx:95`. Solo es un riesgo para quien llame a la API directo.
- Faltan: contraseña (documento cifrado), macros (la ruta tiene LibreOffice sin macros, no verificado), XLSX con fórmulas que dependen de funciones de Excel, fuentes ausentes, PowerPoint con fotos.

### EPUB → HTML / TXT
- Libro común (3 KB) y EPUB 2: ~0,6 s, salidas válidas. **400 capítulos (257 KB → 4,4 MB de HTML)**: 1,6 s y +209 MB de memoria (TXT: 1,4 s, +159 MB); las 400 menciones de «Capítulo» están en la salida. Tope por código: 300 MB desempaquetados y 5.000 entradas (`EPUB_LIMITS`).
- Con DRM: «Este libro tiene DRM (protección anticopia): no se puede convertir…»; cortado, sin container y con entidades XML (XXE, «billion laughs»): «El archivo está dañado o incompleto. Prueba con otra copia.» Todos con mensaje legible en menos de 0,35 s.
- Falta: libros reales de Project Gutenberg o Standard Ebooks (CC0 o dominio público; el banco usa EPUB generados), con imágenes grandes, fuentes incrustadas y formatos raros (EPUB con SVG, MathML).

### Crear EPUB
- Markdown, HTML y TXT → EPUB 3 con `mimetype` primero, un capítulo cada uno; 400 capítulos desde un Markdown de 2,9 MB → 278 KB en 2,6 s (+249 MB). Estructura validada por el banco; **no se pasó por EPUBCheck** (el validador oficial no está en el entorno: es la prueba que falta para darlo por compatible con Kindle, Apple Books y Kobo).

### Imagen a texto
- PNG de 14,7 KB en español: **98,7 %** de parecido en 1,0 s; JPG inglés 100 %; TIFF de 1 bit 98,7 %; chino 100 % (la corrección `cleanOcrText` quita espacios entre ideogramas). Página de 60 líneas (511 KB): 100 % en 4,9 s, +183 MB.
- Fase 22.6: si la imagen mide hasta 1.500 px y las líneas de texto son diminutas (banda de tinta < 7 px), se amplía hasta ×3 antes del OCR (`estimateLineHeight`/`ocrEnlargeFactor` en `src/lib/ocr/text.ts`). Con `scripts/eval/alt/ocr.ts` (ahora con los mismos parámetros que la página): la página de ~70 dpi pasa de 21,4 % a 82,5 % (×1,8); las de ~100 y 200 dpi y las imágenes del banco no se tocan (mismo parecido y mismo tiempo). Sigue sin medirse con fotos reales.
- Imagen sin texto: «No se encontró texto en la imagen. Prueba con una foto más nítida o elige otro idioma.»; PNG cortado y basura: «El archivo está dañado o incompleto.»

### OCR de PDF
- Escaneo de 3 págs.: PDF con texto en 3,3 s (+241 MB) y `.txt` en 2,3 s; el e2e confirma que conserva páginas e imágenes y que la página digital queda sin tocar. Escaneo de 15 págs.: 15/15 con texto, 9,1 s (PDF) u 8,0 s (`.txt`, parecido 97,5 %).
- Cortado y basura: «El archivo está dañado o incompleto.» en 0,5–1,3 s.

### Escanear documento
- Con las esquinas que propone la página (sin arrastrarlas): `ocr-en.jpg`, `photo.jpg` y una hoja de 12 MP dan **un PDF A4 horizontal** (842×595 pt) en 0,85–1,9 s (+54 a +221 MB). La calidad del enderezado manual (arrastrar esquinas, blanco y negro, dos fotos → dos páginas) la cubre `scan-tools.spec.ts` y compara líneas de texto; no hay medición con fotos reales de documentos torcidos.
- JPG cortado: «El archivo está dañado o incompleto.»; vacío: «El archivo está vacío.» (este sí lo leyó el banco).

## Para el dueño y para 21.6 / Fase 22
- Nada urgente: ninguna herramienta de esta familia salió **mal**.
- Lo que más pesa en la decisión: **medir Gotenberg de verdad** (hallazgo 1) y **la fidelidad de Word/PowerPoint → PDF** (hallazgo 2) porque son lo que la gente busca en estas categorías; con el banco actual solo se sabe que el motor no se cae.
- Candidatos baratos: cambiar el mensaje de HTML sin contenido en Crear EPUB (hallazgo 3), ver con una captura qué muestra la página con un archivo vacío, y probar PDF → Word con tres PDF distintos (hallazgo 4).
- Para 21.6: comparar con alternativas solo si algo sale regular; hoy lo único candidato es OCR (medir con documentos reales contra el modelo `fast` y con PaddleOCR/otros motores de licencia apta) y la fidelidad de PDF → Word. Además, **«Hojas de cálculo» (`document-sheets`) no está asignada a 21.3d ni a 21.3e** y su banco (`families/hojas.ts`) sigue sin correr: conviene que la 21.3e la incluya y diga cómo correrla donde esté SheetJS 0.20.3.
