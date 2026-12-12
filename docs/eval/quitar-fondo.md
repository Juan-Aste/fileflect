# Quitar fondo: diagnóstico de los bordes y mejoras

Fecha: 2026-12-11. Tarea 21.4a (parte 1 de 21.4). Es investigación: **no se cambió `src/`**; los prototipos están en `scripts/eval/`. La parte 2 (modelos y servicios en la nube, tarea 21.4b) está al final: «Modelos», «Servicios en la nube» y «Recomendación final».

## Cómo se midió

```
npx vite-node --config vitest.config.ts scripts/eval/families/fondo-mejoras.ts      # ~12 min, Node 22, un hilo
EVAL_ONLY=diagonal-cuadrado,pelo-suelto EVAL_SKIP_960=1 npx vite-node …              # prueba rápida, no escribe el JSON
```

- **Código real**: el script importa `downscale`, `workSize`, `softMask`, `cutAlpha` de `src/lib/bg-remove/cutout.ts`, `buildTrimap`/`grabCut` de `grabcut.ts` y `trimapFromMask` de `people.ts`. La variante «actual» es, píxel a píxel, lo que exporta el worker (`cutout.worker.ts` → `applyMask`). Desde 22.7 «actual» es el isocontorno suave y la tubería de antes (bilineal + `sharpenAlpha` ×1,6) quedó en el script como «anterior»; las cifras de 21.4a que dicen «actual» se refieren a esa (ver «22.7: aplicado»).
- **Imágenes** (20): 19 escenas sintéticas de 1440×1080 dibujadas por `scripts/eval/families/fondo-scenes.ts` (código propio, con semilla fija, sin imágenes de terceros) componiendo `I = αF + (1−α)B` desde un **alfa de referencia exacto y suave**: pelo suelto (3: claro, rizado sobre textura, rubio sobre oscuro), producto (botella con sombra, caja girada 17°, taza con asa), animal (gato y perro con pelaje y bigotes), objetos con agujeros (anillo, rejilla de 35 agujeros, tijeras), logo (letras de bloque, estrella con aro, trazos de 2–3 px), poca luz (silueta y producto con ruido σ≈8), y controles geométricos (cuadrado girado 30°, disco, figura de bajo contraste). La 20.ª es la única foto con licencia, `tests/fixtures/people/person.jpg` (dominio público, NASA), ampliada ×4 a 1920 px como el caso `person-1920` de 21.2c4; **su referencia es aproximada**: es `person-mask.png` (binaria, 480 px) ampliada con lanczos3, y la foto misma ya trae ese borde de 480 px.
- **Fotos CC0**: no se usaron. Desde este entorno solo se alcanzan los registros npm/pip y GitHub; no se buscó en GitHub un banco de fotos CC0 con máscara de referencia y procedencia verificable, así que la evaluación con fotos reales queda limitada a `person.jpg`.
- **Tres fuentes de máscara** a tamaño de trabajo (480×360, escala ×3): `rect` = modo rectángulo (GrabCut 4 iteraciones, rectángulo = caja de la figura + 4 %); `personas` = modo Personas con un **modelo ideal** (la referencia pasada por 256×256, que es la resolución del Selfie Segmenter, y llevada al tamaño de trabajo) → `trimapFromMask` → GrabCut 3 iteraciones; `oraculo` = la referencia reducida a 480 y umbralizada (un GrabCut perfecto). El modelo real de MediaPipe no corre en Node, por eso el modo Personas usa la máscara ideal: mide la tubería, no el modelo.
- **Métricas** (todas en `docs/eval/resultados/quitar-fondo-mejoras.json`, con su definición en el campo `metrics`):
  - **desplazamiento del borde** (RMS y p95, px de la imagen completa): por filas y columnas, la posición sub-píxel del cruce de 0,5 contra la de la referencia. Sobre un borde liso, es la **amplitud de los dientes de sierra**.
  - **MAD de borde**: error absoluto medio de α en la zona de ≤ 2·escala px del contorno de la referencia; **error de gradiente** (Rhemann 2009, σ 1,4, ×1000 por píxel de la zona); **SAD** (miles) en toda la imagen.
  - **ancho de transición**: píxeles semitransparentes por píxel de borde, la misma definición que `edgeStats` en `families/fondo.ts`.
  - **tiempo** del paso máscara de trabajo → alfa completo (1440×1080), y el de GrabCut.

## Diagnóstico

**1. Los dientes de sierra existen y crecen en proporción a la ampliación** (confirmado). Con la máscara perfecta (`oraculo`) sobre el cuadrado girado de colores planos, solo cambiando el tamaño de la foto (`scaleSweep` del JSON):

| Foto | Escala 480 → foto | Desplazamiento RMS | p95 | Ancho de transición |
|---|---|---|---|---|
| 480×360 | ×1 | 0,19 px | 0,37 px | 0,58 px |
| 720×540 | ×1,5 | 0,29 px | 0,60 px | 1,19 px |
| 960×720 | ×2 | 0,40 px | 0,86 px | 1,50 px |
| 1440×1080 | ×3 | 0,61 px | 1,30 px | 2,29 px |

El borde que sale es **a la vez borroso y escalonado**: `softMask` (radio 1) + bilineal ensanchan la transición a ~0,75 px por cada px de ampliación (la referencia tiene 0,58 px), y `sharpenAlpha` la vuelve a angostar sin quitar el escalón, porque el escalón ya está en la máscara binaria de 480 px. Se ve en `capturas/quitar-fondo-mejoras-diagonal-cuadrado-antes.png` (paneles, de izquierda a derecha: referencia | actual de entonces | isocontorno (b3) | matting + filtro guiado (c2); recorte de 120×90 px ×3 sobre magenta). Desde 22.7 la captura sin sufijo muestra referencia | anterior a 22.7 | actual (22.7) | c2, en el mismo recorte. Coincide con lo medido en el navegador en 21.2c4 (0,87 → 3,4 → 7,2 px de transición a 480 → 1920 → 4000 px).

**2. La causa es la máscara binaria de 480 px, no el trimapa de MediaPipe** (la hipótesis del trimapa queda refutada como causa principal). El trimapa solo decide dónde puede cortar GrabCut; el corte sale siempre binario a 480 px. Media de las 20 imágenes con la tubería actual:

| Fuente de la máscara | Desplazamiento RMS | MAD de borde | Error de gradiente | SAD (miles) |
|---|---|---|---|---|
| oráculo (GrabCut perfecto) | 1,24 px | 0,092 | 1,84 | 10,8 |
| modo Personas (modelo ideal a 256 px) | 1,49 px | 0,117 | 3,16 | 14,8 |
| modo rectángulo | 1,69 px | 0,155 | 4,05 | 29,3 |

En objetos sólidos el modo Personas queda casi igual que el oráculo (cuadrado: 0,73 vs 0,61 px; anillo 0,94 vs 0,68 px); incluso con la máscara perfecta el error de borde no baja de ~0,06 de MAD en objetos lisos. El rectángulo agrega errores de segmentación (partes de fondo o de figura mal asignadas, p. ej. p95 de 152 px en `pelo-suelto`), que no son de borde.

**3. Pelo, pelaje y trazos finos se pierden antes del borde.** Un mechón de 0,5–2 px a escala ×3 mide menos de 1 px de trabajo: no existe en la máscara de 480 px. En las tres escenas de pelo el MAD de borde es 0,21–0,28 con el modo Personas y 0,16–0,19 con el **oráculo**: con la máscara de 480 px ninguna variante de esta tarea baja de 0,198 en modo Personas, y solo agrandar la máscara a 960 px la lleva a 0,136–0,233 (ver «Mejoras»). Bigotes y pelos sueltos desaparecen y entre el pelaje queda fondo pegado (`capturas/quitar-fondo-mejoras-animal-gato.png`, `…-pelo-suelto.png`). Esto **necesita otro modelo** (matting o segmentación de alta resolución): es 21.4b.

**4. Foto real** (`person-1920`, escala ×4): desplazamiento 3,2 px RMS y transición 3,39 px con el modo Personas; el peor borde es el pelo (`capturas/quitar-fondo-mejoras-person-1920.png`).

## Mejoras sin modelo nuevo

Todas cambian **solo el último paso** (máscara de 480 px → alfa del tamaño de la foto, hoy `cutAlpha` en `applyMask`); GrabCut, el trimapa y el editor no cambian. Medias de las 20 imágenes, **modo Personas** (el JSON trae también `rect` y `oraculo`):

| Variante | Desplaz. RMS | MAD de borde | Error de gradiente | Transición | Tiempo (1440×1080) |
|---|---|---|---|---|---|
| Actual (softMask r1 → bilineal → sharpen ×1,6) | 1,49 px | 0,117 | 3,16 | 2,29 px | 224 ms |
| (b1) sin `sharpenAlpha` | 1,49 px | 0,166 | 4,01 | 5,52 px | 58 ms |
| (b2) bicúbico + sharpen | 1,49 px | 0,115 | 3,16 | 2,08 px | 546 ms |
| (b3) **isocontorno suave**: gauss σ 1,5 → bilineal → rampa de 1,5 px | 1,50 px | 0,106 | 3,87 | 1,00 px | 58 ms |
| (b4) la tubería actual con `WORK_SIDE` = 960 | 1,11 px | 0,074 | 1,67 | 1,08 px | 258 ms + GrabCut 993 ms (vs 273 ms) |
| (a1) filtro guiado a resolución completa sobre el actual (r = 2·escala, ε 1e-3) | 0,78 px | 0,112 | 2,00 | 6,86 px | 718 ms |
| (a2) filtro guiado (ε 1e-4) sobre el isocontorno | 0,89 px | 0,100 | 2,37 | 5,01 px | 560 ms |
| (c1) **matting de color en la banda** (±1,5·escala px) sobre el isocontorno | 0,86 px | 0,073 | 2,37 | 1,52 px | 330 ms |
| (c3) c1 con guarda de textura | 0,97 px | 0,076 | 2,55 | 1,71 px | 453 ms |
| (c2) c1 + filtro guiado (r = escala, ε 1e-4) | 0,81 px | 0,073 | 2,24 | 2,02 px | 811 ms |

Tiempos en Node 22, un hilo (varían ±5 % entre corridas); en el navegador (worker) no se midieron. Qué dice cada una, con la evidencia por escena del JSON (`rows`):

- **(b) suavizado y escalado.** Quitar `sharpenAlpha` empeora todo (MAD 0,166). El bicúbico no cambia nada (0,115) y es más lento. El **isocontorno suave (b3)** es el arreglo barato: en objetos lisos baja el MAD a la mitad o menos (cuadrado 0,063 → 0,028; anillo 0,070 → 0,045; estrella 0,068 → 0,041; caja 0,066 → 0,037) y deja la transición en ~1 px, cuatro veces más rápido que lo actual (58 vs 224 ms); pero redondea las esquinas vivas (se ve en la captura del cuadrado) y empeora pelo y pelaje (gato 0,152 → 0,166, error de gradiente medio 3,16 → 3,87). **Duplicar `WORK_SIDE` a 960 (b4)** es la mejora más pareja (MAD −37 %, gradiente −47 %, mejora también el pelo: `pelo-rizado` 0,209 → 0,136) pero GrabCut tarda 3,6× en modo Personas (273 → 993 ms de media) y 4,4× en modo rectángulo (519 → 2266 ms) y la máscara y el trabajo ocupan 4× memoria; el editor repinta sobre esa máscara, así que también se vuelve más lento al retocar.
- **(a) filtro guiado con la foto completa.** Es lo que más endereza el borde (desplazamiento 1,49 → 0,78 px; en lisos casi 0: cuadrado 0,73 → 0,08 px) porque el borde pasa a seguir el color de la foto. Pero deja un **halo** semitransparente ancho (transición 6,9 px aun cortando α < 2 % y > 98 %), y **empeora con poca luz y bajo contraste** (MAD `poca-luz-silueta` 0,069 → 0,152; `bajo-contraste` 0,064 → 0,180): con colores parecidos de los dos lados no hay borde de color que seguir. No sirve solo.
- **(c) matting de borde en la banda.** Proyecta el color de cada píxel de la banda sobre la recta entre el color medio local de la figura y el del fondo (pixeles seguros a ≤ 3·escala px). Es **la mejor en general** (MAD 0,117 → 0,073, −38 %; SAD 14,8 → 12,8) y en objetos sólidos, logos, agujeros y productos deja el borde prácticamente exacto (MAD ≤ 0,012 y desplazamiento ≤ 0,2 px en 10 escenas: producto ×3, agujeros ×3, logo de letras y estrella, cuadrado y disco; captura del cuadrado y `…-logo-letras.png`), sin halo (transición 1,5 px). Mejora el pelaje (gato 0,152 → 0,082) aunque no recupera los pelos sueltos. **Falla con fondos texturados de alto contraste**: en `person-1920` (fondo de rayas blanco/negro) **empeora** (MAD 0,121 → 0,208, desplazamiento 3,2 → 5,0 px), porque el «color medio del fondo» de unas rayas es un gris que no está en la foto; la captura de `person-1920` muestra el magenta que se cuela en el pelo. La guarda de textura (c3: si los colores vecinos varían mucho frente a la distancia figura–fondo, se queda el isocontorno) lo reduce (`person-1920` 0,208 → 0,172; `poca-luz-silueta` 0,074 → 0,044, mejor que lo actual, 0,069) a costa del pelaje (gato 0,082 → 0,131), y **sigue peor que lo actual en la foto real**. Combinarla con el filtro guiado (c2) gana poco y duplica el tiempo.

### Recomendación y esfuerzo

| Mejora | Qué gana (medido) | Riesgo | Esfuerzo estimado |
|---|---|---|---|
| **b3 isocontorno suave** en `cutAlpha` | MAD −10 %, transición 2,3 → 1,0 px, 4× más rápido; en lisos MAD −40 a −60 % | redondea esquinas vivas; pelo un poco peor | **S** (½ día): ~20 líneas en `cutout.ts` + tests de `cutout`/`paint`; el editor no cambia |
| **c1/c3 matting en la banda** como paso final del export | MAD −38 % de media; lisos casi exactos | **empeora la foto real con fondo de rayas**: necesita una guarda más fina y fotos reales para calibrarla | **M** (2–3 días): portar `bandMatting` + `boxMean` al worker de export (necesita la foto completa, ya está en `exportImage`), calibrar la guarda con un banco de fotos reales con máscara, y medir memoria a 40 MP (6 planos float) |
| **b4 `WORK_SIDE` 960** | MAD −37 %, la única que ayuda al pelo | GrabCut 3,6× más lento, memoria 4× en el worker y en el editor | **S** en código (una constante) + **M** en verificar tiempos/memoria en el navegador y móviles |
| a filtro guiado solo | endereza el borde | halo y peor con poca luz | no recomendado solo |

Propuesta: **b3 ya** (barato, sin riesgo de regresión fuera de las esquinas); **c3 solo detrás de una medición con fotos reales** (es la mejora grande en productos/logos, que es justo lo que la gente recorta en modo rectángulo, pero hoy empeora la única foto real); **b4** como opción si 21.4b no trae un modelo. El pelo y el pelaje finos no se arreglan sin modelo nuevo: eso decide 21.4b.

## 22.7: aplicado

Fecha: 2026-12-11. El isocontorno suave (b3) está en `cutAlpha` (`src/lib/bg-remove/cutout.ts`), que usan el export (`applyMask` en el worker) y el editor (`BgEditor`, a tamaño de vista). Como la máscara que llega a `cutAlpha` ya pasó por `softMask` (radio 1, varianza ≈ 0,39 px²), se le agrega un gauss de σ = √(1,5² − 0,39) ≈ 1,36 px de trabajo, de modo que el total equivale al σ 1,5 del prototipo; después bilineal y rampa `(v − 0,5)·k + 0,5` con k = 1,5·√(2π)·escala / 1,5 (escala = media geométrica de ancho/mw y alto/mh; k ≥ 1 para que el interior siga opaco cuando la salida es más chica que la máscara), por la alfa propia de la foto. `sharpenAlpha` se quitó (no lo usaba nadie más).

Corrida completa del banco (20 imágenes, con la variante de 960 px), medias en **modo Personas**:

| Variante | Desplaz. RMS | MAD de borde | Error de gradiente | Transición |
|---|---|---|---|---|
| anterior a 22.7 (bilineal + sharpen ×1,6) | 1,49 px | 0,117 | 3,16 | 2,29 px |
| **actual (22.7)** | 1,50 px | **0,106** (0,1062) | 3,87 | **1,00 px** |
| b3 (prototipo, máscara binaria) | 1,50 px | 0,106 (0,1062) | 3,87 | 1,00 px |

El código nuevo reproduce el prototipo: las medias coinciden y, escena por escena y en las tres fuentes, el MAD difiere en ≤ 0,0003, la transición en ≤ 0,01 px y el desplazamiento en ≤ 0,06 px (la diferencia viene de que producción redondea a bytes y parte de la máscara ya suavizada por `softMask`). Con las otras fuentes: modo rectángulo MAD 0,155 → 0,148 y transición 2,29 → 0,96 px; oráculo 0,092 → 0,088 y 2,45 → 1,05 px. Por escena (modo Personas) mejora en 14 de 20: lisos a la mitad o menos (cuadrado 0,063 → 0,028, caja 0,066 → 0,037, estrella 0,068 → 0,041, bajo contraste 0,064 → 0,033) y empeora poco donde ya se esperaba: pelo (`pelo-suelto` 0,283 → 0,289, `pelo-rizado` 0,209 → 0,219), pelaje (gato 0,152 → 0,166, perro 0,149 → 0,169) y la foto real (`person-1920` 0,1215 → 0,1253). El error de gradiente medio sube (3,16 → 3,87) por esas mismas escenas y por las esquinas vivas, que salen redondeadas (radio de ~1,5 px de trabajo).

Capturas, mismo recorte que en 21.4a (referencia | anterior | actual | c2): [`…-diagonal-cuadrado.png`](capturas/quitar-fondo-mejoras-diagonal-cuadrado.png) (borde recto sin escalones ni halo; la esquina se redondea) frente a [`…-diagonal-cuadrado-antes.png`](capturas/quitar-fondo-mejoras-diagonal-cuadrado-antes.png), y [`…-person-1920.png`](capturas/quitar-fondo-mejoras-person-1920.png) (el pelo queda con un borde liso y nítido en vez de difuso; los mechones siguen sin aparecer) frente a [`…-person-1920-antes.png`](capturas/quitar-fondo-mejoras-person-1920-antes.png).

Tiempo de `cutAlpha` solo (Node 22, un hilo, mejor de 7, círculo como máscara): 1440×1080 28 → 27 ms; 2000×1500 59 → 37 ms; 1920×2400 90 → 50 ms (el gauss extra se hace sobre la máscara de 480 px y las búsquedas de la bilineal se precalculan por fila y columna). En el banco, la columna `ms` de «actual» antes incluía ~100 ms de convertir la salida a flotantes (`Float32Array.from` con función); se cambió por un bucle, así que los `ms` de esta corrida (actual 53 ms, anterior 39 ms reimplementado en el script) no se comparan con la tabla de 21.4a. El editor llama a `cutAlpha` con la misma máscara a ≤ 3 MP: no se vuelve más lento.

Calificación: **sigue «regular»** ([informe-fase21.md](informe-fase21.md) §1). Mejora el borde de objetos lisos, que es lo que se ve dentado, pero el pelo y el pelaje finos siguen dependiendo de un modelo nuevo (21.4b).

## Qué falta (no medido aquí)

- Fotos reales: solo `person.jpg`, con referencia aproximada. Hace falta un set de fotos con licencia y máscara exacta (CC0 o propias) para calibrar la guarda de c3 antes de llevarla a `src/`.
- El modelo real de MediaPipe (corre solo en el navegador); aquí el modo Personas usa una máscara ideal.
- Tiempos y memoria en el navegador y en móviles, y fotos de 12–40 MP (aquí 1440×1080 y 1920×2400).
- Parámetros: cada variante se probó con un solo juego (radios, ε, σ, umbrales); no hubo barrido.

## Modelos (21.4b)

Fecha: 2026-12-11. Solo investigación: no se descargó ni se probó ningún modelo. Regla (fase 14 y fase 21): un modelo sirve solo si la licencia del código, la de los pesos **y** la de los datos de entrenamiento (incluido el modelo de partida) permiten el uso comercial; nada GPL/AGPL sin aprobación; excepciones ya aceptadas: MediaPipe Selfie Segmenter y Real-ESRGAN. Se parte de la tabla de la fase 14.1 en `docs/quitar-fondo-eval.md`.

Marcas: **(V)** verificado en la fuente enlazada en esta tarea; **(P)** viene de `docs/quitar-fondo-eval.md` (verificado en fases anteriores); **(NV)** no verificado en esta tarea (dato de memoria o de un tercero, o la página no se pudo abrir).

| Modelo | Código | Pesos | Datos de entrenamiento | Descarga / ¿navegador? | Bordes y pelo | Veredicto |
|---|---|---|---|---|---|---|
| **MediaPipe Selfie Segmenter** (ya en uso) | Apache-2.0 (P) | Apache-2.0 ([model card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Selfie%20Segmentation.pdf)) (P) | Fotos propias de Google, origen completo no verificable (P) | 250 KB, ya corre (`@mediapipe/tasks-vision`) | máscara de 256 px: pelo grueso, sin mechones (diagnóstico 3) | **apto con reserva** (excepción del dueño, solo personas) |
| MediaPipe **Interactive Segmenter (MagicTouch)** | Apache-2.0 (código de MediaPipe) | la [guía](https://developers.google.com/edge/mediapipe/solutions/vision/interactive_segmenter) no da licencia propia del modelo; enlaza la [tarjeta en Hugging Face](https://huggingface.co/litert-community/MediaPipe-InteractiveSegmenter-MagicTouch) (no leída) (V) | la guía no dice los datos (V) | entrada 768×768, int8 (V); corre con la misma librería | no medido | **no verificable**; la excepción del dueño **no** lo cubre (es solo Selfie Segmenter) |
| BRIA **RMBG-1.4** | — | no comercial; comercial con acuerdo pago (P, [HF](https://huggingface.co/briaai/RMBG-1.4)) | imágenes con licencia de BRIA (P) | ~44–176 MB (NV) | buena (NV) | **no apto** (pesos no comerciales) |
| BRIA **RMBG-2.0** | — | **CC BY-NC 4.0**: «Commercial use is subject to a commercial agreement with BRIA» ([README](https://raw.githubusercontent.com/Bria-AI/RMBG-2.0/dev/README.md)) (V) | «over 15,000 high-quality, high-resolution, manually labeled» imágenes con licencia (V) | 221 M parámetros (V), arquitectura BiRefNet | muy buena en pelo (NV) | **no apto** (pesos no comerciales); se puede usar **como servicio** (ver Bria API) |
| BRIA **RMBG-3.0** (nuevo, 2026-11-10) | — | **CC BY-NC 4.0** con acceso restringido, según [un blog de terceros](https://studio.aifilms.ai/blog/bria-rmbg-3-open-source-vfx-background-removal); la [tarjeta](https://huggingface.co/briaai/RMBG-3.0) no se pudo abrir (NV) | «fully licensed» (mismo blog) (NV) | ~8 B parámetros, 20–24 GB de VRAM en BF16 (NV): **no corre en el navegador** | — | **no apto** |
| **BiRefNet** | MIT (P) | MIT (P) | DIS5K-TR, combinaciones de HRSOD/UHRSD/**DUTS**, CAMO/COD10K (sección 4.1 del [artículo](https://arxiv.org/html/2401.03407v7)) (V); backbone Swin-L (V) preentrenado en ImageNet (NV) | ~170–900 MB en ONNX (NV) | la mejor de los abiertos en pelo (NV) | **no apto** (DIS5K y DUTS solo investigación, P) |
| **U²-Net / u2netp / IS-Net (DIS)** | Apache-2.0 (P) | Apache-2.0 (P) | DUTS-TR / DIS5K (P) | 4,7–176 MB, ONNX | media | **no apto** (P; ya descartado en 12.3/14.1) |
| **BEN2** (Prama) | MIT | MIT («Our Base model is open source») ([tarjeta](https://huggingface.co/PramaLLC/BEN2/blob/main/README.md)) (V) | «trained on the **DIS5k** and our 22K proprietary segmentation dataset» (V) | ONNX disponible (V), tamaño no dicho | buena (NV) | **no apto** (DIS5K) |
| **BEN3** (Prama, novedad 2026-12) | MIT según su [wiki](https://github.com/PramaLLC/BEN3/wiki) (V); pero [un análisis](https://traictory.com/news/2026-12-03-ben3-background-removal-open-release) dice que el repositorio **no tiene archivo LICENSE** y GitHub informa `license: null` (V, del tercero) | los pesos abiertos son solo el «generador de hipótesis»; la red de fusión que da el mejor resultado **no se publica** y el modelo completo es propietario (V) | ~38.000 imágenes de un dataset **propietario de Prama**, no publicado (wiki, V); encoder **DINOv3 ViT-B/16** | entrada 1024×1024, `ben3.onnx` FP32 en Hugging Face (V); tamaño no dicho; un ViT-B a 1024 px es pesado para el navegador (NV) | no medido | **no apto por ahora (no verificable)**: licencia ambigua y modelo de partida DINOv3 (ver abajo) |
| **DINOv3** (encoder de BEN3, S3OD…) | — | [DINOv3 License](https://ai.meta.com/resources/models-and-libraries/dinov3-license): licencia propia de Meta, mundial y sin regalías, sin límite a lo no comercial, con atribución obligatoria «Built with DINOv3» y prohibiciones de uso (V) | LVD-1689M, imágenes web de Meta (P, fase 14.1) — origen y licencia de las imágenes no publicados | — | — | **dudoso**: en 14.1 ya pesó para descartar S3OD |
| **MODNet** (retratos) | Apache-2.0: «The code, models, and demos in this repository … are released under the Apache License 2.0» ([GitHub](https://github.com/ZHKKKe/MODNet)) (V) | Apache-2.0 (V) | el repositorio solo remite al artículo; datos de retratos propios y backbone MobileNetV2 preentrenado (NV); el modelo de la demo en línea «unpublished» (V) | ~25 MB en ONNX, corre con onnxruntime-web (NV) | matting real (alfa suave) pero solo personas | **no verificable** (datos); y no suma frente a MediaPipe salvo en pelo |
| **ViTMatte** | MIT ([GitHub](https://github.com/hustvl/ViTMatte)) (V) | sin licencia aparte (V) | Composition-1K (Adobe) y Distinctions-646 (V, enlazados en el README); ambos de uso en investigación y backbone ViT preentrenado con DINO en ImageNet (NV) | ~100–400 MB (NV); necesita trimapa | el mejor en pelo de esta lista (NV) | **no apto** (datos) |
| **MatteFormer** | — | — | Composition-1K ([artículo](https://arxiv.org/pdf/2203.15662)) (NV) | — | — | **no apto** (datos) |
| **SAM** (ViT-H/L/B) | Apache-2.0 (NV) | Apache-2.0 (NV) | **SA-1B**: licencia «Limited», uso previsto «**Research purposes only**» ([página del dataset](https://ai.meta.com/datasets/segment-anything/)) (V) | 375 MB–2,5 GB; ONNX del decodificador | segmentación por clic, borde binario | **no apto** (SA-1B) |
| **SAM 2** | Apache-2.0 (V, [blog de Meta](https://ai.meta.com/blog/segment-anything-2/)) | Apache-2.0 (V) | SA-1B + SA-V (CC BY 4.0) + «an additional internal licensed video dataset» (V) | 39–224 M parámetros (NV) | binario por clic | **no apto** (incluye SA-1B) |
| **SAM 3** (nov. 2025) | [SAM License](https://huggingface.co/facebook/sam3/blob/main/LICENSE) de Meta, 2025-11-19: licencia mundial sin regalías, sin cláusula no comercial, con prohibiciones (ITAR, militar) e indemnidad (V) | ídem (V) | no revisado (NV) | ~850 M parámetros (NV): no apto para el navegador | binario por concepto/texto | **no verificable** (datos) |
| **MobileSAM** | Apache-2.0 ([tarjeta](https://huggingface.co/Uminosachi/MobileSAM/blob/main/README.md?code=true)) (V) | Apache-2.0 | destilado de SAM con un subconjunto de SA-1B (NV) | ~40 MB, corre en el navegador (NV) | binario por clic | **no apto** (SA-1B y maestro SAM) |
| **EdgeSAM** | **NTU S-Lab License 1.0** ([ecosyste.ms](https://awesome.ecosyste.ms/projects/github.com%2Fchongzhou96%2FEdgeSAM)) (V), que es no comercial (NV) | ídem | destilado del encoder de SAM ([arXiv](https://arxiv.org/abs/2312.06660)) (V) | ~10 MB (NV) | binario por clic | **no apto** |
| **Depth Anything V2** (fondo por profundidad) | — | Small: **Apache-2.0**; Base/Large/Giant: **CC-BY-NC-4.0** ([README](https://raw.githubusercontent.com/DepthAnything/Depth-Anything-V2/main/README.md)) (V) | sintéticos + imágenes reales con etiqueta automática (entre ellas SA-1B e ImageNet) y encoder DINOv2 (NV) | Small ~25 M parámetros, corre con transformers.js (NV) | la profundidad no da bordes de recorte; sirve solo como pista | **no apto** (datos) |
| Modelos que aloja **Replicate** (`lucataco/remove-bg` = Carve/tracer_b7, Apache-2.0; `851-labs/background-remover` = paquete `transparent-background`) | (V, páginas de [remove-bg](https://replicate.com/lucataco/remove-bg) y [background-remover](https://replicate.com/851-labs/background-remover)) | — | tracer_b7 e InSPyReNet se entrenan con DUTS y similares (NV) | — | — | **no apto** (mismos datos de saliencia) |
| **GrabCut propio** (en uso) | propio | — | ninguno | KB | ver diagnóstico | **apto** |

**Conclusión de modelos.** En 2026 apareció una sola novedad abierta que podría servir (**BEN3**, con datos propietarios del autor en lugar de DIS5K), pero hoy **no cumple** la regla: la licencia no está en el repositorio (solo la nombra la wiki), lo publicado no es el modelo completo, el dataset no es público y parte de DINOv3 (licencia de Meta con atribución y datos web no publicados). Todos los demás modelos generales se entrenan con DUTS, DIS5K, SA-1B o Composition-1K, o tienen pesos no comerciales (BRIA). **No hay un modelo general que cumpla la regla y corra en el navegador.** Lo que sí existe con datos con licencia es el modelo de BRIA, pero solo **como servicio pago** (sección siguiente). Si el dueño quisiera BEN3 habría que: pedir a Prama la licencia escrita de los pesos y del dataset, aceptar DINOv3 explícitamente (como se hizo con MediaPipe) y medir tamaño y tiempo en el navegador.

## Servicios en la nube (21.4b)

No se crearon cuentas ni se subieron imágenes. Precios en USD tomados de las páginas oficiales el 2026-12-10/11; «1k/10k/100k» = costo al mes para 1.000 / 10.000 / 100.000 imágenes, calculado con el precio publicado (sin descuentos por volumen que haya que negociar).

| Servicio | Qué hace | Precio por imagen | 1k / 10k / 100k | Capa gratis | Pago | Resultado y datos | Estado |
|---|---|---|---|---|---|---|---|
| **Bria API** (RMBG-2.0 alojado) | quita el fondo (alfa) | **US$0,018** ([precios](https://bria.ai/pricing)) (V) | 18 / 180 / 1.800 | **100 llamadas**, sin tarjeta (V) | pago por uso; ciclo de cobro y medios no publicados (V) | modelos «trained on 100% licensed data» ([docs](https://docs.bria.ai/safety)) (V); **retención de las imágenes y uso para entrenar: no lo dice la página de seguridad** (V); términos del resultado no revisados (NV) | activo |
| Bria vía **fal.ai** | el mismo modelo | US$0,018 ([fal](https://fal.ai/models/fal-ai/bria/background/remove/llms.txt)) (V) | 18 / 180 / 1.800 | no revisado | no revisado | fal dice «Trained exclusively on licensed data for safe and risk-free commercial use» (V); un intermediario más con los datos | activo |
| **Photoroom API** (Remove Background, plan Basic) | quita el fondo | **US$0,02** ([precios](https://www.photoroom.com/en/api/pricing)) (V) | 20 / 200 / 2.000 (Enterprise con descuento, sin cifras) | la capa gratis (1.000 llamadas/mes con marca de agua) es de la **Image Editing API**, no de Remove Background (V) | planes **mensuales prepagos** (p. ej. US$20 = 1.000 imágenes; el cambio de plan se cobra en el acto; las imágenes no usadas no pasan al mes siguiente) (V) | «For users of the Photoroom API, images are neither stored nor used for training purposes unless explicitly requested» ([ayuda](https://help.photoroom.com/en/articles/10067660-does-the-ai-learn-from-your-images)) (V); «Customers own all Customer content» ([ayuda](https://help.photoroom.com/en/articles/8519362-ownership-of-images)) (V) | activo |
| **Pixelcut API** | quita el fondo | 5 créditos × US$0,01 = **US$0,05** ([precios](https://pixelcut.ai/docs/developer-guide/getting-started/pricing)) (V) | 50 / 500 / 5.000 | 100 créditos (= 20 imágenes) (V) | planes mensuales de créditos desde US$10 (V) | no revisado (tienen [página de privacidad de datos](https://www.pixelcut.ai/docs/developer-guide/resources/data-privacy.md), NV) | activo |
| **Slazzer API** | quita el fondo | suscripción: US$0,094 (1k) → US$0,052 (10k) → US$0,035 (50k); recarga suelta US$0,11–0,60 ([precios](https://www.slazzer.com/pricing)) (V) | 94 / 518 / cotización (Enterprise > 100k al año) | 2 créditos (V) | suscripción mensual o recargas que vencen a los 2 años (V) | hasta 25 MP y 12 MB (V); privacidad y términos no revisados (NV) | activo |
| **remove.bg** (Canva) | — | — | — | — | — | — | **cerrado**: la web y la **API de autoservicio dejaron de funcionar el 2026-12-01**; las páginas de remove.bg hoy redirigen a canva.com (comprobado: `remove.bg/pricing` → 302 a `canva.com/pricing`). Fechas según [Photoroom](https://www.photoroom.com/blog/remove-bg-shutting-down) (competidor) y [AlternativeTo](https://alternativeto.net/news/2026/9/end-of-an-era-remove-bg-shuts-down-standalone-service-and-moves-to-the-canva-ecosystem/); la [nota oficial de Canva](https://www.canva.com/help/removebg-migrated-to-canva/) no se pudo abrir (NV). La API pasaría a Leonardo.ai (NV) |
| **Clipdrop** (Stability → Jasper) | — | sin precio publicado | — | — | desde el 2026-06-04 la página de la API ya no vende créditos: formulario de contacto de Jasper ([usagepricing](https://usagepricing.com/blueprint/activity/clipdrop-2026-06-04-api-pricing-delisted)) (V, tercero) | — | solo por venta directa |
| **Picsart API** | quita el fondo (modelo `picsart-sod-v8-2`) | **no visible** («Billed at this model's published rate», [página](https://picsart.com/api-platform/models/picsart-sod-v8-2/pricing)) (V) | — | no visible | pago por generación, sin suscripción mínima ([catálogo](https://picsart.com/api-platform/models)) (V) | no revisado | activo, precio sin verificar |
| **Cloudinary** (complemento AI Background Removal) | quita el fondo como transformación | **no verificado**: la página de precios no lo menciona; plan gratis de 25 créditos/mes y planes desde US$99/mes ([precios](https://cloudinary.com/documentation/pricing.md)) (V) | — | complementos con capa gratis «suitable for testing» (V) | — | exige **subir y guardar** la foto en Cloudinary para transformarla (NV) | activo, sin precio claro |
| **Google Cloud** (Vertex AI) | **no hay quitar fondo con transparencia**: Imagen 3 (`imagen-3.0-capability-001`) **reemplaza** el fondo y devuelve PNG del mismo tamaño, sin alfa ni máscara sola; el modelo figura discontinuado, con `gemini-2.5-flash-image` como reemplazo, y pide migrar antes del 2026-06-30 ([docs](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/image/edit-product-image)) (V). `image-segmentation-001` (máscaras) existe en el SDK como *preview* y en el foro aparece como **por lista de permitidos** ([foro](https://discuss.ai.google.dev/t/allowlist-request-image-segmentation-001-on-vertex-ai-project-juanmamoreno/186981)) (V). Cloud Vision no quita fondos | precio no verificado (la [página de precios](https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing) no se pudo abrir) | — | crédito de bienvenida de Google Cloud (NV) | tarjeta, cobro posterior; algunos medios exigen un **prepago único para activar la cuenta, cuyo monto depende del país** (no lista Argentina) ([facturación](https://docs.cloud.google.com/billing/docs/how-to/payment-methods)) (V) | términos de Google Cloud, como TTS | **no sirve** para esta herramienta |
| **AWS** (Bedrock, Nova Canvas `BACKGROUND_REMOVAL`) | quita el fondo con píxeles transparentes; ≤ 4,19 MP, lados 320–4096 ([docs](https://docs.aws.amazon.com/nova/latest/userguide/image-gen-access.html)) (V) | US$0,04 (≤ 1024²) / US$0,06 (≤ 2048²), estándar, según [un tercero](https://www.developersdigest.tech/models/image-generation/amazon-bedrock) (NV) | 40 / 400 / 4.000 (≤ 1 MP) | no verificado | tarjeta, cobro posterior (NV) | Bedrock no usa las entradas para entrenar (NV) | el mismo tercero dice **fin de vida 2026-09-30**; no se confirmó en la [página oficial de ciclo de vida](https://docs.aws.amazon.com/bedrock/latest/userguide/model-lifecycle.html) (NV) |
| **Azure** (AI Vision) | — | — | — | — | — | — | **retirado**: «On March 31, 2025, the Azure AI Image Analysis 4.0 Segment API and background removal service were retired» ([docs](https://learn.microsoft.com/en-us/azure/ai-services/computer-vision/how-to/background-removal)) (V) |
| **Replicate** (modelos de la comunidad) | quita el fondo | ~US$0,0004 ([tracer_b7](https://replicate.com/lucataco/remove-bg), [transparent-background](https://replicate.com/851-labs/background-remover)) (V) | ~0,4 / 4 / 40 | no revisado | no revisado | los modelos no cumplen la regla de datos (tabla de modelos) | **no apto** |

**Pago desde Argentina.** Ningún proveedor de la tabla dice en su página de precios si acepta tarjetas argentinas ni si cobra un adelanto; **no se pudo verificar sin crear una cuenta**. Lo verificado: Photoroom y Pixelcut cobran planes mensuales por adelantado (es un prepago del plan, no un depósito); Bria cobra «pay per use» sin decir cuándo; Google puede pedir un prepago único según el país y el medio de pago (el mismo caso que TTS, `docs/tts-nube.md`, paso 2). Los recargos e impuestos a consumos en el exterior con tarjeta argentina tampoco se revisaron aquí.

**Privacidad.** Hoy la herramienta promete que la foto no sale del navegador. Cualquier servicio de esta tabla rompe esa promesa para las fotos que se le envíen: haría falta (como en TTS) que sea **opcional**, con aviso junto al botón («Tu foto se envía a <proveedor> para quitar el fondo y no la guardamos»), sumar al proveedor en la política de privacidad (5 idiomas) y que la foto pase por nuestro servidor sin guardarse ni registrarse. Solo Photoroom dice por escrito que la API no guarda ni entrena con las imágenes; para Bria hay que leer sus [términos](https://labs.bria.ai/terms-of-service) y su [política de privacidad](https://bria.ai/privacy-policy) antes de decidir (NV).

## Recomendación final (21.4b)

| Opción | Qué resuelve | Costo | Esfuerzo | Riesgo |
|---|---|---|---|---|
| **1. Seguir sin modelo nuevo**: b3 ya y c3/b4 detrás de medición (sección «Recomendación y esfuerzo» de arriba) | bordes de objetos, logos y productos; el pelo mejora poco (solo b4) | US$0 | **S** (b3) + **M** (c3 con fotos reales) | ninguno de licencias; el pelo fino sigue mal |
| **2. Modo «Alta calidad (nube)» opcional con Bria API** | pelo, pelaje y objetos con el modelo de datos con licencia | US$0,018 por imagen; con un tope mensual de 1.000 imágenes, **≤ US$18/mes**; 100 gratis para probar | **M** (3–5 días): ruta `/api/...` del lado del servidor copiando el patrón de `/api/tts` (clave en el servidor, token, límites por IP, tope mensual atómico en MongoDB, sin guardar ni registrar la foto), botón y aviso en la página, política de privacidad ×5, tests y e2e con un servidor falso | rompe «todo en el navegador» para quien lo elija; dependencia de un proveedor (remove.bg, Clipdrop y Azure se cerraron o retiraron en 2025–2026); retención de datos de Bria sin verificar |
| 2b. Lo mismo con **Photoroom** | igual | US$0,02 por imagen en planes mensuales prepagos (US$20 = 1.000) | **M** | sus datos de entrenamiento no se revisaron; sí dice por escrito que no guarda las imágenes |
| 3. Modelo en el navegador (BEN3 u otro) | pelo sin nube | US$0 + hosting de un archivo grande | **L** | hoy no cumple la regla; requiere respuestas escritas de Prama y aceptar DINOv3 |

**Propuesta**: **opción 1 ahora** (no cambia la promesa de privacidad ni cuesta nada) y, si el dueño quiere pelo fino, **opción 2 con Bria** como botón opcional con tope mensual bajo, siguiendo el mismo diseño que la voz IA en la nube. Google Cloud **no** es una opción: no tiene un servicio de quitar fondo con transparencia disponible para cualquier cuenta.

**Qué tiene que decidir el dueño**
1. ¿Acepta un modo **opcional** que envía la foto a un tercero (cambia el texto de privacidad de la herramienta)?
2. Si sí: ¿Bria (datos con licencia, más barato, retención sin verificar) o Photoroom (no guarda imágenes por escrito, datos de entrenamiento sin verificar)? Antes de pagar, leer los términos y la política de privacidad del elegido y comprobar que la tarjeta argentina funcione (crear la cuenta lo hace el dueño).
3. Tope mensual de imágenes y presupuesto con alerta (p. ej. 1.000 imágenes ≈ US$18).
4. ¿Pedir a Prama la licencia escrita de BEN3 y considerar DINOv3 como excepción? (Recomendación: no por ahora.)

## Qué no se pudo verificar (21.4b)

- Páginas que no se pudieron abrir: la nota oficial de Canva sobre remove.bg, la tarjeta de RMBG-3.0 y la de RMBG-1.4 en Hugging Face, la página de precios de IA generativa de Google Cloud.
- Pago con tarjeta argentina y adelantos de cada proveedor (no se crearon cuentas); impuestos a consumos en el exterior.
- Retención de imágenes y términos del resultado de Bria, Pixelcut, Slazzer, Picsart y Cloudinary; precio real del quitar fondo de Picsart y Cloudinary.
- Precio y fin de vida de Nova Canvas en AWS (solo fuente de terceros).
- Datos de entrenamiento de MODNet, SAM 3, Depth Anything V2, ViTMatte y MatteFormer, y tamaños de descarga de casi todos los modelos (marcados NV).
- Calidad: ningún modelo ni servicio se probó con fotos; las afirmaciones sobre pelo de la tabla de modelos son de las fuentes, no medidas.
