# Pruebas en el celular (Fase 22.21)

Todo lo medido hasta ahora fue en Chromium de escritorio. Falta saber qué pasa en un celular real, sobre todo con la memoria. Son 5 pruebas cortas en **https://fileflect.com**, con archivos que ya tengas. Un solo archivo por prueba, de a uno, y con la pestaña del navegador al frente (no cambies de app mientras corre).

## Antes de empezar
- Usá el navegador que usás normalmente (Chrome en Android, Safari en iPhone).
- Cerrá las otras pestañas para que la prueba sea pareja.
- Anotá el modelo del celular y la versión del sistema en la tabla.
- Si algo falla, no pasa nada: es justo lo que queremos saber. Anotá qué viste.

## Qué anotar en cada prueba
1. **¿Terminó?** Sí, No, o «terminó pero con error» (copiá el mensaje).
2. **¿Cuánto tardó?** Aproximado, con el cronómetro del celular, desde que tocás el botón hasta que aparece el resultado.
3. **¿La pestaña se cerró o se recargó sola?** Sí o No. Si se recargó, perdiste lo que estabas haciendo: es el dato más importante.
4. **¿El celular se puso muy lento, caliente o se trabó?** Sí o No.

## Las 5 pruebas
| # | Herramienta | Archivo | Qué hacer |
|---|---|---|---|
| 1 | Comprimir imagen | Una foto de 12 MP sacada con el celular (la original, sin achicar) | Elegirla y comprimir con las opciones por defecto |
| 2 | Convertir audio (a MP3) | Un audio largo (10 minutos o más; vale una nota de voz o un WAV) | Elegirlo y convertirlo a MP3 |
| 3 | Comprimir video | Un video 1080p de 30 segundos a 1 minuto | Elegirlo y comprimir con las opciones por defecto |
| 4 | PDF a PowerPoint | Un PDF largo (50 páginas o más) | Elegirlo y convertir. Anotá si apareció un aviso de peso antes de empezar |
| 5 | Markdown a HTML | Un archivo `.md` grande (1 MB o más; si no tenés, pegá mucho texto) | Elegirlo y convertir. Anotá si apareció un aviso |

## Tabla para completar
Celular: _______________  Sistema: _______________  Navegador: _______________  Fecha: _______________

| # | Herramienta | Tamaño del archivo | ¿Terminó? | Tiempo | ¿Se cerró o recargó la pestaña? | ¿Se trabó el celular? | Notas / mensaje de error |
|---|---|---|---|---|---|---|---|
| 1 | Comprimir imagen | | | | | | |
| 2 | Convertir audio | | | | | | |
| 3 | Comprimir video | | | | | | |
| 4 | PDF a PowerPoint | | | | | | |
| 5 | Markdown a HTML | | | | | | |

Cuando completes la tabla, avisá: la Fase 22 (tarea 22.22) vuelca los resultados en `docs/eval/` y, si alguna prueba falla o recarga la pestaña, agrega el arreglo.

## Por qué estas cinco
Son los casos donde la medición de escritorio dejó un riesgo de memoria sin confirmar: foto de 12 MP (~1,2 GB estimado), audio largo (~1,1 GB con un WAV de 10 min), video 1080p, PDF largo a PowerPoint y Markdown grande. Ver `imagenes.md`, `audio-video.md` y `pdf.md`.
