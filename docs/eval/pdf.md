# Evaluación de la familia PDF (tarea 21.3a)

Fecha: 2026-12-11. Es investigación: no se cambió el código del sitio. La evidencia sale de:

- `docs/eval/resultados/pdf.json` (banco de Node, motor sin interfaz: 9 herramientas × 9 archivos + Imágenes a PDF × 3) y `pdf-imagenes.json` / `ocr-escaneo.json` (banco en Chromium contra el sitio compilado). Cómo se corren y qué miden: `docs/eval/README.md`.
- El código del motor (`src/lib/pdf/*`), cómo la interfaz traduce los errores (`src/lib/convert-error.ts`, `src/lib/pdf/client.ts`, `useSinglePdf.ts`) y los e2e (`tests/e2e/pdf-tools.spec.ts`).
- Archivos de prueba: `tests/fixtures/` (`document.pdf` 3 págs., `document-images.pdf`, `scan.pdf`, `form-xfa.pdf`, `form-sample.pdf`, `corrupt/`), `tests/fixtures/eval/pdf/` (rotos) y dos grandes que genera el script en cada corrida (300 págs. de texto, 413 KB; 12 fotos de 3000×2000, 56 MB).

Escala: **bien** = hace lo que promete con los archivos comunes, grandes y raros y falla con un mensaje claro; **regular** = funciona pero con una limitación concreta y comprobable; **mal** = falla o se vuelve inusable en un caso realista; **sin medir** = el banco no la cubre (se dice qué hay y qué falta).

Caveats generales: los tiempos y la memoria del banco de Node (`rssDeltaMb`) son del proceso entero en un contenedor sin carga; sirven para comparar entre herramientas, no como medida absoluta del navegador del usuario (ahí los motores corren en un Web Worker). Los PDF de prueba son sintéticos: no hay un PDF real de oficina, de un trámite ni un escaneo de 1 bit.

## Resumen

| Herramienta | Calificación | Motivo en una línea |
|---|---|---|
| Unir PDF (`merge-pdf`) | bien | Salida válida en 9/9 archivos; 600 págs. en 0,3 s; con un PDF roto dice «dañado o incompleto» (hallazgo 3, arreglado en la Fase 22.5) |
| Dividir PDF (`split-pdf`) | bien | 300 archivos de 1 pág. en 0,2 s; 12 fotos de 56 MB en 0,17 s |
| Rotar PDF (`rotate-pdf`) | bien | Rotación aplicada en todas las páginas de los 5 PDF válidos; 56 MB en 0,15 s |
| Organizar PDF (`organize-pdf`) | bien | Mismo resultado; mantiene el tamaño del original |
| Eliminar / Extraer páginas | sin medir | Mismo motor y pantalla que Organizar; cubiertos por e2e, no por el banco |
| Comprimir PDF (`compress-pdf`) | **regular** | Excelente con fotos (56 MB → 3,1 MB) y, desde 22.11, con Flate con predictor; por diseño no toca CMYK, Indexed, 1 bit ni imágenes que no sean de 8 bits (escaneos típicos) (desde 22.12 sí unifica imágenes repetidas: unido 10 veces baja de 30 % a 5 %) |
| PDF a texto (`pdf-to-text`) | bien | 300 págs. → 1,26 M caracteres en 0,9 s; los escaneos dicen que hace falta OCR |
| Numerar páginas (`pdf-page-numbers`) | bien | El texto «N / M» está en la última página de los 7 PDF válidos |
| Marca de agua (`pdf-watermark`) | bien | Salida válida en los 7 PDF válidos, 300 págs. en 0,16 s |
| Recortar PDF (`crop-pdf`) | bien | Salida válida; el contenido recortado **sigue en el archivo** (la propia página lo avisa) |
| Imágenes a PDF (`images-to-pdf`) | bien | JPG y PNG con alfa válidos; el JPG cortado lo frena la interfaz con «dañado» |
| PDF a PowerPoint (`pdf-to-powerpoint`) | bien (desde 22.9; antes regular) | Formato por página: 300 págs. de texto = **4,8 MB** de .pptx (antes 129 MB) y +278 MB de memoria (antes ~1,7 GB); tarda el doble (36,7 s contra 19,3 s). Falta el aviso de peso (22.10) |
| Extraer imágenes de PDF (`extract-pdf-images`) | bien | Devuelve los JPG originales (3000×2000, sin recomprimir); sin imágenes, mensaje claro |
| Escanear documento (`scan-document`) | bien (calidad sin medir) | Arma el PDF con las 3 fotos y falla claro con las 2 rotas; el enderezado fino no se midió |
| Editar PDF, Firmar PDF, Rellenar formulario | sin medir | Hay unit tests y e2e; el banco no los cubre |
| Proteger PDF, Desbloquear PDF | sin medir | qpdf en WASM; unit tests y e2e, sin medición de tiempo ni memoria |
| PDF a Excel (`pdf-to-excel`) | sin medir | Detección de tablas por posición del texto; solo unit tests con 3 PDF sintéticos |
| PDF a PDF/A (`pdf-to-pdfa`) | sin medir | Va por el servidor (Gotenberg/LibreOffice); no hay Docker en el entorno de evaluación |

(OCR de PDF escaneado está medido en `ocr-escaneo.json`, pero lo califica 21.3c junto con el resto del OCR.)

## Hallazgos concretos, lo más urgente primero

### 1. PDF a PowerPoint: memoria y peso con PDF largos (regular, mal para PDF grandes)
- **Después del arreglo (22.9, 2026-12-12):** cada página elige su formato (`src/lib/pdf/page-format.ts`): si tiene pocos colores (texto, dibujos planos) va como PNG con paleta de 16 colores empaquetado a 4 bits; si no (fotos, degradados), JPEG q78. Banco vuelto a correr en Chromium (`pdf-imagenes.json`): `large-300-pages.pdf` → **4,8 MB** (300 diapositivas PNG) en 36,7 s y +278 MB de memoria; 12 fotos → 7,3 MB (JPEG, antes 10,7 MB); `document.pdf` 94 KB → 32 KB; `document-images.pdf` 142 KB → 99 KB (JPEG); `scan.pdf` 41 KB → 32 KB (JPEG). Se ve igual: capturas `docs/eval/capturas/pdf-a-pptx-texto-antes-despues.png` y `pdf-a-pptx-foto-antes-despues.png` (izquierda antes, derecha ahora). Contra la página renderizada, el texto queda a 44,7 dB de PSNR (JPEG q90: 44,1) y la foto a 42,5 dB (antes 43,5). Lo que sigue es el hallazgo original.
- `pdf-imagenes.json`: `large-300-pages.pdf` (413 KB, solo texto) → **.pptx de 129,2 MB** (300 diapositivas) en 19,3 s y **~1.746 MB de memoria extra** en Chromium. Un PDF de 56 MB con 12 fotos: 10,7 MB y 712 MB.
- La causa está en el diseño: cada página se dibuja como una imagen JPEG (`src/lib/pdf/pptx.ts`: «one picture per slide»), así que el peso crece con el número de páginas, no con el contenido, y el texto no queda editable. La página lo dice («como imagen de alta calidad»), pero no avisa del peso que saldrá.
- Con PDF chicos anda bien: 3 págs. en 0,9 s y 0,1 MB; escaneo de 1 pág. 0,7 s.
- Riesgo real: en un celular con poca RAM, un PDF de 100+ páginas puede cerrar la pestaña. No se midió el límite en un dispositivo real.

### 2. Comprimir PDF: solo recomprime ciertas imágenes (regular)
- Con fotos funciona muy bien: `large-12-photos.pdf` 56,0 MB → 3,09 MB (6 %) en 1,2 s con 12 imágenes recomprimidas; `document-images.pdf` 28,7 KB → 8,8 KB (31 %).
- Con PDF de solo texto, el motor devuelve prácticamente lo mismo: 300 págs. de texto → 100 % del original (0 imágenes recomprimidas); `document.pdf` → 65 % por reescribir la estructura. Es correcto y la página lo avisa («alreadyOptimized»), pero el usuario con un PDF de texto pesado (fuentes incrustadas, objetos duplicados) no consigue reducción.
- Límite del motor, visto en el código (`sourceImage` en `src/lib/pdf/compress.ts`): solo toca imágenes **de 8 bits por componente, RGB o gris** con filtro DCT o Flate **sin predictor**. Quedan sin tocar CMYK, Indexed/paleta, máscaras, imágenes de 1 bit (el formato típico de un escaneo en blanco y negro), JPEG2000, JBIG2/CCITT y los Flate con predictor (los que escriben muchos programas de oficina). **Desde 22.11** los Flate con predictor PNG o TIFF de 8 bits sí se recomprimen: la foto sintética del banco de `alternativas.md` (sección 5) pasa de 100 % a 3 %. Hay que medir el efecto con un PDF real de cada tipo: ningún archivo de prueba actual los tiene (`scan.pdf` es JPEG de 320×240; salió a 78 %).
- Compromiso a tener presente: «Recomendado» (1600 px, calidad 65) y «Fuerte» (1100 px, calidad 45) son con pérdida; solo se midió «Recomendado».

### 3. Errores crudos con PDF roto: el mensaje depende de la herramienta (arreglado en la Fase 22.5, 2026-12-11)
- **Después del arreglo:** `load` de `src/lib/pdf/ops.ts` (Unir, Dividir, Rotar, Organizar, Eliminar, Extraer) y `compressPdf` convierten cualquier fallo de pdf-lib en `ConversionError('fileDamaged')`, y PDF a PowerPoint hace lo mismo con pdf.js. Con el banco vuelto a correr (`pdf.json`), los dos PDF rotos dan `fileDamaged` con `cleanError: true` en todas las herramientas de pdf-lib; PDF a texto sigue lanzando `InvalidPDFException` en el banco de Node, pero la pantalla ya lo traduce (`openOrFail`). Tests: `ops.test.ts` («damaged PDFs») y 3 e2e en `pdf-tools.spec.ts`. Lo que sigue es el hallazgo original.
- En el banco de Node, con `broken-truncated.pdf` y `broken-garbage.pdf`: Unir, Dividir, Rotar, Organizar y Comprimir lanzan errores crudos de pdf-lib (`Failed to parse PDF document…`, `Cannot read properties of undefined (reading 'Pages')`); PDF a texto lanza `InvalidPDFException`; Numerar, Marca de agua y Recortar ya lanzan el `ConversionError` `fileDamaged`.
- En la interfaz: `errorCode()` (`src/lib/convert-error.ts`) convierte cualquier error que no sea de nuestra clase en `conversionFailed` → «No se pudo convertir este archivo.», menos útil que «El archivo está dañado o incompleto. Prueba con otra copia.». Dividir, Rotar/Organizar/Eliminar/Extraer, Comprimir, Editar, Firmar y Rellenar revisan el archivo al elegirlo (`useSinglePdf`) y muestran «No se pudo leer este PDF. ¿Está dañado o protegido con contraseña?»; **Unir, Numerar, Marca de agua, Recortar y PDF a texto no revisan antes** y muestran el mensaje genérico (o `fileDamaged` los tres que ya lo lanzan).
- Los e2e (`pdf-tools.spec.ts`, «corrupt inputs end in a visible error») confirman que en todos los casos hay un mensaje visible y nunca un archivo de salida. No hay cuelgues ni salidas corruptas: es solo un mensaje menos claro.
- PDF a PowerPoint tiene el mismo genérico («No se pudo convertir este archivo.», `pdf-imagenes.json`), mientras Extraer imágenes dice «dañado o incompleto».

### 4. Memoria al unir y firmar archivos grandes (observación)
- Unir `large-12-photos.pdf` consigo mismo (56 MB × 2 → 112 MB): ~396 MB de memoria extra en Node. Numerar y marca de agua sobre ese PDF: 107–136 MB. El motor carga el archivo entero con pdf-lib, así que la memoria crece con el tamaño de entrada; no hay un límite de páginas propio. Con el tope por plan del sitio no se probó: el límite lo pone `ToolShell` (`planFileBytes`).

## Detalle por herramienta

### Unir PDF
- Válido en 9/9 (`merge-pdf`): common 6 págs. (275 ms, incluye arranque del motor), 300 págs. ×2 = 600 págs. en 307 ms, 12 fotos ×2 en 317 ms (396 MB), escaneo, formulario XFA y AcroForm sin perder páginas.
- Roto: ver hallazgo 3. El e2e «merges in list order» confirma el orden de la lista.

### Dividir, Rotar, Organizar
- Dividir: archivos de 1 pág. por cada página, 300 en 210 ms; los 300 archivos suman 598 KB (el original pesa 414 KB) y los 12 de las fotos suman 56,03 MB (el original, 56,02 MB): no se duplican recursos de más.
- Rotar y Organizar: la rotación se verifica con pdf.js (`rotación 90 (esperadas N)`) en todos los PDF válidos; 56 MB en ~140 ms. La rotación y el orden por miniaturas están cubiertos por e2e.
- Eliminar y Extraer páginas (`delete-pdf-pages`, `extract-pdf-pages`) corren sobre la misma pantalla (`PdfPagesTool`); `tests/e2e/pdf-tools.spec.ts` cubre «eliminar la página elegida», «rangos escritos», «eliminar todas las páginas se rechaza» y «extraer en un PDF o un ZIP». No se midió tiempo ni memoria aparte.

### Comprimir PDF
Ver hallazgo 2. Tiempos: 1 ms–1,2 s; devuelve el original si lo que sale no es menor (`bytes.length < input.length`), así que nunca agranda.

### PDF a texto
- 300 págs. (1,26 M caracteres) en 884 ms; 12 fotos y `scan.pdf` fallan con `pdfIsScanned` («es un escaneo, hace falta OCR»), el mensaje correcto; `form-xfa.pdf` da 59 caracteres válidos.
- No se midió la calidad del orden de lectura con columnas, tablas ni la extracción de texto vertical o de escrituras de derecha a izquierda; pdf.js hace la extracción.

### Numerar páginas, Marca de agua, Recortar
- Numerar: el texto «N / M» se encuentra con pdf.js en la última página de los 7 PDF válidos (también con el formulario XFA, sin romperlo). Marca de agua: 300 págs. en 162 ms. Recortar: CropBox por página, salida válida, 56 MB en 170 ms.
- Recortar y la tapa blanca de Editar **no borran el contenido**; las FAQ de ambas herramientas lo dicen explícitamente («No uses esta herramienta para ocultar datos privados»). Correcto como está.
- No se midió el comportamiento con PDF con páginas rotadas `/Rotate` ni con tamaños mezclados (los unit tests `stamp-geometry.test.ts` y `stamp.test.ts` cubren la geometría).

### Imágenes a PDF
- JPG (177 KB) y PNG con alfa (158 KB → 203 KB) producen 1 págs. válidas. El motor, llamado sin interfaz, **acepta** un JPG cortado y arma un PDF con una imagen que no decodifica (el validador independiente lo marca inválido); en el sitio eso no ocurre: `toPdfImage` (`src/lib/pdf/client.ts:83`) revisa con `isDamagedImage` antes y lanza `fileDamaged`, y el e2e «names the damaged image» lo confirma. Calificación sobre el sitio: bien.

### PDF a PowerPoint
Ver hallazgo 1.

### Extraer imágenes de PDF
- `document-images.pdf`: 1 imagen JPG 640×480 en 0,7 s; 12 fotos: 12 JPG de 3000×2000 en 5,0 s y 519 MB de memoria (56,0 MB de salida, byte a byte los originales); sin imágenes (`document.pdf`, 300 págs. de texto, XFA): «Este PDF no tiene imágenes para extraer»; rotos: «dañado o incompleto».

### Escanear documento
- `ocr-en.jpg`, `photo.jpg` y una hoja de 12 MP → PDF de 1 pág. de 842×595 pt en 0,85–1,9 s (hasta 221 MB de memoria); `truncated.jpg` y `empty.jpg` dicen «dañado o incompleto» / «vacío».
- Lo que **no** se midió: el banco usa las esquinas que propone la página sin arrastrarlas, así que la calidad del enderezado y el contraste no están evaluados; las tres salidas son A4 apaisado (842×595), también las de fotos que pueden ser verticales: falta comprobar con una hoja vertical real si la página sale girada.

### Herramientas sin medir
- Editar PDF, Firmar PDF, Rellenar formulario (`edit.test.ts`, `sign.test.ts`, `form.test.ts`, `tests/e2e/edit-pdf.spec.ts`, `sign-pdf.spec.ts`, `fill-pdf-form.spec.ts`): se necesita un banco por interfaz con PDF de formularios reales (XFA híbrido, firmas existentes, campos con fuentes no latinas).
- Proteger/Desbloquear (`password.test.ts`, `pdf-password.spec.ts`, `pdf-locked.spec.ts`): qpdf en WASM; falta medir tiempo y memoria con 100–200 MB (el tope es `PDF_PASSWORD_MAX_BYTES` = 200 MB) y con cifrado AES-256.
- PDF a Excel (`tables.test.ts` con 3 PDF sintéticos): la calidad real (extractos bancarios, facturas, tablas sin líneas) no está medida. Es la herramienta con más riesgo de «mal» sin evidencia.
- PDF a PDF/A (`/api/convert/pdfa`): para medirlo hay que levantar Gotenberg (ver `docs/eval/README.md`, sección Oficina).

## Qué dejaría para 21.6 y 22
1. Medir Comprimir con PDF reales de cada tipo de imagen (CMYK, 1 bit, Flate con predictor, JBIG2) y comparar con qpdf/Ghostscript/MuPDF solo como referencia de lo posible (licencias: qpdf Apache-2.0 ya está; Ghostscript es AGPL, no entra).
2. Decidir qué hacer con PDF a PowerPoint con PDF largos: avisar el peso estimado, bajar la resolución con muchas páginas o limitar páginas.
3. Unificar el mensaje de PDF roto (`fileDamaged`) en Unir, Numerar, Marca de agua, Recortar, PDF a texto y PDF a PowerPoint: es un arreglo chico y de bajo riesgo en `src/lib/pdf/client.ts`.
4. Armar el banco por interfaz de Editar, Firmar, Rellenar, Proteger, Desbloquear, PDF a Excel y PDF/A (este último con Gotenberg) para poder calificarlos.
