# Evaluación de la familia Imágenes (tarea 21.3b)

Fecha: 2026-12-11. Es investigación: no se cambió el código del sitio. Quitar fondo queda para 21.4 (ver `docs/eval/quitar-fondo.md` cuando exista; el banco ya midió tiempo, memoria y borde en `resultados/quitar-fondo.json`). La evidencia sale de:

- `docs/eval/resultados/imagenes-navegador.json` (56 casos en Chromium contra el sitio compilado: Comprimir, Redimensionar y Convertir a WEBP/PNG/JPG/AVIF con JPG, PNG, WEBP, AVIF, HEIC, PNG con alfa, JPG de 12 MP y 5 archivos rotos) e `imagenes.json` (banco de Node: Quitar metadatos con 8 archivos y 5 rotos, chequeo de imagen dañada, BMP y TIFF).
- El código (`src/lib/image/*`, `src/components/tools/image/*`, `src/workers/image-tools.worker.ts`, `src/config/limits.ts`) y los e2e de `tests/e2e/image-tools.spec.ts` y `enhance-tools.spec.ts`.
- Archivos de prueba: `tests/fixtures/` (`photo.jpg` 1000×750, `image.png`, `image.webp`, `image.avif`, `photo.heic`, `photo-alpha.png`, `exif-gps.*`) y los rotos de `tests/fixtures/` y `tests/fixtures/eval/`; el JPG de 12 MP (4000×3000, 8,8 MB) lo genera el script en cada corrida.

Escala: **bien** = hace lo que promete con archivos comunes, grandes y raros y falla con un mensaje claro; **regular** = funciona pero con una limitación concreta y comprobable; **mal** = falla o se vuelve inusable en un caso realista; **sin medir** = el banco no la cubre (se dice qué hay y qué falta).

Caveats generales: el validador del banco comprueba que la salida **decodifica**, que las dimensiones son las esperadas y, en metadatos, que el GPS ya no está; **no mide calidad visual** (no hay SSIM ni comparación a ojo con captura). Por eso «92 % menos» en Comprimir dice cuánto pesa, no qué tan bien se ve. La memoria es el pico de todos los procesos de Chromium de escritorio en un contenedor (sirve para comparar, no como medida absoluta); no se midió en un celular.

## Resumen

| Herramienta | Calificación | Motivo en una línea |
|---|---|---|
| Convertir imagen (portada; `Converter`) | bien | 21/21 salidas válidas (JPG, PNG, WEBP, AVIF y HEIC hacia WEBP, PNG, JPG y AVIF); un JPG de 12 MP → PNG pesa 48 MB y usa ~1,2 GB de memoria (hallazgo 2) |
| Comprimir imagen (`compress-image`) | bien | JPG −92 %, PNG −95 % a −97 % (paleta, conserva el alfa), 12 MP −58 % en 6,1 s; con poca ganancia devuelve el original (e2e) |
| Redimensionar imagen (`resize-image`) | bien | Dimensiones exactas en todos los casos; 12 MP → 400 px en 2 s. No amplía salvo que se marque «Ampliar» (por diseño) |
| Quitar metadatos EXIF (`remove-exif`) | bien | GPS fuera en JPG y PNG, píxeles intactos, WEBP y HEIC cubiertos por e2e; los rotos los frena la interfaz antes del motor |
| Recortar imagen (`crop-image`) | sin medir | 6 e2e (proporciones, teclado, giro/espejo, HEIC, dañado); el banco no lo cubre |
| Rotar imagen (`rotate-image`) | sin medir | 2 e2e (giro con transparencia, EXIF); sin banco |
| Redondear imagen (`round-image`) | sin medir | Unit tests (`round.test.ts`); sin banco ni e2e propio |
| Marca de agua en imagen (`watermark-image`) | sin medir | 3 e2e (texto, logo, mosaico con HEIC y dañado) |
| Agregar texto a imagen (`add-text-to-image`) | sin medir | 1 e2e; mismo motor que Marca de agua (`overlay.ts`) |
| Mejorar foto (`enhance-photo`) | sin medir (límites claros) | 5 e2e (automático y IA ×2/×4, cancelar, tope de megapíxeles); la IA solo acepta ≤ 1 MP (hallazgo 3) |
| Foto carnet (`id-photo`) | sin medir | 2 e2e (3,5 × 4,5 a 600 dpi y hoja 10 × 15 cm con 8 copias); solo encuadra, no cambia el fondo |
| Convertir SVG (`svg-converter`) | sin medir | 2 e2e (2× PNG, ancho exacto a JPG, el script del SVG nunca corre, SVG roto falla solo) |
| Generador de favicon (`favicon-generator`) | sin medir | 2 e2e (paquete completo ICO/PNG/manifest/ZIP, SVG con script) |
| Quitar fondo (`remove-background`) | → 21.4 | Medido (tiempo y borde); el diagnóstico va en 21.4 |

## Hallazgos concretos, lo más urgente primero

### 1. Memoria con fotos de 12 MP (observación, riesgo en celulares)
- `imagenes-navegador.json`, `large-12mp.jpg` (8,8 MB): Comprimir → **+718 MB** de memoria extra en 6,1 s; Convertir a WEBP +854 MB (5,1 s); Convertir a PNG **+1.172 MB** (5,3 s); Redimensionar a 400 px +368 MB (2 s). Las fotos comunes de 1000×750 usan 40–120 MB.
- Es el costo de decodificar 12 MP a RGBA (48 MB) y de pasarlos por los códecs WASM de `@jsquash`; el sitio ya recorta la salida (`resize-plan.ts`: tope de ~36 MP, 144 MB de píxeles) pero no hay un aviso previo del peso de la operación. Una foto de 12 MP es hoy lo normal en un celular de gama media.
- **No se midió en un dispositivo real** ni en Firefox/WebKit: el límite de memoria por pestaña de un celular puede ser menor que 1,2 GB. Antes de decidir nada, medir con un dispositivo (o con un Chromium con límite de memoria) para saber si el riesgo es real.

### 2. Convertir a PNG: siempre sale con canal alfa y pesa mucho (menor)
- JPG de 1000×750 (177 KB) → PNG de **1,39 MB** «png con alfa»; el de 12 MP: 8,8 MB → **48 MB**. WEBP → PNG y AVIF → PNG también salen «con alfa» aunque el origen no tenga transparencia.
- Causa en el código: `encoders.png` (`src/lib/image/codecs.ts:21`) codifica siempre `toImageData(image)`, que es RGBA de 8 bits, sin comprobar si algún píxel es transparente. Un PNG de foto es grande de por sí (la conversión de JPG a PNG nunca achica), pero un RGB sin alfa sería más chico antes de comprimir; **cuánto más chico no se midió**.
- Es un caso de uso real (el usuario pide PNG para editar) y funciona; no se registra como error. Hay que decidir si vale la pena codificar sin alfa cuando la imagen es opaca.

### 3. Mejorar foto con IA: solo imágenes de hasta 1 MP
- `src/config/limits.ts:66`: modo automático hasta 24 MP; modo IA (Real-ESRGAN, ×2 y ×4) hasta **1 MP** en `free` y en `pro`. El e2e «size limit: a photo over 1 MP is refused for AI but accepted by the automatic mode» lo confirma. Una foto de celular (12 MP) no entra al modo IA; sí una miniatura o un recorte de ~1000×1000.
- El modelo (4,9 MB, servido desde nuestro dominio y verificado con SHA-256 según `src/lib/enhance/model.ts`) se descarga solo cuando se usa la IA: es chico, no es el problema que tuvo la voz IA.
- Calidad (si ×4 se ve mejor que bicúbico en fotos reales) y tiempo por megapíxel: **no medidos**; el e2e solo compara contra el escalado bicúbico con una imagen sintética.

### 4. Archivos vacíos y rotos: mensajes (resumen)
- Los **rotos** (JPG/PNG cortados, basura, texto con extensión .jpg) dan «El archivo está dañado o incompleto. Prueba con otra copia.» en Comprimir, Redimensionar y Convertir (17 de los 25 casos con archivos rotos en `imagenes-navegador.json`; los otros 8, texto con extensión .jpg y PNG vacío, se explican abajo; los 25 con `cleanError: true`). El motor de Node lanza errores crudos en Quitar metadatos (`No end of image`, `No IEND`), pero en el sitio el worker revisa antes con `isDamagedImage` (`image-tools.worker.ts`) y el e2e «damaged fails alone» lo confirma.
- Un **PNG de 0 bytes** quedó en el banco como «la página no ofrece el botón» en Comprimir y Redimensionar. Por el código, la herramienta debería mostrar `empty.png: El archivo está vacío.` (`ToolShell.tsx:432`, `shell/state.ts:43`, texto en `messages/es.json`): el banco busca el botón y no leyó ese aviso. **Verificado en pantalla en 22.18** (`scripts/eval/empty-files.ts`, captura `capturas/vacio-compress-image.png`): Comprimir y Redimensionar muestran «empty.png: El archivo está vacío.» en una alerta bajo el selector, sin botón de acción. Lo que sigue es el texto original: si 21.6 o la Fase 22 lo tocan, mirarlo con una captura antes de dar el mensaje por faltante. Lo mismo vale para la nota de 21.2c1 («en Comprimir/Redimensionar la página no da un mensaje claro»): es una hipótesis del banco, no un error comprobado.
- El texto con extensión .jpg en la portada dice «webp no se ofrece para este archivo» (el detector de formato lo rechaza antes de convertir); es un mensaje correcto pero técnico.

### 5. Correcciones a notas de 21.2c1
- «Redimensionar no amplía imágenes más chicas»: **es a propósito** y se puede cambiar: la casilla «Ampliar» (`ResizeImageTool.tsx:62` y `:169`) está apagada por defecto y `resize-plan.ts:84` pasa `upscale: request.enlarge`. El banco no la marcó, por eso el 160×120 → 400 px salió igual. No es un fallo.
- «Comprimir un PNG/JPG de 12 MP tarda ~6 s y deja −58 %»: es el JPG (`large-12mp.jpg`), que ya venía comprimido; el banco no tiene un PNG de 12 MP, así que no hay medida de Comprimir sobre PNG grandes (solo con los chicos: 22 KB → 1,2 KB y 158 KB → 4,6 KB).

## Detalle por herramienta

### Convertir imagen (portada)
- 21 casos válidos: JPG → WEBP/PNG/AVIF; PNG → WEBP/JPG/AVIF; WEBP → PNG/JPG/AVIF; AVIF → WEBP/PNG/JPG; HEIC → los 4; PNG con alfa → WEBP/JPG/AVIF; 12 MP → WEBP y PNG. Tiempos 0,55–1,4 s con imágenes chicas (AVIF es el más lento: 0,9–1,4 s), 5 s con 12 MP.
- JPG de foto → AVIF: 177 KB → **4,6 KB** (AVIF `quality × 0,75`, `speed 7`, `codecs.ts:32`). El archivo decodifica, pero **la calidad visual no se midió**: antes de afirmar que AVIF «sale bien» hay que mirarla (21.6 puede compararla con `sharp`/libavif con SSIM).
- JPG de origen con alfa (WEBP/PNG con transparencia → JPG): sale con fondo plano (`flattenAlpha`, `codecs.ts:17`); el banco solo comprobó que es JPG válido, no el color del fondo.
- Formatos de salida del worker: JPG, PNG, WEBP, AVIF, GIF, BMP, TIFF e ICO (`src/lib/image/options.ts`); GIF, BMP, TIFF e ICO **no se midieron en el navegador** (solo BMP y TIFF por Node: válidos en 4/4 y 1/1).

### Comprimir imagen
- JPG 177 KB → 13,8 KB (−92 %) en 0,8 s; PNG 22 KB → 1,2 KB y 158 KB → 4,6 KB (paleta de hasta 256 colores con `png-indexed.ts`, conserva el alfa según el e2e); WEBP 998 B → 854 B (−14 %).
- Solo se midió el nivel recomendado. Un PNG de 12 colores o una captura de pantalla se achica muchísimo; una foto en PNG, con 256 colores, **pierde calidad visible**. El e2e comprueba que «low level is lossless»; no hay una medida de cuánto pierde el nivel recomendado en una foto en PNG.
- Con un objetivo de tamaño exacto (50 KB, 100 KB): cubierto por e2e (busca la mejor calidad por búsqueda binaria, ~7 codificaciones, y si no alcanza reduce la imagen).

### Redimensionar imagen
- Salida exacta en 100 % de los casos válidos (400×300 desde 1000×750 y 4000×3000). El peso del JPG de 400×300: 6 KB. 12 MP → 400 px: 2 s.
- Modos cubiertos por e2e (no por el banco): porcentaje, píxeles con proporción o estirado, tamaños de redes sociales («recortar para llenar» o «con bordes transparentes»), límite de peso en KB, giro/espejo antes de achicar y lotes con TIFF y HEIC.

### Quitar metadatos
- En `imagenes.json`: 8 archivos válidos → los píxeles siguen idénticos y el GPS desaparece de JPG y PNG (el JPG con EXIF pasó de 6.470 a 6.080 B; sin metadatos sale del mismo tamaño). 12 MP en 0,2 s y casi sin memoria (el motor solo reescribe cabeceras, no recomprime).
- **Límite de la prueba**: `exif-gps.webp` no tenía GPS (el validador dice «GPS no había»), así que el WEBP no queda probado por el banco; sí por el e2e «PNG and WEBP lose their EXIF losslessly». HEIC sale como JPG sin metadatos (e2e), no como HEIC.

### Herramientas sin banco (qué hay y qué falta medir)
- **Recortar / Rotar**: lógica de geometría en `crop-rect.ts` y `orient.ts` con unit tests (`crop-rect.test.ts`, `orient.test.ts` de 112 líneas) y e2e que comparan píxeles con `sharp`. Falta medir tiempo y memoria con 12 MP y con una foto con orientación EXIF real tomada por un celular.
- **Redondear / Marca de agua / Agregar texto**: `round.ts` y `overlay.ts` con unit tests chicos (58 y 35 líneas); calidad del texto y de las esquinas en fotos grandes, sin medir. Marca de agua en lote cubierta por e2e con HEIC y un archivo dañado.
- **Foto carnet**: encuadra y arma la hoja. Por el código (`IdPhotoTool.tsx:35`, `:150`) solo ofrece una guía de rostro dibujada: **no detecta la cara ni cambia el fondo**. Presets: 3×4, 4×4, 3,5×4,5, 2,5×3 y 5,1×5,1 cm (`id-photo.ts`). No hay prueba con una foto real de una cara ni con una impresión.
- **Convertir SVG y Favicon**: el script del SVG nunca corre (e2e); falta medir con SVG reales de diseño (fuentes, filtros, imágenes incrustadas) que el canvas del navegador dibuja distinto a Illustrator o Inkscape.

## Para el dueño y para 21.6 / Fase 22
- Nada urgente: ninguna herramienta de imágenes salió **mal**, ni se encontró una salida corrupta o un cuelgue.
- Decidir si la memoria con fotos de 12 MP (700–1.200 MB en Chromium de escritorio) hace falta medirla en un celular; hoy no hay evidencia de que falle, solo de que pesa.
- Candidatos baratos: PNG sin alfa cuando la imagen es opaca; medir calidad visual de AVIF/WEBP y del nivel «Fuerte» de Comprimir con SSIM.
- Para 21.6: comparar con `sharp`/libvips, `mozjpeg` y `oxipng` (calidad a igual peso) y, para Mejorar foto, con otros modelos de superresolución con licencia apta, sin tocar el tope de 1 MP todavía.
