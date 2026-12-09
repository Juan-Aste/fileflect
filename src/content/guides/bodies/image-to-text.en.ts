const body = `
A screenshot of an email, a photo of an invoice or a page from a book contains text you cannot copy: to your phone or browser it is just a picture. Optical character recognition (OCR) reads it and gives it back as text. With [Image to text (OCR)](tool:image-to-text) you do it in your browser, without uploading the image to any server. This guide covers the steps, which photos work well, how to check for typical mistakes and what to do if what you have is a scanned PDF.

## Which photos work well (and which do not)

OCR gets almost everything right when the text is printed, sharp, straight and has good contrast. It struggles more with:

- **Handwriting**: the engine is built for printed text. Expect many errors with handwriting.
- **Blurry, tilted or dark photos**: if the sheet is at an angle, the text is read worse. Retake the photo straight on, with even light.
- **Small or low-resolution text**: a heavily shrunk screenshot loses the details that tell an "e" from a "c". If you can, take the screenshot at full size.
- **Busy backgrounds or text over photos**: the text blends into the background.

If your picture is of a paper sheet taken with a phone, it helps to straighten it first with [Scan document](tool:scan-document), as explained in [How to scan a document with your phone](guide:scan-document).

## How to get the text out of an image, step by step

1. Open [Image to text (OCR)](tool:image-to-text) and drag the images in, or click to choose them. It accepts JPG, PNG, WEBP, BMP, GIF, TIFF, HEIC (the format of iPhone photos) and AVIF, up to 50 MB each. You can choose several at once.
2. Under **Language of the text**, pick the language the text is written in: Spanish, English, Portuguese, French or Simplified Chinese. The page's own language is preselected. Choosing correctly matters: with the wrong language, accents and letters such as "ñ" come out wrong.
3. Click **Extract text**. The first time, the language model (2 to 4 MB, from our own site) is downloaded and kept in your browser; after that it starts right away.
4. When it finishes you will see a **Preview** with the text. Click **Copy** to put it on the clipboard, or download the \`.txt\` file, which is named after the image.
5. If you chose several images, you get one \`.txt\` file per image, which you can download together as a ZIP.

![The text extracted from an image, with the button to copy it](shot:imagen-a-texto-resultado "The result appears in the Preview: copy it or download it as a .txt file.")

## Check the result

No OCR is perfect, so check the text before you use it, especially if it matters:

- **Low-confidence warning**: if the engine is unsure (below 60%), the tool says so ("Low confidence"). It usually means the image is blurry or tilted: improve the photo and try again.
- **Typical mistakes**: it easily confuses "0" and "O", "1", "l" and "I", and "rn" with "m". Check figures, codes, emails and account numbers carefully.
- **Line breaks**: the text comes out line by line, as in the image. If you want a continuous paragraph, you will have to join the lines by hand.
- **Columns and tables**: the engine reads text, not structure. A table comes out as lines of text; for tables in a PDF there is [PDF to Excel](tool:pdf-to-excel).

## If what you have is a scanned PDF

A scanned PDF is an image of each page. With [OCR scanned PDF](tool:ocr-pdf) you can:

1. Upload the PDF (up to 100 MB and 100 pages).
2. Pick the language and, under **Result**, **Searchable PDF** or **Text only (.txt)**.
3. Leave **Leave pages that already have text as they are** ticked if the PDF mixes scanned pages with pages that are already text: only the pages that need it are recognized.
4. Click **Recognize text**. Each page takes a few seconds, so a long document takes a while; do not close the tab.

The searchable PDF downloads with the suffix \`-ocr.pdf\`. Pages look the same as before, with an invisible text layer on top: you can search and copy, but the appearance does not change. If that box is ticked and every page of the PDF already has text, the tool tells you it is already searchable.

## Tips for a better result

- **One language at a time**: the tool recognizes with one language at a time. If the text mixes two, pick the main one and check the words in the other.
- **Very large images**: if the longest side is over 4000 pixels, the image is shrunk before it is read; there is no need to make it bigger.
- **One photo per page**: if you photograph an open book, shoot each page separately so the text does not curve near the spine.
- **Light text on a dark background**: it can be read, but with more errors; if you can, use the version with dark text on a light background, which the engine handles best.

## Privacy

Recognition happens on your device. Only the OCR engine and the model of the language you choose are downloaded from our site; images and PDFs are never uploaded to a server.

## Summary

- OCR works best on printed, sharp, straight, well-lit text; handwriting gives poor results.
- In [Image to text (OCR)](tool:image-to-text), pick the right language and click **Extract text**; copy or download the \`.txt\`.
- Check figures, codes and names: a low-confidence warning means the image is worth retaking.
- For a scanned PDF, use [OCR scanned PDF](tool:ocr-pdf) and choose **Searchable PDF**.
- Everything is processed in your browser: nothing is uploaded to a server.
`;

export default body;
