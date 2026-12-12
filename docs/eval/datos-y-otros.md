# Evaluación de datos, desarrolladores, hojas de cálculo, comprimidos, fuentes, 3D/CAD y utilidades (tarea 21.3e)

Fecha: 2026-12-11. Es investigación: no se cambió el código del sitio. La evidencia sale de:

- `docs/eval/resultados/datos.json` (46 casos: formateadores y conversiones de datos, Markdown ↔ HTML), `fuentes.json` (18), `cad.json` (14), `modelos3d.json` (68), `comprimidos.json` (18) y `utilidades.json` (14): el motor de cada herramienta en Node, sin interfaz (`scripts/eval/families/{datos,otros,utilidades}.ts`).
- `docs/eval/resultados/comprimidos-navegador.json` (7z y RAR, 9 casos) y `cad-png.json` (DXF a PNG, 6 casos): Chromium contra el sitio compilado.
- El código (`src/lib/{data,sheet,cad,font,model3d,archive,qr,text}/`, `src/lib/cad/pdf.ts`) y los tests unitarios y e2e que ya hay (`tests/e2e/{data,sheet,markup,archive,font,model,cad,qr,text,utility}-tools.spec.ts`).
- Archivos de prueba: los que arma `scripts/eval/fixtures.ts` (los grandes se generan en cada corrida) y los de `tests/fixtures/` y `tests/fixtures/eval/`.

Escala (la misma de 21.3a a 21.3d): **bien** = hace lo que promete con archivos comunes, grandes y raros y falla con un mensaje claro; **regular** = funciona pero con una limitación concreta y comprobable; **mal** = falla o se vuelve inusable en un caso realista; **sin medir** = el banco no la cubrió (se dice qué falta).

Caveats generales: los tiempos son de Node en un contenedor sin carga (sirven para comparar entre herramientas, no como medida del navegador de una persona) y `rssDeltaMb` es el pico de memoria del proceso. En 7z/RAR y DXF a PNG el tiempo es del clic a la descarga en Chromium. Los validadores son independientes del motor (fontkit para fuentes, ida y vuelta con three.js para 3D, `tar` del sistema para comprimidos, pdf.js para PDF); en datos se comprueba que la salida se lee de vuelta, **no** que cada valor quede idéntico (los casos de ida y vuelta de valores raros están en los tests unitarios).

## Resumen

| Herramienta | Calificación | Motivo en una línea |
|---|---|---|
| Convertir datos: JSON ↔ CSV, JSON ↔ YAML, JSON ↔ TOML, YAML/TOML/XML/CSV → JSON (`data-convert`) | bien | 8/8 conversiones sanas válidas; 100.000 registros (15 MB) en 0,2–0,7 s salvo YAML (16 s, +369 MB); inválidos, bomba de alias YAML y XXE con mensaje claro |
| JSON → XML (`json-to-xml`) | bien (Fase 22.2) | Antes: el anidado de 150 niveles daba la excepción cruda «Maximum nested tags exceeded». Ahora `maxNestedTags` sigue a `MAX_DEPTH` (200 + 10 de margen): `rare-nested.json` sale como XML válido (74.634 caracteres, 11 ms) y más de 200 niveles dan `invalidData` (hallazgo 2) |
| Formateadores JSON, XML y YAML | bien | 24 MB de JSON formateados en 0,26 s (0,5 s ordenado); UTF-16, CDATA, 2 documentos YAML; XXE bloqueado; la bomba de alias YAML se formatea sin explotar |
| Markdown → HTML (`markdown-to-html`) | regular | Un Markdown de 2,8 MB tarda ~6,5 s en Chromium (antes 8,3 s; el título sale de los tokens, 363 → 6 ms) y 15,8 s en jsdom; DOMPurify sigue siendo casi todo el tiempo. Desde la 22.4 un archivo de más de 1 MB muestra un aviso antes de convertir; los comunes salen en milisegundos |
| HTML → Markdown (`html-to-markdown`) | bien | Común y raro en 2–11 ms; sin banco con HTML grande |
| Hojas de cálculo (`document-sheets`: Convertir, Unir, Separar) | sin medir | El banco `hojas.ts` no se pudo correr acá (hallazgo 4); el código tiene tests con LibreOffice como juez y topes claros |
| Extraer comprimidos ZIP, TAR, TAR.GZ | bien | 4.000 archivos en 0,3 s; zip-slip, symlink, bomba declarada, tamaño mentido, cifrado y cortados con mensaje claro o salida segura |
| Extraer 7z y RAR (libarchive WASM) | bien (con reserva) | RAR4, RAR5 y nombres con emoji en ~0,6–0,7 s con +26–30 MB; cortados y con contraseña con mensaje claro; sin archivo grande (hallazgo 6) |
| Crear ZIP, TAR y TAR.GZ | bien | 4.000 archivos en 1–31 ms; el `tar` del sistema lista las entradas |
| Convertir fuentes (TTF, OTF, WOFF, WOFF2) | bien | 12/12 combinaciones sanas válidas con fontkit (glifos y contornos intactos); WOFF2 truncado y «bomba» WOFF con `fileDamaged` |
| DXF → SVG | bien | Plano común en 9 ms; 20.000 líneas en 0,2 s; vacío, bomba de bloques, binario y cortado con mensaje claro; HATCH se omite (se informa) |
| DXF → PNG | bien | 4.000 px en 0,9 s con el plano común y 1,2 s con 20.000 líneas (+136 MB); mensajes claros en los 4 inválidos |
| DXF → PDF | bien | Corregido en la 22.1 (2026-12-11): `pushOperators` va en tandas de 5.000; con 20.000 líneas sale en 0,45 s (20.007 operaciones) y con 50.000 el test unitario pasa; los inválidos dan mensaje claro. Antes fallaba con «Maximum call stack size exceeded» |
| Convertir modelos 3D (`model-converter`) | bien | 9 archivos de entrada (8 formatos) × STL/OBJ/PLY/GLB: 36/36 comunes con ida y vuelta de triángulos exacta; 60.000 triángulos en 0,02–1,1 s; FBX viejo, cortados y entidades XML con mensaje claro |
| Foto a litofanía (`image-to-lithophane`) | sin medir | Tiene unit test (`lithophane.test.ts`), sin banco |
| QR: generar | bien | Texto corto y unicode en 2–12 ms; más de 2.900 caracteres da «QR demasiado largo»; vacío con mensaje claro |
| QR: leer (`qr-reader`) | sin medir | Sin banco; hay unit y e2e (`qr-tools.spec.ts`) |
| Contador de palabras | bien | 120.000 palabras en 0,36 s; vacío da 0 sin error |
| Comparar textos | bien (con reserva) | 20.000 líneas con 40 cambiadas en 51 ms; el banco solo imprimió añadidas/quitadas y las cambiadas van aparte (hallazgo 5) |
| Generador de contraseñas | bien | 24 caracteres en 1 ms; sin medir la aleatoriedad más allá del uso de `crypto` |
| Base64, URL, Hash, UUID, Marca de tiempo, Mayúsculas/minúsculas, Quitar líneas duplicadas, Lorem ipsum, Color, Unidades | sin medir | Sin banco (hay unit tests: `base64`, `hash`, `uuid-time`, `lines-lorem`, `text`) |

## Hallazgos concretos, lo más urgente primero

Nada salió **mal** en el sentido de dar una salida corrupta sin avisar. Lo que sigue son fallas con un caso concreto, ordenadas por impacto.

### 1. Markdown → HTML con un archivo grande: 20 s y 1,3 GB
- `large.md` (2,8 MB, generado por el banco) tarda **20,2 s** y usa **+1.301 MB** de memoria en Node; la salida es válida (5,8 MB de HTML). Un documento común de 340 bytes tarda 39 ms. Es el único caso de datos o desarrolladores con consumo de memoria alarmante: en un celular medio 1,3 GB puede cerrar la pestaña.
- No medido: dónde se va el tiempo (¿DOMPurify sobre un HTML de 5,8 MB, o el parser de Markdown?) ni si hay un tope de tamaño en la interfaz para esta herramienta. Falta perfilarlo en el navegador (21.6).
- Dato aparte: un `.md` **vacío** (`empty.md`, 0 bytes) produce igual un HTML de 750 caracteres (la plantilla del documento). El selector de archivos de la interfaz rechaza los archivos vacíos antes (`shell/state.ts`), así que no es visible para la persona; **no verificado en pantalla**.

### 2. JSON → XML con anidado profundo falla con un error crudo (arreglado en la Fase 22.2, 2026-12-11)
- **Arreglo 22.2:** `src/lib/data/xml.ts` pasa `maxNestedTags: MAX_DEPTH + 10` al constructor y envuelve `build` en un `try` que lanza `invalidData`. Banco `datos` vuelto a correr: `rare-nested.json` → XML válido; tests con 150 niveles (válido) y 250 (`invalidData`) en `xml.test.ts`. Lo que sigue es el diagnóstico original:
- `rare-nested.json` (150 niveles de anidado, 3,3 KB): JSON → YAML y los formateadores lo procesan (73 KB de salida), JSON → CSV da `invalidData` (tope de 32 niveles, correcto), pero **JSON → XML lanza `Error: Maximum nested tags exceeded`** (`cleanError: false`, o sea una excepción de `fast-xml-parser`, no un `ConversionError`). `sanitize` en `src/lib/data/xml.ts:13` deja pasar hasta 200 niveles (`MAX_DEPTH = 200`), pero el constructor corta antes.
- La persona probablemente ve el mensaje genérico de error (`conversionFailed`); **no verificado en pantalla**. Arreglo chico y candidato a Fase 22: bajar `MAX_DEPTH` de `xml.ts` al límite real de la librería para que dé `invalidData`.

### 3. DXF → PDF falla con planos de ~20.000 líneas
- `large-20k-lines.dxf` (774 KB): DXF → SVG sale (20.000 trazos, 0,2 s) y DXF → PNG también (4.000 px, 1,2 s), pero **DXF → PDF lanza `RangeError: Maximum call stack size exceeded`** (`cleanError: false`).
- Causa en el código: `src/lib/cad/pdf.ts:81` hace `page.pushOperators(...ops)`; con ~20.000 trazos `ops` pasa de cien mil elementos y el operador de propagación (`...`) desborda la pila de argumentos de JavaScript. Pasa lo mismo en el navegador (mismo motor V8 en Chromium, **no probado en pantalla**, pero el límite de argumentos es del lenguaje). El tope de complejidad del código (`MAX_DXF_POINTS` = 5.000.000) no lo protege porque el límite real es mucho menor.
- Arreglo conocido y chico: mandar los operadores en tandas (`pushOperators` en trozos de unos miles). Candidato a Fase 22 (alta prioridad para esta herramienta: los planos reales tienen decenas de miles de entidades).

### 4. Hojas de cálculo: sin medición, con un motivo concreto
- El banco `scripts/eval/families/hojas.ts` está escrito (9 archivos: XLSX, XLS, ODS, CSV, CSV de Excel con `;` y coma decimal, XLSX de 200.000 filas, libro de 4 hojas con `ñ`, vacía y nombre largo, XLSX cortado y texto con extensión `.xls`; 8 casos: CSV, CSV con `;` y BOM, todas las hojas, JSON, JSON de listas, XLSX, ODS, listado y vista previa). **No se pudo correr**: el motor usa SheetJS 0.20.3 (`package.json`), que solo se baja de `cdn.sheetjs.com`, y ese host está bloqueado en este entorno (probado en esta ejecución: HTTP 403 del proxy; GitHub tampoco tiene la etiqueta `v0.20.3`). Con la 0.18.5 de npm el motor lee 0 filas (no existe el modo `dense` que usa el código, `sheet.ts:95, 208`), así que una corrida con ella daría resultados falsos y no se subió ninguno.
- Lo que sí hay por código y tests (no corridos en esta ejecución; el CI del repositorio los corre): `sheet.test.ts` compara con **LibreOffice como juez** (convierte la salida a CSV y la lee de vuelta: Ventas, accents, fechas reales, números, booleanos, decimales con coma), cubre XLSX ↔ ODS con fórmulas y 2 hojas, XLS, TSV, CSV de Excel en Windows-1252, enteros de más de 15 dígitos que quedan como texto, y rechaza binarios, dañados, comillas rotas, bombas zip (`MAX_UNZIPPED_BYTES` = 400 MB) y más de 2.000.000 de celdas (`MAX_CELLS`, `tooManyCells`). Unir (apilar o una hoja por archivo) y Separar tienen casos propios. `tests/e2e/sheet-tools.spec.ts` recorre las pantallas.
- Falta medir (en un entorno con SheetJS 0.20.3, `docs/eval/README.md` ya trae el comando): el tiempo y la memoria de 1.000.000 de celdas (200.000 filas × 5 columnas) y del tope de 2.000.000, el comportamiento con hojas con fórmulas que apuntan a otras hojas (se descarta la fórmula y queda el valor, comentado en `sheet.ts:392, 449`) y los formatos de fecha raros. Hasta entonces la calificación es **sin medir**, no «bien».

### 5. Comparar textos: el banco mide mal lo que muestra
- **Arreglado en 22.18:** el banco imprime ahora `+added −removed ~changed` y valida contra un parche conocido (texto corto: `~1`, parche idéntico al esperado) y, en el de 20.000 líneas, aplicando el parche al original con `applyPatch` (`~39`, reconstruye el texto nuevo). Lo que sigue es el hallazgo original.
- El caso `text-diff` imprimió «+0 −0 líneas» para el texto corto y el de 20.000 líneas. No es un error del motor: `diffStats` (`src/lib/text/diff.ts:116`) cuenta aparte las líneas **cambiadas** (con palabras en común) y deja `added` y `removed` solo para las líneas enteras nuevas o quitadas; el banco imprimió solo esas dos y su validador (`patch.includes("@@")`) es débil. Qué hace la herramienta con cambios reales (`changed`) está probado en `diff.test.ts`, no en el banco.
- El tiempo sí vale: 20.000 líneas con 40 cambiadas, 51 ms y 3,6 MB. Falta corregir el banco para que imprima `changed` y que compare contra un parche conocido, y probar `TooDifferentError` (dos textos muy distintos: tope `MAX_EDITS`).

### 6. Comprimidos: bien, pero sin archivos grandes de 7z y RAR
- ZIP, TAR y TAR.GZ resisten los casos de ataque del banco: **zip-slip** extrae 6 archivos con 0 rutas inseguras (las rutas con `../` se normalizan en `extract.ts`, y el nombre queda único), un **symlink** se omite y se cuenta (`1 omitidos`), un ZIP con tamaño declarado enorme da `archiveTooLarge`, uno que miente sobre el tamaño da `fileDamaged` en 23 ms (el presupuesto cuenta los bytes reales), el cifrado da `archiveEncrypted` y los cortados `fileDamaged`. Un ZIP de 4.000 archivos se extrae en 0,3 s.
- 7z y RAR: RAR4, RAR5 y RAR5 con nombres con emoji se extraen en 0,56–0,72 s (+26–30 MB); `truncated`, con contraseña y con cabecera cifrada dan mensaje claro («dañado o incompleto», «tiene contraseña»). **No hay archivo grande** (sin `7z` ni `rar` en el entorno para generarlo): no se sabe cuánto tarda ni cuánta memoria usa libarchive en WASM con cientos de megabytes. Falta además un ZIP con nombres en UTF-8 sin la marca de lenguaje (solo se probó `legacy-cp437.zip`).

### 7. Fuentes, 3D y utilidades: sin hallazgos
- Fuentes: las 12 combinaciones sanas validan con fontkit (6 glifos y el contorno de «A» con 4 comandos en todas); TTF → WOFF2 25 ms y +9,9 MB la primera vez (carga del módulo). `bomb.woff` (descompresión declarada enorme) y WOFF2 cortado dan `fileDamaged` rápido. Falta una fuente real grande (CJK, 10+ MB) y una variable.
- 3D: 9 archivos de entrada (STL binario y ASCII, OBJ, GLB, glTF, PLY, DAE, FBX, 3MF) a 4 salidas: los 36 casos sanos devuelven el mismo número de triángulos (ida y vuelta); 60.000 triángulos: STL 24 ms, GLB 109 ms, PLY 34 ms y **OBJ 1,07 s** (texto de 6,2 MB). FBX anterior a 7.x, cortados, magic roto y DAE con entidades externas dan mensaje claro. Falta un modelo de millones de triángulos y uno con texturas o animaciones (se pierden por diseño; la herramienta lo dice en su página).
- Utilidades: QR con más de 2.900 caracteres da «demasiado largo» (`qrTooLong`) y vacío da `invalidData`; contador de palabras con 20.000 líneas (628.878 caracteres) en 363 ms.

## Detalle por herramienta

### Datos (`data-convert`) y formateadores
Archivos: `data.json` (3 registros con acentos, comillas y `null`), `config.yaml`/`config.toml`/`catalog.xml`/`table.csv` (comunes), `large-100k.json` (15,5 MB, 100.000 registros × 9 campos) y `large-100k.csv` (4,7 MB), `rare-nested.json`, `rare-quotes.csv`, `rare-utf16.xml` y los rotos `broken.*`, `bad-quotes.csv`, `alias-bomb.yaml`, `xxe.xml`.
- JSON → CSV: 100.000 filas × 9 columnas en 0,7 s (+113 MB); un JSON con anidado de 150 niveles da `invalidData` (tope de 32 niveles, `csv.ts:14`), es el comportamiento esperado y está documentado en el código.
- JSON → TOML: el `data.json` común (una lista en la raíz) da `tomlUnsupported` porque TOML exige una tabla en la raíz; es correcto (`toml.ts:10, 30`) y el mensaje es claro, y los `null` se omiten por diseño. **Arreglado en 22.18:** el fixture `rare-table-root.json` (tabla en la raíz, subtablas, lista de objetos) pasa JSON → TOML y vuelve igual con `smol-toml`; también pasa JSON → CSV, YAML y XML.
- JSON → YAML con 15 MB: 16,1 s y +369 MB, 20–60 veces más lento que las otras salidas (0,7 s CSV, 1,3 s XML). Sigue siendo válido; lo anoto como límite práctico (sirve hasta unos pocos MB; con 15 MB la pestaña queda ocupada unos 16 s). Todas estas conversiones corren en `src/workers/data.worker.ts`, así que la página no se congela (no verificado con 100.000 registros).
- YAML: la bomba de alias (`alias-bomb.yaml`) se **formatea** (414 caracteres, sin expandir) pero al pasarla a JSON da `invalidData`: no hay riesgo, solo dos comportamientos distintos que conviene saber.
- XML: `xxe.xml` (entidad externa) da `xmlEntitiesBlocked` en ambos sentidos; UTF-16 y CDATA se leen bien.

### Markdown ↔ HTML
- Markdown → HTML: común 39 ms; `rare.md` 11 ms; `broken.md` (Markdown mal formado, no hay «roto» en Markdown) sale igual; el grande, ver hallazgo 1. HTML → Markdown: común 11 ms, raro 2 ms.
- No cubierto: HTML con scripts, estilos en línea, tablas anchas ni imágenes en base64 grandes (DOMPurify): falta.

### Hojas de cálculo
Ver hallazgo 4: sin medir, con lo que falta.

### Comprimidos
Ver hallazgo 6. Crear: ZIP, TAR y TAR.GZ de un ZIP de 24 KB y de uno de 4.000 archivos (449 KB): 0–31 ms, y el `tar` del sistema lista las 2 entradas. No hay caso de crear con 7z ni RAR (la herramienta no los ofrece).

### Fuentes, 3D, CAD
Ver hallazgos 3 y 7. DXF: el plano común trae un HATCH que se omite («omitidos {HATCH: 1}»), igual en SVG y PDF; el banco no mide si la herramienta lo muestra al usuario. `dxf-to-png` pinta 88.855 píxeles oscuros con el plano común y 829.027 con el grande (dibujo presente). `hidden.dxf` (capas ocultas) da `dxfEmpty` y `self-insert.dxf` (bloque que se inserta a sí mismo) `dxfTooComplex`, sin colgarse.

### Utilidades
Ver hallazgos 5 y 7. El banco no cubre generar claves con opciones raras ni el lector de QR (necesita imágenes de QR reales: cámaras, fotos torcidas).

## Qué falta medir (para 21.6 y la Fase 22)
1. **Hojas de cálculo**: correr `hojas.ts` donde esté SheetJS 0.20.3 (1.000.000 y 2.000.000 de celdas, fórmulas, fechas).
2. Arreglos chicos con evidencia: DXF → PDF en tandas (hallazgo 3) y `MAX_DEPTH` de JSON → XML (hallazgo 2).
3. Perfilar Markdown → HTML con archivos de 1–3 MB y decidir un tope en la interfaz o una alternativa (hallazgo 1).
4. Archivo grande de 7z/RAR; fuente CJK real; modelo 3D de millones de triángulos; lector de QR con fotos reales.
5. ~~Corregir el validador y el contador de `text-diff` del banco; agregar un JSON de tabla en la raíz para JSON → TOML.~~ Hecho en 22.18.
