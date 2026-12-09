# Inventario de URLs indexables (fase 20.0a, 2026-12-09)

Generado por `scripts/seo/inventory.ts` (`npx vite-node --config vitest.config.ts scripts/seo/inventory.ts > docs/seo/inventario-2026-12.md`) a partir del sitemap real (`src/lib/seo.ts`) y de `docs/seo/gsc-2026-11-27/rendimiento-paginas.csv`. **No cambia nada del sitio**: la tarea 20.0b aplica este resultado en `src/config/indexing.ts`.

## Criterio (aprobado por el dueño)

**Queda indexada** una página si (1) tuvo al menos 1 clic o 20 impresiones en es/en/pt en la exportación del 2026-11-27; o (2) es la portada, «Todas las herramientas», el índice de guías, una guía, «Quiénes somos», contacto o legales; o (3) es la URL principal de una herramienta (en las herramientas unificadas de la fase 20, la de la familia con más demanda) o una herramienta que no tiene otra parecida indexada. **Sale** (pasa a `noindex, follow`, canonical a sí misma y fuera del sitemap, sigue respondiendo 200): las URLs de una herramienta unificada que no son la principal y no tienen demanda, las conversiones y las páginas long tail sin demanda y las categorías con menos de 5 entradas.

Cómo se aplicó:
- La unidad es la página en sus tres idiomas indexados (es, en, pt): la demanda se suma entre los tres, así los `hreflang` quedan completos y `indexing.ts` sigue decidiendo por herramienta, par o categoría, no por idioma.
- Las herramientas unificadas son las de 20.2a (Ordenar/Rotar/Eliminar/Extraer PDF), 20.4a (conversores de datos) y 20.4b (hojas de cálculo). Dividir PDF, Unir PDF, Unir Excel y Separar Excel no se juntan por URL y quedan como herramientas independientes (criterio 3).
- Una conversión con demanda que hoy está en `noindex` no vuelve aquí: necesita texto propio (regla de 19.2b) y sigue en la tarea 20.5b. Se lista aparte.
- La demanda es la de una sola exportación (la del 27/11, ya en plena caída de impresiones). Una página sin demanda ahí puede ser demanda baja o mala posición: por eso las páginas que salen siguen funcionando y se pueden volver a indexar cambiando `indexing.ts`.

## Totales por tipo (URLs en es + en + pt)

| Tipo | Páginas hoy | URLs hoy | Páginas después | URLs después | Salen (URLs) |
|---|---|---|---|---|---|
| portada | 1 | 3 | 1 | 3 | 0 |
| herramienta | 99 | 297 | 92 | 276 | 21 |
| conversión | 38 | 114 | 19 | 57 | 57 |
| long tail | 12 | 25 | 8 | 20 | 5 |
| categoría | 10 | 30 | 9 | 27 | 3 |
| guía | 20 | 60 | 20 | 60 | 0 |
| legales y otras | 5 | 15 | 5 | 15 | 0 |
| **Total** | **185** | **544** | **154** | **458** | **86** |

Las URLs de hoy coinciden una por una con las 544 del sitemap (el script falla si no). Fuera de este recuento ya hay páginas en `noindex` desde 19.2 (conversiones, 4 herramientas, categorías chicas) y todo fr/zh desde 20.5a.

## Salen del índice (31 páginas, 86 URLs)

### herramienta (7)

| Página (slug en es) | Clics | Impr. | Pos. | Motivo |
|---|---|---|---|---|
| extraer-paginas-pdf | 0 | 14 | 69.0 | URL secundaria sin demanda de la herramienta unificada: ordenar/rotar/eliminar/extraer páginas PDF (20.2a); principal: ordenar-pdf |
| eliminar-paginas-pdf | 0 | 3 | 86.7 | URL secundaria sin demanda de la herramienta unificada: ordenar/rotar/eliminar/extraer páginas PDF (20.2a); principal: ordenar-pdf |
| json-a-xml | 0 | 1 | 39.0 | URL secundaria sin demanda de la herramienta unificada: conversores de datos (20.4a); principal: json-a-csv |
| yaml-a-json | 0 | 1 | 58.0 | URL secundaria sin demanda de la herramienta unificada: conversores de datos (20.4a); principal: json-a-csv |
| csv-a-json | 0 | 0 | – | URL secundaria sin demanda de la herramienta unificada: conversores de datos (20.4a); principal: json-a-csv |
| json-a-yaml | 0 | 0 | – | URL secundaria sin demanda de la herramienta unificada: conversores de datos (20.4a); principal: json-a-csv |
| xml-a-json | 0 | 0 | – | URL secundaria sin demanda de la herramienta unificada: conversores de datos (20.4a); principal: json-a-csv |

### conversión (19)

| Página (slug en es) | Clics | Impr. | Pos. | Motivo |
|---|---|---|---|---|
| jpg-a-ico | 0 | 19 | 71.9 | indexada hoy pero sin demanda en la exportación |
| svg-a-png | 0 | 17 | 54.9 | indexada hoy pero sin demanda en la exportación |
| powerpoint-a-pdf | 0 | 15 | 80.8 | indexada hoy pero sin demanda en la exportación |
| jpg-a-avif | 0 | 14 | 30.7 | indexada hoy pero sin demanda en la exportación |
| bmp-a-jpg | 0 | 12 | 56.3 | indexada hoy pero sin demanda en la exportación |
| svg-a-jpg | 0 | 12 | 66.2 | indexada hoy pero sin demanda en la exportación |
| gif-a-jpg | 0 | 11 | 79.4 | indexada hoy pero sin demanda en la exportación |
| gif-a-png | 0 | 9 | 32.6 | indexada hoy pero sin demanda en la exportación |
| jpg-a-webp | 0 | 8 | 59.0 | indexada hoy pero sin demanda en la exportación |
| jpg-a-png | 0 | 7 | 15.9 | indexada hoy pero sin demanda en la exportación |
| ppt-a-pdf | 0 | 7 | 69.7 | indexada hoy pero sin demanda en la exportación |
| doc-a-pdf | 0 | 6 | 33.0 | indexada hoy pero sin demanda en la exportación |
| avif-a-png | 0 | 4 | 54.3 | indexada hoy pero sin demanda en la exportación |
| png-a-webp | 0 | 4 | 32.0 | indexada hoy pero sin demanda en la exportación |
| heic-a-jpg | 0 | 3 | 43.0 | indexada hoy pero sin demanda en la exportación |
| ico-a-png | 0 | 3 | 38.3 | indexada hoy pero sin demanda en la exportación |
| jpg-a-pdf | 0 | 0 | – | indexada hoy pero sin demanda en la exportación |
| pdf-a-word | 0 | 0 | – | indexada hoy pero sin demanda en la exportación |
| word-a-pdf | 0 | 0 | – | indexada hoy pero sin demanda en la exportación |

### long tail (4)

| Página (slug en es) | Clics | Impr. | Pos. | Motivo |
|---|---|---|---|---|
| heic-a-jpg-desde-iphone | 0 | 9 | 31.4 | sin demanda (≥1 clic o ≥20 impresiones) |
| convertir-foto-para-el-sat | 0 | 4 | 7.0 | sin demanda (≥1 clic o ≥20 impresiones) |
| pdf-para-gov-br | 0 | 2 | 6.0 | sin demanda (≥1 clic o ≥20 impresiones) |
| reducir-pdf-para-whatsapp | 0 | 0 | – | sin demanda (≥1 clic o ≥20 impresiones) |

### categoría (1)

| Página (slug en es) | Clics | Impr. | Pos. | Motivo |
|---|---|---|---|---|
| herramientas-de-libros-electronicos (3 entradas) | 0 | 6 | 49.7 | menos de 5 entradas (3) y sin demanda |

## Quedan indexadas (154 páginas, 458 URLs)

### portada (1)

| Página (slug en es) | Clics | Impr. | Pos. | Motivo |
|---|---|---|---|---|
| Portada | 15 | 28 | 6.0 | portada (criterio 2) |

### herramienta (92)

| Página (slug en es) | Clics | Impr. | Pos. | Motivo |
|---|---|---|---|---|
| json-a-excel | 0 | 347 | 31.1 | tiene demanda (criterio 1); herramienta unificada: hojas de cálculo (20.4b) |
| excel-a-csv | 5 | 270 | 48.5 | tiene demanda (criterio 1); herramienta unificada: hojas de cálculo (20.4b) |
| convertir-mayusculas-minusculas | 1 | 115 | 60.5 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| convertir-fuentes | 4 | 85 | 65.8 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| excel-a-json | 0 | 85 | 39.6 | tiene demanda (criterio 1); herramienta unificada: hojas de cálculo (20.4b) |
| unir-videos | 1 | 54 | 30.1 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| unir-audio | 0 | 52 | 72.4 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| convertir-epub | 2 | 45 | 41.1 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| convertir-hoja-de-calculo | 1 | 44 | 41.9 | tiene demanda (criterio 1); herramienta unificada: hojas de cálculo (20.4b) |
| imagen-a-texto | 0 | 42 | 48.0 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| extraer-audio-de-video | 0 | 40 | 66.6 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| cambiar-velocidad-video | 0 | 39 | 57.4 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| codificar-base64 | 1 | 36 | 49.4 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| rotar-imagen | 0 | 36 | 60.1 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| formatear-yaml | 0 | 33 | 13.2 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| xls-a-xlsx | 1 | 32 | 72.6 | tiene demanda (criterio 1); herramienta unificada: hojas de cálculo (20.4b) |
| convertir-subtitulos | 0 | 29 | 62.4 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| leer-texto-en-voz-alta | 1 | 29 | 70.3 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| generador-lorem-ipsum | 0 | 27 | 53.6 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| extraer-imagenes-pdf | 0 | 26 | 69.8 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| foto-carnet | 0 | 26 | 56.5 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| conversor-de-colores | 0 | 25 | 35.8 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| conversor-de-unidades | 0 | 25 | 8.5 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| convertir-video | 0 | 25 | 64.4 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| crear-zip | 0 | 25 | 67.8 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| csv-a-excel | 0 | 24 | 73.1 | tiene demanda (criterio 1); herramienta unificada: hojas de cálculo (20.4b) |
| contador-de-palabras | 0 | 23 | 30.8 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| json-a-csv | 0 | 23 | 10.0 | tiene demanda (criterio 1); herramienta unificada: conversores de datos (20.4a) |
| rotar-pdf | 0 | 23 | 67.3 | tiene demanda (criterio 1); herramienta unificada: ordenar/rotar/eliminar/extraer páginas PDF (20.2a) |
| sincronizar-subtitulos | 0 | 21 | 69.2 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| agregar-texto-a-imagen | 0 | 20 | 59.5 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| proteger-pdf | 0 | 20 | 70.4 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| crear-epub | 0 | 19 | 23.1 | herramienta sin otra parecida indexada (criterio 3) |
| unir-excel | 1 | 18 | 72.3 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| normalizar-audio | 0 | 17 | 76.8 | herramienta sin otra parecida indexada (criterio 3) |
| quitar-contrasena-pdf | 0 | 17 | 84.2 | herramienta sin otra parecida indexada (criterio 3) |
| convertir-timestamp | 0 | 16 | 20.9 | herramienta sin otra parecida indexada (criterio 3) |
| formatear-xml | 0 | 16 | 46.4 | herramienta sin otra parecida indexada (criterio 3) |
| imagenes-a-pdf | 0 | 16 | 33.1 | herramienta sin otra parecida indexada (criterio 3) |
| generador-hash | 0 | 15 | 53.3 | herramienta sin otra parecida indexada (criterio 3) |
| video-a-gif | 10 | 15 | 2.6 | tiene demanda (criterio 1) y es la principal de su tema (criterio 3) |
| numerar-paginas-pdf | 0 | 14 | 56.4 | herramienta sin otra parecida indexada (criterio 3) |
| comparar-textos | 0 | 13 | 26.5 | herramienta sin otra parecida indexada (criterio 3) |
| convertir-dxf | 0 | 11 | 74.7 | herramienta sin otra parecida indexada (criterio 3) |
| extraer-zip | 0 | 11 | 49.2 | herramienta sin otra parecida indexada (criterio 3) |
| html-a-markdown | 0 | 11 | 78.5 | herramienta sin otra parecida indexada (criterio 3) |
| redimensionar-imagen | 0 | 10 | 68.2 | herramienta sin otra parecida indexada (criterio 3) |
| rellenar-formulario-pdf | 0 | 10 | 55.0 | herramienta sin otra parecida indexada (criterio 3) |
| convertir-audio | 0 | 8 | 50.9 | herramienta sin otra parecida indexada (criterio 3) |
| leer-codigo-qr | 0 | 8 | 37.6 | herramienta sin otra parecida indexada (criterio 3) |
| ajustar-audio | 0 | 7 | 46.1 | herramienta sin otra parecida indexada (criterio 3) |
| firmar-pdf | 0 | 7 | 47.1 | herramienta sin otra parecida indexada (criterio 3) |
| separar-hojas-excel | 0 | 6 | 21.3 | herramienta sin otra parecida indexada (criterio 3) |
| transcribir-audio-a-texto | 0 | 6 | 69.0 | herramienta sin otra parecida indexada (criterio 3) |
| redondear-imagen | 0 | 5 | 70.6 | herramienta sin otra parecida indexada (criterio 3) |
| comprimir-imagen | 0 | 4 | 51.5 | herramienta sin otra parecida indexada (criterio 3) |
| convertir-svg | 0 | 4 | 66.3 | herramienta sin otra parecida indexada (criterio 3) |
| epub-a-pdf | 0 | 4 | 71.5 | herramienta sin otra parecida indexada (criterio 3) |
| formatear-json | 0 | 4 | 54.8 | herramienta sin otra parecida indexada (criterio 3) |
| marca-de-agua-pdf | 0 | 4 | 54.3 | herramienta sin otra parecida indexada (criterio 3) |
| mejorar-foto | 0 | 4 | 7.0 | herramienta sin otra parecida indexada (criterio 3) |
| ordenar-pdf | 0 | 4 | 73.3 | URL principal de la herramienta unificada: ordenar/rotar/eliminar/extraer páginas PDF (20.2a) (criterio 3) |
| convertir-modelo-3d | 0 | 3 | 38.0 | herramienta sin otra parecida indexada (criterio 3) |
| quitar-fondo | 0 | 3 | 40.3 | herramienta sin otra parecida indexada (criterio 3) |
| quitar-lineas-duplicadas | 0 | 3 | 53.3 | herramienta sin otra parecida indexada (criterio 3) |
| editar-pdf | 0 | 2 | 3.0 | herramienta sin otra parecida indexada (criterio 3) |
| generador-codigo-qr | 0 | 2 | 23.5 | herramienta sin otra parecida indexada (criterio 3) |
| marca-de-agua-imagen | 0 | 2 | 22.0 | herramienta sin otra parecida indexada (criterio 3) |
| pdf-a-pdfa | 0 | 2 | 98.5 | herramienta sin otra parecida indexada (criterio 3) |
| quitar-metadatos-exif | 0 | 2 | 29.0 | herramienta sin otra parecida indexada (criterio 3) |
| codificar-url | 0 | 1 | 68.0 | herramienta sin otra parecida indexada (criterio 3) |
| comprimir-pdf | 0 | 1 | 73.0 | herramienta sin otra parecida indexada (criterio 3) |
| dividir-pdf | 0 | 1 | 66.0 | herramienta sin otra parecida indexada (criterio 3) |
| escanear-documento | 0 | 1 | 36.0 | herramienta sin otra parecida indexada (criterio 3) |
| generador-de-contrasenas | 0 | 1 | 100.0 | herramienta sin otra parecida indexada (criterio 3) |
| generador-de-favicon | 0 | 1 | 30.0 | herramienta sin otra parecida indexada (criterio 3) |
| generador-uuid | 0 | 1 | 50.0 | herramienta sin otra parecida indexada (criterio 3) |
| html-a-pdf | 0 | 1 | 98.0 | herramienta sin otra parecida indexada (criterio 3) |
| imagen-a-litofania | 0 | 1 | 9.0 | herramienta sin otra parecida indexada (criterio 3) |
| markdown-a-pdf | 0 | 1 | 70.0 | herramienta sin otra parecida indexada (criterio 3) |
| ocr-pdf | 0 | 1 | 15.0 | herramienta sin otra parecida indexada (criterio 3) |
| pdf-a-excel | 0 | 1 | 9.0 | herramienta sin otra parecida indexada (criterio 3) |
| recortar-audio | 0 | 1 | 58.0 | herramienta sin otra parecida indexada (criterio 3) |
| recortar-imagen | 0 | 1 | 10.0 | herramienta sin otra parecida indexada (criterio 3) |
| recortar-pdf | 0 | 1 | 84.0 | herramienta sin otra parecida indexada (criterio 3) |
| unir-pdf | 0 | 1 | 70.0 | herramienta sin otra parecida indexada (criterio 3) |
| comprimir-video | 0 | 0 | – | herramienta sin otra parecida indexada (criterio 3) |
| decodificar-base64 | 0 | 0 | – | herramienta sin otra parecida indexada (criterio 3) |
| markdown-a-html | 0 | 0 | – | herramienta sin otra parecida indexada (criterio 3) |
| pdf-a-powerpoint | 0 | 0 | – | herramienta sin otra parecida indexada (criterio 3) |
| pdf-a-texto | 0 | 0 | – | herramienta sin otra parecida indexada (criterio 3) |
| recortar-video | 0 | 0 | – | herramienta sin otra parecida indexada (criterio 3) |

### conversión (19)

| Página (slug en es) | Clics | Impr. | Pos. | Motivo |
|---|---|---|---|---|
| odt-a-pdf | 3 | 155 | 72.1 | tiene demanda (criterio 1) |
| excel-a-pdf | 0 | 98 | 58.0 | tiene demanda (criterio 1) |
| png-a-pdf | 0 | 72 | 76.8 | tiene demanda (criterio 1) |
| rtf-a-pdf | 0 | 61 | 87.7 | tiene demanda (criterio 1) |
| pdf-a-png | 0 | 51 | 76.2 | tiene demanda (criterio 1) |
| png-a-ico | 7 | 49 | 69.7 | tiene demanda (criterio 1) |
| webp-a-png | 0 | 43 | 61.0 | tiene demanda (criterio 1) |
| webp-a-jpg | 0 | 39 | 56.4 | tiene demanda (criterio 1) |
| svg-a-pdf | 0 | 27 | 67.6 | tiene demanda (criterio 1) |
| xls-a-pdf | 1 | 27 | 62.0 | tiene demanda (criterio 1) |
| txt-a-pdf | 0 | 25 | 75.6 | tiene demanda (criterio 1) |
| avif-a-jpg | 0 | 24 | 60.7 | tiene demanda (criterio 1) |
| tiff-a-jpg | 0 | 24 | 83.8 | tiene demanda (criterio 1) |
| heic-a-pdf | 0 | 21 | 69.8 | tiene demanda (criterio 1) |
| heic-a-png | 3 | 20 | 69.6 | tiene demanda (criterio 1) |
| tiff-a-pdf | 1 | 20 | 71.6 | tiene demanda (criterio 1) |
| bmp-a-png | 1 | 12 | 61.9 | tiene demanda (criterio 1) |
| pdf-a-jpg | 1 | 4 | 43.2 | tiene demanda (criterio 1) |
| png-a-jpg | 1 | 1 | 1.0 | tiene demanda (criterio 1) |

### long tail (8)

| Página (slug en es) | Clics | Impr. | Pos. | Motivo |
|---|---|---|---|---|
| mpg-a-mp4 | 0 | 91 | 78.0 | tiene demanda (criterio 1) |
| wma-a-mp3 | 0 | 91 | 85.2 | tiene demanda (criterio 1) |
| wmv-a-mp4 | 0 | 77 | 82.7 | tiene demanda (criterio 1) |
| amr-a-mp3 | 0 | 46 | 81.0 | tiene demanda (criterio 1) |
| avi-a-mp4 | 0 | 32 | 65.9 | tiene demanda (criterio 1) |
| foto-tamano-dni | 1 | 29 | 58.6 | tiene demanda (criterio 1) |
| flv-a-mp4 | 0 | 23 | 77.5 | tiene demanda (criterio 1) |
| comprimir-pdf-para-afip | 1 | 15 | 5.7 | tiene demanda (criterio 1) |

### categoría (9)

| Página (slug en es) | Clics | Impr. | Pos. | Motivo |
|---|---|---|---|---|
| Todas las herramientas | 0 | 14 | 22.2 | «Todas las herramientas» (criterio 2) |
| herramientas-de-documentos (27 entradas) | 0 | 7 | 52.6 | 27 entradas (≥5) |
| herramientas-de-imagen (85 entradas) | 3 | 6 | 2.8 | tiene demanda (criterio 1) |
| herramientas-de-video (7 entradas) | 0 | 6 | 20.2 | 7 entradas (≥5) |
| utilidades (10 entradas) | 0 | 4 | 20.3 | 10 entradas (≥5) |
| herramientas-pdf (34 entradas) | 0 | 2 | 25.5 | 34 entradas (≥5) |
| herramientas-de-datos (8 entradas) | 0 | 1 | 9.0 | 8 entradas (≥5) |
| herramientas-para-desarrolladores (9 entradas) | 0 | 1 | 28.0 | 9 entradas (≥5) |
| herramientas-de-audio (7 entradas) | 0 | 0 | – | 7 entradas (≥5) |

### guía (20)

20 páginas (el índice y 19 guías): todas quedan (criterio 2).

### legales y otras (5)

| Página (slug en es) | Clics | Impr. | Pos. | Motivo |
|---|---|---|---|---|
| Créditos | 0 | 11 | 5.3 | legal, contacto o «Quiénes somos» (criterio 2) |
| Contacto | 0 | 8 | 6.0 | legal, contacto o «Quiénes somos» (criterio 2) |
| Privacidad | 0 | 6 | 7.0 | legal, contacto o «Quiénes somos» (criterio 2) |
| Quiénes somos | 0 | 2 | 4.5 | legal, contacto o «Quiénes somos» (criterio 2) |
| Términos | 0 | 2 | 3.0 | legal, contacto o «Quiénes somos» (criterio 2) |

## En `noindex` hoy con demanda (no se tocan aquí)

| Página (slug en es) | Tipo | Clics | Impr. | Pos. | Qué pasa |
|---|---|---|---|---|---|
| csv-a-pdf | conversión | 3 | 276 | 73.8 | tiene demanda pero estaba en noindex: vuelve solo con texto propio (regla de 19.2b), ver 20.5b |
| webp-a-pdf | conversión | 0 | 87 | 34.4 | tiene demanda pero estaba en noindex: vuelve solo con texto propio (regla de 19.2b), ver 20.5b |
| gif-a-pdf | conversión | 3 | 49 | 70.5 | tiene demanda pero estaba en noindex: vuelve solo con texto propio (regla de 19.2b), ver 20.5b |
| ods-a-pdf | conversión | 0 | 41 | 50.1 | tiene demanda pero estaba en noindex: vuelve solo con texto propio (regla de 19.2b), ver 20.5b |
| odp-a-pdf | conversión | 1 | 34 | 62.0 | tiene demanda pero estaba en noindex: vuelve solo con texto propio (regla de 19.2b), ver 20.5b |
| archivos-comprimidos (2 entradas) | categoría | 1 | 32 | 68.7 | tiene demanda (criterio 1) pero hoy está en noindex: decidir en 20.0b |
| jpg-a-bmp | conversión | 0 | 26 | 67.2 | tiene demanda pero estaba en noindex: vuelve solo con texto propio (regla de 19.2b), ver 20.5b |
| ods-a-excel | herramienta | 0 | 26 | 58.8 | ya estaba en noindex (fase 19.2) pero tiene demanda: decidir en 20.0b |
| jpg-a-tiff | conversión | 0 | 21 | 71.4 | tiene demanda pero estaba en noindex: vuelve solo con texto propio (regla de 19.2b), ver 20.5b |
| tiff-a-png | conversión | 0 | 20 | 60.3 | tiene demanda pero estaba en noindex: vuelve solo con texto propio (regla de 19.2b), ver 20.5b |
| heic-a-webp | conversión | 1 | 4 | 51.3 | tiene demanda pero estaba en noindex: vuelve solo con texto propio (regla de 19.2b), ver 20.5b |
| ico-a-pdf | conversión | 1 | 3 | 43.7 | tiene demanda pero estaba en noindex: vuelve solo con texto propio (regla de 19.2b), ver 20.5b |

## Para decidir en 20.0b y 20.5b

- Con el criterio (1) tal como se aprobó, las páginas de la tabla anterior que tienen demanda deberían estar indexadas. Las que son **herramientas o categorías** (`ods-a-excel`, `archivos-comprimidos`) ya tienen texto propio: 20.0b puede devolverlas al índice con solo cambiar `indexing.ts`.
- Las **conversiones** de esa tabla no tienen texto propio (regla de 19.2b: una conversión se indexa solo con texto propio en 5 idiomas). 20.5b solo prevé tres (CSV → PDF, GIF → PDF, ODP → PDF); con el mismo criterio también califican WEBP → PDF, ODS → PDF, JPG → BMP, JPG → TIFF, TIFF → PNG, HEIC → WEBP e ICO → PDF. Decide el dueño si se amplía 20.5b.

