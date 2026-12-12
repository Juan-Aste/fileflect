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
| Editar PDF, Firmar PDF, Rellenar formulario | bien (memoria alta con PDF de fotos pesadas) | Banco por interfaz (22.17): 31 de 31 salidas válidas con 11 PDF; 300 págs. en 2,6 s; guardan sin contraseña un PDF abierto con clave; con 56 MB de fotos Editar usa +1,4 GB (hallazgo 7) |
| Proteger PDF (`protect-pdf`) | bien | Banco `pdfclave` (22.16): AES-256 (R=6) comprobado con qpdf nativo y pdf.js en los 5 PDF válidos, también con 100 MB (4,2 s) y 195 MB (8,0 s, el límite es 200 MB); mismo número de páginas y sin errores; PDF rotos → `fileDamaged` |
| Desbloquear PDF (`unlock-pdf`) | bien | Banco `pdfclave`: AES-256, AES-128, RC4 de 40 bits y «solo permisos» quedan sin cifrado y sin errores; 100 MB en 1,7 s y 195 MB en 3,1 s; clave equivocada → `pdfWrongPassword`, PDF sin cifrar → `pdfNotProtected`, rotos → `fileDamaged` (todos errores limpios) |
| PDF a Excel (`pdf-to-excel`) | **regular** | Banco `pdftablas` (22.16): tablas sin líneas, dos tablas en una página y un extracto de 2 páginas con encabezado repetido salen 100 % idénticas (31/31, 9/9 y 46/46 filas); pero si los títulos de columna están a la izquierda y los números alineados a la derecha, un movimiento con una celda vacía (Débito/Crédito) cae en la columna equivocada: 32/46 filas bien. Escaneo → `pdfIsScanned`, rotos → `fileDamaged`; 300 págs. en 1,3 s |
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
- Editar PDF, Firmar PDF, Rellenar formulario: medidos en la 22.17 (hallazgo 7). Sigue sin medirse con formularios reales (XFA híbrido, firmas ya existentes, campos con fuentes no latinas).
- Proteger/Desbloquear (`password.test.ts`, `pdf-password.spec.ts`, `pdf-locked.spec.ts`): qpdf en WASM; falta medir tiempo y memoria con 100–200 MB (el tope es `PDF_PASSWORD_MAX_BYTES` = 200 MB) y con cifrado AES-256.
- PDF a Excel (`tables.test.ts` con 3 PDF sintéticos): la calidad real (extractos bancarios, facturas, tablas sin líneas) no está medida. Es la herramienta con más riesgo de «mal» sin evidencia.
- PDF a PDF/A (`/api/convert/pdfa`): para medirlo hay que levantar Gotenberg (ver `docs/eval/README.md`, sección Oficina).

## Qué dejaría para 21.6 y 22
1. Medir Comprimir con PDF reales de cada tipo de imagen (CMYK, 1 bit, Flate con predictor, JBIG2) y comparar con qpdf/Ghostscript/MuPDF solo como referencia de lo posible (licencias: qpdf Apache-2.0 ya está; Ghostscript es AGPL, no entra).
2. Decidir qué hacer con PDF a PowerPoint con PDF largos: avisar el peso estimado, bajar la resolución con muchas páginas o limitar páginas.
3. Unificar el mensaje de PDF roto (`fileDamaged`) en Unir, Numerar, Marca de agua, Recortar, PDF a texto y PDF a PowerPoint: es un arreglo chico y de bajo riesgo en `src/lib/pdf/client.ts`.
4. (Hecho en 22.16 y 22.17, salvo PDF/A) Armar el banco por interfaz de Editar, Firmar, Rellenar, Proteger, Desbloquear, PDF a Excel y PDF/A (este último con Gotenberg) para poder calificarlos.

## Hallazgos de la Fase 22.16 (PDF a Excel, Proteger y Desbloquear; 2026-12-12)

Bancos nuevos, ambos en Node con el motor real de cada herramienta: `npx vite-node --config vitest.config.ts scripts/eval/run.ts pdftablas pdfclave`. Resultados en `docs/eval/resultados/pdftablas.json` y `pdfclave.json`. Los PDF de tablas se generan con pdf-lib y se guardan en `tests/fixtures/eval/pdftablas/`; los grandes de `pdfclave` se generan en cada corrida y no se guardan.

### 5. PDF a Excel: bien con tablas alineadas, regular con celdas vacías bajo títulos desalineados
- Cada PDF se dibuja desde una verdad conocida; el .xlsx de salida se lee con SheetJS y se compara fila por fila.
- Sin líneas, 5 columnas × 30 filas con números `1.234,50`: 31/31 filas idénticas (los números salen como número). Dos tablas separadas por párrafos: 9/9. Extracto de 2 páginas con texto suelto arriba, encabezado repetido y celdas vacías: 46/46.
- **Falla:** el mismo extracto con los títulos pegados a la izquierda de la columna y los números alineados a la derecha (común en extractos reales) da 32/46 filas bien, 88 % de las celdas en su lugar: cada ingreso (Débito vacío) queda en la columna Débito y deja Crédito vacío. La columna se decide por la posición del borde izquierdo del texto, y una celda sola queda más cerca del título equivocado. Archivo: `tests/fixtures/eval/pdftablas/statement-left-header.pdf`. No se agregó tarea de arreglo: queda para que el dueño decida si vale la pena (decidir la columna por el borde derecho cuando el valor es un número).
- Sin tablas (`document.pdf`, 300 págs.): devuelve las líneas como filas (0 «detectadas»); escaneo → `pdfIsScanned`; rotos → `fileDamaged`. 300 págs. en 1,3 s.
- No se midió con un PDF real de un banco (datos personales; no entran en el repo) ni con tablas con celdas combinadas.

### 6. Proteger y Desbloquear: bien, incluso en el límite de 200 MB
- Proteger: AES-256 con clave de apertura. Validado con pdf.js (pide clave, mismo número de páginas con ella) y con el qpdf nativo (`--show-encryption`: R=6, AESv3; `--check`: sin errores). PDF de 95 MB en 4,2 s y de 185 MB en 8,0 s; el tamaño casi no cambia (100 %).
- Desbloquear: cuatro tipos de cifrado hechos con el qpdf nativo (AES-256, AES-128, RC4 de 40 bits, solo permisos con clave de propietario) salen sin cifrado y sin errores; 95 MB en 1,7 s y 186 MB en 3,1 s.
- Errores limpios (`ConversionError`): clave equivocada `pdfWrongPassword`, PDF sin cifrar `pdfNotProtected`, rotos `fileDamaged`.
- Memoria: el pico medido en Node (RSS, orientativo y con mucho ruido por el recolector) fue +312 MB al proteger 185 MB y +635 MB al desbloquear 186 MB; en un navegador de celular podría no entrar. No se midió en el navegador ni en un dispositivo real (22.21).

## Hallazgos de la Fase 22.17 (Editar, Firmar y Rellenar por interfaz; 2026-12-12)

Familia nueva `pdf-editar` del banco en Chromium (`scripts/eval/families/pdfeditar.ts`): maneja la página como una persona (elige el archivo, espera el editor, pone un texto y un resaltado, dibuja la firma y toca la página, escribe en los campos, aprieta guardar y lee el archivo de la descarga). Comando: `npm run build` y `CHROME_PATH=/usr/bin/google-chrome npx vite-node --config vitest.config.ts scripts/eval/run-browser.ts pdf-editar` (~7 min). Resultados: `docs/eval/resultados/pdf-editar.json` (49 filas). Validadores independientes del motor: pdf.js (páginas, texto, imágenes dibujadas con su posición, valor de los campos, rotación) y `pdftoppm` (si el resaltado pintó píxeles que antes no estaban). 14 archivos: `document.pdf`, `document-images.pdf`, 1 página, escaneo, uno con la primera página girada, `form-sample.pdf`, XFA, un formulario generado de 30 págs. y 180 campos, 300 págs. de texto, 12 fotos (56 MB), uno con contraseña de apertura (AES-256, hecho con el qpdf nativo), dos rotos y uno vacío.

### 7. Editar, Firmar y Rellenar: bien; una observación de memoria y una de contraseña
- **Editar PDF** (texto + resaltado): 11 de 11 PDF válidos dan salida correcta (mismo número de páginas, texto agregado, texto original intacto, píxeles del resaltado cambiados); 1–6 s. 300 págs. en 2,6 s; formulario de 180 campos en 1,9 s. En modo «Organizar páginas» (girar la 1 y eliminar la 2) 5 de 5 correctos, también con las 300 págs. (2,1 s) y con la primera página ya girada (90° → 180°).
- **Firmar PDF**: la firma dibujada, tocada en el 25 %/80 % de la página 1, queda a 25 %/80 % con 30 % de ancho en 11 de 11 PDF, incluida la página girada (la posición se mide sobre la página como se ve) y el escaneo.
- **Rellenar formulario**: `form-sample.pdf` (8 campos) y el de 180 campos se rellenan en las dos variantes (editable y aplanado): primer y último campo correctos; el aplanado queda sin campos. Los PDF sin formulario, XFA, escaneo, 300 págs. y fotos muestran el mensaje claro «no tiene campos…» (con enlace a Editar PDF; el XFA tiene su mensaje propio). 3,3 s para 180 campos editable y 3,6 s aplanado.
- **PDF con contraseña de apertura**: las tres herramientas piden la clave en la propia página, la abren y funcionan, pero **el archivo guardado sale sin contraseña** (se comprobó con pdf.js) y ningún texto de la página lo avisa (`lockedPdf` solo dice que la clave se usa en el dispositivo y no se guarda). Conviene un aviso («el PDF guardado ya no tendrá contraseña; usa Proteger PDF») o conservar el cifrado; lo decide el dueño.
- **Memoria**: con el PDF de 12 fotos de 56 MB, Editar sube el pico de los procesos de Chromium en +1.377 MB (Firmar +909 MB; guardar tarda 4,5 s); con 300 págs. de texto +206 MB y con el formulario de 180 campos +142 MB. En un celular, un PDF de fotos pesadas puede no entrar: no se midió en el celular (22.21 lo cubre).
- **Errores**: PDF cortado o sin estructura → «No se pudo leer este PDF. ¿Está dañado o protegido con contraseña?» en las tres herramientas; archivo vacío → «El archivo está vacío» (en la fila del archivo, no como alerta); sin cuelgues ni excepciones de la página.
- No se midió: tocar con un dedo real en un celular (lo cubre `edit-pdf.spec.ts`), texto con tildes o chino en Editar (el banco usa un texto latino sin tildes), firma subida como foto, ni formularios reales con XFA híbrido, firmas existentes o fuentes no latinas.
