const body = `
Una captura de un correo, la foto de una factura o la página de un libro tienen texto que no puedes copiar: para el celular o el navegador es solo una imagen. El reconocimiento óptico de caracteres (OCR) lo lee y lo devuelve como texto. Con [Imagen a texto (OCR)](tool:image-to-text) lo haces en tu navegador, sin subir la imagen a ningún servidor. Esta guía explica los pasos, qué fotos funcionan bien, cómo revisar los errores típicos y qué hacer si lo que tienes es un PDF escaneado.

## Qué fotos funcionan bien (y cuáles no)

El OCR acierta casi todo cuando el texto es impreso, nítido, recto y con buen contraste. Falla más con:

- **Letra manuscrita**: el motor está pensado para texto impreso. Con letra a mano espera muchos errores.
- **Fotos borrosas, torcidas o con poca luz**: si la hoja está inclinada, el texto se lee peor. Vuelve a sacar la foto de frente y con luz pareja.
- **Texto pequeño o de baja resolución**: una captura muy reducida pierde los detalles que distinguen una «e» de una «c». Si puedes, toma la captura a tamaño completo.
- **Fondos con dibujos o letra sobre fotos**: el texto se confunde con el fondo.

Si tu foto es de una hoja de papel hecha con el celular, conviene enderezarla antes con [Escanear documento](tool:scan-document), como explica [Cómo escanear un documento con el celular](guide:scan-document).

## Cómo sacar el texto de una imagen paso a paso

1. Abre [Imagen a texto (OCR)](tool:image-to-text) y arrastra las imágenes, o pulsa para elegirlas. Acepta JPG, PNG, WEBP, BMP, GIF, TIFF, HEIC (el formato de las fotos del iPhone) y AVIF, de hasta 50 MB cada una. Puedes elegir varias a la vez.
2. En **Idioma del texto**, elige el idioma en el que está escrito: español, inglés, portugués, francés o chino simplificado. Por defecto aparece el idioma de la página. Elegir bien el idioma importa: con el idioma equivocado, las tildes y las letras como la «ñ» salen mal.
3. Pulsa **Extraer texto**. La primera vez se descarga el modelo del idioma (de 2 a 4 MB, desde nuestro propio sitio) y queda guardado en tu navegador; las siguientes veces empieza enseguida.
4. Cuando termine, verás una **Vista previa** con el texto. Pulsa **Copiar** para llevarlo al portapapeles o descarga el archivo \`.txt\`, que se llama como la imagen.
5. Si elegiste varias imágenes, recibes un archivo \`.txt\` por imagen, que puedes bajar todos juntos en un ZIP.

![El texto extraído de una imagen, con el botón para copiarlo](shot:imagen-a-texto-resultado "El resultado aparece en la Vista previa: puedes copiarlo o descargarlo como archivo .txt.")

## Revisar el resultado

Ningún OCR es perfecto, así que revisa antes de usar el texto, sobre todo si es un dato importante:

- **Aviso de confianza baja**: si el motor no está seguro (menos de 60 %), la herramienta lo avisa («Confianza baja»). Suele significar que la imagen está borrosa o torcida: mejora la foto y repite.
- **Errores típicos**: confunde con facilidad «0» y «O», «1», «l» e «I», y «rn» con «m». Revisa con cuidado cifras, códigos, correos y números de cuenta.
- **Saltos de línea**: el texto sale línea por línea, como estaba en la imagen. Si quieres un párrafo seguido, tendrás que unir las líneas a mano.
- **Columnas y tablas**: el motor lee el texto, no la estructura. Una tabla sale como líneas de texto; para tablas en PDF existe [PDF a Excel](tool:pdf-to-excel).

## Si lo que tienes es un PDF escaneado

Un PDF escaneado es una imagen de cada página. Con [OCR de PDF escaneado](tool:ocr-pdf) los pasos son:

1. Sube el PDF (hasta 100 MB y 100 páginas).
2. Elige el idioma y, en **Resultado**, **PDF con texto buscable** o **Solo el texto (.txt)**.
3. Deja marcada la casilla **Dejar como están las páginas que ya tienen texto** si el PDF mezcla páginas escaneadas con páginas que ya son texto: así solo se reconocen las que lo necesitan.
4. Pulsa **Reconocer texto**. Cada página tarda unos segundos, así que un documento largo lleva su tiempo; no cierres la pestaña.

El PDF con texto buscable se descarga con el sufijo \`-ocr.pdf\`. Las páginas se ven igual que antes, con una capa de texto invisible encima: puedes buscar y copiar, pero la apariencia no cambia. Si dejaste marcada esa casilla y todas las páginas del PDF ya tienen texto, la herramienta te avisa de que ya es buscable.

## Consejos para mejorar el resultado

- **Un solo idioma por vez**: la herramienta reconoce con un idioma a la vez. Si el texto mezcla dos, elige el que predomina y revisa las palabras del otro.
- **Imágenes muy grandes**: si el lado más largo pasa de 4000 píxeles, la imagen se reduce antes de leerla; no hace falta que la hagas más grande.
- **Una foto por página**: si fotografías un libro abierto, saca cada página por separado para que el texto no quede curvo en el centro.
- **Texto claro sobre fondo oscuro**: puede leerse, pero con más errores; si puedes, usa la versión con letra oscura sobre fondo claro, que es la que el motor maneja mejor.

## Privacidad

El reconocimiento ocurre en tu dispositivo. Solo se descarga, desde nuestro sitio, el motor de OCR y el modelo del idioma que elijas; las imágenes y los PDF no se suben a ningún servidor.

## Resumen

- OCR funciona mejor con texto impreso, nítido, derecho y con buena luz; la letra manuscrita da malos resultados.
- En [Imagen a texto (OCR)](tool:image-to-text), elige el idioma correcto y pulsa **Extraer texto**; copia o descarga el \`.txt\`.
- Revisa cifras, códigos y nombres: el aviso de confianza baja indica una imagen que conviene repetir.
- Para un PDF escaneado, usa [OCR de PDF escaneado](tool:ocr-pdf) y elige **PDF con texto buscable**.
- Todo se procesa en tu navegador: nada se sube a un servidor.
`;

export default body;
