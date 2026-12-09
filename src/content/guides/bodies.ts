import type { Locale } from "@/i18n/routing";
import csvVsExcelEn from "./bodies/csv-vs-excel.en";
import csvVsExcelEs from "./bodies/csv-vs-excel.es";
import csvVsExcelFr from "./bodies/csv-vs-excel.fr";
import csvVsExcelPt from "./bodies/csv-vs-excel.pt";
import csvVsExcelZh from "./bodies/csv-vs-excel.zh";
import heicToJpgEn from "./bodies/heic-to-jpg.en";
import heicToJpgEs from "./bodies/heic-to-jpg.es";
import heicToJpgFr from "./bodies/heic-to-jpg.fr";
import heicToJpgPt from "./bodies/heic-to-jpg.pt";
import heicToJpgZh from "./bodies/heic-to-jpg.zh";
import imageFormatsEn from "./bodies/image-formats.en";
import imageFormatsEs from "./bodies/image-formats.es";
import imageFormatsFr from "./bodies/image-formats.fr";
import imageFormatsPt from "./bodies/image-formats.pt";
import imageFormatsZh from "./bodies/image-formats.zh";
import pdfAEn from "./bodies/pdf-a.en";
import pdfAEs from "./bodies/pdf-a.es";
import pdfAFr from "./bodies/pdf-a.fr";
import pdfAPt from "./bodies/pdf-a.pt";
import pdfAZh from "./bodies/pdf-a.zh";
import pdfTableToExcelEn from "./bodies/pdf-table-to-excel.en";
import pdfTableToExcelEs from "./bodies/pdf-table-to-excel.es";
import pdfTableToExcelFr from "./bodies/pdf-table-to-excel.fr";
import pdfTableToExcelPt from "./bodies/pdf-table-to-excel.pt";
import pdfTableToExcelZh from "./bodies/pdf-table-to-excel.zh";
import pdfToWordEn from "./bodies/pdf-to-word.en";
import pdfToWordEs from "./bodies/pdf-to-word.es";
import pdfToWordFr from "./bodies/pdf-to-word.fr";
import pdfToWordPt from "./bodies/pdf-to-word.pt";
import pdfToWordZh from "./bodies/pdf-to-word.zh";
import readAloudEn from "./bodies/read-aloud.en";
import readAloudEs from "./bodies/read-aloud.es";
import readAloudFr from "./bodies/read-aloud.fr";
import readAloudPt from "./bodies/read-aloud.pt";
import readAloudZh from "./bodies/read-aloud.zh";
import reducePdfSizeEn from "./bodies/reduce-pdf-size.en";
import reducePdfSizeEs from "./bodies/reduce-pdf-size.es";
import reducePdfSizeFr from "./bodies/reduce-pdf-size.fr";
import reducePdfSizePt from "./bodies/reduce-pdf-size.pt";
import reducePdfSizeZh from "./bodies/reduce-pdf-size.zh";
import signPdfEn from "./bodies/sign-pdf.en";
import signPdfEs from "./bodies/sign-pdf.es";
import signPdfFr from "./bodies/sign-pdf.fr";
import signPdfPt from "./bodies/sign-pdf.pt";
import signPdfZh from "./bodies/sign-pdf.zh";
import transcribeAudioEn from "./bodies/transcribe-audio.en";
import transcribeAudioEs from "./bodies/transcribe-audio.es";
import transcribeAudioFr from "./bodies/transcribe-audio.fr";
import transcribeAudioPt from "./bodies/transcribe-audio.pt";
import transcribeAudioZh from "./bodies/transcribe-audio.zh";
import removeBackgroundEn from "./bodies/remove-background.en";
import removeBackgroundEs from "./bodies/remove-background.es";
import removeBackgroundFr from "./bodies/remove-background.fr";
import removeBackgroundPt from "./bodies/remove-background.pt";
import removeBackgroundZh from "./bodies/remove-background.zh";
import compareTextEn from "./bodies/compare-text.en";
import compareTextEs from "./bodies/compare-text.es";
import compareTextFr from "./bodies/compare-text.fr";
import compareTextPt from "./bodies/compare-text.pt";
import compareTextZh from "./bodies/compare-text.zh";
import idPhotoEn from "./bodies/id-photo.en";
import idPhotoEs from "./bodies/id-photo.es";
import idPhotoFr from "./bodies/id-photo.fr";
import idPhotoPt from "./bodies/id-photo.pt";
import idPhotoZh from "./bodies/id-photo.zh";
import fillPdfFormEn from "./bodies/fill-pdf-form.en";
import fillPdfFormEs from "./bodies/fill-pdf-form.es";
import fillPdfFormFr from "./bodies/fill-pdf-form.fr";
import fillPdfFormPt from "./bodies/fill-pdf-form.pt";
import fillPdfFormZh from "./bodies/fill-pdf-form.zh";
import mergePdfEn from "./bodies/merge-pdf.en";
import mergePdfEs from "./bodies/merge-pdf.es";
import mergePdfFr from "./bodies/merge-pdf.fr";
import mergePdfPt from "./bodies/merge-pdf.pt";
import mergePdfZh from "./bodies/merge-pdf.zh";
import oldVideoToMp4En from "./bodies/old-video-to-mp4.en";
import oldVideoToMp4Es from "./bodies/old-video-to-mp4.es";
import oldVideoToMp4Fr from "./bodies/old-video-to-mp4.fr";
import oldVideoToMp4Pt from "./bodies/old-video-to-mp4.pt";
import oldVideoToMp4Zh from "./bodies/old-video-to-mp4.zh";
import editPdfEn from "./bodies/edit-pdf.en";
import editPdfEs from "./bodies/edit-pdf.es";
import editPdfFr from "./bodies/edit-pdf.fr";
import editPdfPt from "./bodies/edit-pdf.pt";
import editPdfZh from "./bodies/edit-pdf.zh";
import imageToTextEn from "./bodies/image-to-text.en";
import imageToTextEs from "./bodies/image-to-text.es";
import imageToTextFr from "./bodies/image-to-text.fr";
import imageToTextPt from "./bodies/image-to-text.pt";
import imageToTextZh from "./bodies/image-to-text.zh";
import scanDocumentEn from "./bodies/scan-document.en";
import scanDocumentEs from "./bodies/scan-document.es";
import scanDocumentFr from "./bodies/scan-document.fr";
import scanDocumentPt from "./bodies/scan-document.pt";
import scanDocumentZh from "./bodies/scan-document.zh";

// Markdown body of each guide, by guide id and language (see meta.ts and
// src/lib/guides/render.ts for the link and screenshot syntax). Imported only
// by the guide pages.
export const guideBodies: Record<string, Partial<Record<Locale, string>>> = {
  "pdf-to-word": { es: pdfToWordEs, en: pdfToWordEn, pt: pdfToWordPt, fr: pdfToWordFr, zh: pdfToWordZh },
  "image-formats": { es: imageFormatsEs, en: imageFormatsEn, pt: imageFormatsPt, fr: imageFormatsFr, zh: imageFormatsZh },
  "reduce-pdf-size": { es: reducePdfSizeEs, en: reducePdfSizeEn, pt: reducePdfSizePt, fr: reducePdfSizeFr, zh: reducePdfSizeZh },
  "heic-to-jpg": { es: heicToJpgEs, en: heicToJpgEn, pt: heicToJpgPt, fr: heicToJpgFr, zh: heicToJpgZh },
  "pdf-table-to-excel": { es: pdfTableToExcelEs, en: pdfTableToExcelEn, pt: pdfTableToExcelPt, fr: pdfTableToExcelFr, zh: pdfTableToExcelZh },
  "csv-vs-excel": { es: csvVsExcelEs, en: csvVsExcelEn, pt: csvVsExcelPt, fr: csvVsExcelFr, zh: csvVsExcelZh },
  "transcribe-audio": { es: transcribeAudioEs, en: transcribeAudioEn, pt: transcribeAudioPt, fr: transcribeAudioFr, zh: transcribeAudioZh },
  "read-aloud": { es: readAloudEs, en: readAloudEn, pt: readAloudPt, fr: readAloudFr, zh: readAloudZh },
  "sign-pdf": { es: signPdfEs, en: signPdfEn, pt: signPdfPt, fr: signPdfFr, zh: signPdfZh },
  "pdf-a": { es: pdfAEs, en: pdfAEn, pt: pdfAPt, fr: pdfAFr, zh: pdfAZh },
  "remove-background": { es: removeBackgroundEs, en: removeBackgroundEn, pt: removeBackgroundPt, fr: removeBackgroundFr, zh: removeBackgroundZh },
  "compare-text": { es: compareTextEs, en: compareTextEn, pt: compareTextPt, fr: compareTextFr, zh: compareTextZh },
  "id-photo": { es: idPhotoEs, en: idPhotoEn, pt: idPhotoPt, fr: idPhotoFr, zh: idPhotoZh },
  "fill-pdf-form": { es: fillPdfFormEs, en: fillPdfFormEn, pt: fillPdfFormPt, fr: fillPdfFormFr, zh: fillPdfFormZh },
  "old-video-to-mp4": { es: oldVideoToMp4Es, en: oldVideoToMp4En, pt: oldVideoToMp4Pt, fr: oldVideoToMp4Fr, zh: oldVideoToMp4Zh },
  "image-to-text": { es: imageToTextEs, en: imageToTextEn, pt: imageToTextPt, fr: imageToTextFr, zh: imageToTextZh },
  "scan-document": { es: scanDocumentEs, en: scanDocumentEn, pt: scanDocumentPt, fr: scanDocumentFr, zh: scanDocumentZh },
  "merge-pdf": { es: mergePdfEs, en: mergePdfEn, pt: mergePdfPt, fr: mergePdfFr, zh: mergePdfZh },
  "edit-pdf": { es: editPdfEs, en: editPdfEn, pt: editPdfPt, fr: editPdfFr, zh: editPdfZh },
};
