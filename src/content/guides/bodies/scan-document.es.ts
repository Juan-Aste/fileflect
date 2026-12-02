const body = `
No hace falta un escáner para mandar un contrato, una factura o un formulario en PDF: una foto bien hecha con el celular alcanza, si después se endereza y se limpia. Con [Escanear documento](tool:scan-document) conviertes una o varias fotos de hojas en un solo PDF, en el navegador y sin subir las fotos a ningún servidor. Esta guía explica cómo sacar la foto, cómo marcar la hoja, qué modo elegir y qué hacer después si necesitas buscar texto en el PDF o reducir su peso.

## Antes de la foto: luz, fondo y encuadre

El resultado depende más de la foto que de la herramienta. Unos minutos de cuidado ahorran repetir el trabajo:

- **Fondo oscuro y liso**: apoya la hoja sobre una mesa que contraste con el papel. Así es fácil ver dónde termina la hoja al marcar las esquinas.
- **Buena luz, sin flash directo**: el flash deja un reflejo blanco que borra el texto. Mejor la luz de una ventana, sin que tu sombra caiga sobre el papel.
- **La hoja entera, con algo de margen**: que se vean las cuatro esquinas. Si falta una, la herramienta no puede inventarla.
- **Celular lo más paralelo posible al papel**: no hace falta que quede perfecto, porque la perspectiva se corrige después, pero cuanto más recta la foto, más nítido el texto.
- **Una foto por página**, en el orden en que quieres leerlas.

## Cómo escanear paso a paso

1. Abre [Escanear documento](tool:scan-document) y arrastra las fotos, o pulsa para elegirlas. Acepta JPG, PNG, WEBP, AVIF y HEIC (el formato de las fotos del iPhone), de hasta 50 MB cada una. Puedes elegir varias a la vez: cada una será una página.
2. Cuando la foto termine de cargar, verás la imagen con cuatro círculos. **Arrástralos a las cuatro esquinas de la hoja**, con el mouse o el dedo. También puedes elegir un círculo con Tab y moverlo con las flechas del teclado (con Mayús, de a pasos grandes).
3. Si cargaste varias fotos, aparecen los botones **Página 1**, **Página 2**… Elige cada uno y marca las esquinas de esa foto. Las esquinas de cada página se guardan por separado.
4. En **Modo**, elige cómo quieres que se vea el papel (más abajo se explica la diferencia). En **Tamaño de página**, elige **A4**, **Carta** o **Del tamaño de la hoja**.
5. Pulsa **Crear PDF**. La barra de progreso avanza mientras se endereza cada página.
6. Cuando aparezca **Tu archivo está listo**, con el aviso «PDF con N páginas», descarga el resultado con **Descargar**. Se llama como la primera foto, con la extensión \`.pdf\`.
7. Para escanear otro documento, pulsa **Empezar de nuevo**.

![Una foto de una hoja inclinada con los cuatro círculos para marcar sus esquinas](shot:escanear-documento-esquinas "Los círculos empiezan cerca de los bordes de la foto: arrástralos hasta las esquinas de la hoja, aunque esté torcida.")

## Qué modo elegir

- **Blanco y negro (texto)**: limpia las sombras y la luz despareja para que la hoja quede blanca y el texto negro, como una fotocopia. Es lo mejor para contratos, facturas y apuntes, y además el PDF pesa poco.
- **Escala de grises**: conserva los tonos intermedios. Conviene si hay firmas con trazo suave, sellos o fotos pequeñas que no quieres perder.
- **Color**: para documentos donde el color importa, como un gráfico o un carnet.

Con **Blanco y negro** lo que no sea texto muy marcado puede desaparecer: si tu documento tiene un sello tenue o una foto, prueba antes con **Escala de grises** y compara.

## Marcar bien las esquinas

Las esquinas se marcan a mano: la herramienta no detecta la hoja por su cuenta. Por eso conviene ajustarlas con cuidado:

- Pon cada círculo justo en la esquina del papel, no en el borde de la mesa ni dentro del texto.
- Si la hoja está doblada o arrugada, la corrección trata la página como un rectángulo plano, así que los dobleces pueden verse algo curvos. Alisa el papel antes de la foto.
- **Del tamaño de la hoja** respeta las proporciones del cuadro que marcaste; **A4** y **Carta** ajustan la página a esas medidas.
- Cada página se endereza hasta un máximo de 2400 píxeles en su lado más largo (unos 200 puntos por pulgada en un A4). Es suficiente para leer y para imprimir texto; no es resolución de escáner profesional.

## Después de escanear

Un PDF escaneado es una imagen de cada página, así que dos cosas pueden hacer falta:

- **Poder buscar y copiar el texto**: pasa el PDF por [OCR de PDF escaneado](tool:ocr-pdf) (botón **Reconocer texto**). Agrega una capa de texto invisible sobre las páginas, que quedan igual. Procesa hasta 100 páginas por PDF y puede tardar si el documento es largo.
- **Que pese menos**: si el correo o un portal te pone un límite, usa [Comprimir PDF](tool:compress-pdf). La guía [Cómo reducir el peso de un PDF](guide:reduce-pdf-size) explica qué nivel elegir.

Si el trámite pide varios documentos en un solo archivo, escanea cada uno y une los PDF con [Unir PDF](tool:merge-pdf), como explica [Cómo unir varios PDF en uno solo](guide:merge-pdf). Si ya tienes imágenes limpias, como capturas de pantalla, no necesitas enderezar nada: usa [Imágenes a PDF](tool:images-to-pdf).

## Si algo sale mal

- **El texto sale cortado**: alguna esquina quedó dentro de la hoja. Vuelve a elegir esa página y mueve el círculo hasta el borde del papel.
- **El círculo no se mueve hasta donde quieres**: el editor no acepta posiciones que crucen los lados o dejen un cuadrilátero demasiado chico. Los círculos deben conservar el orden: superior izquierda, superior derecha, inferior derecha e inferior izquierda.
- **Hay manchas grises en blanco y negro**: la foto tiene mucha sombra. Repite la foto con luz más pareja o prueba **Escala de grises**.
- **Una foto no se abre**: puede estar dañada o no ser una imagen de las admitidas. Aparece un aviso con el nombre del archivo; quítalo de la lista y vuelve a probar.
- **Las páginas salen en otro orden**: el PDF sigue el orden de la lista de archivos. Empieza de nuevo y elige las fotos en el orden correcto, o ordena el resultado con [Ordenar páginas de PDF](tool:organize-pdf).

## Resumen

- Foto sobre fondo oscuro, con buena luz, sin flash y con las cuatro esquinas a la vista.
- En [Escanear documento](tool:scan-document), arrastra los círculos a las esquinas de cada página (las esquinas no se detectan solas).
- **Blanco y negro** para texto, **Escala de grises** si hay sellos o firmas suaves, **Color** si el color importa.
- El PDF resultante son imágenes: usa [OCR de PDF escaneado](tool:ocr-pdf) para poder buscar texto y [Comprimir PDF](tool:compress-pdf) si pesa demasiado.
- Todo ocurre en tu navegador: las fotos no se suben a ningún servidor.
`;

export default body;
