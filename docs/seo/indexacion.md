# Qué páginas indexa Google (fase 19.2)

AdSense rechazó el sitio el 2026-11-07 por «Contenido de poco valor». Search Console tenía 991 páginas indexadas, unas 570 de ellas páginas de conversión hechas con la misma plantilla (97 conversiones × 5 idiomas, más las herramientas casi iguales). Para que Google y AdSense vean sobre todo páginas con contenido propio, solo quedan **indexadas** las conversiones que la gente busca de verdad; el resto sigue funcionando igual para quien llega, pero con `<meta name="robots" content="noindex, follow">`, canonical a sí misma y fuera del sitemap.

La fuente de verdad está en `src/config/indexing.ts` (`indexedConversionPairs`, `noindexTools`, `isIndexedCategory`). Los tests (`src/config/indexing.test.ts`, `tests/e2e/seo-urls.spec.ts`) comprueban que el sitemap lista solo las indexables y todas ellas, y que las otras llevan la meta correcta.

## Criterio

No tenemos datos propios de búsqueda (0 impresiones en Search Console) ni acceso a herramientas de volumen pagas, así que el criterio es de sentido común, apoyado en lo que se ve públicamente (las sugerencias de los buscadores y los sitios que compiten por esas búsquedas):

1. **Se indexa** una conversión si cumple al menos una:
   - es un problema cotidiano y frecuente: fotos HEIC del iPhone, imágenes WEBP/AVIF bajadas de la web, PDF ↔ imagen, Office → PDF, PDF → Word;
   - es un par clásico entre formatos comunes (JPG, PNG, GIF, BMP, TIFF, WEBP) en la dirección que la gente necesita (por ejemplo BMP → JPG sí, JPG → BMP no);
   - es un caso de uso concreto: íconos (PNG/JPG → ICO, ICO → PNG), SVG → PNG/JPG/PDF para usar un logo, TIFF → PDF para escaneos.
2. **No se indexa** una conversión si casi nadie la busca o no tiene un uso claro (GIF → BMP, ICO → TIFF, AVIF → ICO, HEIC → GIF, WEBP → TIFF…), aunque funcione bien.
3. **Herramientas** (ampliado en 20.0b, ver abajo; ODS → Excel volvió al índice): todas tienen texto propio y siguen indexadas, salvo las casi iguales a otra y con muy poca demanda propia: JSON → TOML, TOML → JSON, Excel → ODS y ODS → Excel (el conversor de hojas de cálculo y JSON ↔ YAML cubren esa necesidad).
4. **Categorías** (cambiado en 20.0b, ver abajo: ahora 5 entradas): se indexan las que tienen al menos 3 herramientas o conversiones. Las de 1 o 2 (subtítulos, fuentes, archivos comprimidos, OCR, 3D y CAD) son casi la misma página que la herramienta y pasan a `noindex, follow`.
5. Las conversiones a MP3/MP4, GIF desde video, CSV ↔ Excel, Excel → CSV, PDF → Excel y PDF → PowerPoint son **herramientas** (no páginas de plantilla) y siguen indexadas. Las páginas long tail de formatos viejos (AVI, WMV, FLV, MPG → MP4; WMA, AMR → MP3) ya tienen texto propio por formato y siguen indexadas.

## Conversiones indexadas (38 por idioma hasta 19.2; en la fase 20.0b salen 19, ver el final: la tabla es histórica)

| Grupo | Conversiones |
|---|---|
| Fotos del teléfono y de la web | HEIC → JPG, HEIC → PNG, HEIC → PDF, WEBP → JPG, WEBP → PNG, AVIF → JPG, AVIF → PNG |
| Formatos de imagen comunes | JPG → PNG, PNG → JPG, JPG → WEBP, PNG → WEBP, JPG → AVIF, GIF → PNG, GIF → JPG, BMP → JPG, BMP → PNG, TIFF → JPG, TIFF → PDF |
| Íconos y vectores | PNG → ICO, JPG → ICO, ICO → PNG, SVG → PNG, SVG → JPG, SVG → PDF |
| Imágenes y PDF | JPG → PDF, PNG → PDF, PDF → JPG, PDF → PNG |
| Documentos de oficina | PDF → Word, Word → PDF, DOC → PDF, Excel → PDF, XLS → PDF, PowerPoint → PDF, PPT → PDF, ODT → PDF, RTF → PDF, TXT → PDF |

Las otras 59 conversiones (por idioma) quedan `noindex, follow`.

## Totales por idioma (2026-11-07)

| | Antes | Indexadas | `noindex, follow` |
|---|---|---|---|
| Páginas de conversión | 97 | 38 | 59 |
| Herramientas | 103 | 99 | 4 |
| Categorías | 15 | 9 | 6 |

En los 5 idiomas: 69 páginas menos en el sitemap por idioma (345 en total). El resto de las páginas (portada, todas las herramientas, guías, long tail, legales, créditos, contacto) no cambia.

## Cómo cambiarlo

- Para indexar una conversión más: agregar el par a `indexedConversionPairs` **y** escribirle su texto propio (fase 19.2b).
- Una página que pasa a `noindex` no cambia de URL: sigue respondiendo 200 y enlazada desde el sitio (por eso `follow`).

## Idiomas fuera del índice (fase 20.5a, 2026-11-27)

Decisión del dueño con los datos de Search Console del 2026-11-27: en el período, francés y chino trajeron **2 de 83 clics** (1390 de 6417 impresiones), y de las 350 páginas «Rastreada: actualmente sin indexar», 168 eran `fr` o `zh` (115 de ellas `zh`). El público es Latinoamérica.

- Solo se indexan **es, en y pt** (`indexedLocales` en `src/config/indexing.ts`).
- Las páginas en `fr` y `zh` siguen funcionando y enlazadas desde el selector de idioma, con `noindex, follow` (desde `app/[locale]/layout.tsx`), fuera del sitemap y fuera de todos los `hreflang` (también los de las páginas en es/en/pt).
- Las guías nuevas se siguen escribiendo en los 5 idiomas; las versiones `fr` y `zh` quedan fuera del sitemap solas.
- Para volver a indexar un idioma: agregarlo a `indexedLocales`. Los tests (`indexing.test.ts`, `seo-urls.spec.ts`) se adaptan solos.

## Fase 20.0b (2026-12): pocas páginas y buenas

Autorizado por el dueño el 2026-12-09, con el inventario `docs/seo/inventario-2026-12.md` (criterio: queda indexada la URL con ≥1 clic o ≥20 impresiones en es/en/pt en la exportación del 27/11, las portadas, guías y legales, y la URL principal de cada herramienta unificada). Ninguna URL cambia ni deja de responder 200; las que salen llevan `noindex, follow`, canonical a sí mismas y salen del sitemap.

- **Conversiones**: de 38 a 19 por idioma. Salen JPG → ICO, SVG → PNG, PowerPoint → PDF, JPG → AVIF, BMP → JPG, SVG → JPG, GIF → JPG, GIF → PNG, JPG → WEBP, JPG → PNG, PPT → PDF, DOC → PDF, AVIF → PNG, PNG → WEBP, HEIC → JPG, ICO → PNG, JPG → PDF, PDF → Word y Word → PDF. Su texto propio se conserva por si vuelven (`src/content/conversions/`). Siguen las 19 con demanda (`indexedConversionPairs`).
- **Herramientas** (`noindexTools`): salen las URLs secundarias de las herramientas que la fase 20 junta, sin demanda: Extraer páginas PDF, Eliminar páginas PDF, JSON → XML, YAML → JSON, CSV → JSON, JSON → YAML y XML → JSON. Las principales (Ordenar PDF, JSON → CSV) siguen. **Vuelve** `ods-to-excel` (tuvo 26 impresiones).
- **Categorías** (`isIndexedCategory`): ahora se necesitan 5 entradas (antes 3), salvo `archive` (archivos comprimidos), que tuvo demanda. Sale «Libros electrónicos».
- **Long tail** (`noindexLongtailIds`, `isIndexedLongtail`): salen HEIC → JPG desde iPhone (es y pt), foto para el SAT, PDF para gov.br y reducir PDF para WhatsApp. Quedan los de AFIP y foto tamaño DNI.
- **Totales** (es + en + pt): 544 URLs → 464 (el inventario preveía 458; las 6 de diferencia son `ods-to-excel` y la categoría de archivos comprimidos, que el inventario dejaba «para decidir en 20.0b»).
- Tests: `indexing.test.ts` y `seo.test.ts` comprueban el sitemap (salen las que salen, quedan las que quedan); `seo-urls.spec.ts` (exhaustivo, incluye el long tail) comprueba además el meta `noindex, follow` y el canonical propio.
- Pendiente en 20.5b: volver a indexar las conversiones con demanda que no tienen texto propio (CSV → PDF, GIF → PDF, ODP → PDF y, si el dueño lo aprueba, WEBP → PDF, ODS → PDF, JPG → BMP, JPG → TIFF, TIFF → PNG, HEIC → WEBP, ICO → PDF).

## `lastmod` del sitemap (fase 20.0c, 2026-12)
Solo llevan `lastmod` las URLs con una fecha real: cada herramienta (último commit de su componente), «Quiénes somos», Privacidad (`LEGAL_UPDATED`), Términos (`LEGAL_UPDATED`), Contacto, Créditos y las guías (`updated`). Portada, categorías, conversiones y long tail no llevan: no tienen un archivo propio que fechar, y no se les pone la fecha del día. Las fechas están en `src/config/lastmod.json`, generado con `node scripts/seo/lastmod.mjs` (necesita el historial completo de git). No se regenera solo: correrlo y commitear el resultado cuando cambien herramientas o páginas; la fecha de «Quiénes somos» está escrita a mano en el script (su texto vive en `messages/`).

## Fase 20.5b (2026-12-10): vuelven las conversiones con clics y sale «archivos comprimidos»

- **Vuelven al índice** (de 19 a 24 conversiones por idioma, en `indexedConversionPairs`): CSV → PDF, GIF → PDF, ODP → PDF, WEBP → PDF y ODS → PDF. Las cinco tuvieron clics o impresiones mientras estaban en `noindex` (WEBP → PDF y ODS → PDF, con 87 y 41 impresiones, las sumó el dueño el 2026-12-09). Cada una tiene ahora texto propio en los 5 idiomas (`src/content/conversions/`), como las otras 19 (regla de 19.2b); `conversions.test.ts` lo exige.
- **Siguen en `noindex`** por poca demanda, a revisar con datos nuevos dentro de unos tres meses (marzo de 2027): JPG → BMP, JPG → TIFF, TIFF → PNG, HEIC → WEBP e ICO → PDF.
- **Categoría de archivos comprimidos** (`archive`): vuelve a `noindex, follow` (decisión del dueño el 2026-12-09: con 2 entradas es casi la misma página que sus herramientas). Rige la regla de categorías desde 5 entradas, sin excepciones (`demandedCategories` queda vacío).
- `ods-to-excel` sigue indexada como dejó 20.0b. Ninguna URL cambia ni deja de responder 200.
- Totales por idioma en es, en y pt: +5 conversiones y −1 categoría respecto de 20.0b, o sea +4 URLs por idioma, +12 en total (464 → 476).
