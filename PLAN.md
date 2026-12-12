# PLAN de Fileflect (antes FileFlip)

Micro-SaaS de conversión de archivos e imágenes: interfaz limpia y fácil, sin marcas de agua, sin registro obligatorio. **Todo lo que se pueda se procesa en el dispositivo del usuario** (privacidad + velocidad); solo los documentos de oficina van al servidor.

## Especificación resumida

### Stack
- Next.js (App Router, `output: "standalone"`) + TypeScript + Tailwind CSS + ESLint
- MongoDB con Mongoose (conexión cacheada)
- Auth.js (next-auth v5): Google + email (magic link)
- next-intl con rutas `app/[locale]/...`
- Mercado Pago (suscripciones / preapproval) con webhooks verificados; credenciales de prueba
- Navegador: Web Workers + WebAssembly (@jsquash para JPG/PNG/WEBP/AVIF, libheif-js o heic2any para HEIC, pdf-lib y pdf.js para PDF), carga diferida de códecs
- Servidor: sharp como respaldo de imágenes; LibreOffice vía Gotenberg (servicio HTTP aparte)
- Tests con Vitest
- Deploy en Railway: servicio app (Dockerfile + standalone) + servicio Gotenberg por red privada; documentado en DEPLOY.md (sin deploy real)

### Conversión
- En el navegador: conversión/compresión/redimensionado de imágenes; unir, dividir, rotar y reordenar PDF; imágenes→PDF; PDF→JPG/PNG. En Web Workers, con barra de progreso.
- Insignia por herramienta: "Se procesa en tu dispositivo: tu archivo no sale de tu computadora" / "Se procesa en nuestro servidor y se borra en 1 hora".
- Respaldo automático al servidor si el navegador no soporta algo o el archivo es demasiado grande.
- Servidor solo para oficina: Word, Excel, PowerPoint, ODT/ODS, RTF, TXT→PDF y PDF→Word.
- Imágenes: JPG, PNG, WEBP, AVIF, GIF, BMP, TIFF, ICO, HEIC (entrada), SVG→PNG; calidad y redimensionado.
- Flujo: arrastrar → detectar tipo → solo salidas válidas → convertir → descargar. Lotes con ZIP.

### Idiomas
- es (por defecto), en, pt, fr, zh. Rutas con prefijo; detección por navegador + cookie.
- Selector en el header con nombres nativos, manteniendo la página actual.
- Todos los textos en `messages/*.json`. Slugs traducidos, metadatos traducidos, hreflang, sitemap multi-idioma.
- Emails y errores traducidos; formato de números/fechas/monedas por idioma.
- Test de paridad de claves entre archivos de mensajes.

### Enfoque latinoamericano y negocio
- Público principal LatAm (es/pt). Precios Pro en moneda local para AR, BR, MX, CL, CO, UY, PE (archivo de configuración editable), detección de país (cabecera geo / idioma) + selector manual.
- Fuera de esos países: precio en USD, cobro detrás de una interfaz de proveedor intercambiable.
- Gratis: todo funciona; límites de tamaño/lote en servidor (más generosos en navegador). Pro mensual/anual: sin anuncios, archivos y lotes más grandes. Nunca bloquear funciones básicas.
- AdSense discreto: banner lateral (escritorio) y debajo del resultado. `<AdSlot>` con placeholder si falta `NEXT_PUBLIC_ADSENSE_CLIENT`, oculto para Pro. Sin pop-ups ni intersticiales.

### Privacidad y seguridad
- Archivos de servidor en memoria/temporal, borrados en ≤1 hora. Mongo solo guarda metadatos.
- Validación por magic bytes, límites de tamaño, rate limiting por IP para anónimos.

### UI y SEO
- Moderna, claro/oscuro, responsive, accesible. Una página por conversión con metadatos, sitemap y robots.
- Páginas: inicio, conversiones, cola larga, precios, login, mi cuenta, privacidad, términos, contacto.

---

## Tareas

### Hito 0 — Base del repositorio
- [x] 0.1 Crear `main` con README mínimo y rama `dev`
- [x] 0.2 PLAN.md, PROGRESS.md, `.env.example`, `docker-compose.yml` (MongoDB + Gotenberg), `.gitignore`
- [x] 0.3 Scaffolding con create-next-app (App Router, TS, Tailwind, ESLint, `src/`), `output: "standalone"`; `npm run lint` y `npm run build` pasan
- [x] 0.4 Estructura de carpetas (`src/lib`, `src/components`, `src/workers`, `src/config`, `src/models`) y conexión Mongoose con caché (`src/lib/db.ts`)
- [x] 0.5 Vitest configurado con un test de ejemplo y script `npm test`
- [x] 0.6 Commitear `package-lock.json` (generado por CI o con acceso a npm) y cambiar CI a `npm ci`

### Hito 1 — Internacionalización y layout base
- [x] 1.1 next-intl: `src/i18n/routing.ts`, `request.ts`, middleware con detección de idioma y cookie, rutas `app/[locale]/`
- [x] 1.2 `messages/{es,en,pt,fr,zh}.json` con textos base y test de paridad de claves
- [x] 1.3 Layout: header con logo, selector de idioma (nombres nativos, mantiene la página), footer, modo claro/oscuro
- [x] 1.4 Portada con el mensaje central de privacidad y velocidad (todo traducido)
- [x] 1.5 Utilidades de formato (números, fechas, monedas) por idioma + tests

### Hito 2 — Núcleo de conversión de imágenes en el navegador
- [x] 2.1 Registro de formatos y conversiones (`src/config/conversions.ts`): entradas, salidas válidas, dónde se procesa; detección de tipo por magic bytes + tests
- [x] 2.2 Componente de arrastrar y soltar: detecta tipo y muestra solo salidas válidas
- [x] 2.3 Worker de imágenes con @jsquash (JPG/PNG/WEBP/AVIF) cargado de forma diferida, con progreso
- [x] 2.4 Opciones de calidad y redimensionado + tests de la lógica de dimensiones
- [x] 2.5 Formatos extra en el navegador: GIF, BMP, ICO (salida), TIFF (entrada), SVG→PNG
- [x] 2.6 HEIC (entrada) con libheif-js/heic2any en worker
- [x] 2.7 Insignia "Se procesa en tu dispositivo" / "en nuestro servidor" por herramienta
- [x] 2.8 Lotes y descarga ZIP (client-zip o fflate)
- [x] 2.9 Detección de capacidad/tamaño y respaldo automático al servidor (API con sharp)

### Hito 3 — Operaciones PDF en el navegador
- [x] 3.1 Worker PDF con pdf-lib: unir PDFs
- [x] 3.2 Dividir y rotar páginas
- [x] 3.3 Reordenar páginas con miniaturas (pdf.js)
- [x] 3.4 Imágenes→PDF
- [x] 3.5 PDF→JPG/PNG con pdf.js
- [x] 3.6 Comprimir PDF (re-muestreo de imágenes en el navegador; respaldo en servidor)

### Hito 4 — Conversión de documentos en el servidor
- [x] 4.1 Cliente Gotenberg (`src/lib/gotenberg.ts`) y ruta API Word/Excel/PowerPoint/ODT/ODS/RTF/TXT/CSV→PDF
- [x] 4.2 PDF→Word en el servidor (Gotenberg/LibreOffice) con aviso de calidad
- [x] 4.3 Validación por magic bytes, límites de tamaño por plan y rate limiting por IP + tests de límites
- [x] 4.4 Almacenamiento temporal con borrado ≤1 hora y modelo de metadatos en Mongo (sin contenido)
- [x] 4.5 Mensajes de error traducidos para la API

### Hito 5 — Cuentas y suscripción
- [x] 5.1 Auth.js v5: Google + email magic link (adaptador MongoDB), email traducido
- [x] 5.2 Páginas de login y "Mi cuenta"
- [x] 5.3 Config de precios por país (`src/config/pricing.ts`), detección de país (cabecera geo / idioma) + selector manual + tests
- [x] 5.4 Interfaz `PaymentProvider` intercambiable; implementación Mercado Pago (preapproval) en modo prueba; stub internacional (USD)
- [x] 5.5 Webhook de Mercado Pago con verificación de firma y actualización de estado de suscripción
- [x] 5.6 Página de precios (mensual/anual) y cancelación desde "Mi cuenta"
- [x] 5.7 Aplicar límites Pro (tamaño y lote) en cliente y servidor

### Hito 6 — Publicidad
- [x] 6.1 Componente `<AdSlot>` (placeholder sin `NEXT_PUBLIC_ADSENSE_CLIENT`, oculto para Pro)
- [x] 6.2 Ubicaciones: lateral en escritorio y debajo del resultado; nunca cerca del botón de descarga

### Hito 7 — SEO y páginas de cola larga
- [x] 7.1 Páginas por conversión con slugs traducidos (`/es/jpg-a-webp`, `/en/jpg-to-webp`, ...) y metadatos traducidos
- [x] 7.2 hreflang, `sitemap.ts` multi-idioma y `robots.ts`
- [x] 7.3 Archivo de datos de cola larga (`src/content/longtail.ts`) y plantilla con texto, FAQ y FAQ schema
- [x] 7.4 Primeras páginas: HEIC a JPG desde iPhone, comprimir PDF para AFIP, foto tamaño DNI, reducir PDF para WhatsApp, foto para el SAT, PDF para gov.br
- [x] 7.5 Páginas legales y de contacto: privacidad, términos, contacto (traducidas)

### Hito 8 — Deploy (preparado, sin deploy real)
- [x] 8.1 Dockerfile multi-etapa para standalone (con sharp)
- [x] 8.2 DEPLOY.md: Railway con servicio app + Gotenberg por red privada, MongoDB, variables, dominios, webhooks
- [x] 8.3 Revisión final: accesibilidad, modo oscuro, rendimiento (carga diferida de WASM), lint/build/tests

---

## Fase 2

La fase 1 está terminada y probada por el dueño. La fase 2 mejora rendimiento, diseño y agrega un panel de administración, sin romper nada de lo existente (si una mejora rompe algo, se revierte). Orden de hitos: 2A → 2B → 2C. Medición base: `docs/perf/2026-10-19-baseline.md` (script `scripts/perf/lighthouse.sh`).

### Hito 2A — Rendimiento
Meta: Lighthouse móvil ≥ 90 en portada y páginas de conversión, sin empeorar accesibilidad ni SEO.
- [x] 2A.1 Medición base con Lighthouse (móvil) de portada, conversión de imagen, conversión/herramienta PDF, cola larga y precios; script reproducible y resultados en `docs/perf/`
- [x] 2A.2 Correcciones rápidas de la medición: favicon provisorio (sin 404), metadatos de páginas dinámicas en el `<head>` (precios), evitar el prefetch innecesario de `/login` y la consulta de sesión que no hace falta en la primera pintura
- [x] 2A.3 Analizar el bundle con `@next/bundle-analyzer` (script `npm run analyze`) y documentar qué entra en el JS inicial de cada tipo de página
- [x] 2A.4 Reducir el JS inicial: componentes de servidor donde se pueda (header, footer, secciones estáticas), import dinámico de las herramientas PDF y de paneles que no están a la vista (opciones, ZIP), y verificar que pdf.js/pdf-lib/fflate/códecs no entren al bundle de la portada
- [x] 2A.5 Revisar SSG/ISR: conversiones, cola larga y legales estáticas en los 5 idiomas; precios con el mínimo dinamismo posible; solo cuenta y API por pedido
- [x] 2A.6 Sin saltos de diseño: espacio reservado para anuncios (también mientras se carga el plan), imágenes con `next/image` y tamaños, y `next/font` preparado (subconjuntos, `display: swap`)
- [x] 2A.7 Caché larga e inmutable para `.wasm` y workers con hash (`headers()` en `next.config.ts`), y precarga del códec al elegir formato o al pasar el mouse por la herramienta
- [x] 2A.8 Workers: reutilizar el worker, lotes con concurrencia limitada según `navigator.hardwareConcurrency` (pool), liberar memoria (`revokeObjectURL`, `ImageBitmap.close`) + tests del pool
- [x] 2A.9 Servidor: índices en MongoDB para las consultas actuales y del panel, timeouts razonables hacia Gotenberg, respuestas sin copias innecesarias de buffers
- [x] 2A.10 Medición final de 2A (mismas páginas y método) y comparación en `docs/perf/`

### Hito 2B — Diseño
Meta: aspecto profesional, moderno, confiable y propio; interfaz limpia. Capturas con Playwright (360 px y 1280 px, claro y oscuro) revisadas después de cada tarea; finales en `docs/screenshots/`.
- [x] 2B.1 Identidad visual en `docs/design.md`: paleta claro/oscuro con contraste AA, tipografías (títulos con personalidad + texto legible, vía `next/font`), espaciado, radios, sombras; tokens como variables CSS en Tailwind
- [x] 2B.2 Aplicar los tokens y las fuentes en todo el sitio (globals.css, componentes base: botones, tarjetas, inputs, insignias)
- [x] 2B.3 Logo de FileFlip en SVG (ícono original + texto), favicon/íconos de app e imagen Open Graph por idioma
- [x] 2B.4 Header y footer nuevos con navegación móvil cómoda (menú accesible) e íconos lucide-react
- [x] 2B.5 Portada: hero con la zona para arrastrar como protagonista, mensaje de privacidad y accesos rápidos a las conversiones más usadas
- [x] 2B.6 Portada: "Cómo funciona" en 3 pasos y preguntas frecuentes (con FAQ schema)
- [x] 2B.7 Conversor: estados vacío, arrastrando, procesando con progreso, listo y error
- [x] 2B.8 Tarjetas de archivo: miniatura, nombre, peso antes/después, ahorro en %, botón de descarga muy claro y separado de los anuncios
- [x] 2B.9 Herramientas PDF, páginas de conversión y de cola larga con el nuevo diseño (dividida)
  - [x] 2B.9a Diseño de las páginas: encabezado común (`PageHero`), íconos lucide de herramientas, pasos en tarjetas, bloque de privacidad y enlaces relacionados en las páginas de conversión, texto y FAQ de cola larga
  - [x] 2B.9b Interior de las herramientas PDF: lista de archivos, opciones, progreso, resultado y descarga con el nuevo diseño (estados como en el conversor)
- [x] 2B.10 Precios, login, cuenta, legales, contacto y 404 con el nuevo diseño (dividida)
  - [x] 2B.10a Precios, login (y "revisa tu correo") y Mi cuenta
  - [x] 2B.10b Legales (privacidad y términos), contacto y 404
- [x] 2B.11 Microinteracciones y transiciones que respetan `prefers-reduced-motion`; revisión responsive 360/768/1280 en todas las páginas (dividida)
  - [x] 2B.11a Microinteracciones (aparición de resultados, avisos y menú, check de éxito, íconos de descarga, desplazamiento suave) que respetan `prefers-reduced-motion`
  - [x] 2B.11b Revisión responsive 360/768/1280 de todas las páginas y detalles pendientes (hueco junto al anuncio lateral en la portada, texto del paso 2 en conversiones de documentos, "Opciones" del conversor, unidades de bytes)
- [x] 2B.12 Capturas finales en `docs/screenshots/` y nueva medición de Lighthouse (no empeorar 2A)

### Hito 2C — Panel de administración
Ruta `/[locale]/admin`, solo para usuarios logueados con email en `ADMIN_EMAILS`; los demás reciben 404 (protección en el servidor: layout y cada API).
- [x] 2C.1 Control de acceso: `ADMIN_EMAILS` (en `.env.example` y "Pendiente del dueño"), `isAdmin`/`requireAdmin`, layout del panel con 404 para no admins, tests (admin, no admin, anónimo)
- [x] 2C.2 Datos que faltan en los registros, respetando la privacidad: duración y tipo de error de cada conversión, herramienta usada, beacon de visitas (idioma, país si está disponible, página de cola larga; nunca IP completa ni nombre de archivo) + tests (dividida)
  - [x] 2C.2a Registro de conversiones: duración, código de error y herramienta; el navegador informa duración y error sin duplicar los fallos que ya registra el servidor + tests
  - [x] 2C.2b Las herramientas PDF del navegador (unir, dividir, rotar, ordenar, imágenes a PDF, comprimir) informan su uso (herramienta, tamaño, duración, resultado) + tests
  - [x] 2C.2c Beacon de visitas: idioma, país (solo de la cabecera geo, sin IP), tipo de página y slug de cola larga; modelo con TTL de 1 año y API con validación + tests
- [x] 2C.3 Selector de período (hoy, 7 días, 30 días, 12 meses, personalizado) y período anterior para comparar + tests
- [x] 2C.4 Agregaciones de conversiones: por día, total y comparación, top 10 por herramienta/par de formatos, navegador vs servidor (tests con MongoDB en memoria)
- [x] 2C.5 Agregaciones de errores por tipo, tiempo promedio de conversión, tamaño total procesado y archivos temporales actuales (tests)
- [x] 2C.6 Agregaciones de visitas por idioma, país y páginas de cola larga (tests)
- [x] 2C.7 Agregaciones de usuarios (nuevos por día, total), suscripciones Pro activas, altas y bajas, MRR por moneda (tests)
- [x] 2C.8 API del panel (protegida) y página con tarjetas de resumen y selector de período
- [x] 2C.9 Gráficos livianos cargados solo en el panel (línea de conversiones por día, barras de top 10, etc.)
- [x] 2C.10 Exportar a CSV las tablas principales + tests
- [x] 2C.11 Revisión final de la fase 2: lint, build, tests, mediciones finales y "FASE 2 TERMINADA" en PROGRESS.md

---

## Fase 3

Cambio de nombre a **Fileflect** y ampliación del catálogo de herramientas para competir con sitios como fileflip.org. Orden de hitos: 3.0 → 3A → 3B → 3C → 3D → 3E. Las tareas de 3B a 3E se escriben en detalle cuando termine la auditoría (3A), a partir de `docs/audit.md`.

Principios (resumen): una herramienta solo cuenta si procesa archivos reales de punta a punta, con tests que validan el archivo de salida; un formato solo se muestra si hay un motor que lo lee/genera y un fixture que lo prueba; primero el navegador (WASM/JS en workers, carga diferida), servidor solo si hace falta; nunca servicios de terceros; nada de librerías de conversión en el bundle de la portada; Lighthouse móvil ≥ 90 y CLS 0 al final de cada hito; licencias en `docs/dependencies.md` (sin GPL/AGPL sin aprobación del dueño); límites, cancelación, limpieza y protecciones (zip bomb, zip slip, XXE) en todas las herramientas; sin COOP/COEP en todo el sitio.

### Hito 3.0 — Cambio de nombre a Fileflect
- [x] 3.0.1 Textos: reemplazar "FileFlip" por "Fileflect" en `messages/*.json` (5 idiomas + admin), metadatos, títulos, Open Graph, manifest, emails de login, descripciones de pagos de Mercado Pago, panel de admin, páginas legales y nombres de descarga (CSV, ZIP); `package.json` (name); `EMAIL_FROM` por defecto en `.env.example` = "Fileflect <no-reply@example.com>"; tests actualizados
- [x] 3.0.2 Documentación: README, DEPLOY.md, docs/design.md y encabezados de PLAN.md/PROGRESS.md; búsqueda insensible a mayúsculas en todo el repo para confirmar que no queda "FileFlip" visible (solo nombres internos del repo y URLs de GitHub); "Pendiente del dueño": verificar disponibilidad del nombre/dominio/marca/redes y, si quiere, renombrar el repo
- [x] 3.0.3 Logo SVG, favicon/íconos de app e imágenes Open Graph con el nombre Fileflect, respetando `docs/design.md`; capturas con Playwright (360/1280, claro/oscuro) revisadas

### Hito 3A — Auditoría y comparación
- [x] 3A.1 Fixtures: script reproducible `scripts/fixtures/generate.mjs` que crea en `tests/fixtures/` archivos pequeños (< 200 KB) de cada formato actual (JPG, PNG, WEBP, AVIF, GIF, BMP, TIFF, ICO, SVG, HEIC, PDF de varias páginas, DOCX, XLSX, PPTX, ODT, ODS, RTF, TXT, CSV) más corruptos/truncados; sin derechos de autor ni datos personales; `tests/fixtures/README.md` con el origen de cada uno
- [x] 3A.2 Inventario en el servidor: tests de integración que pasan cada fixture por las APIs actuales (respaldo de imágenes con sharp, documentos → PDF y PDF → Word con Gotenberg simulado o real si está disponible) y validan la salida; anotar funciona/falla/incompleto
- [x] 3A.3a Inventario del conversor en el navegador: script Playwright (`scripts/audit/browser.mjs`) que sube cada fixture al conversor, descarga cada salida y la valida con lectores independientes (sharp, encabezados BMP/ICO, pdf-lib, fflate), con el servidor bloqueado; corruptos; resultados en `docs/audit-inventory.md`
- [x] 3A.3b Inventario de las 6 herramientas PDF en el navegador (unir, dividir, rotar, ordenar, imágenes → PDF, comprimir) con el mismo script: salida validada con pdf-lib (páginas, rotación, orden, tamaño) y PDF corruptos
- [x] 3A.3c Corregir archivos corruptos en el conversor del navegador: un JPEG truncado se convierte sin aviso (rechazarlo como hace sharp, p. ej. exigiendo el marcador EOI o detectando el error del decodificador) y un PNG/JPEG que el navegador no puede decodificar por estar dañado no debe reintentarse en el servidor (solo los formatos que el navegador no soporta); tests unitarios + script de auditoría sin fallas
- [x] 3A.3d Corregir "Imágenes a PDF" (y imagen → PDF del conversor): con un PNG truncado entre los archivos se queda colgado en 75 % sin error; debe fallar con un mensaje claro (idealmente indicando qué archivo) y liberar el estado; test unitario + `scripts/audit/pdf-tools.mjs` sin fallas
- [x] 3A.4 Comparación con fileflip.org y 2–3 competidores (solo funcionalidades: categorías, herramientas, formatos), con WebFetch
- [x] 3A.5 `docs/audit.md`: tabla herramienta/par de formatos (¿lo tenemos?, ¿funciona?, ¿competencia?, navegador/servidor, motor propuesto, licencia, dificultad, riesgos, tests) + ideas propias para LatAm + lista priorizada; `docs/dependencies.md` con las licencias actuales
- [x] 3A.6 Escribir en PLAN.md las tareas detalladas de 3B a 3E según la auditoría y el orden de prioridad acordado

### Hito 3B — Base del catálogo
Antes de sumar herramientas. Todo lo visible (buscador, categorías, páginas, sitemap, selector) sale del registro, y el registro solo publica herramientas con estado `verified`.
- [x] 3B.1 Registro único (`src/config/tools.ts`, ampliado): id, categoría, formatos de entrada/salida, dónde corre (navegador/servidor), motor, límites (tamaño, páginas, lote, tiempo máximo), estado (`draft`/`verified`), ícono y slugs traducidos; migrar las 6 herramientas PDF y el conversor; `generateStaticParams`, sitemap, `translatePathname` y `ToolComponent` leen solo las `verified`; tests: slugs únicos entre herramientas, conversiones y cola larga; cada herramienta verificada tiene textos en los 5 idiomas y componente
- [x] 3B.2 Categorías: página por categoría con slug traducido (`/es/herramientas-pdf`, `/en/pdf-tools`…) y página "Todas las herramientas" con filtros por categoría; enlaces en header/footer; sitemap; tests de rutas
- [x] 3B.3 Buscador: diálogo accesible (combobox ARIA) con atajo `Ctrl/⌘+K` y `/`, búsqueda sin acentos sobre nombre, palabras clave y formatos en el idioma actual, índice construido del registro sin cargar motores; botón visible en el header; tests de la función de búsqueda
- [x] 3B.4 Motor de trabajos genérico (`src/lib/jobs/`): ejecutar una tarea en un worker con progreso, cancelación (`AbortSignal` → `worker.terminate()`), **tiempo máximo por trabajo** que termina el worker, cola por lotes con concurrencia limitada (reusar el pool), errores con códigos traducidos y liberación de object URLs; tests
- [x] 3B.5 Interfaz genérica de herramienta (`ToolShell`): entrada de archivos o de texto, opciones, ejecutar, lista de resultados con descarga individual o ZIP, estados vacío/procesando/listo/error como el conversor; límites reales visibles; tests de la lógica de estado
- [x] 3B.6 Plantilla de página de herramienta: encabezado, herramienta, "qué hace", límites (del registro), preguntas frecuentes con FAQ schema, datos estructurados `SoftwareApplication` y herramientas relacionadas; textos en `messages/*.json` (`Catalog.<id>`); test de que cada herramienta verificada tiene introducción y ≥ 3 preguntas en los 5 idiomas
- [x] 3B.7 Infraestructura de tests de navegador: `tests/e2e/` con utilidades comunes (levantar `next start`, Chromium del entorno, subir un fixture, esperar la descarga, validadores independientes de imagen/PDF/ZIP/JSON/CSV/texto) y `npm run test:e2e`; migrar los scripts de `scripts/audit/` a esa base; una prueba por herramienta registrada
- [x] 3B.8 Cierre de 3B: Lighthouse móvil de portada, una categoría y una herramienta (≥ 90, CLS 0) en `docs/perf/`

### Hito 3C — Herramientas
Por cada herramienta: procesamiento real, interfaz y textos en los 5 idiomas, página con metadatos y FAQ, tests unitarios con archivos válidos y corruptos que validan la salida, prueba de navegador, límites documentados, licencias en `docs/dependencies.md`, estado `verified` solo al final.

Datos y desarrolladores
- [x] 3C.1 JSON ↔ CSV y JSON ↔ TSV (papaparse, MIT): aplanado de objetos anidados, delimitador detectado (`,` `;` tab), BOM, comillas y saltos de línea
- [x] 3C.2 JSON ↔ YAML (`yaml`, ISC, en lugar de js-yaml: trae límite de alias) y JSON ↔ TOML (smol-toml)
- [x] 3C.3 JSON ↔ XML (fast-xml-parser, sin resolver entidades: test de XXE y "billion laughs")
- [x] 3C.4 Formateador y validador de JSON, XML y YAML (sangría, minificar, error con línea y columna)
- [x] 3C.5 Base64 de texto (UTF-8) y de archivos (ida y vuelta con bytes idénticos, data URL) + codificar/decodificar URL
- [x] 3C.6 Hashes MD5, SHA-1, SHA-256, SHA-512 de texto y archivos (hash-wasm, por bloques); vectores conocidos y comparación con `crypto` de Node
- [x] 3C.7 Generador de UUID (v4, v7, en lote) y conversor de timestamps (Unix s/ms ↔ fecha, zonas horarias)

Utilidades
- [x] 3C.8 Generador de QR (texto, URL, Wi-Fi, contacto; PNG y SVG; qrcode, MIT) y lector de QR desde imagen (jsQR, Apache-2.0); test: generar y volver a leer
- [x] 3C.9 Generador de contraseñas (sin sesgo) y contador de palabras/caracteres con mayúsculas/minúsculas (`Intl.Segmenter`, también chino)
- [x] 3C.10 Selector y conversor de colores (HEX, RGB, HSL, OKLCH, contraste AA) y conversor de unidades

Imágenes (las más buscadas primero)
- [x] 3C.11 "Comprimir imagen" con página propia (JPG, PNG, WEBP, AVIF; niveles simples; antes/después; lotes) y "comprimir a un peso objetivo" (búsqueda de calidad + reducción de tamaño si no alcanza; presets de trámites)
- [x] 3C.12 "Redimensionar imagen" con página propia (píxeles, porcentaje, presets de redes sociales)
- [x] 3C.13 Rotar/voltear y quitar metadatos EXIF/GPS (aplicando antes la orientación; exifr para mostrar qué se quita)
- [x] 3C.14 Recortar imagen con proporciones fijas (accesible con teclado)
- [x] 3C.15 Marca de agua (texto o imagen) y agregar texto a una imagen
- [x] 3C.16 Paquete de favicon, SVG → PNG/JPG con página propia y HEIF como entrada (dividida):
  - [x] 3C.16a Generador de favicon: PNG 16, 32, 180 (Apple), 192 y 512 (Android), ICO con 16/32/48, `site.webmanifest` y fragmento HTML; ajustar con márgenes o recortar al cuadrado, fondo transparente o de color; SVG como entrada (rasterizado en `<img>`, sin scripts); descarga individual o ZIP
  - [x] 3C.16b SVG → PNG/JPG con página propia (tamaño/escala y fondo; prueba de que un `<script>` del SVG no se ejecuta) y HEIF como entrada (fixture `.heif` y página de conversión si corresponde)

Subtítulos
- [x] 3C.17 SRT ↔ VTT ↔ ASS/SSA, desplazar tiempos y ajustar FPS (detección de codificación; aviso de estilos que se pierden)

PDF
- [x] 3C.18 Eliminar páginas y extraer páginas (con miniaturas)
- [x] 3C.19 Numerar páginas y marca de agua de texto (posición, tamaño, opacidad; páginas rotadas)
- [x] 3C.20 PDF → texto (pdf.js; aviso si no tiene texto: sugerir OCR) y recortar márgenes (CropBox)
- [x] 3C.21 Firmar PDF dibujando la firma o subiendo una foto (aclarando que no es firma digital certificada)
- [x] 3C.22 Proteger con contraseña y quitar la contraseña conociéndola (qpdf-wasm, ISC/Apache-2.0)
- [x] 3C.23 Extraer imágenes de un PDF (ZIP)

Fuentes y documentos
- [x] 3C.24 TTF/OTF ↔ WOFF/WOFF2 (fonteditor-core + wawoff2, confirmar licencias; fixture de fuente propia)
- [x] 3C.25 Markdown ↔ HTML y Markdown → PDF (dividida):
  - [x] 3C.25a Markdown ↔ HTML en el navegador (marked + turndown + turndown-plugin-gfm, saneado con DOMPurify)
  - [x] 3C.25b Markdown → PDF (HTML saneado de 3C.25a → Gotenberg/Chromium, sin acceso a red externa)
- [x] 3C.26 HTML → PDF con Gotenberg sin acceso a red externa (protección SSRF), fixture PPT generado en el test y PDF/A (Gotenberg) (dividida):
  - [x] 3C.26a HTML → PDF (servidor): HTML del usuario saneado en el servidor con parse5 (sin scripts, eventos, meta/base/link, iframes, objetos ni URLs que no sean `data:`), la misma CSP y Gotenberg endurecido; prueba de SSRF
  - [x] 3C.26b PDF → PDF/A (Gotenberg, PDF/A-1b/2b/3b) con validación de los metadatos `pdfaid` en los tests
  - [x] 3C.26c Fixture PPT (97-2003) generado con el LibreOffice de la imagen de Gotenberg y prueba PPT → PDF en el inventario
- [x] 3C.27 Hojas de cálculo XLSX ↔ CSV ↔ ODS en el navegador (SheetJS CE desde el tarball oficial o exceljs; límite de celdas; elegir hoja)

Archivos comprimidos
- [x] 3C.28 Crear ZIP, TAR y TAR.GZ (fflate + escritor TAR propio; test leyendo la salida con `tar` del sistema)
- [x] 3C.29 Extraer ZIP, TAR y TAR.GZ con protecciones (zip bomb por tamaño y cantidad de entradas en streaming, zip slip, symlinks); fixtures maliciosos generados por script
- [x] 3C.30 Extraer 7Z y RAR (solo lectura) con libarchive.js y las mismas protecciones

OCR
- [x] 3C.31 Imagen → texto con tesseract.js (datos de idioma servidos desde nuestro dominio, solo el idioma pedido: es, en, pt, fr, zh)
- [x] 3C.32 PDF escaneado → PDF con texto buscable y → texto (límite de páginas)

Libros electrónicos
- [x] 3C.33 EPUB → HTML/TXT (navegador, saneado, sin XXE) y EPUB → PDF (Gotenberg) (dividida):
  - [x] 3C.33a EPUB → HTML (una página con índice e imágenes incluidas, saneada, CSP sin red) y → TXT, en el navegador; DRM detectado
  - [x] 3C.33b EPUB → PDF (HTML de 3C.33a saneado de nuevo en el servidor → Gotenberg/Chromium con la CSP de 3C.26a)
- [x] 3C.34 HTML/Markdown → EPUB (generador propio; `mimetype` correcto)

Audio y video (WebCodecs + mediabunny, MPL-2.0; sin `@ffmpeg/core` GPL salvo aprobación del dueño)
- [x] 3C.35 Detección de capacidades del navegador (qué códecs puede leer/escribir) y conversión de audio entre los formatos disponibles (WAV, MP3, AAC/M4A, OGG/Opus, FLAC, AIFF); límites de tamaño/duración (dividida):
  - [x] 3C.35a "Convertir audio" con mediabunny (MPL-2.0) + codificadores WASM de sus extensiones (MP3 con LAME, FLAC con libFLAC, AAC con el codificador de FFmpeg; Opus con WebCodecs): entradas WAV, MP3, FLAC, OGG (Vorbis/Opus), M4A/AAC y WebM; salidas WAV, MP3, FLAC, OGG Opus y M4A AAC; detección de lo que el navegador puede leer (AAC no se decodifica en Chromium sin códecs propietarios) con mensaje claro; límites de tamaño y duración; cancelación; fixtures generados con ffmpeg del sistema y salida validada con ffprobe
  - [x] 3C.35b AIFF de entrada y salida (lector/escritor PCM propio, big-endian, frecuencia en float de 80 bits) integrado en "Convertir audio"
- [x] 3C.36 Audio: recortar, unir, cambiar bitrate/frecuencia/canales y normalizar volumen (dividida; mismo motor de 3C.35, `Conversion` de mediabunny con `trim`, `numberOfChannels`, `sampleRate` y `process`):
  - [x] 3C.36a "Recortar audio": un archivo, inicio y fin (mm:ss.d) con validación contra la duración, fundido de entrada/salida opcional, salida en cualquier formato de 3C.35 (por defecto el de entrada si se puede escribir); test con ffprobe de la duración y del tono
  - [x] 3C.36b "Ajustar audio": canales (mono/estéreo), frecuencia (22,05/44,1/48 kHz) y bitrate, en lotes; test con ffprobe de canales, frecuencia y bitrate
  - [x] 3C.36c "Normalizar volumen": dos pasadas (medir pico y volumen RMS, aplicar ganancia sin recortar), objetivo de pico −1 dBFS o volumen medio; test midiendo el pico de la salida con ffmpeg (`volumedetect`)
  - [x] 3C.36d "Unir audio": varios archivos en orden (reordenables con botones), misma frecuencia/canales en la salida (remuestreo), silencio opcional entre pistas; test de duración total y de los tonos en cada tramo
- [x] 3C.37 Video: convertir entre MP4, WebM, MOV y MKV según el navegador, y extraer audio (dividida):
  - [x] 3C.37a "Convertir video" con mediabunny + WebCodecs: entradas MP4, MOV, MKV y WebM; salidas MP4, WebM, MOV y MKV; copia sin recomprimir cuando el contenedor admite el códec (H.264 → MOV/MKV), si no recodifica (H.264 si el navegador lo tiene; MP4 con VP9/AV1 como respaldo y aviso; MOV exige H.264); archivos cortados detectados; límites de tamaño (200/500 MB) y duración (2 h); fixtures generados con ffmpeg y salida validada con ffprobe (códecs, tamaño, duración, colores de los cuadros y tonos)
  - [x] 3C.37b "Extraer audio de un video": MP4/MOV/MKV/WebM → MP3, WAV, FLAC, OGG (Opus), M4A (AAC) o AIFF, reutilizando el motor de audio; copia de la pista sin recomprimir cuando el formato lo permite si es viable; test con ffprobe y tonos
- [x] 3C.38 Video: comprimir, recortar, cambiar resolución y velocidad, video → GIF (gifenc) y unir (dividida; mismo motor de 3C.37):
  - [x] 3C.38a "Comprimir video": calidad (alta/media/baja) y resolución máxima (original, 1080p, 720p, 480p, 360p; sin agrandar, dimensiones pares, rotación respetada), salida MP4 o WebM, audio copiado si cabe; muestra el ahorro; test con ffprobe (dimensiones, duración, colores, tonos, tamaño menor)
  - [x] 3C.38b "Recortar video": inicio y fin con reproductor y "usar posición actual", corte exacto (recodifica) o rápido en fotogramas clave (copia); test de duración y colores de cada tramo
  - [x] 3C.38c "Video a GIF": tramo, ancho (240–720 px), FPS (5–15) y bucle, con gifenc (MIT) en worker; límites de cuadros; test leyendo el GIF con sharp/ffprobe (cuadros, tamaño, colores)
  - [x] 3C.38d "Cambiar velocidad del video": 0,25×–4× (timestamps del video; audio remuestreado o quitado, aviso de que cambia el tono); test de duración
  - [x] 3C.38e "Unir videos": varios archivos en orden, misma resolución de salida (encaje con bandas), audio igualado; test de duración total y colores por tramo

3D y CAD
- [x] 3C.39 Modelos 3D con three.js (MIT, cargado solo en esas páginas): STL ↔ OBJ ↔ PLY ↔ GLB/glTF con visor y límite de vértices (dividida):
  - [x] 3C.39a "Convertir modelo 3D" en un worker: entradas STL (binario/ASCII), OBJ, PLY, GLB y glTF autocontenido; salidas STL binario, OBJ, PLY binario y GLB; colores por vértice donde el formato los admite; glTF con archivos externos o comprimido (Draco/meshopt/KTX2) rechazado sin pedir nada a la red; límite de triángulos; fixtures escritos a mano y salida validada con lectores propios (no three.js)
  - [x] 3C.39b Visor 3D en la página (three.js con WebGL, cargado solo al elegir un modelo): orbitar/zoom con mouse, toque y teclado, encuadre automático, cantidad de triángulos y medidas (caja envolvente); sin WebGL, aviso y la conversión sigue funcionando; captura de Playwright revisada
- [x] 3C.40 Entradas 3MF, COLLADA y FBX (solo lectura; sin anunciar salidas que no existen) e imagen → litofanía (STL) (dividida):
  - [x] 3C.40a "Imagen a litofanía": foto → placa STL cerrada (más gruesa donde es más oscura) con ancho, detalle, grosor y marco opcional, generada en el worker 3D sin dependencias nuevas; tests de geometría (estanqueidad, normales, alturas) y de navegador con lector STL propio
  - [x] 3C.40b Entradas 3MF, COLLADA (.dae) y FBX en "Convertir modelo 3D" (y en el visor). Ojo: `3MFLoader` y `ColladaLoader` de three.js usan `DOMParser`/`querySelector`, que **no existen en los workers**: o se cargan en el hilo principal (import diferido, solo esos formatos, con límite de tamaño menor) o se agrega un DOM mínimo al worker con licencia aceptable. 3MF es un ZIP: revisar tamaños declarados y cantidad de entradas antes de `unzipSync` (zip bomb) con la protección de 3C.29. FBX no usa DOM, pero sus texturas usan `TextureLoader` (necesita `document`): ignorar texturas en el worker. Fixtures generados (3MF a mano con fflate; DAE a mano; FBX ASCII a mano o binario con una herramienta libre) y salida validada con los lectores propios
- [x] 3C.41 DXF → SVG/PNG/PDF con dxf-parser (MIT) y aviso de entidades omitidas; DWG documentado como no viable (dividida):
  - [x] 3C.41a "Convertir DXF" → SVG: dxf-parser (MIT) en un worker propio; geometría propia (líneas, polilíneas con arcos de bulge, círculos, arcos, elipses, splines por de Boor, sólidos, puntos, TEXT/MTEXT, bloques INSERT anidados con escala/rotación/arreglos, cotas como bloques), colores ACI/por capa/por bloque, capas apagadas o congeladas fuera, OCS invertido (extrusión Z −1); unidades `$INSUNITS` → tamaño del SVG en mm/cm/in; aviso con las entidades omitidas (HATCH, IMAGE…); límites (tamaño, segmentos, anidamiento y ciclos de bloques); DXF binario rechazado; fixtures escritos a mano y salida validada con un lector SVG independiente; FAQ con DWG como no viable (formato cerrado, motores GPL/comerciales)
  - [x] 3C.41b Salidas PNG (OffscreenCanvas en el worker, ancho elegible, fondo blanco o transparente) y PDF (pdf-lib, A4/A3 ajustado con margen, texto con fuente estándar) desde la misma lista de dibujo; tests de píxeles y de PDF (tamaño de página, operadores de trazo)

Ideas propias y quitar fondo
- [x] 3C.42 Foto carnet por país (tamaños oficiales AR, BR, MX, CL, CO, PE, UY; guía de rostro; hoja 10×15 con copias) — hecha con medidas habituales y aviso de confirmar con la oficina (no se encontraron fuentes oficiales fiables por país; ver PROGRESS)
- [x] 3C.43 Escanear documento desde el celular (foto → recorte de perspectiva → PDF en blanco y negro) — esquinas a mano; detección automática de la hoja como mejora posible
- [x] 3C.44 Quitar fondo solo con licencia aceptable (MediaPipe Apache-2.0 u onnxruntime-web + modelo Apache-2.0); si no hay calidad suficiente, anotarlo y no publicar
- [x] 3C.45 (mejora de 3C.30) Compilar un WASM propio de libarchive 3.8.x con emscripten (script reproducible, locale UTF-8 al iniciar) para que los nombres no ASCII de los 7Z no se pierdan y para incluir las correcciones de seguridad de 2025 del lector RAR; mismas pruebas de 3C.30. Si el entorno no permite instalar emsdk, anotarlo y dejarlo pendiente

Mediciones: Lighthouse móvil (≥ 90, CLS 0) después de 3C.10, 3C.23, 3C.34 y 3C.44, en `docs/perf/`.

- [x] CI (2026-10-22) CI de GitHub en rojo desde "create ZIP, TAR and TAR.GZ": `create.test.ts` usaba el `unzip` del sistema, que en el runner mostraba los nombres UTF-8 como CP437. Verificar el bit 11 de nuestros ZIP leyendo los bytes y validar con `zipfile` de Python (`python3 -I`)

### Hito 3D — Experiencia de usuario del catálogo
- [x] 3D.1 Portada que escale a 100+ herramientas: buscador visible, categorías claras, herramientas populares, sin abrumar en móvil
- [x] 3D.2 Enlaces internos entre herramientas relacionadas (misma categoría, mismos formatos) generados del registro
- [x] 3D.3 Accesibilidad y teclado completos; capturas Playwright 360/1280, claro/oscuro, de una muestra de páginas nuevas en `docs/screenshots/`
- [x] 3D.4 Panel de admin: uso y errores por herramienta y por categoría (con tests de agregación)
- [x] 3D.5 Medición final de Lighthouse de la fase 3

### Hito 3E — Informe final
- [x] 3E.1 `docs/report-phase3.md`: herramientas verificadas, formatos de entrada y salida, matriz generada desde el registro y los tests, pruebas y resultados, limitaciones, descartes y motivos, dependencias y licencias, rendimiento, seguridad, diseño y SEO, y lo que debe decidir el dueño; "FASE 3 TERMINADA" en PROGRESS.md

## Fase 4

Cierre antes de publicar: tareas chicas que no requieren decisiones del dueño. No se agregan dependencias GPL ni AGPL.

### Hito 4.1 — Créditos y licencias
- [x] 4.1a `npm run licenses`: genera los datos de créditos desde `node_modules` (dependencias de producción del `package-lock.json`, licencia, autor y enlace reales) y `docs/dependencies.md`, más un archivo descargable de avisos de terceros (textos de licencia, copyright y NOTICE de Apache-2.0); test que falla si una dependencia de producción no tiene entrada en los créditos o si aparece una GPL/AGPL no aprobada
- [x] 4.1b Componentes embebidos y LGPL: LAME (con enlace a https://lame.sourceforge.io), codificador AAC de FFmpeg, libFLAC, libheif, libvips, libarchive (build propio) y modelos de datos (u2netp, tessdata): aviso LGPL, texto de la licencia y enlace al código fuente exacto de la versión usada y a sus scripts de compilación; lo que no se pueda ubicar va a "Pendiente del dueño"
- [x] 4.1c Página `/[locale]/credits` (slugs traducidos: `/es/creditos`, `/en/credits`, `/pt/creditos`, `/fr/credits`, `/zh/credits`), enlazada desde el footer, textos en los 5 idiomas, metadatos, sitemap, diseño de `docs/design.md`; capturas Playwright 360/1280 claro/oscuro

### Hito 4.2 — Pendientes resolubles en código
- [x] 4.2a Revisar "Pendiente del dueño" (PROGRESS.md) y la sección 10 de `docs/report-phase3.md`: clasificar cada punto (código / dueño) y dejar la lista del dueño al día
- [x] 4.2b CLS de la página de la categoría PDF (0,014 en 1 de 3 corridas: la fila de pastillas se reacomoda al cargar la fuente): dejarlo en 0
- [x] 4.2c Prueba automatizada de arrastrar y soltar miniaturas en "Ordenar PDF" (quedó como revisión manual en la fase 1)
- [x] 4.2d `/ads.txt` generado desde `NEXT_PUBLIC_ADSENSE_CLIENT` (AdSense lo pide para servir anuncios; sin la variable, 404)

### Hito 4.3 — Lista para publicar
- [x] 4.3 `docs/launch-checklist.md`: pasos concretos y en orden para publicar (variables de Railway con valor de ejemplo, Gotenberg, dominio y DNS, Google OAuth, Resend, Mercado Pago, AdSense, Search Console, mergear `dev` en `main`, qué verificar después)

## Fase 5

Correcciones de bugs reportados por el dueño en producción. Sin dependencias nuevas.

- [x] 5.1 Login por email no envía nada en producción (URGENTE): Railway bloquea el SMTP saliente salvo en Pro (`Connection timeout` de nodemailer). Enviar por la API HTTP de Resend si existe `RESEND_API_KEY` (fetch con timeout de 10 s, error claro sin registrar la clave); SMTP (`EMAIL_SERVER`) como alternativa con timeouts cortos; Resend tiene prioridad. Actualizar `.env.example`, `DEPLOY.md`, `docs/launch-checklist.md` y créditos si corresponde. Tests de Resend (cuerpo, cabeceras, idioma, errores 4xx/5xx, timeout), prioridad y timeouts SMTP
- [x] 5.2 Formulario de login por email con estados: "Enviando…" con indicador, botón deshabilitado sin envíos dobles, error traducido (5 idiomas, aria-live, foco) ante error del servidor, timeout de ~20 s o red; éxito → página de verificación; validación del email; mismo estado de carga para "Continuar con Google"; test Playwright con `page.route` (lento, error, éxito, sin doble envío)
- [x] 5.3 "Pendiente del dueño" en PROGRESS.md: API key de Resend, `RESEND_API_KEY` en Railway, dominio verificado en Resend, `EMAIL_FROM` con ese dominio, quitar `EMAIL_SERVER`, redesplegar

## Fase 6

Auditoría de bugs: encontrar y arreglar, antes que los usuarios, bugs del tipo de los que aparecieron en producción (una capa decorativa invisible tapaba botones; el login por email fallaba sin mostrar estados). Método: primero se construye la verificación automática que detecta la clase de bug, se corre, cada hallazgo se registra en `docs/bug-audit.md` (id, página/herramienta, navegador y viewport, pasos, gravedad, estado, commit) y cada arreglo lleva un test de regresión. Lo que necesite una decisión del dueño va a `docs/bug-audit.md` y a "Pendiente del dueño". Sin refactors grandes, sin features nuevas, sin dependencias GPL/AGPL.

### Hito 6A — Todo lo visible se puede tocar
- [x] 6A.1 Test Playwright de "clicabilidad": recorre todas las páginas publicadas (portada, catálogo, categorías, las 82 herramientas, conversiones, cola larga, precios, login, cuenta, legales, créditos, admin con sesión de prueba) en 1280×800, 768×1024 y 390×844, claro y oscuro; para cada enlace, botón, input, select y label visible comprueba con `document.elementFromPoint` en el centro y las esquinas internas que recibe el clic él mismo o un descendiente; reporta tapados, fuera de pantalla y objetivos táctiles < 24×24 px en móvil. Correrlo y registrar hallazgos
- [x] 6A.2 Estados abiertos: menú móvil, buscador Ctrl+K, selector de idioma, desplegables y resultados de una herramienta después de convertir
- [x] 6A.3 Revisión del código: capas decorativas `absolute`/`fixed` sin `pointer-events-none` que puedan tapar contenido
- [x] 6A.4 Arreglar los hallazgos de 6A por gravedad, con tests de regresión

### Hito 6B — Otros navegadores
- [x] 6B.1 Proyectos Firefox y WebKit en Playwright con una muestra representativa por categoría (imagen, PDF, documentos, datos, OCR, comprimidos, ebooks, audio, video, 3D, CAD, utilidades) en escritorio; instalación en el CI sin volverlo lento
- [x] 6B.2 Emulación de iPhone (WebKit) y Android (Chromium) con la misma muestra
- [x] 6B.3 Detección previa de lo que el navegador no soporta (WebCodecs, OffscreenCanvas, códecs): mensaje claro y traducido o respaldo del servidor, nunca fallar en silencio ni colgarse; tests

### Hito 6C — Estados y errores en toda la interfaz
- [x] 6C.1 Herramientas (navegador y servidor): respuestas lentas, 4xx/5xx, timeouts, sin conexión y doble clic; indicador de trabajo, sin doble envío, error traducido con aria-live, reintento, cancelar que cancela de verdad
- [x] 6C.2 Login, checkout y cancelación de suscripción, panel de admin y exportar CSV con los mismos casos
- [x] 6C.3 Buscador y selector de idioma con los mismos casos; arreglos pendientes de 6C

### Hito 6D — Diferencias entre local y producción
- [x] 6D.1 Revisión de variables de entorno: cada variable de `.env.example` ausente o vacía no rompe la página ni da 500 (degrada con aviso u oculta la función)
- [x] 6D.2 Tests que levantan la app (`next build && next start`) con variables faltantes y servicios caídos (Gotenberg caído o lento, MongoDB caído, Resend con error): sin 500 ni páginas en blanco; límites de memoria y tamaño de cuerpo; rutas que dependen del país o del idioma; B-12 (exportar CSV del admin con MongoDB caído)
- [x] 6D.3 Prueba de humo en producción, solo lectura y poco tráfico (health, portada en 2 idiomas, catálogo, 5 herramientas, robots, sitemap, créditos, una conversión de imagen y una de PDF en el navegador): consola, 404 y cabeceras; anotar si producción va atrás de `dev`

### Hito 6E — Archivos reales y casos límite
- [x] 6E.1 Script que genera fixtures difíciles sin datos personales: foto grande de celular (12–50 MP, orientación EXIF, HEIC si se puede), PDF de muchas páginas, PDF escaneado, PDF con contraseña, nombres con acentos, espacios, emojis y muy largos, archivos de 0 bytes, extensión que no coincide, cerca y justo por encima del límite
- [x] 6E.2 Familias imagen y PDF con esos fixtures: resultado correcto o mensaje claro, sin colgarse ni agotar memoria, nombre de descarga correcto
- [x] 6E.3 Resto de familias (documentos, datos, OCR, comprimidos, ebooks, audio, video, 3D, CAD, utilidades) con los fixtures que apliquen

### Hito 6F — Seguridad básica
- [x] 6F.1 Cabeceras HTTP (CSP compatible con AdSense, X-Content-Type-Options, Referrer-Policy, frame-ancestors/X-Frame-Options, Permissions-Policy) y cookies de sesión (Secure, HttpOnly, SameSite); tests
- [x] 6F.2 `/admin` y sus APIs, APIs de facturación y webhook de Mercado Pago rechazan accesos sin permiso o sin firma; tests
- [x] 6F.3a Límite de tamaño en las APIs que reciben archivos o datos (también sin `Content-Length`); los errores no filtran trazas ni variables de entorno; tests
- [x] 6F.3b Límite de frecuencia en las APIs que reciben archivos o datos (IP del cliente detrás del proxy, envío de enlaces de inicio de sesión); tests

### Hito 6G — Informe
- [x] 6G.1 `docs/bug-audit-report.md`: resumen, bugs por gravedad y categoría, arreglados (con commit), pendientes y por qué, lo que decide el dueño, recomendaciones y tests nuevos en el CI; "FASE 6 TERMINADA" en PROGRESS.md

## Fase 7

Pedida por el dueño el 2026-10-23: bug del login en producción, ocultar el plan Pro hasta que el dueño pueda cobrar, publicar los textos legales y verificación final. En este orden.

- [x] 7.1 Bug en producción (URGENTE): el email de login llega pero el formulario muestra `sendError`. Reproducir con el Auth.js real (`next build && next start`, MongoDB en memoria, Resend interceptado en el `fetch` del servidor, detrás de un proxy con `x-forwarded-host`/`x-forwarded-proto` y `AUTH_URL` distinto del host interno), encontrar la causa, arreglarla, test de integración sin simular Auth.js que falle sin el arreglo, registrar en `docs/bug-audit.md` (crítica)
- [x] 7.2 Ocultar el plan Pro sin borrar el código: interruptor `PRO_ENABLED` (apagado por defecto) leído en el servidor; apagado → sin enlaces ni menciones a Pro (header, footer, herramientas, límites, Mi cuenta, FAQ en 5 idiomas), `/precios` 404 y fuera del sitemap, `/api/billing/*` 404, webhook sin efecto, todos gratis con anuncios; encendido → como hoy. Documentar en `.env.example`, DEPLOY.md y `docs/launch-checklist.md`. Tests con el interruptor encendido (los de pagos) y apagado
- [x] 7.3a Publicar Términos y condiciones y Política de privacidad desde `docs/legal/*-borrador.md` en los 5 idiomas, sin notas internas ni "borrador"; secciones Pro solo con `PRO_ENABLED`; privacidad según el estado real y con la leyenda de la AAIP; fecha de actualización; contacto con contact@fileflect.com y horario; tests
- [x] 7.3b Aceptación expresa en el login (Google y email) y en el checkout con Pro encendido, con enlaces; guardar en el usuario versión y fecha de los términos aceptados (sin romper usuarios existentes); actualizar `docs/legal/pendientes-legales.md`; tests
- [x] 7.4 Verificación final: Lighthouse móvil ≥ 90 y CLS 0 (portada, una herramienta, legales), detector de clics pasa; `docs/launch-checklist.md` con variables (`PRO_ENABLED=false`, `NEXT_PUBLIC_CONTACT_EMAIL=contact@fileflect.com`) y pasos

## Fase 8

Pedida por el dueño el 2026-10-26: lector en voz alta (texto a voz). "Yo le pongo un texto, archivo, etc. y que me lo lea, poder ponerle pausa, elegir la velocidad de la lectura", y además descargar la lectura como MP3 con una voz de IA. Herramienta nueva del catálogo (categoría Audio) con slugs `leer-texto-en-voz-alta` (es), `text-to-speech` (en, zh), `ler-texto-em-voz-alta` (pt), `lire-texte-a-voix-haute` (fr). En este orden.

### Hito 8.1 — Entrada de texto
- [x] 8.1a Núcleo en `src/lib/tts/`: división en frases (abreviaturas, números, chino sin espacios), detección de idioma, límite de caracteres documentado, extracción de texto de TXT, MD, HTML, PDF, DOCX, EPUB e imagen (OCR) reutilizando los extractores existentes; tests unitarios
- [x] 8.1b Herramienta `text-to-speech` en el catálogo (slugs en 5 idiomas, categoría Audio, página) con entrada: pegar/escribir o subir archivo, área editable, aviso de límite, idioma detectado; tests de navegador de la entrada

### Hito 8.2 — Escuchar con las voces del dispositivo
- [x] 8.2a Lector con `speechSynthesis`: reproducir, pausa/reanudar, detener, anterior/siguiente frase, velocidad 0,5×–2× en vivo, selector de voz por idioma (voces "en línea" marcadas), progreso por frases, resaltado de frase y palabra con scroll suave, troceado (Chrome/iOS), `voiceschanged`, sin soporte; barra espaciadora, accesibilidad, recordar velocidad y voz
- [x] 8.2b Tests de navegador con `speechSynthesis` simulado (reproducir, pausa, reanudar, detener, velocidad, siguiente frase, resaltado, sin soporte)

### Hito 8.3 — Voz IA y descarga MP3
- [x] 8.3a Licencia de Supertonic (pesos OpenRAIL-M): leer el LICENSE, confirmar uso comercial y copiar restricciones; elegir versión (3 o 2), fijar archivos y sha256, decidir desde dónde se sirven los pesos (CSP, tráfico) y documentarlo
- [x] 8.3b Worker de inferencia Supertonic (onnxruntime-web, sin COOP/COEP) con carga diferida, aviso de tamaño, progreso, Cache API y cancelar; tests
- [x] 8.3c Escuchar con la voz IA (reproducción progresiva, pausa, velocidad, voces del modelo) y descargar MP3 (@mediabunny/mp3-encoder, nombre a partir del texto); zh sin MP3 si no hay voz; medir tamaño y velocidad (PC y celular simulado) y fijar límite en el celular

### Hito 8.4 — Página, SEO y textos
- [x] 8.4a Página con FAQ (privacidad, voces del dispositivo vs voz IA, idiomas), metadatos, sitemap, buscador, categorías y enlaces relacionados (PDF a texto, OCR, EPUB) en 5 idiomas
- [x] 8.4b Créditos y `docs/dependencies.md` (Supertonic), `npm run licenses`, restricciones de uso en los Términos si la licencia lo exige, Política de privacidad (texto en el dispositivo, voces en línea) en 5 idiomas

### Hito 8.5 — Tests y verificación
- [x] 8.5a Tests con la voz IA real: MP3 de un texto corto en es, en, pt y fr validado de forma independiente (cabecera, duración coherente, no silencio); modelo cacheado en el CI o test local + test mínimo en el CI
- [x] 8.5b Lighthouse móvil ≥ 90 y CLS 0 en la página nueva, detector de clics, axe, Firefox y WebKit; informe del catálogo y `docs/launch-checklist.md`

## Fase 9

Pedida por el dueño el 2026-10-27: AdSense rechazó la solicitud con "asegúrese de haber colocado el código en todas las páginas". El código de AdSense debe ir en el `<head>` del HTML del servidor de todas las páginas.

- [x] 9.1 Verificar y completar el cambio de `5355939` (meta `google-adsense-account` y loader `adsbygoogle.js` en el `<head>` del layout): lint, unitarios, build con y sin `NEXT_PUBLIC_ADSENSE_CLIENT`; en el HTML de `next start`, portada, herramienta, categoría, términos, privacidad, contacto y créditos en 5 idiomas con exactamente un meta y un script en el `<head>` (ninguno sin la variable); test que lo cubra; sin doble carga en páginas con bloques; `/ads.txt` sigue funcionando
- [x] 9.2 Rendimiento: Lighthouse móvil (portada y una herramienta) con la variable ≥ 90 y CLS 0 (mitigar sin sacar el loader del `<head>`); detector de clics, axe y tests de navegador en Chromium, Firefox y WebKit de las páginas afectadas
- [x] 9.3 `docs/launch-checklist.md` (sección AdSense): el código va en el `<head>` de todas las páginas, basta con `NEXT_PUBLIC_ADSENSE_CLIENT` (Railway recompila al cambiarla), cómo comprobarlo

## Fase 10

Pedida por el dueño el 2026-10-28: paquete Excel, utilidades de texto, editar y rellenar PDF, PDF a PowerPoint, transcribir audio y video, guías y verificación final. En este orden (10A → 10F). Reglas del catálogo vigentes: herramientas reales con tests y validadores independientes, 5 idiomas con slugs traducidos, FAQ, metadatos, sitemap, buscador, categorías y enlaces; en el navegador cuando se pueda; Lighthouse móvil ≥ 90 y CLS 0; detector de clics y axe; muestra en Firefox y WebKit; dependencias en `docs/dependencies.md`, créditos y `npm run licenses` (sin GPL/AGPL ni no comerciales).

### 10A Paquete Excel
- [x] 10A.1 Motor (`src/lib/sheet/`): listar hojas, elegir una hoja para CSV/JSON, Excel → JSON (filas como objetos con la primera fila de encabezado, fechas ISO, números como números), JSON → Excel (lista de objetos o de listas; varias hojas si es un objeto de listas); tests validados con LibreOffice/openpyxl y el XML del archivo
- [x] 10A.2 Siete herramientas con página propia (catálogo, slugs buscados en 5 idiomas, FAQ, metadatos, sitemap, buscador, categoría Documentos, enlaces): Excel a CSV, CSV a Excel, XLS a XLSX, Excel a ODS, ODS a Excel, Excel a JSON, JSON a Excel; selector de hoja, separador y BOM; tests de navegador
- [x] 10A.3 Motor de PDF a Excel: texto con posiciones (pdf.js) → filas y columnas por alineación, una hoja por página o por tabla, números con coma decimal; PDFs de ejemplo propios (tabla simple, varias páginas, celdas vacías, coma decimal); XLSX validado con un lector independiente
- [x] 10A.4 Herramienta PDF a Excel (XLSX y CSV) con vista previa de la tabla detectada, aviso y enlace al OCR para PDFs escaneados; página en 5 idiomas; tests de navegador
- [x] 10A.5 Unir Excel (varios archivos u hojas en un libro, o todas las hojas apiladas en una) y Separar hojas (cada hoja a un archivo, en ZIP); páginas en 5 idiomas; tests

### 10B Utilidades de texto
- [x] 10B.1 Convertir mayúsculas/minúsculas (MAYÚSCULAS, minúsculas, Tipo Título según el idioma, Tipo oración, alternar); tests
- [x] 10B.2 Comparar dos textos (diferencias por línea y por palabra, resaltadas; jsdiff BSD-3); tests
- [x] 10B.3 Quitar líneas duplicadas (ordenar, quitar vacías, recortar espacios) y generador de lorem ipsum; enlaces con el contador de palabras; tests

### 10C Editar y rellenar PDF
- [x] 10C.1 Editar PDF: visor con miniaturas y zoom, agregar texto (fuente, tamaño, color), resaltar, mano alzada, formas, tapar, imagen; deshacer/rehacer; táctil
- [x] 10C.2 Editar PDF: guardar con pdf-lib, "ocultar de verdad" rasterizando la página (con aviso); página en 5 idiomas; tests con lector independiente
- [x] 10C.3 Rellenar formularios PDF (AcroForm: texto, casillas, radios, listas; aplanar; XFA o sin campos → explicar y ofrecer Editar PDF); formulario de ejemplo propio; tests
- [x] 10C.4 PDF a PowerPoint (cada página como imagen en una diapositiva del tamaño de la página; aviso de texto no editable); test con lector independiente

### 10D Transcribir audio y video a texto
- [x] 10D.1 Licencias y pesos: Whisper ONNX (MIT) con versión y sha256 fijos; origen de los pesos y CSP; documentar (transformers.js descartado por sus dependencias: se usa el onnxruntime-web existente, ver `docs/transcripcion.md`)
- [x] 10D.2a Motor de Whisper sobre onnxruntime-web: log-mel, codificador, decodificador con caché, reglas de marcas de tiempo, tokenizador, ventanas de 30 s, detección de idioma, cortar bucles; tests con el modelo real
- [x] 10D.2b Worker: decodificar audio/video a 16 kHz mono (mediabunny), progreso, tiempo estimado, cancelar, descarga con Cache API, idioma automático o elegido
- [x] 10D.3 Herramienta: texto editable, copiar, TXT, SRT y VTT, enlaces a sincronizar subtítulos y lector en voz alta; página en 5 idiomas; límite de duración
- [x] 10D.4 Medir tamaño y velocidad (PC y celular simulado); test con un audio propio y el modelo real (palabras esperadas, SRT/VTT válidos)

### 10E Guías
- [x] 10E.1 Sección de guías: índice, plantilla (autor "Equipo de Fileflect", fechas, tabla de contenidos, schema Article/HowTo, breadcrumbs, enlaces), slugs traducidos, sitemap, footer, anuncios según las reglas; tests
- [x] 10E.2 Guías 1–3 en español con capturas reales (Playwright), verificadas contra las herramientas
- [x] 10E.3 Guías 4–7 en español
- [x] 10E.4 Guías 8–10 en español
- [x] 10E.5a Capturas por idioma (`scripts/guides/screenshots.mjs --locale=…`) y traducción natural de las 10 guías al inglés
- [x] 10E.5b Traducción de las guías al portugués (con capturas en portugués)
- [x] 10E.5c Traducción de las guías al francés (con capturas en francés)
- [x] 10E.5d Traducción de las guías al chino (con capturas en chino)

### 10F Verificación final
- [x] 10F.1 Lighthouse móvil ≥ 90 y CLS 0 en una página nueva de cada bloque (con AdSense de prueba), detector de clics, axe, Firefox y WebKit, suite de Chromium completa
- [x] 10F.2 Informe del catálogo, `docs/dependencies.md`, créditos, `docs/launch-checklist.md` (CSP, archivos públicos, variables) y política de privacidad (descarga de modelos)

## Fase 11

Pedida por el dueño el 2026-10-28: la voz IA lee mal números, fechas y símbolos; elegir la voz escuchando muestras sin descargar el modelo; modelo más liviano; servir los modelos desde Cloudflare R2; preparar el repo para hacerlo público bajo AGPL-3.0-or-later (sin hacerlo público); verificación final. En orden. Sin dependencias GPL/AGPL ni no comerciales en esta fase.

### 11.1 Voz IA: números, fechas y símbolos
- [x] 11.1a Normalización por idioma (es, en, pt, fr) antes de las etiquetas de idioma: enteros y decimales según el separador del idioma, años, fechas en el orden del idioma, horas, porcentajes, monedas ($, US$, €, R$), ordinales (1.º, 1er, 1st), romanos frecuentes (siglo XXI), rangos, teléfonos y números largos; tests unitarios exhaustivos por idioma
- [x] 11.1b Abreviaturas comunes (Sr., Dra., etc., pág.) y siglas en mayúsculas; revisar "fecha" → "feka" (NFKD frente al SDK de referencia, idioma que llega al modelo) y documentarlo en `docs/tts-voz-ia.md`

### 11.2 Elegir la voz IA escuchando muestras
- [x] 11.2a Script `scripts/tts/` que genera con el modelo real una muestra por voz × idioma (Opus/OGG o MP3, ≤ 40 KB, nombre y sha256 fijos) en `public/tts-samples/`, documentado
- [x] 11.2b Script de WER: ~10 frases por voz × idioma transcritas con Whisper `base`; tabla en `docs/` y voz recomendada por idioma
- [x] 11.2c Lector: selector de voces con ▶ "Escuchar muestra" (archivo estático, cargado solo al tocar), "Recomendada" por idioma, descarga del modelo recién al usar la voz IA o el MP3; aclarar en la herramienta y la FAQ (5 idiomas) que todas las voces usan el mismo modelo y se descarga una sola vez; tests

### 11.3 Modelo de voz IA más liviano
- [x] 11.3a Generar versiones fp16 e int8 dinámico de los ONNX de Supertonic (herramientas MIT) y compararlas con el original (WER con Whisper, duración, métricas de audio); documentar tamaños y resultados
- [x] 11.3b Adoptar la versión más liviana que cumpla (WER ≤ +10 % relativo, sin diferencia evidente) con versión y sha256 fijos; tests

### 11.4 Servir los modelos desde Cloudflare R2 (preparar)
- [x] 11.4a `NEXT_PUBLIC_MODELS_BASE_URL` opcional: voz IA y transcripción descargan desde ahí verificando el sha256 y vuelven a Hugging Face si falla; CSP y política de privacidad; tests con un servidor local que simula el bucket
- [x] 11.4b `scripts/models/sync-r2.mjs` (descarga, verifica y sube con la API S3, credenciales solo por variables de entorno, Cache-Control inmutable, Content-Type), `docs/modelos-r2.md` con los pasos del dueño y `docs/launch-checklist.md`

### 11.5 Preparar el repo para hacerlo público (sin hacerlo público)
- [x] 11.5a Escaneo de secretos de todo el historial (gitleaks o trufflehog, todas las ramas y tags) y búsqueda manual; archivos y datos personales que no deberían ser públicos
- [x] 11.5b Auditoría de licencias para AGPL-3.0-or-later (`docs/licencia-agpl.md`)
- [x] 11.5c `LICENSE` (AGPL-3.0), `license` en package.json, README.md público (es/en), `NEXT_PUBLIC_SOURCE_URL` opcional con "Código fuente" en el footer y créditos

### 11.6 Verificación final
- [x] 11.6 Lighthouse móvil ≥ 90 y CLS 0 en el lector y la transcripción, detector de clics, axe, Firefox y WebKit de las páginas tocadas, suite de Chromium, `docs/launch-checklist.md` con `NEXT_PUBLIC_MODELS_BASE_URL` y `NEXT_PUBLIC_SOURCE_URL`

## Fase 12

Pedida por el dueño el 2026-10-31. El proyecto se distribuye bajo AGPL-3.0-or-later con el código público, así que se aceptan componentes GPL-3.0 y AGPL-3.0 (y GPL-2.0-or-later, que puede usarse bajo la GPL-3.0). Siguen prohibidos GPL-2.0-only, licencias no comerciales y SSPL. Cada modelo o voz se revisa por separado (y su dataset). Los componentes (A)GPL enlazan su código fuente exacto en créditos. En orden.

### 12.1 Habilitar GPL/AGPL en las reglas del proyecto
- [x] 12.1 `chooseLicense`, `tests/licenses.test.ts` y `npm run licenses` aceptan GPL-3.0(-or-later), AGPL-3.0(-or-later) y GPL-2.0-or-later, y rechazan GPL-2.0-only, no comerciales y SSPL; los componentes (A)GPL deben tener enlace a su código fuente; política en `docs/dependencies.md` y README

### 12.2 Piper: voces IA con mejor español (incluida voz argentina)
- [x] 12.2a Inventario de voces Piper (es_AR, es_MX, es_ES, pt_BR, pt_PT, fr, en, zh) con licencia de cada MODEL_CARD y dataset; calidad medium/high; descartar no comerciales o sin licencia clara (`docs/tts-piper.md`)
- [x] 12.2b (resuelta: el dueño decidió el 2026-10-31 no integrar Piper ni espeak-ng; voz IA de calidad en la nube, fase 13) Motor Piper en el navegador: VITS ONNX con el onnxruntime-web existente + espeak-ng en WASM (GPL-3.0), versiones y sha256 fijos, carga diferida; tests unitarios
- [x] 12.2c (resuelta: no se integra Piper, decisión del dueño 2026-10-31) WER con Whisper `base` (~10 frases por idioma, normalización de 11.1) de cada voz Piper candidata contra la mejor de Supertonic; tabla en `docs/`; muestras estáticas por voz
- [x] 12.2d (resuelta: no se integra Piper, decisión del dueño 2026-10-31) Lector: "Voz IA" con voces de ambos motores agrupadas por idioma, ▶ muestra, tamaño de descarga propio, "Recomendada" por menor WER (es_AR si empata o está a ≤ 1 punto); voz zh si hay una compatible y buena
- [x] 12.2e (resuelta: no se integra Piper, decisión del dueño 2026-10-31) Descarga R2/Hugging Face con sha256 y Cache API; voces en `scripts/models/sync-r2.mjs`; MP3 y lectura progresiva con ambos motores; tests (MP3 validado de forma independiente por idioma)

### 12.3 Quitar fondo mejorado
- [x] 12.3a (resuelta: el dueño descartó @imgly/DIS5K el 2026-10-31; se revisó el u2netp actual: DUTS-TR/ImageNet no cumple la regla estricta → decisión del dueño, ver `docs/quitar-fondo-eval.md`) Set propio de fotos de prueba con máscaras de referencia; comparar @imgly/background-removal (y licencia de sus modelos) u otra opción compatible contra u2netp (IoU y tiempo en PC y celular simulado); documentar
- [x] 12.3b (resuelta: no se integra @imgly; alternativas A–D para u2netp en `docs/quitar-fondo-eval.md`, esperan al dueño) Si gana: integrarlo con carga diferida, aviso de tamaño, R2/Hugging Face, u2netp como opción "rápida"; tests

### 12.4 Formatos de video y audio viejos
- [x] 12.4a ffmpeg.wasm de un solo hilo (sin SharedArrayBuffer) como respaldo de mediabunny/WebCodecs: AVI, WMV, FLV, MPG, 3GP, VOB, RM si es viable, WMA, AMR, AC3, APE → MP4/WebM/MP3; límites de tamaño y duración; licencia y código fuente del build; tests con archivos generados
- [x] 12.4b Herramientas de video/audio existentes y sus páginas (formatos nuevos en FAQ y conversión) en 5 idiomas
- [x] 12.4c Páginas de conversión nuevas (avi-a-mp4, wmv-a-mp4, flv-a-mp4, mpg-a-mp4, wma-a-mp3, amr-a-mp3…) en 5 idiomas; tests

### 12.5 Comprimir PDF más fuerte (opcional según resultados)
- [x] 12.5 (evaluado: no se integra, no llega al 20 % adicional a calidad comparable; ver `docs/pdf-ghostscript-eval.md`) Evaluar Ghostscript WASM (AGPL-3.0) contra el método actual en PDFs escaneados, con fotos y con texto; integrar como "compresión fuerte" solo si reduce ≥ 20 % adicional en PDFs con imágenes sin romper el texto seleccionable; si no, documentar

### 12.6 Verificación final
- [x] 12.6 (hecha 2026-11-01: `docs/perf/2026-11-01-phase12.md`; sin regresión contra `main` en la misma máquina) Lighthouse, detector de clics, axe, Firefox y WebKit de las páginas tocadas, suite de Chromium; créditos con enlaces al código fuente; política de privacidad; `docs/launch-checklist.md`; `docs/modelos-r2.md`

## Fase 13

Lector sin descargas (decisión del dueño 2026-10-31). Nadie va a descargar ~200 MB de una página que no conoce, y entre oración y oración había una pausa mientras se generaba la siguiente. Se combinan: voces del dispositivo por defecto («Escuchar»), voz IA en la nube (Google Cloud Text-to-Speech) y la voz IA del navegador (Supertonic) como «Modo privado» opcional. En orden.

### 13.1 Sin pausas entre oraciones
- [x] 13.1 Generar por adelantado las 2–3 oraciones siguientes (worker para Supertonic, en paralelo con límite para la nube), con cola, cancelación al pausar/saltar/cambiar velocidad o voz y sin duplicar trabajo; medir el silencio entre oraciones antes y después (objetivo < 150 ms en PC con Supertonic y con la nube simulada); `docs/tts-pausas.md`; tests

### 13.2 «Escuchar» con la mejor voz del dispositivo
- [x] 13.2 (heurística en `docs/tts-voces-dispositivo.md`; el rótulo «Escuchar» llega con el reordenamiento de la 13.4) Modo por defecto «Escuchar» con la mejor voz del idioma (heurística documentada: «Natural», «Online», «Neural», «Google», «Premium», «Enhanced»; para es: es-AR, luego es-419/es-US/es-MX, luego es-ES; Natural de es-AR de Edge primero), voces «en línea» marcadas, se puede cambiar; tests con `speechSynthesis` simulado

### 13.3 Voz IA en la nube (Google Cloud Text-to-Speech)
- [x] 13.3a Backend `POST /api/tts` (Node) detrás de una interfaz de proveedor, clave `GOOGLE_TTS_API_KEY` solo del servidor; sin la variable la opción no aparece; voces WaveNet por idioma (es, pt-BR, fr-FR, en-US, cmn-CN), pedidos ≤ 5000 bytes, solo `text` (sin SSML del usuario), MP3 sin guardarse
- [x] 13.3b Protección de costos: límites por IP/usuario/día, por minuto y por pedido, tope mensual global `TTS_MONTHLY_CHAR_LIMIT` (3.500.000) contado en MongoDB (solo números); al llegar al tope se desactiva hasta el mes siguiente; uso del mes y del día en el panel de admin; comprobación de Origin/Referer y token firmado de corta duración
- [x] 13.3c Lector: «Voz IA (nube)» con lectura progresiva y MP3 armado en el navegador (validado de forma independiente); aviso «Tu texto se envía a Google…»; política de privacidad y FAQ en 5 idiomas; términos de Google Cloud TTS sobre uso comercial del audio documentados
- [x] 13.3d `docs/tts-nube.md` (pasos del dueño: proyecto, facturación, API, clave restringida, presupuesto con alertas, variables en Railway), `scripts/tts/cloud-samples.mjs` (muestras y WER con Whisper `base` cuando haya clave), `.env.example`, `docs/launch-checklist.md`; tests con la API simulada (límites, tope, sin clave, la clave nunca llega al navegador ni el texto a los logs)

### 13.4 Reordenar el lector
- [x] 13.4 Orden: 1) «Escuchar» (dispositivo, por defecto); 2) «Voz IA» (nube) para escuchar y «Descargar MP3»; 3) «Modo privado» (Supertonic, aviso de ~200 MB, el texto no sale del dispositivo). MP3 por la nube si está; si no, modo privado. Sin nube o con el tope alcanzado, el lector funciona como hoy. Textos y FAQ en 5 idiomas; Lighthouse ≥ 90, CLS 0, axe, Firefox y WebKit

### 13.5 Verificación final
- [x] 13.5 Lo mismo que 12.6 para el lector, más revisión de seguridad de `/api/tts` (abuso, tamaños, inyección en SSML)

## Fase 14

«Quitar fondo» con alternativas limpias (decisión del dueño 2026-11-02). El u2netp actual se entrenó con DUTS-TR (sin licencia de uso; imágenes de ImageNet, solo investigación) y no cumple la regla estricta de licencias, que también alcanza a los datos de entrenamiento: se reemplaza. Contexto en `docs/quitar-fondo-eval.md`. En orden.

### 14.1 Verificación de candidatos
- [x] 14.1 (hecha 2026-11-02: ningún modelo cumple; MediaPipe no verificable → solo recorte asistido GrabCut propio) MediaPipe Selfie Segmenter / Multiclass (licencia del modelo y de los datos según su model card: quién recolectó las imágenes, consentimiento, uso comercial), otros modelos con datos verificablemente comerciales (Open Images V7, COCO con cuidado, sintéticos), descartando SAM/SA-1B, DIS5K, DUTS, ImageNet, P3M, AIM-500 y datasets «solo investigación»; recorte asistido sin modelo (GrabCut). Tabla, enlaces y decisión en `docs/quitar-fondo-eval.md`

### 14.2 Nueva herramienta «Quitar fondo»
- [x] 14.2a Motor de recorte asistido (GrabCut propio o build mínimo de OpenCV.js) en un worker: rectángulo + trazos «mantener»/«quitar», refinado y suavizado del borde; tests con fotos generadas (fondo liso y con textura, máscara conocida): IoU ≥ 0,9 en los casos simples
- [x] 14.2b Interfaz: rectángulo, resultado al instante, pinceles «mantener»/«quitar», deshacer/rehacer, táctil, teclado e instrucciones claras; vista previa sobre cuadros, blanco o color; salida PNG transparente y JPG/WEBP con fondo al tamaño original (PNG validado de forma independiente); e2e (rectángulo → corrección → descarga) en Chromium, Firefox y WebKit
- [x] 14.2c Quitar u2netp del sitio (deja de descargarse, se borra `public/bg/u2netp.onnx`, créditos, `docs/dependencies.md`, `docs/licencia-agpl.md`, avisos), misma URL y slugs; textos, FAQ y metadatos en 5 idiomas con lo que hace ahora (sin prometer «automático» si no hay modelo de personas); guías y otras páginas que mencionen el quitado automático
- [x] 14.2d (resuelta sin modelo: 14.1 no encontró un modelo de personas verificable; la página dice que el recorte es asistido) Modo «Personas» automático solo si 14.1 encuentra un modelo limpio (carga diferida, aviso de tamaño, R2/Hugging Face, sha256, Cache API, test con imagen sintética o de licencia verificada); si no, se marca como resuelta sin modelo

### 14.3 Verificación final
- [x] 14.3 (hecha 2026-11-02: sin regresión, 87 en esta máquina igual que antes de la fase 14, CLS 0; `docs/perf/2026-11-02-phase14.md`) Lighthouse móvil ≥ 90 y CLS 0 en la herramienta, detector de clics, axe, Firefox y WebKit, suite de Chromium de las páginas tocadas; créditos, `docs/licencia-agpl.md`, `docs/modelos-r2.md` (si hay modelo nuevo) y `docs/launch-checklist.md`

## Fase 15

Modo «Personas» automático con MediaPipe Selfie Segmenter (pedido del dueño 2026-11-02). **Excepción de licencias aceptada por escrito por el dueño el 2026-11-02** solo para MediaPipe Selfie Segmenter (modelo Apache-2.0; datos de entrenamiento descritos como imágenes con consentimiento de Google, no verificables); no alcanza a Selfie Multiclass ni a otros modelos. En orden.

### 15.1 Modelo y licencia
- [x] 15.1 (hecha 2026-11-02: «square» float16 v1, IoU media 0,986 contra 0,983 de «landscape»; excepción registrada) Elegir el modelo «square» o «landscape» (medir calidad en fotos), versión exacta del `.tflite` oficial con sha256; registrar la excepción (dueño, fecha, motivo, riesgo) en `docs/quitar-fondo-eval.md` y `docs/licencia-agpl.md`

### 15.2 Integración
- [x] 15.2a (hecha 2026-11-02: `@mediapipe/tasks-vision` 1.1.1, WASM ES-module SIMD en `/mediapipe/`, modelo en `/models/`, worker `people`) Motor: `@mediapipe/tasks-vision` (Apache-2.0, versión exacta); WASM y modelo servidos desde nuestro dominio (copiados en el build y verificados con sha256), nada de CDNs de terceros; carga diferida solo al elegir «Personas»; CSP (WASM) y sin SharedArrayBuffer; `docs/dependencies.md`, `docs/licencia-agpl.md`, créditos y `npm run licenses`
- [x] 15.2b (hecha 2026-11-02: `src/lib/bg-remove/people.ts`, franja dudosa ±4 % del lado mayor, 10 tests) Trimapa desde la máscara (zona segura de persona, zona segura de fondo, franja dudosa en el borde) + trazos «mantener»/«quitar», refinado con GrabCut; tests unitarios
- [x] 15.2c (hecha 2026-11-02: selector antes de la foto, «Personas» por defecto; IoU 0,992 en Chromium) Interfaz: selector «Personas (automático)» / «Objetos y productos (rectángulo)»; máscara automática al subir la foto; pinceles, deshacer/rehacer, fondos, formatos y descarga como hoy; aviso si no hay una persona clara (sugiere el rectángulo)
- [x] 15.2d (hecha 2026-11-02) Textos en 5 idiomas (descripción, «about», FAQ: automático para personas, rectángulo para objetos, la foto no sale del dispositivo, tamaño de la descarga), misma URL y slugs; créditos con MediaPipe (Apache-2.0) y su model card

### 15.3 Tests y verificación
- [x] 15.3a (hecha 2026-11-02: IoU 0,992 en Chromium, Firefox, WebKit, iPhone y Android; respaldo en el hilo principal y aviso sin WebGL) e2e con una foto de una persona de licencia verificable (o figura sintética que el modelo detecte): PNG con transparencia, IoU ≥ 0,85 contra una máscara de referencia, sin pedidos a otros orígenes; Firefox y WebKit (`@xb`)
- [x] 15.3b (hecha 2026-11-02: Lighthouse móvil 90 y CLS 0 en `/es/quitar-fondo`, main 92 en la misma sesión; 190 tests de Chromium) Lighthouse móvil ≥ 90 y CLS 0 (comparado con main en la misma sesión si la máquina está lenta), detector de clics, axe, suite de Chromium de las páginas tocadas; docs finales

## Fase 16

CI del PR de `dev` a `main` en verde (pedido del dueño 2026-11-02). El job `e2e-browsers` (run 41540432874, commit e6e377c) falló: 20 fallos, 1 flaky, 131 pasan. En orden.

### 16.1 Herramientas del sistema en `e2e-browsers`
- [x] 16.1 (hecha 2026-11-02: el job corre en `ubuntu-latest` con `playwright install --with-deps` y apt; `tts-cloud` fallaba por ffmpeg en su `beforeAll`) poppler-utils, patch y ffmpeg disponibles en el job (sin la imagen de Playwright con `--user 1001`, o equivalente); causa de los fallos en 0 ms de `tts-cloud` (ffmpeg u otra cosa del entorno de CI) y arreglo; verificado con `act` o `gh workflow run` sobre `dev`

### 16.2 Fallos que no son de entorno
- [x] 16.2a (hecha 2026-11-02: era del test, no del sitio; test táctil real nuevo) `[iphone] edit-pdf.spec.ts:61`: esperaba «4 elementos agregados» y quedaron 2 tras mano alzada y flecha; averiguar si es un bug real del sitio con gestos táctiles en iPhone (WebKit con touch) o del test; arreglar la causa y cubrirla con un test, sin debilitar lo que verifica
- [x] 16.2b (hecha 2026-11-02: el enlace quedaba bajo la cabecera fija; `scroll-padding-top`, 90/90 bajo carga) `[iphone] sheet-tools.spec.ts:227` (descarga de split-excel) flaky: buscar la causa y estabilizarlo sin agrandar timeouts a ciegas

### 16.3 Verificación
- [x] 16.3 (hecha 2026-11-02: run 41546952860 sobre 9fef622 en verde) Workflow completo (check, e2e-ai-voice, e2e-browsers) en verde sobre el último commit de `dev`; causa y arreglo de cada fallo en PROGRESS.md

## Fase 17

Herramienta nueva «Mejorar foto» en la categoría Imágenes (pedido del dueño 2026-11-03), con dos modos: Automático (filtros clásicos, sin IA) y Ampliar con IA (x2 y x4, Real-ESRGAN compacto en ONNX con ONNX Runtime Web). **Excepción de licencias aprobada por el dueño el 2026-11-03** para Real-ESRGAN (datos de entrenamiento DIV2K/Flickr2K), solo para «Mejorar foto». Sin COOP/COEP (WASM en un hilo). En orden.

- [x] 17.1 (hecha 2026-11-03: `src/lib/enhance/auto.ts`, color por canal + niveles + medios tonos + bilateral según ruido medido + máscara de enfoque) Modo Automático (sin IA): nitidez, niveles y contraste automáticos, reducción de ruido suave y corrección de color. Todo en el navegador, con filtros clásicos y sin modelos entrenados.
- [x] 17.2 (hecha 2026-11-03: ONNX convertido del `.pth` oficial v0.2.5.0, `docs/mejorar-foto-modelo.md`; tiles de 128/256 px con 24 px de contexto, 73,8 dB contra la imagen entera; límite 1 MP en `enhanceLimits`) Modo Ampliar con IA (x2 y x4): modelo compacto de Real-ESRGAN (`realesr-general-x4v3` o equivalente compacto del proyecto oficial xinntao/Real-ESRGAN) en ONNX con ONNX Runtime Web; WebGPU si está disponible y WASM si no; tiles con solapamiento, progreso y cancelar; límite de megapíxeles en la config (uno para todos, preparado para diferenciar); modelo servido desde el sitio, carga diferida y en caché; `docs/` con origen, conversión y hash del ONNX.
- [x] 17.3 (hecha 2026-11-03: `BeforeAfter` en el shell, deslizador nativo de 44 px + arrastre sobre la foto; axe, clics y CLS sin problemas) Interfaz: comparador antes/después con deslizador; aviso de que el modo IA puede tardar en equipos lentos; textos en los 5 idiomas; accesibilidad (axe) y todo tocable en el celular.
- [x] 17.4 (hecha 2026-11-03: `embedded.mjs` → créditos y `third-party-notices.txt`; `docs/dependencies.md`, `docs/licencia-agpl.md`) Licencias: Real-ESRGAN y ONNX Runtime Web en créditos, `docs/dependencies.md` y `npm run licenses`; excepción anotada en PROGRESS.md.
- [x] 17.5 (hecha 2026-11-03: `auto.test.ts`, `upscale.test.ts` con el modelo real, `enhance-tools.spec.ts` con 3 tests `@xb`) Tests: salida x2/x4; nitidez (varianza del laplaciano) mayor que bicúbico; camino WASM en CI con imagen chica; cancelación; límite de tamaño; modo Automático produce un archivo válido y distinto del original; validadores independientes.
- [x] 17.6 (hecha 2026-11-03: run 41729789666 sobre 3ae097b en verde; Lighthouse móvil 93, CLS 0) Verificación: CI completo en verde sobre el último commit de dev, Lighthouse móvil de la página nueva sin bajar del rango del sitio, resumen en PROGRESS.md y «FASE 17 TERMINADA».

## Fase 18

Fondo transparente falso, zoom y precisión en Quitar fondo, y herramienta nueva «Redondear imagen» (pedido del dueño 2026-11-03). Todo en el navegador, sin modelos de IA nuevos. En orden.

- [x] 18.1 (hecha 2026-11-03: `src/lib/image/fake-transparency.ts` en `fake-bg.worker.ts`; aviso en el conversor y en Quitar fondo; 21 unitarios y `fake-bg.spec.ts`) Detectar y quitar el fondo transparente falso: función pura en un Worker que encuentra un damero de dos colores claros (casillas de ~6 a 40 px, tolerante a JPG) conectado a los bordes y lo vuelve transparencia real (relleno desde los bordes según el color esperado en la grilla, limpieza suave del borde sin halo; un damero dentro del objeto que no toca el fondo no se toca). Aviso «Esta imagen tiene un fondo transparente falso (está dibujado)» con botón «Quitar fondo falso» en el conversor de imágenes y en Quitar fondo (PNG, o WebP/AVIF si eligió un formato con alfa; con JPG, explicar que no admite transparencia). 5 idiomas. Tests con fixtures generadas (logo sobre damero en JPG de calidad media, casillas de distintos tamaños, damero dentro del objeto, fotos y fondos lisos sin falsos positivos).
- [x] 18.2 (hecha 2026-11-03: `BgEditor.tsx` con copia de vista de hasta 3 MP repintada por regiones; `src/lib/bg-remove/paint.ts`; 2 tests nuevos `@xb` en `bg-tools.spec.ts`) Zoom y precisión en el editor de Quitar fondo: zoom (rueda, pellizco, +/−, ajustar, 100 %) hasta 800 % con desplazamiento (barra espaciadora o mano; dos dedos en celular), pincel en coordenadas de la imagen con vista previa circular, tamaño con control y atajos [ ], modos borrar y restaurar, borde suave o duro, deshacer/rehacer, vista con damero o color de contraste, repintado parcial. Tests de navegador en escritorio y celular (zoom, pintar una esquina y verificar en el archivo que solo esos píxeles cambiaron de alfa, dos dedos no pintan, deshacer).
- [x] 18.3 (hecha 2026-11-04: `src/lib/image/round.ts` en el worker de herramientas de imagen, `RoundImageTool.tsx`, `/es/redondear-imagen`; `round.test.ts` y `round-tools.spec.ts`) Herramienta nueva «Redondear imagen» (Imágenes): esquinas redondeadas (radio en px o % del lado menor, solo algunas esquinas) y círculo (recorte cuadrado centrado con encuadre movible; elipse si se mantiene la proporción); afuera transparente (PNG/WebP/AVIF) o un color (cualquier formato; transparente + JPG → PNG con aviso); antialiasing, vista previa en vivo y lotes. 5 idiomas, SEO y buscador. Tests (esquina alfa 0 o el color exacto, centro idéntico, dimensiones, alfa intermedio en el borde, JPG + color).
- [x] 18.4 (hecha 2026-11-04: workflow completo en verde sobre el último commit de dev, ver PROGRESS.md; Lighthouse móvil 96, CLS 0; `docs/perf/2026-11-04-phase18.md`) Verificación: CI completo en verde sobre el último commit de dev, auditoría de accesibilidad y de «todo lo visible se puede tocar» en las pantallas nuevas o cambiadas, Lighthouse móvil de la página nueva sin bajar del rango del sitio, resumen en PROGRESS.md y «FASE 18 TERMINADA».

## Fase 19

Calidad para Google y AdSense (pedido del dueño el 2026-11-07; en la tarea programada figura como «FASE 17», pero ese número ya estaba usado por «Mejorar foto», así que aquí es la **Fase 19**). AdSense rechazó el sitio el 2026-11-07 por «Contenido de poco valor». Datos de Search Console en `docs/seo/gsc-2026-11-07/` (ver su README). En orden.

### 19.1 (pedida como 17.1) Arreglar los 404
- [x] 19.1a (hecha 2026-11-07: la cabecera `Link` de next-intl, ya apagada el 31/10, más «/mes», «/mo»… en el JSON de cada página; el selector de idioma no llevaba a 404) Encontrar la causa de los 404 (selector de idioma, `hreflang`/`alternates`, enlaces internos, sitemap, canonical, middleware, páginas viejas) y arreglarla: que ningún enlace, `hreflang` ni sitemap genere un slug de otro idioma bajo un prefijo. Si el selector de idioma lleva a 404, arreglarlo con prioridad.
- [x] 19.1b (hecha 2026-11-07: `src/config/known-pages.ts` + `src/middleware.ts`) Middleware: cualquier slug conocido de cualquier idioma bajo cualquier prefijo (o sin prefijo, detectando el idioma del slug) redirige con 301 a la página equivalente con el slug correcto del idioma pedido; lo desconocido sigue dando 404 real.
- [x] 19.1c (hecha 2026-11-07: `tests/e2e/seo-urls.spec.ts` y `known-pages.test.ts`) Tests: todas las URLs de `404.csv` y `redireccion.csv` contra `next start` responden 301/308 a una URL que da 200, en una sola redirección; todos los `hreflang`, enlaces del selector de idioma y URLs del sitemap dan 200 sin redirigir.

### 19.2 (pedida como 17.2) Menos páginas de plantilla en el índice
- [x] 19.2a (hecha 2026-11-07: `src/config/indexing.ts`, `docs/seo/indexacion.md`; 38 conversiones indexadas por idioma, 59 + 4 herramientas + 6 categorías en noindex) Criterio documentado y lista de conversiones indexadas (30–60 por idioma) en `docs/seo/indexacion.md`; el resto con `noindex, follow`, fuera del sitemap y canonical a sí mismas. Revisar también herramientas y categorías casi iguales.
- [x] 19.2b1 (hecha 2026-11-08: `src/content/conversions/` en 5 idiomas, `conversions.test.ts`, `conversion-content.spec.ts`) Contenido propio (cuándo conviene, diferencias entre formatos, qué se pierde y qué no, límites de la herramienta, pasos y FAQ específicos; 5 idiomas, sin relleno) para las 10 conversiones de documentos de oficina indexadas (PDF → Word, Word/DOC/Excel/XLS/PowerPoint/PPT/ODT/RTF/TXT → PDF), con un test que exija ese contenido en cada conversión indexada del grupo.
- [x] 19.2b2 (hecha 2026-11-08: 11 entradas más en `src/content/conversions/`) Ídem para las 11 de fotos e imágenes ↔ PDF (HEIC → JPG/PNG/PDF, WEBP → JPG/PNG, AVIF → JPG/PNG, JPG/PNG → PDF, PDF → JPG/PNG).
- [x] 19.2b3 (hecha 2026-11-08: las 38 tienen texto propio; `conversions.test.ts` las exige todas) Ídem para las 17 restantes (formatos de imagen comunes, íconos y SVG); el test pasa a exigirlo en las 38.
- [x] 19.2c (hecha 2026-11-08: 14 páginas por idioma revisadas; ver PROGRESS.md) Revisión de traducciones de páginas indexadas en pt, fr, en y zh (≥ 10 por idioma).
- [x] 19.2d (hecha 2026-11-08: prueba exhaustiva en `seo-urls.spec.ts`) Tests: el sitemap solo lista indexables; las noindex tienen la meta correcta; ninguna indexable es noindex por error.

### 19.3 (pedida como 17.3) Confianza: «Quiénes somos»
- [x] 19.3 (hecha 2026-11-08: `/about` en 5 idiomas, `src/lib/about.ts`) Página «Quiénes somos»/«About» en 5 idiomas, enlazada desde el footer, con schema Organization/AboutPage (quién está detrás, por qué existe, privacidad, código abierto si `NEXT_PUBLIC_SOURCE_URL`, financiación con anuncios, contacto contact@fileflect.com).

### 19.4 (pedida como 17.4) Guías
- [x] 19.4a (hecha 2026-11-08: editar un PDF, rellenar un formulario PDF, quitar el fondo de una foto) 3 guías nuevas (reglas de la fase 10E: pasos verificados, capturas reales con Playwright, 800–1500 palabras, es + 4 idiomas).
- [x] 19.4b (hecha 2026-11-08: videos viejos a MP4, comparar dos textos, foto carnet) 3 guías nuevas más.
- [x] 19.4c (hecha 2026-11-08: `docs/seo/plan-editorial.md`, `mainFor` + «Guías paso a paso» en herramientas y conversiones, `lastmod` del índice) `docs/seo/plan-editorial.md` con 12 guías más; `lastmod` correcto de las guías en el sitemap; cada herramienta enlaza a su guía.

### 19.5 (pedida como 17.5) Verificación final
- [x] 19.5 (hecha 2026-11-08: `docs/perf/2026-11-08-phase19.md`, `docs/launch-checklist.md` §9a) Lighthouse, detector de clics, axe, Firefox y WebKit de las páginas tocadas, suite de Chromium, test de URLs de Search Console, y `docs/launch-checklist.md` con los pasos del dueño en Search Console después del merge. «FASE 19 TERMINADA».

## Fase 20

Ordenar las herramientas (pedido del dueño el 2026-11-27): eran ~110 páginas de herramienta sueltas, muchas sin vista previa. Las impresiones cayeron de ~300 por día a 0–3 desde el 12–13/11 (core update de noviembre y, quizá, el `noindex` de la fase 19.2; ver `docs/seo/gsc-2026-11-27/README.md`). Criterio aprobado por el dueño: **unificar la herramienta (interfaz y motor) sin borrar URLs que se buscan**. Cada URL actual sigue respondiendo 200 con su título, textos, FAQ y canonical propios, y abre la herramienta unificada en el modo que le corresponde. Sin cambiar slugs, sin 301 nuevos y sin tocar la indexación (`docs/seo/indexacion.md`), salvo lo que diga una tarea. En orden; cada tarea entra en una ejecución de la tarea programada (si no entra, partirla en a/b y anotarlo).

Reglas para todas las tareas de la fase:
- Una herramienta unificada es **un componente con modos**; la página de cada URL le pasa el modo inicial (prop o `ToolBlock` con modo) y el usuario puede cambiar de modo sin perder el archivo cargado. Los modos son los de la familia (`src/config/families.ts`) cuando tiene sentido.
- No se pierde ninguna función ni opción que hoy tenga una herramienta. Antes de unificar, listar en PROGRESS.md las opciones de cada herramienta que se junta y comprobar al final que están todas.
- Los tests e2e existentes de cada herramienta siguen pasando sin cambiar lo que comprueban (se pueden ajustar selectores si cambió la interfaz, nunca el archivo de salida que se espera). Cada modo nuevo lleva su test con el archivo de salida.
- «Vista previa» = lo que el usuario ve del archivo **antes de descargar**: miniaturas de páginas (PDF), la imagen (antes/después si cambia), un reproductor (audio y video) o el texto/tabla del resultado (datos y texto). Sin cargar librerías pesadas antes de que el usuario elija un archivo; Lighthouse móvil sin bajar del rango del sitio.
- 5 idiomas para todo texto nuevo; axe, detector de clics y CLS en cada pantalla tocada; Firefox y WebKit (`@xb`) en al menos un test por herramienta tocada.
- **Uso de modelos (pedido del dueño el 2026-12-09, para ahorrar tokens):** cada tarea lleva `[opus]` o `[sonnet]`. `[opus]` = diseño nuevo o integración delicada (un patrón que después repiten otras tareas, cambios de arquitectura, juicio de producto); `[sonnet]` = repetir un patrón que ya existe, configuración, contenido y tests. Si una tarea `[opus]` deja un patrón claro, las siguientes que solo lo repiten se reetiquetan `[sonnet]`. Las tareas nuevas que se agreguen llevan su etiqueta con el mismo criterio.

- [x] 20.1 (hecha 2026-11-27: `src/config/families.ts` con 27 familias, `FamilyNav` arriba de cada herramienta, catálogo agrupado por familia; `families.test.ts` y `tests/e2e/families.spec.ts`; CI completo en verde sobre ae2691a) Familias de herramientas: pestañas con las herramientas hermanas en cada página de herramienta y catálogo agrupado.
- [x] 20.5a (hecha 2026-11-27, decisión del dueño: `indexedLocales` = es, en, pt en `src/config/indexing.ts`; fr y zh con `noindex, follow`, fuera del sitemap y de los `hreflang`; `docs/seo/indexacion.md`) Francés y chino fuera del índice.

### 20.0 Calidad para Google (pedido del dueño el 2026-12-09, va antes que el resto)
Diagnóstico del 2026-12-09 (gráfico de Search Console en `docs/seo/gsc-2026-12-03/grafico.csv`): sin acciones manuales, `/es` indexada y la marca aparece en Google, pero las impresiones cayeron de ~300 por día a 0–3 desde el 12/11, junto con el core update de noviembre (10–24/11). Es una baja de calidad de todo el sitio, no un problema técnico. Con la exportación del 27/11, solo ~75 URLs en es/en/pt tuvieron al menos 1 clic o 20 impresiones, de ~820 indexadas. Objetivo: que Google vea pocas páginas y buenas. Estas tareas **sí tocan la indexación** (autorizado por el dueño), pero ninguna URL deja de responder 200: lo que sale del índice queda con `noindex, follow`, canonical a sí misma y fuera del sitemap, igual que en la fase 19.2. La guía semanal automática quedó pausada por el dueño.

- [x] 20.0a [sonnet] (hecha 2026-12-09: `scripts/seo/inventory.ts` y `docs/seo/inventario-2026-12.md`; 544 URLs indexables hoy → 458 después, 86 salen; el script falla si su recuento no coincide con el sitemap real. Ojo para 20.0b/20.5b: con el criterio (1) también tienen demanda `ods-a-excel`, `archivos-comprimidos` y 7 conversiones más que las 3 de 20.5b, ver el final del inventario) Inventario, sin cambiar código del sitio: listar todas las URLs indexables por idioma (es, en, pt) y por tipo (portada, herramienta, conversión, long tail, categoría, guía, legales/otras) a partir de `src/lib/seo.ts`, cruzarlas con `docs/seo/gsc-2026-11-27/rendimiento-paginas.csv` (clics, impresiones, posición) y aplicar el criterio de abajo. Resultado en `docs/seo/inventario-2026-12.md`: totales por tipo antes y después, y la tabla de URLs que salen del índice y las que quedan, con el motivo. Si sirve, un script en `scripts/` que lo genere.
  Criterio aprobado: **queda indexada** una URL si (1) tuvo al menos 1 clic o 20 impresiones en es/en/pt en esa exportación; o (2) es la portada, «Todas las herramientas», el índice de guías, una guía, «Quiénes somos», contacto o legales; o (3) es la URL principal de una herramienta (en las herramientas unificadas de la fase 20, la de la familia con más demanda, p. ej. Ordenar PDF para Ordenar/Rotar/Eliminar/Extraer) o una herramienta que no tiene otra parecida indexada. **Sale del índice**: las URLs de una herramienta unificada que no son la principal y no tienen demanda, las conversiones y páginas long tail sin demanda, y las categorías con menos de 5 entradas. En la duda entre dos páginas casi iguales, queda la que tiene más impresiones.
- [x] 20.0b [sonnet] (hecha 2026-12-09: `src/config/indexing.ts` (19 conversiones y 7 herramientas salen, vuelven `ods-to-excel` y la categoría de archivos comprimidos, categorías desde 5 entradas, `noindexLongtailIds`), `seo.ts`, `[slug]/page.tsx`, `docs/seo/indexacion.md`; sitemap 544 → 464 URLs; tests `indexing.test.ts`, `seo.test.ts`, `seo-urls.spec.ts`, `conversion-content.spec.ts`; CI verde sobre 49ae355) Aplicar el inventario: `src/config/indexing.ts` (ampliar `noindexTools`, `indexedConversionPairs`, criterio de categorías y un conjunto para long tail si hace falta), sitemap y `hreflang` en consecuencia, `docs/seo/indexacion.md` con una sección «Fase 20.0 (2026-12)» y los totales nuevos. Tests: `indexing.test.ts`, `seo.test.ts` y `seo-urls.spec.ts` comprueban que cada URL que sale tiene `noindex, follow` y no está en el sitemap, y que cada una que queda sí está. Nada de 301 ni cambios de slug.
- [x] 20.0c [sonnet] (hecha 2026-12-09: sección «Quién está detrás» y «Cómo se financia» con el texto del dueño en `messages/*.json`, nota «cómo se hizo esta guía» en `GuideViews.tsx`, `lastmod` real en `seo.ts` con `src/config/lastmod.json` y `scripts/seo/lastmod.mjs`; tests `seo.test.ts`, `about.test.ts`, `guides.spec.ts`; CI verde sobre 4e171ee) Quién está detrás y cómo se hacen las guías: en «Quiénes somos», una sección sobre quién hace Fileflect con el texto que deje el dueño en `docs/seo/quien-hace-fileflect.md` (si ese archivo no existe o está vacío, hacer solo el resto y dejarlo en «Pendiente del dueño»; no inventar nombres ni datos). En cada guía, una nota corta y verdadera de cómo se hizo: redactada con ayuda de IA y con los pasos comprobados contra la herramienta, con enlace a «Quiénes somos». Agregar `lastmod` real a las URLs del sitemap que no lo tengan, solo con fechas que salgan del contenido o de git (no poner la fecha del día para parecer actualizadas). 5 idiomas.
- [x] 20.0d [sonnet] (hecha 2026-12-09: `Guides.author` en `messages/*.json`, `src/lib/guides/schema.ts` (author Person con url a «Quiénes somos»), `src/lib/about.ts` (founder con url); tests `guides.test.ts`, `about.test.ts`, `guides.spec.ts`; CI verde sobre 20a7e7e) (decisión del dueño el 2026-12-09) Firma de las guías con persona: el byline visible pasa de «Equipo de Fileflect» a «Juan Pablo Aste» en los 5 idiomas (`messages/*.json`, clave `author`), y en los datos estructurados de cada guía `author` pasa a `{"@type": "Person", "name": "Juan Pablo Aste", "url": <URL de «Quiénes somos» en ese idioma>}`; `publisher` sigue siendo la organización Fileflect. Lo mismo en el `Person` de «Quiénes somos» si no está. La nota «cómo se hizo esta guía» (redactada con ayuda de IA, pasos comprobados) se queda igual, junto a la firma. No agregar foto, cargo, redes ni otros datos (ver `docs/seo/quien-hace-fileflect.md`). Tests: actualizar los que esperan «Equipo de Fileflect» y verificar en `guides.spec.ts` (o un unitario) que el JSON-LD de una guía tiene el `author` Person con su `url`.

### 20.2 PDF: una sola pantalla de páginas
- [x] 20.2a (hecha 2026-11-27: `src/components/tools/PdfPagesTool.tsx`, `src/config/tool-modes.ts`, `toolMessages` con los botones de los otros modos; borrados `OrganizePdfTool`, `RotatePdfTool` y `PageSelectPdfTool`; `tool-modes.test.ts`, `client-messages.test.ts`, «PDF pages tool: modes» en `pdf-tools.spec.ts`) «Organizar PDF» con modos: Ordenar (actual), Girar, Eliminar páginas y Extraer páginas, sobre la misma grilla de miniaturas (`OrganizePdfTool`, `usePdfThumbnails`). Girar conserva todas las opciones de `RotatePdfTool` (todas las páginas o algunas, 90/180/270); Eliminar y Extraer conservan las de `PageSelectPdfTool` (selección en miniaturas y por rangos; extraer a un PDF o cada página en su PDF). `/rotar-pdf`, `/eliminar-paginas-pdf`, `/extraer-paginas-pdf` y `/ordenar-pdf` (y sus slugs en los otros idiomas) abren el modo correspondiente. Los componentes viejos se borran solo cuando sus tests pasan contra el nuevo.
- [x] 20.2b (hecha 2026-11-28: `SplitPdfTool` con vista previa por parte y páginas que quedan fuera, `MergePdfTool` + `FileList` con primera página de cada archivo y arrastre, `usePdfFirstPages`, `useToolFiles.reorder`, `pagesNotIn` en `ranges.ts`; `ranges.test.ts`, e2e nuevos en `pdf-tools.spec.ts`) «Dividir PDF» y «Unir PDF» con miniaturas: Dividir muestra las páginas y dónde corta cada parte; Unir muestra la primera página de cada archivo y permite reordenar los archivos arrastrando y con teclado.
- [x] 20.2c1 [opus] (hecha 2026-12-09: `PageGrid.tsx` y `src/lib/pdf/page-layout.ts` compartidos con `PdfPagesTool`, modo «Organizar páginas» en `EditPdfTool`; `page-layout.test.ts`, e2e en `edit-pdf.spec.ts`; CI verde sobre e6cf538) (pedido del dueño el 2026-12-09; parte 1 de 20.2c) Combinar herramientas, empezando por «Editar PDF»: hoy para girar una sola hoja hay que salir del editor e ir a Rotar PDF. Agregar a `EditPdfTool` un panel o modo «Páginas» con miniaturas para girar, eliminar y reordenar páginas sin perder lo que ya se editó, reutilizando la grilla y las operaciones de `PdfPagesTool` (no duplicar código). Las páginas de Ordenar/Rotar/Eliminar/Extraer siguen como están.
- [x] 20.2c2 [sonnet] (hecha 2026-12-09: modo «Organizar páginas» en `SignPdfTool` y `FillPdfFormTool` con `PageGrid` y `page-layout.ts`, `Checkbox` con `disabled`; e2e nuevos en `sign-pdf.spec.ts` y `fill-pdf-form.spec.ts`; CI verde sobre 5367799) (parte 2 de 20.2c) Sumar girar y eliminar página a Firmar PDF y Rellenar formulario, repitiendo el patrón de 20.2c1 (`PageGrid` + `src/lib/pdf/page-layout.ts`: lo agregado queda en su página de origen, se aplica primero y después `organizePdf`; las ediciones de páginas eliminadas se descartan con aviso y «Restaurar todas»).
- [x] 20.2d [opus] (hecha 2026-12-09: análisis en PROGRESS.md, tareas 20.4c–20.4j) (pedido del dueño el 2026-12-09) Revisión de combinaciones, sin implementar: recorrer las familias de `src/config/families.ts` y anotar en PROGRESS.md qué acción de una herramienta hermana necesita el usuario en medio de otra para no tener que cambiar de página (por ejemplo, girar una imagen dentro de Recortar o Redimensionar, o recortar el audio dentro de Convertir audio). Con eso, agregar a esta fase tareas nuevas del tamaño de una ejecución (20.4c, 20.4d…, antes de «### 20.5»), ordenadas por utilidad, con las mismas reglas de la fase.

### 20.3 Vista previa donde falta
- [x] 20.3a1 [opus] (hecha 2026-12-10: `PdfFilePreview.tsx`, `CompressPdfTool`, `PdfPasswordTools`, `SinglePdfInput`, `ToolResult`, `concurrency.test.ts`; CI verde) (parte 1 de 20.3a, partida el 2026-12-09) PDF: patrón de vista previa y primeras herramientas. Componente compartido de miniaturas del archivo cargado (reutilizar `usePdfFirstPages`/`usePdfThumbnails`, pdf.js solo después de elegir el archivo) aplicado en Comprimir PDF (miniatura del archivo y peso antes y después del resultado) y en Proteger/Quitar contraseña (`PdfPasswordTools`: miniatura del archivo; con contraseña de apertura la miniatura no se puede dibujar y se muestra un marcador, sin error).
- [x] 20.3a2 [opus] (hecha 2026-12-10: `stamp-geometry.ts` compartido con `stamp.ts`, `PdfStampPreview.tsx`, `usePdfPage`, `PdfStampTools`; `stamp-geometry.test.ts`, e2e `@xb` en `pdf-tools.spec.ts`; CI verde sobre c51c3c8) (parte 2) PDF: vista previa en vivo de la primera página con la marca (texto/imagen, posición, opacidad, ángulo) en Marca de agua y con el número (formato, posición, tamaño) en Numerar páginas (`PdfStampTools`), dibujada sobre la miniatura sin generar el PDF hasta descargar y coherente con lo que escribe `src/lib/pdf/ops.ts`.
- [x] 20.3a3 [sonnet] (hecha 2026-12-10: `OutputGallery.tsx`, `ToolShell` (`imageGrid`, `gallery`), `PdfaTool`, `PdfToPowerPointTool`, `ExtractPdfImagesTool`; e2e en `pdf-to-powerpoint.spec.ts`, `pdf-tools.spec.ts`, `gotenberg-tools.spec.ts`; CI verde sobre fde10f3) (parte 3) PDF: PDF/A (`PdfaTool`: miniatura del archivo), PDF → PowerPoint (`PdfToPowerPointTool`: miniaturas de las diapositivas que se generan) y Extraer imágenes (`ExtractPdfImagesTool`: grilla de las imágenes encontradas antes de descargar el ZIP), repitiendo el patrón de 20.3a1.
- [x] 20.3a4 [sonnet] (hecha 2026-12-10: `PdfTextCropTools` (miniatura del PDF), `ToolShell` (`textPreviews`, vista previa de texto por archivo, máx. 5, límite 100.000 caracteres ya existente); e2e en `pdf-tools.spec.ts`; CI verde sobre 3ada607) (parte 4) PDF → texto: el texto extraído visible y copiable antes de descargar (`PdfTextCropTools`), con límite de caracteres mostrados para PDF muy grandes.
- [x] 20.3b [sonnet] (hecha 2026-12-10: `compare` en `CompressImageTool`, `ResizeImageTool` y `RotateImageTool`, `isBrowserImage` en `shell/state.ts`; e2e en `image-tools.spec.ts`; CI verde sobre f4a9e4d; Quitar EXIF ya listaba GPS, cámara, fecha, programa y autor antes de descargar, sin cambios) Imagen: antes/después (`BeforeAfter`) en Comprimir imagen (con peso y calidad), Redimensionar y Girar imagen; en Quitar EXIF, la lista de metadatos que se van a borrar.
- [x] 20.3c [sonnet] (hecha 2026-12-10: `MediaPlayers.tsx`, `ToolShell` (prop `players`) y las 12 herramientas de audio/video salvo Transcribir; textos `ToolUi.media*` en 5 idiomas; e2e en `audio-tools.spec.ts` y `video-tools.spec.ts`; CI verde sobre 064aa7a) Audio y video: reproductor del original y del resultado en Convertir/Ajustar/Normalizar/Unir audio y en Convertir/Comprimir/Recortar/Velocidad/Unir video, Extraer audio y Video → GIF (el GIF como imagen).
- [x] 20.3d [sonnet] (hecha 2026-12-10: `ResultTable.tsx` (tabla de primeras filas y lista de contenido), `previewTable` en `sheet.ts`, `sheetPreview.ts`, `ToolShell` (`table`, `entries`, `pdfPreviews`), `textPreviews` en los conversores de texto en lote; tests `sheet.test.ts` y e2e en `sheet-tools`, `archive-tools`, `ebook-tools`, `data-tools`; CI verde sobre a820b7e) Datos, texto y otros: vista previa del resultado antes de descargar en los conversores de datos, hojas de cálculo (primeras filas en tabla), formateadores, Markdown/HTML, subtítulos, EPUB y ZIP (lista de archivos).

### 20.4 Conversores con «de» y «a»
- [x] 20.4a [opus] (hecha 2026-12-10: `DataConvertTool.tsx`, `convert-pair.ts` (pares nuevos pasan por JSON), `ToolShell` (`resultKey`), `unifiedTools["data-convert"]`; `convert-pair.test.ts`, e2e «data converter: from and to»; CI verde sobre ed3c33d) Datos: JSON, CSV, YAML, TOML y XML en una sola interfaz con selectores «de» y «a» (y botón para invertir); cada URL actual abre su par.
- [x] 20.4b [sonnet] (hecha 2026-12-10: `SheetsTool.tsx` con modos Convertir/Unir/Separar y selectores De/A + invertir, `unifiedTools.sheets`; borrados `SpreadsheetTool`, `SheetConversionTools`, `MergeSplitSheetTools`; e2e nuevos en `sheet-tools.spec.ts`, `tool-modes.test.ts`; CI verde sobre 96be9ad) Hojas de cálculo: el conversor de hojas de cálculo absorbe Excel ↔ CSV/JSON/ODS y XLS → XLSX como pares preseleccionados por URL; Unir y Separar hojas quedan como modos.

Combinaciones (salen de la revisión 20.2d, ver PROGRESS.md del 2026-12-09; ordenadas por utilidad). Valen las reglas de la fase: ninguna opción se pierde, cada URL sigue igual (sin tocar indexación ni slugs), textos nuevos en 5 idiomas, axe/clics/CLS en cada pantalla tocada, un test `@xb` por herramienta tocada y e2e que comprueban el archivo de salida. Nada pesado se carga antes de elegir un archivo.
- [x] 20.4c [opus] (hecha 2026-12-10: `useSinglePdf` (`locked`/`unlock`), `PdfUnlockForm`, `PasswordField`, op `inspect` del worker, `useToolFiles.replace`; `useSinglePdf.test.ts`, e2e `pdf-locked.spec.ts`; CI verde sobre 34aac8c; el texto de `pdfPasswordRequired` se cambia en 20.4d, hoy el nuevo es `ToolUi.lockedPdf`) PDF con contraseña de apertura sin salir de la herramienta (parte 1): hoy todas las herramientas PDF cortan con `pdfPasswordRequired` («Quítala primero con "Quitar contraseña de PDF"»). Al recibir ese error, mostrar en la misma pantalla un campo de contraseña (con mostrar/ocultar y `pdfWrongPassword` si falla); al confirmarla, descifrar con la operación `unlock` que ya tiene `src/workers/pdf.worker.ts` (`unlockPdf` de `src/lib/pdf/password.ts`, qpdf solo se baja en ese momento) y reemplazar el archivo cargado por el descifrado, en memoria y sin guardar la contraseña. Patrón compartido (un hook o componente, p. ej. junto a `useSinglePdf.ts`/`SinglePdfInput.tsx`) aplicado en las herramientas que usan `useSinglePdf`: Editar, Firmar, Rellenar formulario, Páginas PDF (`PdfPagesTool`), Dividir y Comprimir. El texto de `pdfPasswordRequired` pasa a ofrecer escribir la contraseña (sigue nombrando «Quitar contraseña» como alternativa). Tests: unitario del hook, e2e con un PDF cifrado de prueba (`tests/fixtures`) en Editar y Dividir que comprueba el PDF de salida sin cifrar, contraseña incorrecta, 5 idiomas, axe claro/oscuro, `@xb`.
- [x] 20.4d [sonnet] (hecha 2026-12-10: `usePdfLocks.ts`, prop `unlockPdf` de `ToolShell`, `PdfUnlockForm` con nombre, `MergePdfTool`, arreglo de `unlockPdf` para PDF que pdf-lib no lee; tests `password.test.ts`, e2e `pdf-locked.spec.ts` y bordes ajustados; CI verde sobre c1ee8e8) PDF con contraseña de apertura (parte 2): repetir el patrón de 20.4c en el resto de las herramientas que abren un PDF: Unir (por archivo, en `FileList`), Marca de agua y Numerar páginas (`PdfStampTools`), Recortar PDF y PDF → texto (`PdfTextCropTools`), PDF → Excel, PDF → PowerPoint, Extraer imágenes, PDF/A y OCR de PDF. Proteger y Quitar contraseña no cambian. Tests: e2e con el PDF cifrado en Unir, Marca de agua y OCR de PDF (salida sin cifrar), `@xb` en uno.
- [x] 20.4e [opus] (hecha 2026-12-10: `src/lib/image/orient.ts` (única implementación de girar/voltear, usada por `transform`, `preview` y `crop` del worker), `CropImageTool` con «Girar y voltear», 4 claves en 5 idiomas; `orient.test.ts`, 3 e2e nuevos con `@xb`; CI en verde sobre 5c1d191) Imagen: girar y voltear dentro de Recortar. Hoy `CropImageTool` solo tiene proporción, el recuadro y el formato, y una foto de costado obliga a pasar por Girar imagen y volver. Agregar botones girar 90° izquierda/derecha y voltear horizontal/vertical que actualizan la vista de `CropEditor` y adaptan el recuadro; en el worker, `crop` (`src/workers/image-tools.worker.ts`) acepta un paso previo `rotate`/`flipH`/`flipV` reutilizando la transformación de `transformImageFile` (sin duplicar el código de rotación) y aplica el recorte sobre la imagen girada. Se conservan todas las opciones de Recortar (proporciones, «original», libre, formato «igual» o JPG/PNG/WEBP/AVIF, HEIC → JPG) y Girar imagen queda igual. Tests: unitario del paso combinado (dimensiones y píxel de una esquina), e2e girar + recortar con tamaño de salida esperado, teclado, 5 idiomas, axe, `@xb`.
- [x] 20.4f [sonnet] (hecha 2026-12-10: `ResizeImageTool.tsx`, `OrientControls.tsx` compartido con Recortar, worker `resize` con `maxBytes`/`orientation`, e2e en `image-tools.spec.ts`) Imagen: en Redimensionar, un «peso máximo (KB)» opcional para formatos con pérdida (JPG/WEBP/AVIF), reutilizando la búsqueda de calidad de `src/lib/image/compress.ts` (la misma que usa Comprimir imagen con peso objetivo) después de redimensionar; y los mismos botones de girar/voltear de 20.4e. Hoy hay que redimensionar y después ir a Comprimir para cumplir un límite de formulario («600 px y menos de 200 KB»). Se conservan todas las opciones de `ResizeImageTool` (píxeles con proporción y ampliar, porcentaje, redes sociales con recortar/rellenar, formato). Tests: e2e redimensionar a 800 px con máximo 100 KB que comprueba ancho y peso del archivo, aviso si no se alcanza, 5 idiomas, axe, `@xb`.
- [x] 20.4g [opus] (hecha 2026-12-10: `AudioTool.tsx` con secciones Recortar/Canales y frecuencia/Normalizar, `AudioSections.tsx`, `edit-plan.ts`; borrados los 4 componentes viejos; tests `edit-plan.test.ts`, e2e en `audio-tools.spec.ts`; CI verde sobre a2a3c21) Audio: Convertir audio con secciones opcionales «Recortar» (inicio/fin, reproductor, fundidos), «Canales y frecuencia» y «Normalizar», todo en una sola llamada a `convertAudio` (su `AudioEdit` ya admite `trim`, `fadeIn`/`fadeOut`, `channels`, `sampleRate` y `normalize`). Hoy cada una es una página aparte y para recortar y normalizar hay que bajar y volver a subir el archivo. Reutilizar la interfaz de `TrimAudioTool` (campos de tiempo, «aquí», reproductor), `AdjustAudioTool` y `NormalizeAudioTool` como piezas compartidas; Recortar solo con un archivo cargado (Convertir sigue aceptando varios). Cada URL (Convertir, Recortar, Ajustar, Normalizar) abre la herramienta con su sección abierta; Unir audio queda aparte. Se conservan todas las opciones (formatos, bitrate, Opus a 48 kHz, modos de normalizar, «mismo formato» de Normalizar). Tests: e2e recortar + normalizar + MP3 con duración de salida, los e2e actuales de las 4 herramientas, 5 idiomas, axe, `@xb`.
- [x] 20.4g2 [sonnet] (hecha 2026-12-10: clave `ToolPage.limitSingleTrimAudio` y FAQ `a4`/`a4NoPro` de trim-audio en 5 idiomas, `page.tsx`; e2e en `audio-tools.spec.ts`; CI verde sobre 3c2fe36; sin enlace en el cuadro porque los límites son texto plano) (pedido del dueño el 2026-12-10) Texto de límites de Recortar audio: desde 20.4g la herramienta acepta varios archivos pero recortar sigue siendo de a uno. En el cuadro de límites de esa página (hoy `limitSingle` por `limits.files: "single"` en `src/config/tools.ts`) y en la FAQ `a4`/`a4NoPro` de trim-audio, decir «Un archivo por vez para recortar; para convertir varios a la vez, usá Convertir audio» (con enlace si el cuadro lo permite), en los 5 idiomas y con el registro de cada uno (en es, el mismo tratamiento que el resto de la página). Sin cambiar `limits.files` ni el comportamiento. Mismo criterio para Recortar video si 20.4h deja el mismo caso. Test: unitario o e2e que verifique el texto nuevo en es y en.
- [x] 20.4h [sonnet] (hecha 2026-12-10: `video/TrimSection.tsx` (`useVideoTrim`), sección «Recortar» en `CompressVideoTool`, `VideoConverterTool` (con modo exacto/rápido), `VideoSpeedTool` y `ExtractAudioTool`; 2 claves en 5 idiomas; 6 e2e nuevos en `video-tools.spec.ts`; CI verde sobre c5df2b0) Video: repetir el patrón de 20.4g con «Recortar» (reutilizando `VideoRangePicker`) dentro de Comprimir video, Convertir video y Cambiar velocidad (su `VideoEdit` ya admite `trim` junto con `quality`, `maxShortSide` y `speed`), y dentro de Extraer audio (recorte en `convertAudio`; con recorte no se copia la pista). Hoy para mandar un tramo comprimido hay que recortar, bajar y volver a subir. Se conservan los modos exacto/rápido de Recortar video y todas las opciones de cada herramienta. Tests: e2e recortar + comprimir con duración de salida, extraer audio de un tramo, 5 idiomas, axe, `@xb`.
- [x] 20.4i [sonnet] (hecha 2026-12-10: `useImageThumbs.ts`, `FileList` (`onRotate`/`rotations`/`imageThumbs`), `FileThumb`, `PdfImage.rotation` en `ops.ts`/`client.ts`; tests unitarios de la rotación y 2 e2e nuevos; CI verde sobre d3d1534) Imágenes → PDF: miniatura de cada imagen en `FileList` (la prop `thumbs` ya existe) y botón para girarla 90° antes de armar el PDF (rotación por página en `imagesToPdf` de `src/lib/pdf/ops.ts`, sin recodificar la imagen). Hoy una foto de costado obliga a pasar por Girar imagen. Se conservan tamaño de página, márgenes, orden con arrastre y teclado. Tests: unitario de la rotación por página, e2e que comprueba la orientación de la página del PDF de salida, 5 idiomas, axe, `@xb`.
- [x] 20.4j [sonnet] (hecha 2026-12-10: `SubtitleTools.tsx`, `convertSubtitles` con `sync`, `tool-modes.ts`; tests unitarios y e2e en `subtitle-tools.spec.ts`) Subtítulos: Convertir y Sincronizar como modos de un solo componente (patrón de 20.2a): Convertir suma el desfase y el cambio de fps opcionales, y Sincronizar suma elegir el formato de salida (hoy conserva el de entrada). Reutilizar `syncSubtitleInput` y `writeSubtitles` de `src/lib/subtitle/`. Cada URL abre su modo; se conservan todos los formatos (SRT, VTT, ASS, SSA) y las opciones de desfase y fps. Tests: e2e SRT desfasado → VTT con tiempos esperados, los e2e actuales, 5 idiomas, axe, `@xb`.

### 20.5 Búsqueda
- [x] 20.5b [sonnet] (hecha 2026-12-10: `indexing.ts` (+5 pares, `demandedCategories` vacío), textos propios en `src/content/conversions/` ×5 idiomas, `docs/seo/indexacion.md`; tests `indexing.test.ts`, `conversions.test.ts`, `seo-urls.spec.ts`; CI verde sobre c1a0d7e) Volver a indexar las conversiones que trajeron clics aunque estaban en `noindex` (fase 19.2): CSV → PDF, GIF → PDF, ODP → PDF, WEBP → PDF y ODS → PDF (las dos últimas sumadas por el dueño el 2026-12-09, con 87 y 41 impresiones; JPG → BMP, JPG → TIFF, TIFF → PNG, HEIC → WEBP e ICO → PDF quedan en `noindex` por poca demanda y se revisan con datos nuevos dentro de unos tres meses). En la misma tarea, la categoría de archivos comprimidos vuelve a `noindex` (decisión del dueño el 2026-12-09: con 2 entradas es casi la misma página que sus herramientas; vale la regla de categorías desde 5 entradas, sin excepción), con sus tests y `docs/seo/indexacion.md` al día. `ods-to-excel` sigue indexada como dejó 20.0b. Cada conversión con su texto propio en 5 idiomas como las 38 de `src/content/conversions/` (regla de 19.2b), agregadas a `indexedConversionPairs` y a `docs/seo/indexacion.md`.
- [x] 20.5c (decidida 2026-11-27 con `docs/seo/gsc-2026-11-27/rendimiento-paginas.csv`) Duplicados: **no se redirige nada**. En es/en/pt, XLS → PDF tuvo 1 clic y 27 impresiones, PNG → PDF 72 impresiones contra 16 de Imágenes → PDF, PPT → PDF 7 y DOC → PDF 6; Word → PDF y JPG → PDF tuvieron 0, lo que muestra posición y no falta de demanda. Las páginas siguen como están; la unificación de 20.2–20.4 es de interfaz.

### 20.6 Verificación final
- [x] 20.6 [sonnet] (hecha 2026-12-10: `docs/perf/2026-12-10-phase20.md`; local: lint, typecheck, build, axe, clics y CLS en verde; el CI completo con navegadores lo dispara el dueño al pasar el PR a «Ready for review») CI completo en verde, axe, detector de clics y CLS en todas las pantallas tocadas, Lighthouse móvil de 5 herramientas unificadas sin bajar del rango del sitio, resumen en PROGRESS.md y «FASE 20 TERMINADA».

## Fase 21: evaluación de las herramientas (pedido del dueño el 2026-12-09)
Va después de que termine la Fase 20, cuando las herramientas ya quedaron ordenadas. Objetivo: saber qué herramientas andan bien, regular o mal, por qué, y si hay librerías o servicios mejores para hacer lo mismo. Salvo 21.1, **es investigación: no se cambia el código del sitio**. Las mejoras se deciden con el informe final y van en la Fase 22.

### Reglas para todas las tareas de la fase
- Resultados en `docs/eval/` (en español): por cada herramienta, **bien / regular / mal** con el motivo concreto y comprobable (calidad del resultado, archivos que falla, velocidad, consumo de memoria, límites, errores poco claros), el archivo de prueba que lo muestra y, si hace falta, una captura. Nada de notas sin evidencia.
- Los scripts de prueba van en `scripts/eval/` y los archivos de prueba en `tests/fixtures/eval/`: solo archivos generados por nosotros o con licencia que permita redistribuirlos (CC0, dominio público), chicos (los grandes se generan con el script, no se suben). Nada de datos personales.
- Librerías y servicios candidatos: la regla de licencias de siempre (nada GPL/AGPL sin aprobación del dueño; modelos con datos de entrenamiento que permitan uso comercial; las únicas excepciones aceptadas son MediaPipe Selfie Segmenter y Real-ESRGAN). Para servicios pagos: precio real, capa gratis, si se puede pagar desde Argentina sin adelanto, términos de uso comercial del resultado y qué pasa con los datos del usuario.
- Fuentes: documentación oficial, repositorios y tarjetas de modelos; citar el enlace en el informe. No probar sitios de la competencia subiendo archivos; de ellos solo se comparan funciones y límites publicados.
- Ninguna dependencia se agrega a `package.json` en esta fase; para probar una librería candidata se usa un directorio aparte fuera del proyecto (o `scripts/eval/` con instalación temporal que no se commitea).

### 21.1 Sacar la voz IA que hay que descargar
- [x] 21.1 [sonnet] (hecha 2026-12-10: `ReadAloudTool.tsx` sin motor «ai», `src/lib/models/cache.ts` (antes `tts/model-cache`, compartido con Transcribir y Mejorar foto), borrados Supertonic, su worker, normalización, muestras y tests, textos en 5 idiomas, créditos, `docs/dependencies.md`, job `e2e-ai-voice`; onnxruntime-web se queda por Transcribir y Mejorar foto) (decisión del dueño el 2026-12-09: nadie va a descargar ~200 MB para escuchar un texto) Quitar del Lector el «Modo privado» con Supertonic: la opción, la descarga y caché del modelo, sus textos y FAQ en 5 idiomas, sus menciones en la política de privacidad, créditos (`/creditos`, `src/config/tools.ts` y `npm run licenses`) y `docs/dependencies.md`, y sus tests (incluido el job `e2e-ai-voice` del CI si solo prueba eso; si se toca `.github/workflows/`, que sea solo para quitar ese job). Queda «Escuchar» con las voces del dispositivo por defecto y la «Voz IA (nube)» tal como está (aparece solo con `GOOGLE_TTS_API_KEY`). «Descargar MP3»: con la nube, igual que hoy; sin la nube, el botón no aparece y un texto corto explica que la descarga en MP3 llega pronto. No se borra el código de la nube. Verificar que nada más dependa de onnxruntime-web antes de quitarlo de las dependencias (si otra herramienta lo usa, se queda).

### 21.2 Banco de pruebas (partida en 21.2a, 21.2b y 21.2c: el original era más grande que una ejecución)
Texto original: «Armar `tests/fixtures/eval/` y un script `scripts/eval/run.ts` que pase cada archivo por el motor de cada herramienta (la misma función que usa el sitio, sin interfaz cuando se pueda; si no, Playwright) y guarde en `docs/eval/resultados/*.json` el resultado, el tiempo, el tamaño y si la salida es válida (con los validadores independientes de los tests). Por familia: un archivo común, uno grande, uno raro y uno roto.»
- [x] 21.2a [sonnet] (hecha 2026-12-10: `scripts/eval/{lib,fixtures,run}.ts`, `scripts/eval/families/pdf.ts`, `tests/fixtures/eval/pdf/` (3 archivos rotos), `docs/eval/README.md` y `docs/eval/resultados/pdf.json`; corre con `npx vite-node --config vitest.config.ts scripts/eval/run.ts pdf`) Infraestructura del banco y familia PDF: unir, dividir, rotar, organizar, comprimir, PDF a texto, números de página, marca de agua, recortar e Imágenes a PDF, con archivo común, grande (300 páginas y 12 fotos, generados), raro (escaneo, XFA, formulario) y roto (cortado, basura; JPG cortado).
- [x] 21.2b [sonnet] (hecha 2026-12-10, CI verde sobre 2caf6b9: `scripts/eval/families/{datos,subtitulos,otros,imagenes,utilidades,hojas,node}.ts` y 8 JSON en `docs/eval/resultados/`; 7z/RAR, DXF a PNG y los códecs de imágenes (WASM) pasan a 21.2c; **hojas queda sin correr** porque este entorno no tiene SheetJS 0.20.3: correrlo con `families/hojas.ts` donde esté instalada la dependencia real, ver `docs/eval/README.md`) Mismo banco, familias que corren en Node: imágenes (sharp y los codificadores de `src/lib/image`), datos y desarrolladores (`src/lib/data`), hojas de cálculo, subtítulos, fuentes, 3D/CAD, comprimidos y utilidades. Un `families/<nombre>.ts` por familia y su `docs/eval/resultados/<nombre>.json`; actualizar la tabla de `docs/eval/README.md`.
- [x] 21.2c1 [sonnet] (hecha 2026-12-10: `scripts/eval/browser.ts` (Playwright contra el sitio compilado), `run-browser.ts`, `families/navegador.ts`; JSON `imagenes-navegador`, `comprimidos-navegador`, `cad-png` en `docs/eval/resultados/`; sin 7z/RAR grande por falta de herramienta para generarlo) (parte 1 de 21.2c, partida el 2026-12-10) Infraestructura del banco en el navegador y las familias: conversión/compresión/redimensión de imágenes (@jsquash, HEIC), 7z y RAR, DXF a PNG.
- [x] 21.2c2 [sonnet] (hecha 2026-12-11: `scripts/eval/families/{oficina,libros}.ts`, `docs/eval/resultados/{oficina,libros}.json`; oficina corre LibreOffice local, **no Gotenberg** (no hay Docker): Markdown/HTML → PDF, PDF/A y EPUB → PDF quedan «no medibles acá», detalle en `docs/eval/README.md`) (parte 2) Mismo banco (agregar la familia a `run-browser.ts`, ver `docs/eval/README.md`): documentos de oficina (LibreOffice/Gotenberg: mirar cómo corre cada uno en `src/lib` y los e2e `gotenberg-tools.spec.ts`; si necesitan el servidor y no hay, anotarlo en el README como «no medible acá» en vez de inventar) y libros electrónicos, con archivo común, grande, raro y roto.
- [x] 21.2c3 [sonnet] (hecha 2026-12-11: `scripts/eval/families/ocr.ts`, `docs/eval/resultados/{ocr-escaneo,pdf-imagenes}.json`; no existe una herramienta «PDF a imágenes», se midieron PDF a PowerPoint y Extraer imágenes; `pick` acepta archivos de más de 50 MB) (parte 3) Mismo banco: OCR (`ocr-tools.spec.ts`, `scan-tools.spec.ts`) y PDF a imágenes / PDF a PowerPoint / Extraer imágenes de PDF.
- [x] 21.2c4 [sonnet] (hecha 2026-12-11, CI verde sobre 05ac584: `scripts/eval/media.ts`, `families/{audiovideo,fondo}.ts`, `docs/eval/resultados/{audio,video,quitar-fondo}.json`, `docs/eval/capturas/quitar-fondo-borde-person.png`; las herramientas usan mediabunny/WebCodecs, no ffmpeg.wasm; Transcribir audio no se midió (necesita bajar el modelo)) (parte 4) Mismo banco: audio y video (ffmpeg.wasm; mirar `audio-tools.spec.ts` y `video-tools.spec.ts`; el archivo grande se genera con ffmpeg o con sharp/wav a mano, no se sube) y Quitar fondo (solo medir tiempo, memoria y bordes con las fotos de `tests/fixtures/people`; el diagnóstico es 21.4).

### 21.3 Evaluación por familia
- [x] 21.3a [sonnet] (hecha 2026-12-11: `docs/eval/pdf.md`; 11 herramientas calificadas con el banco (bien, salvo Comprimir y PDF a PowerPoint: regular) y 8 «sin medir» con lo que falta para medirlas) PDF (todas las herramientas de la familia PDF) → `docs/eval/pdf.md`.
- [x] 21.3b [sonnet] (hecha 2026-12-11: `docs/eval/imagenes.md`; Convertir, Comprimir, Redimensionar y Quitar metadatos: bien; 9 herramientas «sin medir» con lo que falta; corrige dos notas de 21.2c1) Imágenes (conversor, comprimir, redimensionar, recortar, mejorar foto, foto carnet, etc.; Quitar fondo queda para 21.4) → `docs/eval/imagenes.md`.
- [x] 21.3c [sonnet] (hecha 2026-12-11: `docs/eval/documentos.md`; oficina → PDF, EPUB a HTML/TXT, Crear EPUB, Imagen a texto, OCR de PDF y Escanear documento: bien; PDF a Word, Markdown/HTML/EPUB a PDF y PDF/A «sin medir» (Gotenberg no medible acá); «Hojas de cálculo» no está asignada a 21.3d ni 21.3e: incluirla en 21.3e) Documentos de oficina, libros electrónicos y OCR → `docs/eval/documentos.md`.
- [x] 21.3d [sonnet] (hecha 2026-12-11: `docs/eval/audio-video.md`; audio, video (salvo Comprimir: regular, agranda videos que ya pesan poco) y subtítulos: bien; Transcribir audio, Escuchar y el camino ffmpeg.wasm de formatos viejos «sin medir») Audio, video y subtítulos → `docs/eval/audio-video.md`.
- [x] 21.3e [sonnet] (hecha 2026-12-11: `docs/eval/datos-y-otros.md`; datos, formateadores, comprimidos, fuentes, 3D, DXF → SVG/PNG y utilidades: bien; **regular**: JSON → XML (anidado profundo, error crudo), Markdown → HTML (2,8 MB = 20 s y 1,3 GB) y DXF → PDF (falla con 20.000 líneas por `pushOperators(...ops)`); Hojas de cálculo «sin medir»: SheetJS 0.20.3 no se puede instalar acá) Datos, desarrolladores, **hojas de cálculo (`document-sheets`, agregada el 2026-12-11: no tenía informe asignado; su banco `families/hojas.ts` está sin correr)**, Markdown/HTML, comprimidos, fuentes, 3D/CAD y utilidades → `docs/eval/datos-y-otros.md`.

### 21.4 Quitar fondo (problema conocido)
- [x] 21.4a [opus] (hecha 2026-12-11: `docs/eval/quitar-fondo.md`, `scripts/eval/{matting.ts,families/fondo-mejoras.ts,families/fondo-scenes.ts}`, `docs/eval/resultados/quitar-fondo-mejoras.json`, 5 capturas; 20 escenas, 9 variantes; recomienda isocontorno suave (S) y matting de borde solo tras calibrar con fotos reales) (parte 1 de 21.4, partida el 2026-12-11) Diagnóstico y mejoras **sin modelo nuevo**: reproducir los bordes de sierra con el código actual (`cutout.ts`: GrabCut a 480 px → `softMask` radio 1 → muestreo bilineal → `sharpenAlpha` ×1,6; `people.ts`: trimapa desde la máscara de MediaPipe) sobre ~20 imágenes (la única foto con licencia es `tests/fixtures/people/person.jpg`; el resto se genera con script con máscara de referencia exacta y alfa suave: pelo suelto, producto, animal, objeto con agujeros, logo, poca luz; si hay fotos CC0 alcanzables desde el entorno, usarlas, y si no decirlo), medir el borde (ancho de transición, error de alfa vs referencia) y probar con prototipos en `scripts/eval/` (sin tocar `src/`): (a) filtro guiado / refinado del borde con la foto a resolución completa, (b) suavizado del alfa y escalado de la máscara, (c) matting de borde sobre la banda del trimapa. Ejemplos antes/después en `docs/eval/capturas/` y resultados en `docs/eval/resultados/quitar-fondo-mejoras.json` → `docs/eval/quitar-fondo.md` (secciones «Diagnóstico» y «Mejoras sin modelo nuevo», con esfuerzo estimado de cada una).
- [x] 21.4b [opus] (hecha 2026-12-11: `docs/eval/quitar-fondo.md`, secciones Modelos, Servicios en la nube y Recomendación final; ningún modelo general cumple la regla y corre en el navegador; remove.bg cerró su API el 2026-12-01; Google Cloud no tiene quitar fondo con alfa; recomienda mejoras sin modelo y, opcional, Bria API con tope) (parte 2 de 21.4) Completar `docs/eval/quitar-fondo.md`: (2) modelos de segmentación/matting con licencia **y** datos de entrenamiento aptos para uso comercial (partir de la tabla de `docs/quitar-fondo-eval.md`, buscar novedades 2026 y verificar fuentes), (3) servicios en la nube (incluido Google Cloud, que el dueño había considerado, y los de remoción de fondo por API) con costo por imagen, capa gratis, pago desde Argentina, términos del resultado y privacidad; recomendación final con costo y esfuerzo.

### 21.5 Lector de voz sin descargas
- [x] 21.5 [opus] (hecha 2026-12-11: `docs/eval/lector-voz.md`) Encontrar la mejor forma de tener una voz natural y MP3 descargable **sin que el usuario descargue nada**. Comparar: Google Cloud Text-to-Speech (el backend ya está hecho en `/api/tts`, falta la clave y el pago; ver `docs/tts-nube.md`, el dueño lo postergó por el adelanto que pide Google), Azure AI Speech, Amazon Polly y cualquier otra opción seria, con: calidad en es (incluido es-AR), pt-BR y en; precio por millón de caracteres y capa gratis mensual; si se puede pagar desde Argentina y si piden adelanto; límites; términos de uso comercial del audio; privacidad. Incluir cuánto costaría al mes con 1.000, 10.000 y 100.000 lecturas de 2.000 caracteres y cómo poner un tope de gasto. Recomendación → `docs/eval/lector-voz.md`.

### 21.6 Librerías y comparación
- [x] 21.6a [opus] (hecha 2026-12-11: `docs/eval/alternativas.md` sección «Herramientas regulares», `scripts/eval/alt/`, `docs/eval/resultados/alternativas-*.json`; 5 de 7 arreglos no necesitan librería nueva; Comprimir video sin medir) (parte 1 de 21.6, partida el 2026-12-11) Alternativas para cada herramienta **regular** de 21.3 (Comprimir PDF, PDF a PowerPoint, Comprimir video, JSON → XML, Markdown → HTML, DXF → PDF) y el OCR candidato (`docs/eval/documentos.md`): librerías o servicios que cumplan la regla de licencias, con evidencia de que son mejores (benchmarks con el banco de 21.2 en un directorio aparte cuando se pueda instalar) → `docs/eval/alternativas.md` (sección «Herramientas regulares»).
- [x] 21.6b [opus] (hecha 2026-12-11: `docs/eval/alternativas.md` sección «Comparación con la competencia»; 20 herramientas contra iLovePDF, Smallpdf y CloudConvert, 7 sin equivalente) (parte 2 de 21.6) Comparar las 20 herramientas con más impresiones en Search Console (`docs/seo/gsc-2026-11-27/`) contra iLovePDF, Smallpdf y CloudConvert en funciones y límites publicados (solo documentación pública, sin subir archivos) → completar `docs/eval/alternativas.md` (sección «Comparación con la competencia»). Texto original de 21.6: «Para cada herramienta que salió **regular** o **mal** en 21.3, buscar librerías o servicios alternativos que cumplan la regla de licencias, con evidencia de que son mejores (benchmarks propios con el banco de 21.2 cuando se pueda instalar aparte). Comparar las 20 herramientas con más impresiones en Search Console (`docs/seo/gsc-2026-11-27/`) contra iLovePDF, Smallpdf y CloudConvert en funciones y límites publicados → `docs/eval/alternativas.md`.»

### 21.7 Informe final
- [x] 21.7 [opus] (hecha 2026-12-11: `docs/eval/informe-fase21.md`, 213 líneas; 7 regulares, ninguna mal, propuesta de Fase 22 con 28 tareas) `docs/eval/informe-fase21.md`: tabla de todas las herramientas (bien / regular / mal y motivo en una línea), lo más urgente primero, y una propuesta de Fase 22 con tareas del tamaño de una ejecución, cada una con su etiqueta de modelo, costo estimado (si hay servicios pagos) y lo que tiene que decidir el dueño. No agregar la Fase 22 a PLAN.md: la aprueba el dueño.

## Fase 22: arreglos y mediciones del informe de la Fase 21 (aprobada por el dueño el 2026-12-11)
Base: `docs/eval/informe-fase21.md`, sección 4. El detalle de cada tarea (archivos, criterios de aceptación) está ahí con el mismo número; acá van las decisiones del dueño y el orden. Decisiones del 2026-12-11: **D1 no** (sin Quitar fondo en la nube por ahora: se borran 22.25 y 22.26), **D3 no** (sin Ghostscript: se borra 22.27; Comprimir PDF mejora con el motor propio), **D2 sí, contra el sitio real**: las mediciones que el entorno de la tarea no puede hacer se corren desde GitHub Actions contra `https://fileflect.com`, con un workflow que **solo lanza el dueño a mano**.

### Reglas para todas las tareas de la fase
- Las de la Fase 20 que apliquen (5 idiomas, axe, detector de clics, CLS, sin perder opciones, URLs y slugs igual, sin tocar la indexación).
- Cada arreglo termina volviendo a correr la familia del banco de `scripts/eval/` que corresponde y actualizando su calificación en `docs/eval/`.
- Producción: la tarea programada nunca prueba contra fileflect.com. La única excepción es el workflow `eval-prod.yml` de 22.19, que lanza el dueño. Ese workflow es el único cambio permitido en `.github/workflows/` en esta fase.
- Sin dependencias nuevas salvo el cuantizador de 22.8, si pasa la regla de licencias.

### Bloque A: arreglos chicos
- [x] 22.1 [sonnet] (hecha 2026-12-11: `src/lib/cad/pdf.ts` con tandas de 5.000, tests de 20.000 y 50.000 líneas en `dxf.test.ts`) DXF → PDF en tandas (informe §4, 22.1).
- [x] 22.2 [sonnet] (hecha 2026-12-11: `src/lib/data/xml.ts` con `maxNestedTags` en constructor y parser + `invalidData`, tests de 150/250 niveles e ida y vuelta en `xml.test.ts`) JSON → XML: `maxNestedTags` y error limpio (22.2).
- [x] 22.3 [sonnet] (hecha 2026-12-11: `CompressVideoTool.tsx` devuelve el original si no achica y no hay recorte, textos ×5, e2e de video.webm y video.mkv byte a byte) Comprimir video devuelve el original si no achica (22.3).
- [x] 22.4 [sonnet] (hecha 2026-12-11: `src/lib/markup/markdown.ts` lexea una vez y saca el título de los tokens, aviso ≥ 1 MB en `MarkdownTools.tsx`, textos ×5, tests unitarios y e2e) Markdown → HTML: título desde los tokens y aviso desde ~1 MB; se mantiene DOMPurify (22.4).
- [x] 22.5 [sonnet] (hecha 2026-12-11: `ops.ts` y `compress.ts` con `fileDamaged`, PDF a PowerPoint, `audio/mp4.ts` para M4A cortado, código nuevo `noBookContent` ×5; tests `ops.test.ts`, `mp4.test.ts`, `build.test.ts` y e2e) Mensajes de archivo roto (22.5).
- [x] 22.6 [sonnet] (hecha 2026-12-11: `src/lib/ocr/text.ts` con `estimateLineHeight`/`ocrEnlargeFactor`, `client.ts` mide y amplía, tests en `text.test.ts` y e2e de página de ~70 dpi) OCR: ampliar imágenes de baja resolución (22.6).
- [x] 22.7 [opus] (hecha 2026-12-11: `src/lib/bg-remove/cutout.ts` con isocontorno suave, `cutout.test.ts` nuevo, banco `fondo-mejoras.ts` y `quitar-fondo.md` actualizados; MAD 0,117 → 0,106, transición 2,29 → 1,0 px) Quitar fondo: isocontorno suave (b3) en `cutAlpha` (22.7).

### Bloque B: regulares de esfuerzo M
- [x] 22.8 [sonnet] (hecha 2026-12-11: elegido `gifenc` (MIT, ya en el sitio) y descubierto que lo que pesa es escribir la paleta a 8 bits: a 4 bits 300 págs. dan ~4,3 MB; prototipo en `scripts/eval/alt/pptx.ts`, sección «22.8» de `alternativas.md`) PDF a PowerPoint: elegir el cuantizador (22.8). Para 22.9: 4 bits en `encodeIndexedPng`.
- [x] 22.9 [opus] (hecha 2026-12-12: PNG con paleta de 16 a 4 bits en páginas de pocos colores, JPEG q78 en el resto; `large-300-pages.pdf` 129 MB → 4,8 MB en el banco; sección «22.9: aplicado» de `alternativas.md`) PDF a PowerPoint: formato por página (22.9).
- [x] 22.10 [sonnet] (hecha 2026-12-12: `src/lib/pdf/pptx-estimate.ts` + aviso en `PdfToPowerPointTool.tsx` desde 50 páginas, textos ×5, `pptx-estimate.test.ts` y e2e; la memoria ya estaba medida en 22.9: +1.746 → +278 MB, los canvas ya se liberaban por página) PDF a PowerPoint: aviso de peso y memoria (22.10).
- [x] 22.11 [opus] (hecha 2026-12-12: `src/lib/pdf/compress.ts` deshace predictores PNG y TIFF (`unPngPredictor`, `unTiffPredictor`), 10 tests nuevos en `compress.test.ts`; `predictor-photo.pdf` 100 % → 3 %) Comprimir PDF: Flate con predictor PNG (22.11).
- [x] 22.12 [sonnet] (hecha 2026-12-12: `dedupeImages` en `src/lib/pdf/compress.ts`, 4 tests nuevos en `compress.test.ts`; `document-images.pdf` ×10 30 % → 5 %) Comprimir PDF: imágenes repetidas (22.12).
- [x] 22.13 [sonnet] (hecha 2026-12-12: `cappedVideoBitrate` en `src/lib/video/options.ts` + `convert.ts`, tope = min(preset, k × bitrate original × píxeles × razón de códec), tests en `options.test.ts`; falta medir un video real de baja tasa) Comprimir video: tope de bitrate según el original (22.13).

### Bloque C: medir lo que se puede medir acá
- [x] 22.14 [sonnet] (hecha 2026-12-12: familia `formatos-viejos` en `scripts/eval/families/audiovideo.ts` y `run-browser.ts`, `resultados/formatos-viejos.json`, `audio-video.md` hallazgos 6 y 8; formatos viejos «bien», salvo «Extraer audio» en modo original) Banco de ffmpeg.wasm (22.14).
- [x] 22.15 [sonnet] (hecha 2026-12-12: familia `pdfword` en `scripts/eval/families/pdfword.ts`, `resultados/pdfword.json`, 3 PDF generados en `tests/fixtures/eval/pdfword/`; PDF → Word «regular»: pierde tablas, mezcla columnas y descarta imágenes) Banco de PDF → Word (22.15).
- [x] 22.16 [sonnet] (hecha 2026-12-12: familias `pdftablas` y `pdfclave` en `scripts/eval/families/`, `resultados/pdftablas.json` y `pdfclave.json`, 4 PDF de tablas en `tests/fixtures/eval/pdftablas/`; PDF a Excel «regular» (falla con celdas vacías bajo títulos desalineados), Proteger y Desbloquear «bien» hasta 195 MB) Banco de PDF a Excel, Proteger y Desbloquear (22.16).
- [x] 22.17 [sonnet] (hecha 2026-12-12: familia `pdf-editar` en `scripts/eval/families/pdfeditar.ts` y `run-browser.ts`, `resultados/pdf-editar.json`; Editar, Firmar y Rellenar «bien»; el PDF guardado pierde la contraseña de apertura sin avisar) Banco por interfaz de Editar, Firmar y Rellenar (22.17).
- [x] 22.18 [sonnet] (hecha 2026-12-12: `text-diff` con `~changed` y parche conocido/`applyPatch` en `utilidades.ts`, `rare-table-root.json` para JSON → TOML en `datos.ts`, caso `json-to-excel` en `hojas.ts` (sin correr: falta SheetJS 0.20.3), `scripts/eval/empty-files.ts` con capturas `capturas/vacio-*.png`; el aviso «El archivo está vacío» se ve en las 4 herramientas) Arreglos del banco (22.18).
- [x] 22.18b [sonnet] (hecha 2026-12-12: `copyAudioTrack` devuelve `null` para formatos viejos, `copy-track.test.ts` nuevo, e2e en `legacy-media.spec.ts` con «Original»; banco `formatos-viejos` en «bien») Extraer audio con la opción «Original» y formatos viejos (WMV, MPG, AVI, FLV): `copyAudioTrack` en `src/lib/audio/convert.ts` lanza `unsupportedFormat` sin pasar por el rescate de ffmpeg.wasm; que devuelva `null` para esos formatos y la página convierta. Test unitario, e2e en `legacy-media.spec.ts` con la opción por defecto y volver a correr `formatos-viejos` (hallazgo 8 de `audio-video.md`).

### Bloque D: medición contra fileflect.com y en el celular (D2)
- [x] 22.19 [opus] (hecha 2026-12-12: `.github/workflows/eval-prod.yml` solo `workflow_dispatch`, familias `servidor-oficina`, `servidor-markup`, `servidor-pdfa` y `transcribir` en `scripts/eval/families/produccion.ts`, `hojas.ts` ampliada, `wer.ts` con test; sin lanzar) Workflow `.github/workflows/eval-prod.yml`, **solo `workflow_dispatch`** (sin `push`, `pull_request` ni `schedule`), con una entrada `base_url` que por defecto es `https://fileflect.com`. Corre con Playwright, contra esa URL, las familias del banco que el entorno de la tarea no pudo correr: Hojas de cálculo (Convertir, Unir, Separar, JSON → Excel, Excel → CSV, Excel → JSON), Office → PDF por Gotenberg (Word, Excel, PowerPoint, OpenDocument), Markdown/HTML/EPUB → PDF, PDF a PDF/A (con veraPDF en el runner si se puede instalar con licencia compatible; si no, solo que abra) y Transcribir audio (tiempo, memoria, peso del modelo y WER con 2–3 audios generados). Con cuidado: como mucho 3 archivos por herramienta, uno detrás del otro, sin archivos de más de 20 MB contra el servidor, y respetando los límites diarios del sitio (si responde que se alcanzó el límite, se anota y se sigue). Guarda los JSON y capturas como artefacto de la corrida (`actions/upload-artifact`). Nada de claves: el sitio es público. Documentar en `docs/eval/README.md` cómo lanzarlo (Actions → eval-prod → Run workflow). La tarea no lo lanza.
- [!] 22.20 [sonnet] (esperando que el dueño lance eval-prod; sin corrida posterior a 22.19 al 2026-12-12) Analizar la primera corrida de `eval-prod`: bajar el artefacto con `gh api` (`actions/runs?event=workflow_dispatch`, luego `artifacts`) y calificar esas herramientas en `docs/eval/datos-y-otros.md`, `documentos.md` y `audio-video.md`, con el motivo y la evidencia; si algo sale regular o mal, agregar sus tareas de arreglo a esta fase (antes de 22.28, con etiqueta). Si todavía no hay ninguna corrida de `eval-prod` posterior a 22.19, marcar esta tarea `- [!] (esperando que el dueño lance eval-prod)`, anotarlo en PROGRESS.md y seguir con la siguiente; cuando haya una corrida, volver a ponerla `- [ ]`.
- [x] 22.21 [sonnet] (hecha 2026-12-12: `docs/eval/celular.md` con 5 pruebas, qué anotar y tabla vacía) Lista para probar en el celular (`docs/eval/celular.md`): 5 pruebas en fileflect.com con archivos que el dueño tenga (foto de 12 MP del celular, audio largo, video 1080p, PDF largo a PowerPoint, Markdown grande), qué anotar en cada una (si terminó, cuánto tardó, si la pestaña se cerró o recargó) y una tabla vacía para completar. Corta y en lenguaje simple.
- [!] 22.22 [sonnet] (esperando las pruebas del dueño en el celular: la tabla de `docs/eval/celular.md` está vacía) Volcar en `docs/eval/` los resultados del celular que el dueño anote en `docs/eval/celular.md`. Si la tabla sigue vacía, marcar `- [!] (esperando las pruebas del dueño en el celular)` y seguir.

### Quitar fondo: matting
- [!] 22.23 [opus] (esperando fotos: `tests/fixtures/eval/fondo-reales/` no existe) Banco de fotos reales con máscara (informe 22.23). Solo con fotos que el dueño deje en `tests/fixtures/eval/fondo-reales/` o fotos CC0 con procedencia verificable y anotada; si no hay ≥ 10, marcar `- [!] (esperando fotos)` y seguir.
- [!] 22.24 [opus] (depende de 22.23) Matting en la banda (c3) calibrado (informe 22.24), partida en 2–3 tareas al empezar. Depende de 22.23: si 22.23 está en `[!]`, esta también.

### Cierre
- [x] 22.28 [sonnet] (hecha 2026-12-12: CI `check` en verde en dev, PR 24 en borrador, pendientes del dueño listados en PROGRESS.md; el CI completo corre cuando el dueño marque el PR listo) Verificación final de la Fase 22 (informe 22.28), con las tareas `[!]` listadas en «Pendiente del dueño» de PROGRESS.md.
