const body = `
You don't need a scanner to send a contract, an invoice or a form as a PDF: a good phone photo is enough, as long as it is then straightened and cleaned up. With [Scan document](tool:scan-document) you turn one or several photos of sheets into a single PDF, in your browser, without uploading the photos to any server. This guide explains how to take the photo, how to mark the sheet, which mode to choose, and what to do afterwards if you need searchable text or a smaller file.

## Before the photo: light, background and framing

The result depends more on the photo than on the tool. A few minutes of care save you from redoing the work:

- **A dark, plain background**: put the sheet on a table that contrasts with the paper. That makes it easy to see where the sheet ends when you mark the corners.
- **Good light, no direct flash**: flash leaves a white glare that wipes out the text. Window light is better, as long as your own shadow doesn't fall on the paper.
- **The whole sheet, with a little margin**: all four corners must be visible. If one is missing, the tool can't invent it.
- **Phone as parallel to the paper as you can**: it doesn't have to be perfect, because perspective is corrected afterwards, but the straighter the photo, the sharper the text.
- **One photo per page**, in the order you want them read.

## How to scan, step by step

1. Open [Scan document](tool:scan-document) and drag the photos in, or click to choose them. It accepts JPG, PNG, WEBP, AVIF and HEIC (the iPhone photo format), up to 50 MB each. You can choose several at once: each one becomes a page.
2. When the photo has loaded, you will see it with four circles. **Drag them to the four corners of the sheet**, with the mouse or your finger. You can also select a circle with Tab and move it with the arrow keys (hold Shift for big steps).
3. If you loaded several photos, the buttons **Page 1**, **Page 2**… appear. Pick each one and mark the corners of that photo. Each page keeps its own corners.
4. Under **Mode**, choose how you want the paper to look (the difference is explained below). Under **Page size**, choose **A4**, **Letter** or **Same as the sheet**.
5. Click **Create PDF**. The progress bar moves forward as each page is straightened.
6. When **Your file is ready** appears, with the note “PDF with N pages”, download the result with **Download**. It is named after the first photo, with the \`.pdf\` extension.
7. To scan another document, click **Start over**.

![A photo of a tilted sheet with the four circles used to mark its corners](shot:escanear-documento-esquinas "The circles start near the edges of the photo: drag them to the corners of the sheet, even when it is crooked.")

## Which mode to choose

- **Black and white (text)**: removes shadows and uneven light so the sheet comes out white and the text black, like a photocopy. It is the best choice for contracts, invoices and notes, and the PDF stays small.
- **Greyscale**: keeps the intermediate tones. Use it if there are signatures with a soft stroke, stamps or small photos you don't want to lose.
- **Color**: for documents where color matters, such as a chart or an ID card.

In **Black and white**, anything that isn't strong text can disappear: if your document has a faint stamp or a photo, try **Greyscale** first and compare.

## Marking the corners well

The corners are marked by hand: the tool doesn't detect the sheet on its own. So it pays to place them carefully:

- Put each circle exactly on the corner of the paper, not on the edge of the table or inside the text.
- If the sheet is folded or wrinkled, the correction treats the page as a flat rectangle, so folds may look slightly curved. Smooth the paper before taking the photo.
- **Same as the sheet** keeps the proportions of the box you marked; **A4** and **Letter** fit the page to those sizes.
- Each page is straightened to at most 2400 pixels on its longest side (about 200 dots per inch on an A4 sheet). That is enough to read and to print text; it is not professional scanner resolution.

## After scanning

A scanned PDF is an image of each page, so you may need two more things:

- **Searchable, copyable text**: run the PDF through [OCR scanned PDF](tool:ocr-pdf) (the **Recognize text** button). It adds an invisible text layer on top of the pages, which stay the same. It handles up to 100 pages per PDF and can take a while if the document is long.
- **A smaller file**: if your email or a portal sets a size limit, use [Compress PDF](tool:compress-pdf). The guide [How to reduce the size of a PDF](guide:reduce-pdf-size) explains which level to choose.

If the procedure asks for several documents in one file, scan each one and join the PDFs with [Merge PDF](tool:merge-pdf), as explained in [How to merge several PDFs into one](guide:merge-pdf). If you already have clean images, such as screenshots, you don't need to straighten anything: use [Images to PDF](tool:images-to-pdf).

## If something goes wrong

- **The text comes out cut off**: one corner ended up inside the sheet. Select that page again and move the circle to the edge of the paper.
- **A circle won't move where you want**: the editor doesn't accept positions that make the sides cross or leave a very small quadrilateral. The circles must keep their order: top left, top right, bottom right and bottom left.
- **Black blotches in black and white**: the photo has heavy shadow. Retake it with more even light or try **Greyscale**.
- **A photo won't open**: it may be damaged or not one of the supported image types. A notice with the file name appears; remove it from the list and try again.
- **Pages come out in the wrong order**: the PDF follows the order of the file list. Start over and choose the photos in the right order, or reorder the result with [Organize PDF pages](tool:organize-pdf).

## Summary

- Photograph on a dark background, with good light, no flash and all four corners in view.
- In [Scan document](tool:scan-document), drag the circles to the corners of each page (corners aren't detected automatically).
- **Black and white** for text, **Greyscale** if there are stamps or soft signatures, **Color** if color matters.
- The resulting PDF is made of images: use [OCR scanned PDF](tool:ocr-pdf) to make the text searchable and [Compress PDF](tool:compress-pdf) if it is too big.
- Everything happens in your browser: the photos are never uploaded to a server.
`;

export default body;
