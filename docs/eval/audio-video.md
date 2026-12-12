# Evaluación de Audio, video y subtítulos (tarea 21.3d)

Fecha: 2026-12-11. Es investigación: no se cambió el código del sitio. La evidencia sale de:

- `docs/eval/resultados/audio.json` (54 casos en Chromium contra el sitio compilado: Convertir a MP3 y a M4A, Recortar 25 %–75 %, Ajustar a mono y 22,05 kHz, Normalizar por pico y Unir, con 10 archivos) y `video.json` (70 casos: Convertir a MP4, Extraer audio, Comprimir, Recortar, Video a GIF, Cambiar velocidad ×2 y Unir, con 11 archivos). La validación es el `ffmpeg`/`ffprobe` del sistema: decodifica toda la salida y compara duración, pistas, canales y frecuencia; cualquier aviso de ffmpeg invalida el caso.
- `docs/eval/resultados/subtitulos.json` (60 casos en Node: convertir a SRT, VTT, ASS y SSA y sincronizar por desfase y por fps, con 8 archivos).
- El código (`src/lib/audio/*`, `src/lib/video/*`, `src/lib/legacy-media/*`, `src/lib/subtitle/*`, `src/lib/transcribe/*`) y los e2e `audio-tools`, `video-tools`, `subtitle-tools` y `transcribe`.
- Archivos de prueba: los que arma `scripts/eval/fixtures.ts` y `scripts/eval/media.ts` (el WAV de 10 min y el MP4 1080p de 30 s se generan con ffmpeg en cada corrida y no se suben) y los rotos de `tests/fixtures/eval/`.

Escala (la misma de 21.3a–c): **bien** = hace lo que promete con archivos comunes, grandes y raros y falla con un mensaje claro; **regular** = funciona pero con una limitación concreta y comprobable; **mal** = falla o se vuelve inusable en un caso realista; **sin medir** = el banco no la cubre (se dice qué hay y qué falta).

Caveats generales: los videos y audios sanos son sintéticos (tonos, barras de color, el 1080p es un patrón de prueba), no grabaciones reales de celular; **no se mide calidad percibida** (no hay VMAF, PSNR ni comparación auditiva), solo que decodifica y que las propiedades son las esperadas. La memoria es el pico de todos los procesos de Chromium de escritorio en un contenedor; sirve para comparar, no como medida absoluta, y **no se midió en un celular**. El banco corrió con la interfaz en inglés, así que los mensajes del JSON están en inglés; los textos en español salen de `messages/es.json` y no se releyeron uno por uno. Los mensajes por archivo roto son los mismos de las otras familias.

## Resumen

| Herramienta | Calificación | Motivo en una línea |
|---|---|---|
| Convertir audio (`audio-converter`) | bien | 10/10 archivos sanos válidos hacia MP3 y M4A; WAV de 10 min → MP3 en 11 s; rotos con mensaje claro (un caso engañoso, hallazgo 4) |
| Recortar audio (`trim-audio`) | bien | Duración exacta (1,00 s de 2,00 s); WAV de 10 min → 5 min en 6,4 s, pero +622 MB de memoria (hallazgo 2) |
| Ajustar audio (`adjust-audio`) | bien | Mono y 22,05 kHz exactos en todos los formatos; WAV de 10 min en 4,7 s |
| Normalizar audio (`normalize-audio`) | bien (con reserva) | Válido en todos; el silencio da «there's nothing to normalize»; WAV de 10 min usa **+1,14 GB** (hallazgo 2) |
| Unir audio (`join-audio`) | bien | 5/5 uniones con formatos mezclados dan 1 salida válida de la suma de duraciones |
| Convertir video (`video-converter`) | bien | MP4, WebM, MKV, rotado y sin audio → MP4 válidos; 1080p de 30 s en 4,2 s y +710 MB |
| Extraer audio de video (`extract-audio-from-video`) | bien | Salida válida (M4A, OGG Opus o Vorbis según el origen) en 0,6–0,7 s; sin pista de audio da mensaje claro |
| Comprimir video (`compress-video`) | regular → bien cuando se mida un video real (22.3 y 22.13 arreglan lo que midió el banco) | 1080p de 30 s: −88 % en 12,8 s (+708 MB); los videos que ya pesan poco ya no salen más grandes: la página devuelve el original (22.3) y el bitrate pide como mucho una parte del original (22.13, hallazgo 1); falta medir un video real de baja tasa |
| Recortar video (`trim-video`) | bien (con reserva) | Duración correcta; en un MKV y un WebM de 60 fps ffmpeg avisa «non monotonically increasing dts» (hallazgo 3) |
| Video a GIF (`video-to-gif`) | bien | GIF válido con las proporciones del video (también rotado); 30 s de 1080p → 5 s de GIF por defecto, 0,56 MB en 3,3 s |
| Cambiar velocidad (`change-video-speed`) | bien (con reserva) | ×2 correcto en 1080p (10 s, +427 MB); mismo aviso de dts en un WebM de 60 fps (hallazgo 3) |
| Unir videos (`join-videos`) | bien | MP4 + WebM → MP4 de la suma de duraciones; 1080p de 30 s + otro: 15 s y **+942 MB** |
| Convertir subtítulos (`subtitle-converter`) | bien | 28/28 conversiones válidas (4 formatos, uno grande, uno Latin-1, uno con superposición); 50.000 subtítulos en ~0,35 s; avisa cuándo pierde estilos |
| Sincronizar subtítulos (`subtitle-sync`) | bien | Desfase y 25 → 23,976 fps exactos; conserva el formato; 50.000 subtítulos en 0,3 s |
| Transcribir audio (`audio-to-text`) | sin medir | Whisper en el navegador (modelo descargado); 4 e2e; sin medición de calidad (WER) ni de tiempo (hallazgo 5) |
| Escuchar (`text-to-speech`) | sin medir | Voces del navegador; la «Voz IA (nube)» necesita clave; sin banco |
| Formatos viejos (AVI, WMV, FLV, 3GP, AMR…) | bien | Fase 22.14 y 22.18b: WMV, MPG, AVI, FLV, 3GP y WMA → MP4 o MP3 válidos en 2–4 s (6 s de clip, +165–305 MB); un AVI de 720p y 60 s (60 MB) → MP4 de 22 MB en 54 s, +564 MB. «Extraer audio» con la opción por defecto (Original) en WMV, MPG, AVI y FLV ahora convierte a MP3 (hallazgo 8, arreglado en 22.18b) |

## Hallazgos concretos, lo más urgente primero

Nada salió **mal**: ninguna salida corrupta ni cuelgue con un archivo sano, y todos los archivos rotos o vacíos muestran un mensaje legible (los vacíos los frena el selector antes del motor).

### 1. Comprimir video agranda los videos chicos o que ya están comprimidos (regular)
- `video.json`, Comprimir con valores por defecto: `video.webm` 21,8 KB → 51,7 KB (**+137 %**), `video-rotated.mp4` +127 %, `video.mkv` 15,5 KB → 54,3 KB (**+252 %**), `video-no-audio.webm` +62 %, `video-60fps.webm` +3 %; `video.mp4` solo −4 %. El único que achica de verdad es el de 1080p: 48,6 MB → 5,6 MB (**−88 %**, pasa a 720p, 12,8 s, +708 MB).
- Causa por el código: mediabunny elige un bitrate por resolución y códec (`videoQualities` high/medium/low en `src/lib/video/options.ts`); un clip de prueba de 320×240 y 2 s pesa unos 10 KB/s, menos que lo que el codificador pide, y al recodificar sube. Es un caso extremo del banco (clips sintéticos de 15–22 KB), **no se midió con videos reales de baja tasa** (una descarga de redes sociales ya comprimida, por ejemplo).
- Lo que ya hace bien: `CompressVideoTool.tsx:91–96` compara tamaños y, si el resultado no es más chico, muestra el aviso «notSmaller» en vez de «reducido»; pero igual ofrece el archivo más grande para descargar. Candidato barato: devolver el original (como Comprimir imagen, que lo hace) o ajustar el bitrate al del origen.

**Arreglado (22.3 y 22.13, 2026-12-12).** 22.3: si el resultado no es más chico y no hay recorte, se devuelve el original. 22.13: el bitrate del codificador es `min(preset de mediabunny, k × bitrate del original × píxeles de salida / píxeles de origen)`, con k = 0,8 / 0,5 / 0,3 (alta / media / baja) y piso de 150 kbps (`cappedVideoBitrate` en `src/lib/video/options.ts`, usado en `convert.ts`; el bitrate del original sale de `computePacketStats(100)`). Si el preset ya es menor o no se conoce el bitrate, queda el preset de siempre. Banco `video` vuelto a correr (Chromium): ninguna salida de Comprimir es mayor que la entrada (`video.mp4` −4 %, `large-1080p-30s.mp4` 48,6 → 5,6 MB, −88 %; los clips sintéticos de 1–2 s devuelven el original, −0 %). **No medido**: un video real de baja tasa con licencia libre (el entorno de la tarea no puede bajar videos; queda para la prueba del celular de 22.21). Los tests de `cappedVideoBitrate` están en `options.test.ts`.

### 2. Memoria con audio y video largos (observación, riesgo en celulares)
- WAV de 10 min (106 MB): Normalizar **+1.143 MB** (11,7 s), Recortar +622 MB (6,4 s), Convertir a MP3 +258 MB (11,2 s), Ajustar +186 MB. MP4 1080p de 30 s: Unir **+942 MB**, Convertir +710 MB, Comprimir +708 MB, Video a GIF +673 MB.
- Es el costo de decodificar a PCM float en memoria (`planarData` en `src/lib/audio/convert.ts`) y de los marcos de video; los topes son 2 h por video (`MAX_VIDEO_SECONDS`) y 300 cuadros de GIF. Un WAV de una hora llegaría a varios GB: **no medido, extrapolado**; falta probar con un celular real y con la duración máxima. No hay evidencia de que falle, solo de que pesa.

### 3. Dos avisos de ffmpeg en timestamps
- `change-video-speed` con `video-60fps.webm` y `trim-video` con `video.mkv` produjeron salidas que decodifican, pero ffmpeg avisa «Application provided invalid, non monotonically increasing dts to muxer in stream 0» (el banco las marca `valid: false` por regla). Son clips de 1–2 s: el aviso sugiere una marca de tiempo repetida en el primer o último cuadro. No se miró si la imagen o el sonido quedan afectados (no hay comparación cuadro a cuadro); falta reproducirlo con un clip real de 60 fps y un MKV de pantalla.

### 4. Un mensaje engañoso con M4A cortado (arreglado en la Fase 22.5, 2026-12-11)
- **Después del arreglo:** `src/lib/audio/mp4.ts` (`isIncompleteMp4`) mira las cajas de primer nivel y, si falta una `moov` completa, el mensaje es «dañado o incompleto» en vez de «sin pista de audio» (test unitario con `audio-truncated.m4a` y e2e de Convertir audio). No se volvió a correr el banco de navegador completo de audio (~25 min); lo cubre el e2e. Lo que sigue es el hallazgo original.
- `audio-truncated.m4a` muestra «This file has no audio track.» en las 6 herramientas (en español, «No tiene pista de audio»): el archivo sí tenía audio, está cortado. Los otros cortados (AIFF, MP4) dicen «dañado o incompleto». Es un mensaje equivocado, no un cuelgue.
- `not-audio.mp3` (texto con extensión .mp3) dice «This format can't be converted this way» (correcto pero técnico). Con archivos rotos, Recortar tarda 20 s en el banco porque espera los campos de tiempo que nunca aparecen; la página ya mostró el mensaje en menos de 0,5 s.

### 5. Transcribir audio: sin medición de calidad ni de tiempo
- Usa Whisper en el navegador; el modelo se descarga al primer uso y tiene tope de **30 minutos** por audio (`MAX_TRANSCRIBE_SECONDS`, `model.ts:74`); los e2e cubren TXT, SRT y VTT, un modelo «preciso» con 36 s de español en dos ventanas, la descarga fallida y archivos que no son audio. La red del entorno está bloqueada, así que no se pudo bajar el modelo: **no hay WER, tiempo por minuto de audio ni memoria** medidos. Es lo que más se parece a la voz IA que se sacó en 21.1 (descarga grande): verificar cuánto pesa el modelo y si el sitio lo avisa antes de bajarlo.

### 6. Formatos viejos (ffmpeg.wasm): medidos en la Fase 22.14
- Banco `formatos-viejos` (`docs/eval/resultados/formatos-viejos.json`, 22 casos en Chromium; archivos generados con ffmpeg, no se suben): WMV, MPEG-1, AVI, FLV y 3GP de 6 s y un WMA, más un AVI de 1280×720 y 60 s (60 MB). Todo lo que se corrió con ffmpeg.wasm dio una salida válida (ffmpeg decodifica sin avisos, duración y tamaño de imagen iguales, audio presente):
  - Convertir video → MP4: 3–4 s por clip de 6 s (+200–305 MB); el AVI grande tardó 54 s con **+564 MB** (el límite de 20 minutos no se probó).
  - Recortar 25–75 % (WMV y AVI): 3,0–3,1 s correctos. Extraer audio → MP3 y Convertir audio (WMA) → MP3: 1–2 s, bien.
  - Archivo que no es video con extensión `.wmv`: mensaje «This format can't be converted this way.» (claro, aunque genérico).
- El punto de la reserva está en el hallazgo 8.

### 7. Convertir a MP3 siempre sale a 44,1 kHz (por diseño, menor)
- Un WAV, MP3, M4A o AIFF de 22,05 kHz sale como MP3 de **44.100 Hz** (`audioPlan` fija `sampleRate: 44100` para MP3), y a M4A conserva los 22,05 kHz. No es un error: es el formato MP3 estándar y se puede cambiar con «Ajustar audio» (verificado: mono y 22,05 kHz exactos). Solo hay que saber que el archivo sube de frecuencia sin ganar calidad.

## Detalle por herramienta

### Audio
- **Convertir**: audio de 2 s (WAV, MP3, M4A, AIFF de 24 bits, silencio) → MP3 en 0,7–0,9 s y → M4A en 0,7–1,0 s; todos válidos, con los canales y la duración del origen. WAV de 10 min (44,1 kHz estéreo) → MP3 de 13,7 MB en 11,2 s.
- **Recortar** (25 %–75 %): 1,00 s de 2,00 s, conservando el formato (WAV sigue WAV, AIFF sigue AIFF, MP3 sigue MP3); 10 min → 5 min en 6,4 s. **Ajustar** (mono, 22,05 kHz): 0,7–1,0 s con los archivos chicos y 4,7 s con el WAV de 10 min, exacto. **Normalizar** (pico): válido en todos; con `silence.wav` (silencio, 8 kHz) la página muestra «The audio is silent: there's nothing to normalize».
- **Unir** (+ `audio.mp3`): una sola salida de la suma de duraciones en ~1 s; con AIFF, silencio y M4A, frecuencias mezcladas, sale a 44,1 kHz.
- **Rotos y vacíos**: AIFF cortado «dañado o incompleto»; M4A cortado «sin pista de audio» (hallazgo 4); texto con extensión .mp3 «no se puede convertir así»; WAV vacío «El archivo está vacío».

### Video
- **Convertir a MP4**: WebM, MKV, MP4 rotado y WebM sin audio (y a 60 fps) válidos con códec h264/aac y duración exacta; 1080p de 30 s → 46 MB en 4,2 s (el MP4 de origen se recodifica). **Extraer audio**: M4A desde MP4, OGG Opus desde WebM, OGG Vorbis desde MKV; WebM sin pista de audio → «This file has no audio track.» (correcto).
- **Recortar** (25 %–75 %, exacto): 1,0 s de 2,0 s; 1080p de 30 s → 15 s en 8,6 s. **Video a GIF** (por defecto): conserva la proporción y el giro; el GIF por defecto de un video de 30 s dura 5 s (480×270), 0,56 MB en 3,3 s. **Cambiar velocidad** ×2: 1,02 s de 2 s; el 1080p de 30 s pasa a 15 s en 10,1 s y pesa 22 MB (más que Comprimir).
- **Unir** (+ `video.webm`): MP4 de 4,03 s a 320×240 con audio (el WebM sin audio queda silencioso, el vertical con bandas, por e2e); 1080p de 30 s + otro: 15,2 s y 22,6 MB.
- **Rotos**: MP4 cortado «dañado o incompleto», texto con extensión .mp4 «no se puede convertir así», MP4 vacío «El archivo está vacío» (frenado por el selector).

### Subtítulos
- 28 conversiones (SRT, VTT, ASS y SSA hacia los cuatro formatos, y además con un SRT de 50.000 subtítulos, uno en Latin-1 y `rare-overlap.vtt` con cuadros superpuestos): todas válidas y con el mismo número de subtítulos; al pasar a un formato más pobre «pierde estilos (avisa)» (el sitio muestra el aviso). Un SRT de **50.000 subtítulos (4,6 MB)** se convierte en 0,35 s.
- Sincronizar: desfase de 1.500 ms exacto y conserva el formato; 25 → 23,976 fps escala los tiempos (62,003 → 59,463 s en el último inicio del ejemplo). Los tres archivos rotos (cortado, basura, vacío) dan `invalidData` en 0 ms.
- Límites del banco: validador propio (cuenta subtítulos y compara tiempos), no un reproductor real; el e2e comprueba que el parser de WebVTT del navegador lee la salida, y que Windows-1252 sale en UTF-8 ; falta probar subtítulos reales con `\an8`, etiquetas HTML y ASS con fuentes y capas complejas (se pierden por diseño al pasar a SRT/VTT).

## Para el dueño y para 21.6 / Fase 22
- Nada urgente. Lo único **regular** es Comprimir video con videos que ya pesan poco (hallazgo 1), que además es una de las pocas herramientas que compite con las de pago.
- Candidatos baratos: que Comprimir video devuelva el original si el resultado no es más chico (como Comprimir imagen), corregir el mensaje del M4A cortado (hallazgo 4) y mirar los dos avisos de timestamps con un clip real (hallazgo 3).
- A medir antes de decidir nada más: memoria con audio de 1 hora y video de 1080p largo en un celular real, Transcribir audio (WER, tiempo y tamaño del modelo) y el camino de ffmpeg.wasm para AVI/WMV/FLV.
- Para 21.6: Comprimir video es la única candidata a alternativa; comparar el bitrate objetivo y la tasa de compresión de mediabunny/WebCodecs contra ffmpeg.wasm (los builds con x264 son GPL: **no usarlos sin aprobación del dueño**) y contra codificadores con licencia permisiva; con el banco actual el 1080p de 30 s (patrón sintético) sirve de línea base.

### 8. Extraer audio: la opción «original» falla con formatos viejos (regular)
- Con la opción por defecto («Original»), «Extraer audio» da «This format can't be converted this way.» en WMV, MPG, AVI y FLV, pero con MP3 elegido los mismos archivos salen bien. Causa: `copyAudioTrack` (`src/lib/audio/convert.ts`, ~línea 399) lanza `unsupportedFormat` apenas mediabunny no abre el archivo, sin pasar por el rescate de ffmpeg.wasm que sí usan `convertAudio` y `openAudio`. 3GP funciona porque mediabunny lo lee. **Arreglado en 22.18b**: la copia devuelve `null` para formatos viejos y la página convierte a MP3; el banco `formatos-viejos` da ahora «bien» en los cuatro (3GP sigue copiándose como M4A).
