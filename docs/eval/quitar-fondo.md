# Quitar fondo: diagnóstico de los bordes y mejoras

Fecha: 2026-12-11. Tarea 21.4a (parte 1 de 21.4). Es investigación: **no se cambió `src/`**; los prototipos están en `scripts/eval/`. La parte 2 (modelos y servicios en la nube) es 21.4b y se agrega a este mismo archivo.

## Cómo se midió

```
npx vite-node --config vitest.config.ts scripts/eval/families/fondo-mejoras.ts      # ~12 min, Node 22, un hilo
EVAL_ONLY=diagonal-cuadrado,pelo-suelto EVAL_SKIP_960=1 npx vite-node …              # prueba rápida, no escribe el JSON
```

- **Código real**: el script importa `downscale`, `workSize`, `softMask`, `cutAlpha` (bilineal + `sharpenAlpha` ×1,6) de `src/lib/bg-remove/cutout.ts`, `buildTrimap`/`grabCut` de `grabcut.ts` y `trimapFromMask` de `people.ts`. La variante «actual» es, píxel a píxel, lo que exporta el worker (`cutout.worker.ts` → `applyMask`).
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

El borde que sale es **a la vez borroso y escalonado**: `softMask` (radio 1) + bilineal ensanchan la transición a ~0,75 px por cada px de ampliación (la referencia tiene 0,58 px), y `sharpenAlpha` la vuelve a angostar sin quitar el escalón, porque el escalón ya está en la máscara binaria de 480 px. Se ve en `capturas/quitar-fondo-mejoras-diagonal-cuadrado.png` (paneles, de izquierda a derecha: referencia | actual | isocontorno (b3) | matting + filtro guiado (c2); recorte de 120×90 px ×3 sobre magenta). Coincide con lo medido en el navegador en 21.2c4 (0,87 → 3,4 → 7,2 px de transición a 480 → 1920 → 4000 px).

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

## Qué falta (no medido aquí)

- Fotos reales: solo `person.jpg`, con referencia aproximada. Hace falta un set de fotos con licencia y máscara exacta (CC0 o propias) para calibrar la guarda de c3 antes de llevarla a `src/`.
- El modelo real de MediaPipe (corre solo en el navegador); aquí el modo Personas usa una máscara ideal.
- Tiempos y memoria en el navegador y en móviles, y fotos de 12–40 MP (aquí 1440×1080 y 1920×2400).
- Parámetros: cada variante se probó con un solo juego (radios, ε, σ, umbrales); no hubo barrido.
