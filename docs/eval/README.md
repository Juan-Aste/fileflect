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
