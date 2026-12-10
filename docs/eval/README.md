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
| `hojas` | **pendiente**: el banco está escrito (`families/hojas.ts`) pero el entorno de esta ejecución no pudo instalar SheetJS 0.20.3 (`cdn.sheetjs.com` bloqueado) y con la 0.18.5 el motor lee 0 filas (no existe `!data` denso). Correrlo donde esté instalada la dependencia real |

## Cómo correr las familias de 21.2b
```
export NODE_OPTIONS=--max-old-space-size=6000   # Markdown de 3 MB y JSON de 24 MB necesitan memoria
npx vite-node --config vitest.config.ts scripts/eval/run.ts datos subtitulos fuentes cad modelos3d comprimidos imagenes utilidades
npx vite-node --config vitest.config.ts scripts/eval/run.ts hojas   # solo con SheetJS 0.20.3 instalado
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
