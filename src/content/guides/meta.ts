import type { ToolId } from "@/config/tools";
import { locales, type Locale } from "@/i18n/routing";

// Guides: long articles that explain a task step by step with our tools.
// This file holds only what menus, the sitemap and the language switcher need
// (slugs, titles, dates); the article bodies live in ./bodies and are loaded by
// the guide pages only. A guide is published in a language once it has a body
// and an entry in `versions` for it.

/** /es/guias, /en/guides... */
export const guidesSlugs: Record<Locale, string> = {
  es: "guias",
  en: "guides",
  pt: "guias",
  fr: "guides",
  zh: "guides",
};

export interface GuideVersion {
  slug: string;
  title: string;
  /** <meta name="description"> and the summary on the guides index. */
  description: string;
}

export interface GuideMeta {
  id: string;
  /** ISO dates (YYYY-MM-DD). */
  published: string;
  updated: string;
  /** Tools the guide uses, linked at its end. */
  tools: ToolId[];
  /** Other guides to suggest (shown when they exist in the same language). */
  related: string[];
  /**
   * Pages this guide is the main guide for: they link to it first. Tool pages
   * also link to the guides that list the tool in `tools`.
   */
  mainFor?: { tools?: ToolId[]; conversions?: string[] };
  /** Publish HowTo structured data from the first numbered list. */
  howTo?: boolean;
  /** First screenshot, also the image of the Article structured data. */
  image?: string;
  versions: Partial<Record<Locale, GuideVersion>>;
}

/**
 * Every guide planned for the section. A link to one that is not published yet
 * in a language is rendered as plain text until it is.
 */
export const plannedGuideIds = [
  "pdf-to-word",
  "image-formats",
  "reduce-pdf-size",
  "heic-to-jpg",
  "pdf-table-to-excel",
  "csv-vs-excel",
  "transcribe-audio",
  "read-aloud",
  "sign-pdf",
  "pdf-a",
  "edit-pdf",
  "fill-pdf-form",
  "remove-background",
  "old-video-to-mp4",
  "compare-text",
  "id-photo",
  "merge-pdf",
  "scan-document",
  "image-to-text",
] as const;

export const guides: GuideMeta[] = [
  {
    id: "pdf-to-word",
    published: "2026-10-28",
    updated: "2026-10-28",
    tools: ["ocr-pdf", "pdf-to-excel", "extract-pdf-images", "edit-pdf", "pdf-to-text", "fill-pdf-form"],
    related: ["reduce-pdf-size", "pdf-table-to-excel", "sign-pdf"],
    mainFor: { conversions: ["pdf-docx"] },
    howTo: true,
    image: "pdf-a-word-convertir",
    versions: {
      es: {
        slug: "como-pasar-pdf-a-word",
        title: "Cómo pasar un PDF a Word editable (y qué hacer con tablas, escaneos e imágenes)",
        description: "Pasa un PDF a Word para editarlo: qué se conserva, qué cambia y qué herramienta usar si el PDF es escaneado o lo que necesitas son las tablas o las imágenes.",
      },
      en: {
        slug: "how-to-convert-pdf-to-word",
        title: "How to convert a PDF to an editable Word document (and what to do with tables, scans and images)",
        description: "Convert a PDF to Word to edit it: what is kept, what changes and which tool to use if the PDF is scanned or what you need are its tables or images.",
      },
      pt: {
        slug: "como-converter-pdf-em-word",
        title: "Como converter PDF em Word editável (e o que fazer com tabelas, digitalizações e imagens)",
        description: "Converta um PDF em Word para editar: o que se mantém, o que muda e qual ferramenta usar se o PDF for digitalizado ou se você precisa das tabelas ou das imagens.",
      },
      fr: {
        slug: "comment-convertir-pdf-en-word",
        title: "Comment convertir un PDF en Word modifiable (et que faire des tableaux, des scans et des images)",
        description: "Convertissez un PDF en Word pour le modifier : ce qui est conservé, ce qui change et quel outil utiliser si le PDF est scanné ou si vous voulez ses tableaux ou images.",
      },
      zh: {
        slug: "how-to-convert-pdf-to-word",
        title: "如何把 PDF 转换为可编辑的 Word 文档（以及表格、扫描件和图片该怎么处理）",
        description: "把 PDF 转成 Word 进行编辑：哪些内容会保留、哪些会变化，以及 PDF 是扫描件或你需要的是其中的表格、图片时该用哪个工具。",
      },
    },
  },
  {
    id: "image-formats",
    published: "2026-10-28",
    updated: "2026-10-28",
    tools: ["compress-image", "resize-image", "remove-background", "svg-converter"],
    related: ["heic-to-jpg", "reduce-pdf-size"],
    mainFor: { conversions: ["jpg-webp", "png-webp", "jpg-avif", "jpg-png", "png-jpg", "webp-jpg", "webp-png", "avif-jpg", "avif-png"] },
    howTo: true,
    image: "formatos-convertir",
    versions: {
      es: {
        slug: "jpg-png-webp-avif-cual-usar",
        title: "JPG, PNG, WebP o AVIF: cuál usar en cada caso",
        description: "Diferencias entre JPG, PNG, WebP y AVIF con pesos medidos en una foto y una captura: cuál conviene para fotos, logos, transparencias y páginas web.",
      },
      en: {
        slug: "jpg-vs-png-vs-webp-vs-avif",
        title: "JPG, PNG, WebP or AVIF: which one to use",
        description: "The differences between JPG, PNG, WebP and AVIF, with sizes measured on a photo and a screenshot: which suits photos, logos, transparency and websites.",
      },
      pt: {
        slug: "jpg-png-webp-ou-avif-qual-usar",
        title: "JPG, PNG, WebP ou AVIF: qual usar em cada caso",
        description: "As diferenças entre JPG, PNG, WebP e AVIF, com tamanhos medidos numa foto e numa captura de tela: qual serve para fotos, logotipos, transparência e sites.",
      },
      fr: {
        slug: "jpg-png-webp-avif-quel-format-choisir",
        title: "JPG, PNG, WebP ou AVIF : quel format choisir",
        description: "Les différences entre JPG, PNG, WebP et AVIF, poids mesurés sur une photo et une capture d’écran : lequel pour les photos, les logos, la transparence et le web.",
      },
      zh: {
        slug: "jpg-vs-png-vs-webp-vs-avif",
        title: "JPG、PNG、WebP 还是 AVIF：该用哪一种",
        description: "JPG、PNG、WebP 和 AVIF 的区别，附一张照片和一张截图的实测文件大小：照片、标志、透明背景和网站分别适合用哪种格式。",
      },
    },
  },
  {
    id: "reduce-pdf-size",
    published: "2026-10-28",
    updated: "2026-10-28",
    tools: ["compress-pdf", "delete-pdf-pages", "split-pdf", "images-to-pdf", "compress-image", "scan-document"],
    related: ["pdf-to-word", "image-formats", "pdf-a"],
    mainFor: { tools: ["compress-pdf"] },
    howTo: true,
    image: "comprimir-pdf-resultado",
    versions: {
      es: {
        slug: "como-reducir-peso-pdf",
        title: "Cómo reducir el peso de un PDF para mandarlo por correo o WhatsApp",
        description: "Qué hace pesado a un PDF y cómo achicarlo sin que deje de leerse: niveles de compresión medidos, qué hacer si no se reduce y cuánto debería pesar.",
      },
      en: {
        slug: "how-to-reduce-pdf-file-size",
        title: "How to reduce a PDF's size to send it by email or WhatsApp",
        description: "What makes a PDF heavy and how to shrink it while keeping it readable: measured compression levels, what to do if it won't shrink and how small it should be.",
      },
      pt: {
        slug: "como-diminuir-tamanho-de-pdf",
        title: "Como diminuir o tamanho de um PDF para enviar por e-mail ou WhatsApp",
        description: "O que deixa um PDF pesado e como reduzi-lo sem perder a legibilidade: níveis de compressão medidos, o que fazer se não diminuir e quanto ele deve pesar.",
      },
      fr: {
        slug: "comment-reduire-taille-pdf",
        title: "Comment réduire la taille d’un PDF pour l’envoyer par e-mail ou WhatsApp",
        description: "Ce qui alourdit un PDF et comment le réduire sans perdre en lisibilité : niveaux de compression mesurés, que faire s’il ne diminue pas et quel poids viser.",
      },
      zh: {
        slug: "how-to-reduce-pdf-file-size",
        title: "如何减小 PDF 文件大小，方便用邮件或微信发送",
        description: "PDF 为什么会这么大，以及如何在保持清晰可读的前提下把它变小：各压缩级别的实测结果、压不下去时怎么办，以及多大才合适。",
      },
    },
  },
  {
    id: "heic-to-jpg",
    published: "2026-10-28",
    updated: "2026-10-28",
    tools: ["images-to-pdf", "compress-image", "remove-exif", "resize-image"],
    related: ["image-formats", "reduce-pdf-size"],
    mainFor: { conversions: ["heic-jpg", "heic-png", "heic-pdf"] },
    howTo: true,
    image: "heic-convertir",
    versions: {
      es: {
        slug: "como-pasar-fotos-heic-iphone-a-jpg",
        title: "Cómo pasar fotos HEIC del iPhone a JPG",
        description: "Qué es HEIC, cómo convertir las fotos del iPhone a JPG sin subirlas a internet y cómo hacer que el iPhone saque o pase las fotos en un formato compatible.",
      },
      en: {
        slug: "how-to-convert-iphone-heic-photos-to-jpg",
        title: "How to convert iPhone HEIC photos to JPG",
        description: "What HEIC is, how to convert iPhone photos to JPG without uploading them and how to make the iPhone take or transfer photos in a compatible format.",
      },
      pt: {
        slug: "como-converter-fotos-heic-do-iphone-para-jpg",
        title: "Como converter fotos HEIC do iPhone para JPG",
        description: "O que é HEIC, como converter as fotos do iPhone para JPG sem enviá-las à internet e como fazer o iPhone tirar ou transferir fotos num formato compatível.",
      },
      fr: {
        slug: "convertir-photos-heic-iphone-en-jpg",
        title: "Comment convertir les photos HEIC de l’iPhone en JPG",
        description: "Ce qu’est le HEIC, comment convertir les photos de l’iPhone en JPG sans les envoyer en ligne et comment régler l’iPhone pour avoir des photos compatibles.",
      },
      zh: {
        slug: "how-to-convert-iphone-heic-photos-to-jpg",
        title: "如何把 iPhone 的 HEIC 照片转换为 JPG",
        description: "HEIC 是什么、如何不上传照片就把 iPhone 照片转换为 JPG，以及如何让 iPhone 直接拍摄或导出兼容格式的照片。",
      },
    },
  },
  {
    id: "pdf-table-to-excel",
    published: "2026-10-28",
    updated: "2026-10-28",
    tools: ["pdf-to-excel", "ocr-pdf", "merge-excel", "excel-to-csv"],
    related: ["csv-vs-excel", "pdf-to-word"],
    mainFor: { tools: ["pdf-to-excel"] },
    howTo: true,
    image: "pdf-excel-vista-previa",
    versions: {
      es: {
        slug: "como-pasar-tabla-pdf-a-excel",
        title: "Cómo pasar una tabla de un PDF a Excel",
        description: "Extrae la tabla de un extracto, una factura o una lista de precios en PDF a Excel con números de verdad: vista previa, coma decimal y PDF escaneados.",
      },
      en: {
        slug: "how-to-convert-pdf-table-to-excel",
        title: "How to convert a table from a PDF to Excel",
        description: "Extract the table from a statement, an invoice or a price list in PDF to Excel with real numbers: preview, decimal separators and scanned PDFs.",
      },
      pt: {
        slug: "como-passar-tabela-de-pdf-para-excel",
        title: "Como passar uma tabela de PDF para o Excel",
        description: "Passe a tabela de um extrato, uma nota fiscal ou uma lista de preços em PDF para o Excel com números de verdade: pré-visualização, vírgula decimal e PDFs digitalizados.",
      },
      fr: {
        slug: "convertir-tableau-pdf-en-excel",
        title: "Comment convertir un tableau PDF en Excel",
        description: "Passez le tableau d’un relevé, d’une facture ou d’une liste de prix en PDF dans Excel avec de vrais nombres : aperçu, séparateur décimal et PDF numérisés.",
      },
      zh: {
        slug: "how-to-convert-pdf-table-to-excel",
        title: "如何把 PDF 中的表格转换为 Excel",
        description: "把 PDF 格式的账单、发票或价目表中的表格提取到 Excel，得到可以计算的真正数字：预览、小数分隔符和扫描件的处理。",
      },
    },
  },
  {
    id: "csv-vs-excel",
    published: "2026-10-28",
    updated: "2026-10-28",
    tools: ["csv-to-excel", "excel-to-csv", "merge-excel", "excel-to-json"],
    related: ["pdf-table-to-excel"],
    mainFor: { tools: ["excel-to-csv", "csv-to-excel"] },
    howTo: true,
    image: "excel-csv-opciones",
    versions: {
      es: {
        slug: "csv-o-excel-diferencias-abrir-csv-con-acentos",
        title: "CSV o Excel: diferencias y cómo abrir un CSV con acentos",
        description: "Qué diferencia a un CSV de un Excel, por qué Excel muestra mal los acentos o pone todo en una columna, y cómo abrir y guardar un CSV sin perder datos.",
      },
      en: {
        slug: "csv-vs-excel-how-to-open-csv-correctly",
        title: "CSV vs Excel: differences and how to open a CSV correctly",
        description: "What sets a CSV apart from an Excel file, why Excel garbles accents or puts everything in one column, and how to open and save a CSV without losing data.",
      },
      pt: {
        slug: "csv-ou-excel-diferencas-e-como-abrir-csv-com-acentos",
        title: "CSV ou Excel: diferenças e como abrir um CSV sem estragar os acentos",
        description: "O que diferencia um CSV de um arquivo do Excel, por que o Excel estraga os acentos ou põe tudo numa coluna, e como abrir e salvar um CSV sem perder dados.",
      },
      fr: {
        slug: "csv-ou-excel-ouvrir-un-csv-correctement",
        title: "CSV ou Excel : différences et comment ouvrir un CSV correctement",
        description: "Ce qui distingue un CSV d’un fichier Excel, pourquoi Excel abîme les accents ou met tout dans une colonne, et comment ouvrir et enregistrer un CSV sans perdre de données.",
      },
      zh: {
        slug: "csv-vs-excel-how-to-open-csv-correctly",
        title: "CSV 和 Excel 的区别，以及如何正确打开 CSV",
        description: "CSV 和 Excel 文件有什么不同，为什么 Excel 打开 CSV 会出现中文乱码或所有内容挤在一列，以及如何打开和保存 CSV 而不丢失数据。",
      },
    },
  },
  {
    id: "transcribe-audio",
    published: "2026-10-28",
    updated: "2026-10-28",
    tools: ["audio-to-text", "trim-audio", "subtitle-sync", "text-to-speech"],
    related: ["read-aloud"],
    mainFor: { tools: ["audio-to-text"] },
    howTo: true,
    image: "transcribir-resultado",
    versions: {
      es: {
        slug: "como-transcribir-audio-o-nota-de-voz-a-texto",
        title: "Cómo transcribir un audio o una nota de voz a texto gratis",
        description: "Pasa a texto una nota de voz de WhatsApp, una grabación o un video con Whisper en tu navegador, sin subir el audio: modelos, velocidad, errores típicos y subtítulos.",
      },
      en: {
        slug: "how-to-transcribe-audio-to-text",
        title: "How to transcribe audio or a voice message to text for free",
        description: "Turn a WhatsApp voice message, a recording or a video into text with Whisper in your browser, without uploading it: models, speed, typical errors and subtitles.",
      },
      pt: {
        slug: "como-transcrever-audio-para-texto",
        title: "Como transcrever um áudio ou mensagem de voz para texto de graça",
        description: "Transforme um áudio do WhatsApp, uma gravação ou um vídeo em texto com o Whisper no navegador, sem enviar o arquivo: modelos, velocidade, erros típicos e legendas.",
      },
      fr: {
        slug: "transcrire-audio-en-texte-gratuitement",
        title: "Comment transcrire gratuitement un audio ou un message vocal en texte",
        description: "Transformez un vocal WhatsApp, un enregistrement ou une vidéo en texte avec Whisper dans votre navigateur, sans rien envoyer : modèles, vitesse, erreurs et sous-titres.",
      },
      zh: {
        slug: "how-to-transcribe-audio-to-text",
        title: "如何免费把音频或语音消息转成文字",
        description: "在浏览器中用 Whisper 把录音、语音消息或视频转成文字，音频无需上传：模型选择、转写速度、常见错误和字幕导出。",
      },
    },
  },
  {
    id: "read-aloud",
    published: "2026-10-28",
    updated: "2026-10-28",
    tools: ["text-to-speech", "ocr-pdf", "audio-to-text"],
    related: ["transcribe-audio", "pdf-to-word"],
    mainFor: { tools: ["text-to-speech"] },
    howTo: true,
    image: "leer-en-voz-alta",
    versions: {
      es: {
        slug: "como-hacer-que-la-computadora-lea-un-texto-o-pdf",
        title: "Cómo hacer que la computadora te lea un texto o un PDF",
        description: "Las funciones de lectura en voz alta de Windows, Mac, iPhone y Android, y cómo escuchar un texto, un PDF o un Word con resaltado y descarga en MP3.",
      },
      en: {
        slug: "how-to-make-your-computer-read-text-aloud",
        title: "How to make your computer read a text or a PDF aloud",
        description: "The read-aloud features of Windows, Mac, iPhone and Android, and how to listen to a text, a PDF or a Word file with highlighting and MP3 download.",
      },
      pt: {
        slug: "como-fazer-o-computador-ler-texto-em-voz-alta",
        title: "Como fazer o computador ler um texto ou PDF em voz alta",
        description: "Os recursos de leitura em voz alta do Windows, Mac, iPhone e Android, e como ouvir um texto, um PDF ou um Word com a frase destacada e download em MP3.",
      },
      fr: {
        slug: "faire-lire-un-texte-a-voix-haute",
        title: "Comment faire lire un texte ou un PDF à voix haute par l’ordinateur",
        description: "Les fonctions de lecture à voix haute de Windows, Mac, iPhone et Android, et comment écouter un texte, un PDF ou un Word avec surlignage et téléchargement MP3.",
      },
      zh: {
        slug: "how-to-make-your-computer-read-text-aloud",
        title: "如何让电脑朗读文字或 PDF",
        description: "Windows、Mac、iPhone 和安卓自带的朗读功能，以及如何收听一段文字、一份 PDF 或 Word 文件，支持句子高亮和 MP3 下载。",
      },
    },
  },
  {
    id: "sign-pdf",
    published: "2026-10-28",
    updated: "2026-10-28",
    tools: ["sign-pdf", "edit-pdf", "fill-pdf-form", "protect-pdf"],
    related: ["pdf-a", "reduce-pdf-size", "pdf-to-word"],
    mainFor: { tools: ["sign-pdf"] },
    howTo: true,
    image: "firmar-pdf-colocar",
    versions: {
      es: {
        slug: "como-firmar-un-pdf-sin-imprimirlo",
        title: "Cómo firmar un PDF sin imprimirlo",
        description: "Pon tu firma manuscrita en un PDF desde la computadora o el celular, sin imprimir ni escanear, y entiende en qué se diferencia de una firma digital.",
      },
      en: {
        slug: "how-to-sign-a-pdf-without-printing-it",
        title: "How to sign a PDF without printing it",
        description: "Put your handwritten signature on a PDF from a computer or a phone, without printing or scanning, and understand how it differs from a digital signature.",
      },
      pt: {
        slug: "como-assinar-pdf-sem-imprimir",
        title: "Como assinar um PDF sem imprimir",
        description: "Coloque a sua assinatura de próprio punho num PDF pelo computador ou celular, sem imprimir nem escanear, e entenda a diferença para uma assinatura digital.",
      },
      fr: {
        slug: "signer-un-pdf-sans-imprimer",
        title: "Comment signer un PDF sans l’imprimer",
        description: "Apposez votre signature manuscrite sur un PDF depuis un ordinateur ou un téléphone, sans imprimer ni scanner, et comprenez la différence avec une signature électronique.",
      },
      zh: {
        slug: "how-to-sign-a-pdf-without-printing-it",
        title: "如何不打印就签署 PDF",
        description: "在电脑或手机上把手写签名放到 PDF 上，无需打印或扫描，并了解它与使用证书的数字签名有什么区别。",
      },
    },
  },
  {
    id: "pdf-a",
    published: "2026-10-28",
    updated: "2026-10-28",
    tools: ["pdf-to-pdfa", "unlock-pdf", "compress-pdf", "merge-pdf"],
    related: ["sign-pdf", "reduce-pdf-size"],
    mainFor: { tools: ["pdf-to-pdfa"] },
    howTo: true,
    image: "pdfa-opciones",
    versions: {
      es: {
        slug: "que-es-pdf-a-y-cuando-lo-piden",
        title: "Qué es PDF/A y cuándo lo piden en un trámite",
        description: "Qué es el formato PDF/A, quién lo exige, qué versión elegir (1b, 2b o 3b) y cómo convertir un PDF sin que lo rechacen.",
      },
      en: {
        slug: "what-is-pdf-a",
        title: "What PDF/A is and when you need it",
        description: "What the PDF/A format is, who requires it, which version to choose (1b, 2b or 3b) and how to convert a PDF so it isn't rejected.",
      },
      pt: {
        slug: "o-que-e-pdf-a",
        title: "O que é PDF/A e quando ele é exigido",
        description: "O que é o formato PDF/A, quem o exige, qual versão escolher (1b, 2b ou 3b) e como converter um PDF para que ele não seja recusado.",
      },
      fr: {
        slug: "qu-est-ce-que-le-pdf-a",
        title: "Qu’est-ce que le PDF/A et quand faut-il l’utiliser",
        description: "Ce qu’est le format PDF/A, qui l’exige, quelle version choisir (1b, 2b ou 3b) et comment convertir un PDF pour qu’il ne soit pas refusé.",
      },
      zh: {
        slug: "what-is-pdf-a",
        title: "PDF/A 是什么，什么时候需要用它",
        description: "PDF/A 格式是什么、哪些机构要求使用它、该选哪个版本（1b、2b 还是 3b），以及如何转换 PDF 才不会被退回。",
      },
    },
  },
  {
    id: "remove-background",
    published: "2026-11-08",
    updated: "2026-11-08",
    tools: ["remove-background", "id-photo", "crop-image", "resize-image", "compress-image", "round-image"],
    related: ["image-formats", "id-photo"],
    mainFor: { tools: ["remove-background"] },
    howTo: true,
    image: "quitar-fondo-producto",
    versions: {
      es: {
        slug: "como-quitar-fondo-foto",
        title: "Cómo quitar el fondo de una foto para un documento o una tienda online",
        description: "Quita el fondo de una foto gratis y sin subirla: qué modo usar para personas y para productos, cómo corregir bordes y cuándo descargar PNG transparente o fondo blanco.",
      },
      en: {
        slug: "how-to-remove-background-from-photo",
        title: "How to remove the background from a photo for an ID or an online shop",
        description: "Remove a photo’s background for free without uploading it: which mode suits people or products, how to fix edges and when to get a transparent PNG or a white background.",
      },
      pt: {
        slug: "como-remover-fundo-de-foto",
        title: "Como remover o fundo de uma foto para documento ou loja virtual",
        description: "Remova o fundo de uma foto de graça e sem enviá-la: qual modo usar para pessoas e produtos, como corrigir bordas e quando baixar PNG transparente ou fundo branco.",
      },
      fr: {
        slug: "comment-supprimer-arriere-plan-photo",
        title: "Comment supprimer l’arrière-plan d’une photo pour un document ou une boutique en ligne",
        description: "Détourez une photo gratuitement, sans l’envoyer : quel mode pour les personnes ou les produits, comment corriger les contours, PNG transparent ou fond blanc.",
      },
      zh: {
        slug: "how-to-remove-background-from-photo",
        title: "如何去除照片背景：用于证件照或网店商品图",
        description: "免费去除照片背景，无需上传：人像和商品分别用哪种模式、如何修整边缘，以及什么时候下载透明 PNG 或白色背景图片。",
      },
    },
  },
  {
    id: "compare-text",
    published: "2026-11-08",
    updated: "2026-11-08",
    tools: ["compare-text", "pdf-to-text", "ocr-pdf", "image-to-text", "remove-duplicate-lines", "word-counter", "case-converter", "edit-pdf"],
    related: ["pdf-to-word", "edit-pdf", "sign-pdf"],
    mainFor: { tools: ["compare-text"] },
    howTo: true,
    image: "comparar-textos-lineas",
    versions: {
      es: {
        slug: "como-comparar-dos-textos",
        title: "Cómo comparar dos versiones de un texto y ver qué cambió",
        description: "Compara dos textos y ve qué se agregó, quitó o cambió: por líneas o por palabras, ignorando mayúsculas o espacios, y cómo hacerlo si las versiones están en PDF o Word.",
      },
      en: {
        slug: "how-to-compare-two-texts",
        title: "How to compare two versions of a text and see what changed",
        description: "Compare two texts and see what was added, removed or changed: by lines or by words, ignoring case or spacing, and what to do when the versions are PDF or Word files.",
      },
      pt: {
        slug: "como-comparar-dois-textos",
        title: "Como comparar duas versões de um texto e ver o que mudou",
        description: "Compare dois textos e veja o que foi acrescentado, tirado ou alterado: por linhas ou por palavras, ignorando maiúsculas ou espaços, e o que fazer com PDF ou Word.",
      },
      fr: {
        slug: "comment-comparer-deux-textes",
        title: "Comment comparer deux versions d’un texte et voir ce qui a changé",
        description: "Comparez deux textes et voyez ce qui a été ajouté, supprimé ou modifié : par lignes ou par mots, en ignorant la casse ou les espaces, même depuis un PDF ou un Word.",
      },
      zh: {
        slug: "how-to-compare-two-texts",
        title: "如何对比一段文本的两个版本，看出改了哪些地方",
        description: "对比两段文本，看清哪些内容被新增、删除或修改：可按行或按词对比，可忽略大小写和多余空格；两个版本是 PDF 或 Word 文件时也有办法。",
      },
    },
  },
  {
    id: "id-photo",
    published: "2026-11-08",
    updated: "2026-11-08",
    tools: ["id-photo", "remove-background", "crop-image", "resize-image", "compress-image", "remove-exif"],
    related: ["remove-background", "heic-to-jpg", "image-formats"],
    mainFor: { tools: ["id-photo"] },
    howTo: true,
    image: "foto-carnet-encuadrar",
    versions: {
      es: {
        slug: "como-hacer-foto-carnet-con-el-celular",
        title: "Cómo hacer una foto carnet o de pasaporte con el celular",
        description: "Saca la foto en casa, recórtala a 3×4, 4×4, 3,5×4,5 cm o 2×2 in con guía de rostro e imprime varias copias en una foto de 10×15 cm. Consejos de luz y fondo.",
      },
      en: {
        slug: "how-to-take-a-passport-photo-with-your-phone",
        title: "How to take a passport or ID photo with your phone",
        description: "Take the photo at home, crop it to 2×2 in, 3.5×4.5 cm and other sizes with a face guide, and print several copies on one 4×6 in print. Light and background tips.",
      },
      pt: {
        slug: "como-tirar-foto-3x4-pelo-celular",
        title: "Como tirar foto 3x4 ou de passaporte pelo celular",
        description: "Tire a foto em casa, corte em 3×4, 4×4, 3,5×4,5 cm ou 2×2 pol. com guia de rosto e imprima várias cópias numa foto 10×15 cm. Dicas de luz e fundo.",
      },
      fr: {
        slug: "comment-faire-une-photo-d-identite-avec-son-telephone",
        title: "Comment faire une photo d’identité ou de passeport avec son téléphone",
        description: "Prenez la photo chez vous, recadrez-la en 3,5×4,5 cm, 2×2 po ou autre avec un guide pour le visage et imprimez plusieurs copies sur un tirage 10×15 cm.",
      },
      zh: {
        slug: "how-to-make-an-id-photo-with-your-phone",
        title: "如何用手机拍证件照和护照照片",
        description: "在家用手机拍照，借助脸部参考框裁成 3.5×4.5 cm、2×2 英寸等证件尺寸，并在一张 10×15 cm 相纸上排版打印多张。附光线和背景建议。",
      },
    },
  },
  {
    id: "fill-pdf-form",
    published: "2026-11-08",
    updated: "2026-11-08",
    tools: ["fill-pdf-form", "edit-pdf", "sign-pdf", "unlock-pdf", "scan-document", "compress-pdf"],
    related: ["sign-pdf", "edit-pdf", "reduce-pdf-size"],
    mainFor: { tools: ["fill-pdf-form"] },
    howTo: true,
    image: "rellenar-formulario-campos",
    versions: {
      es: {
        slug: "como-rellenar-un-formulario-pdf",
        title: "Cómo rellenar un formulario PDF desde la computadora o el celular",
        description: "Completa los campos de un formulario PDF sin imprimirlo, aplánalo para entregarlo y qué hacer si el PDF no tiene campos, es XFA o tiene contraseña.",
      },
      en: {
        slug: "how-to-fill-in-a-pdf-form",
        title: "How to fill in a PDF form on a computer or phone",
        description: "Fill in the fields of a PDF form without printing it, flatten it to hand it in, and what to do if the PDF has no fields, is XFA or has a password.",
      },
      pt: {
        slug: "como-preencher-um-formulario-pdf",
        title: "Como preencher um formulário PDF pelo computador ou celular",
        description: "Preencha os campos de um formulário PDF sem imprimir, achate-o para entregar e saiba o que fazer se o PDF não tiver campos, for XFA ou tiver senha.",
      },
      fr: {
        slug: "comment-remplir-un-formulaire-pdf",
        title: "Comment remplir un formulaire PDF sur ordinateur ou téléphone",
        description: "Remplissez les champs d’un formulaire PDF sans l’imprimer, aplatissez-le pour l’envoyer, et que faire si le PDF n’a pas de champs, est XFA ou protégé.",
      },
      zh: {
        slug: "how-to-fill-in-a-pdf-form",
        title: "如何在电脑或手机上填写 PDF 表单",
        description: "不打印就能填写 PDF 表单的字段，扁平化后提交；以及填写中文、PDF 没有字段、XFA 表单或有密码时该怎么办。",
      },
    },
  },
  {
    id: "old-video-to-mp4",
    published: "2026-11-08",
    updated: "2026-11-08",
    tools: ["video-converter", "compress-video", "trim-video", "join-videos", "video-speed", "extract-audio", "audio-to-text", "video-to-gif"],
    related: ["heic-to-jpg", "transcribe-audio", "image-formats"],
    mainFor: { tools: ["video-converter"] },
    howTo: true,
    image: "video-viejo-mp4-elegir",
    versions: {
      es: {
        slug: "convertir-videos-viejos-a-mp4",
        title: "Cómo convertir videos viejos (AVI, WMV, MOV, 3GP…) a MP4 para verlos en el celular o la tele",
        description: "Pasa videos AVI, WMV, 3GP, FLV o MPG a MP4 en el navegador, sin subirlos: paso a paso, por qué no abren, cuánto tarda y qué límites tiene.",
      },
      en: {
        slug: "convert-old-videos-to-mp4",
        title: "How to convert old videos (AVI, WMV, MOV, 3GP…) to MP4 to watch them on your phone or TV",
        description: "Turn AVI, WMV, 3GP, FLV or MPG videos into MP4 in your browser, without uploading them: step by step, why they won’t open, how long it takes and the limits.",
      },
      pt: {
        slug: "converter-videos-antigos-para-mp4",
        title: "Como converter vídeos antigos (AVI, WMV, MOV, 3GP…) para MP4 e assistir no celular ou na TV",
        description: "Converta vídeos AVI, WMV, 3GP, FLV ou MPG para MP4 no navegador, sem enviá-los: passo a passo, por que não abrem, quanto demora e quais são os limites.",
      },
      fr: {
        slug: "convertir-anciennes-videos-en-mp4",
        title: "Comment convertir de vieilles vidéos (AVI, WMV, MOV, 3GP…) en MP4 pour les regarder sur téléphone ou télé",
        description: "Passez vos vidéos AVI, WMV, 3GP, FLV ou MPG en MP4 dans le navigateur, sans les envoyer : étapes, pourquoi elles ne s’ouvrent pas, durée et limites.",
      },
      zh: {
        slug: "convert-old-videos-to-mp4",
        title: "如何把旧视频（AVI、WMV、MOV、3GP 等）转换为 MP4，在手机或电视上播放",
        description: "在浏览器中把 AVI、WMV、3GP、FLV 或 MPG 视频转换为 MP4，无需上传：具体步骤、旧视频打不开的原因、转换耗时以及各项限制。",
      },
    },
  },
  {
    id: "edit-pdf",
    published: "2026-11-08",
    updated: "2026-11-08",
    tools: ["edit-pdf", "fill-pdf-form", "sign-pdf", "organize-pdf", "merge-pdf", "pdf-watermark", "protect-pdf"],
    related: ["pdf-to-word", "sign-pdf", "fill-pdf-form"],
    mainFor: { tools: ["edit-pdf"] },
    howTo: true,
    image: "editar-pdf-texto",
    versions: {
      es: {
        slug: "como-editar-un-pdf-gratis",
        title: "Cómo editar un PDF gratis sin instalar nada",
        description: "Agrega texto, resaltados, flechas e imágenes a un PDF o tapa datos, desde el navegador: qué se puede cambiar, cómo corregir un texto y cuándo pasarlo a Word.",
      },
      en: {
        slug: "how-to-edit-a-pdf-for-free",
        title: "How to edit a PDF for free without installing anything",
        description: "Add text, highlights, arrows and images to a PDF or cover data, in your browser: what can be changed, how to fix existing text and when to convert to Word.",
      },
      pt: {
        slug: "como-editar-pdf-gratis",
        title: "Como editar um PDF de graça sem instalar nada",
        description: "Acrescente texto, destaques, setas e imagens a um PDF ou cubra dados, no navegador: o que dá para mudar, como corrigir um texto e quando passar para Word.",
      },
      fr: {
        slug: "modifier-un-pdf-gratuitement",
        title: "Comment modifier un PDF gratuitement sans rien installer",
        description: "Ajoutez texte, surlignage, flèches et images à un PDF ou masquez des données, dans le navigateur : ce qu’on peut changer, corriger un texte, passer par Word.",
      },
      zh: {
        slug: "how-to-edit-a-pdf-for-free",
        title: "如何免费编辑 PDF，无需安装任何软件",
        description: "在浏览器中为 PDF 添加文字、高亮、箭头和图片，或遮盖个人信息：哪些内容可以修改、如何改正原有文字，以及什么时候该转成 Word。",
      },
    },
  },
  {
    id: "merge-pdf",
    published: "2026-11-25",
    updated: "2026-11-25",
    tools: ["merge-pdf", "organize-pdf", "delete-pdf-pages", "split-pdf", "images-to-pdf", "scan-document", "unlock-pdf", "protect-pdf", "compress-pdf"],
    related: ["reduce-pdf-size", "fill-pdf-form", "edit-pdf"],
    mainFor: { tools: ["merge-pdf"] },
    howTo: true,
    image: "unir-pdf-lista",
    versions: {
      es: {
        slug: "como-unir-pdf-en-uno-solo",
        title: "Cómo unir varios PDF en uno solo (y en qué orden)",
        description: "Junta varios PDF en uno sin subirlos: cómo ordenar archivos y páginas, qué hacer con PDF con contraseña, fotos o escaneos, y qué no conserva el PDF unido.",
      },
      en: {
        slug: "how-to-merge-pdf-files-into-one",
        title: "How to merge several PDFs into one (and in what order)",
        description: "Merge several PDFs into one without uploading them: order files and pages, handle password-protected PDFs, photos or scans, and what the merged PDF doesn’t keep.",
      },
      pt: {
        slug: "como-juntar-pdf-em-um-so",
        title: "Como juntar vários PDFs em um só (e em que ordem)",
        description: "Junte vários PDFs em um só sem enviá-los: como ordenar arquivos e páginas, o que fazer com PDFs com senha, fotos ou digitalizações e o que o PDF unido não mantém.",
      },
      fr: {
        slug: "comment-fusionner-des-pdf-en-un-seul",
        title: "Comment fusionner plusieurs PDF en un seul (et dans quel ordre)",
        description: "Fusionnez plusieurs PDF sans les envoyer : ordre des fichiers et des pages, PDF protégés, photos ou scans, et ce que le PDF fusionné ne conserve pas.",
      },
      zh: {
        slug: "how-to-merge-pdf-files-into-one",
        title: "如何把多个 PDF 合并成一个（以及按什么顺序）",
        description: "无需上传到任何服务器，把多个 PDF 合并成一个：如何排好文件和页面顺序，带密码的 PDF、照片和扫描件怎么处理，以及合并后的 PDF 不会保留什么。",
      },
    },
  },
  {
    id: "scan-document",
    published: "2026-12-02",
    updated: "2026-12-02",
    tools: ["scan-document", "ocr-pdf", "compress-pdf", "merge-pdf", "organize-pdf", "images-to-pdf"],
    related: ["merge-pdf", "reduce-pdf-size"],
    mainFor: { tools: ["scan-document"] },
    howTo: true,
    image: "escanear-documento-esquinas",
    versions: {
      es: {
        slug: "como-escanear-documento-con-el-celular",
        title: "Cómo escanear un documento con el celular y guardarlo en PDF",
        description: "Convierte fotos de hojas hechas con el celular en un PDF sin subirlas: cómo sacar la foto, marcar las esquinas, elegir el modo y qué hacer después.",
      },
      en: {
        slug: "how-to-scan-a-document-with-your-phone",
        title: "How to scan a document with your phone and save it as a PDF",
        description: "Turn phone photos of paper pages into a PDF without uploading them: take the photo, mark the corners, pick a mode and see what to do next.",
      },
      pt: {
        slug: "como-escanear-documento-com-o-celular",
        title: "Como escanear um documento com o celular e salvá-lo em PDF",
        description: "Transforme fotos de folhas feitas com o celular em um PDF sem enviá-las: como tirar a foto, marcar os cantos, escolher o modo e o que fazer depois.",
      },
      fr: {
        slug: "comment-scanner-un-document-avec-son-telephone",
        title: "Comment scanner un document avec son téléphone et l’enregistrer en PDF",
        description: "Transformez des photos de feuilles prises au téléphone en PDF sans les envoyer : prise de vue, marquage des coins, choix du mode et suite.",
      },
      zh: {
        slug: "how-to-scan-a-document-with-your-phone",
        title: "如何用手机扫描文档并保存为 PDF",
        description: "无需上传，把手机拍的纸质文档照片合成 PDF：怎样拍照、标出四个角、选择模式，以及之后如何让文字可搜索或缩小文件。",
      },
    },
  },
  {
    id: "image-to-text",
    published: "2026-12-09",
    updated: "2026-12-09",
    tools: ["image-to-text", "ocr-pdf", "scan-document", "pdf-to-excel"],
    related: ["scan-document", "edit-pdf"],
    mainFor: { tools: ["image-to-text"] },
    howTo: true,
    image: "imagen-a-texto-resultado",
    versions: {
      es: {
        slug: "como-sacar-el-texto-de-una-foto",
        title: "Cómo sacar el texto de una foto o de una captura (OCR)",
        description: "Pasa el texto de una imagen a texto que puedes copiar, sin subirla a ningún servidor: qué fotos funcionan, el idioma, los errores típicos y los PDF escaneados.",
      },
      en: {
        slug: "how-to-extract-text-from-a-photo",
        title: "How to extract text from a photo or a screenshot (OCR)",
        description: "Turn the text in an image into text you can copy, without uploading it: which photos work, picking the language, typical mistakes and scanned PDFs.",
      },
      pt: {
        slug: "como-extrair-o-texto-de-uma-foto",
        title: "Como extrair o texto de uma foto ou de uma captura de tela (OCR)",
        description: "Transforme o texto de uma imagem em texto copiável, sem enviá-la a um servidor: quais fotos funcionam, o idioma, erros típicos e PDFs digitalizados.",
      },
      fr: {
        slug: "comment-extraire-le-texte-d-une-photo",
        title: "Comment extraire le texte d’une photo ou d’une capture d’écran (OCR)",
        description: "Transformez le texte d’une image en texte copiable, sans l’envoyer à un serveur : photos adaptées, langue, erreurs habituelles et PDF numérisés.",
      },
      zh: {
        slug: "how-to-extract-text-from-a-photo",
        title: "如何从照片或截图中提取文字（OCR）",
        description: "无需上传，把图片里的文字变成可复制的文本：哪些照片效果好、如何选择语言、如何检查错误，以及扫描版 PDF 怎么处理。",
      },
    },
  },
];

export function guideById(id: string): GuideMeta | undefined {
  return guides.find((g) => g.id === id);
}

/** Guides published in a language, newest update first. */
export function guidesFor(locale: Locale): GuideMeta[] {
  return guides
    .filter((g) => g.versions[locale])
    .sort((a, b) => b.updated.localeCompare(a.updated) || a.id.localeCompare(b.id));
}

/** Languages with at least one guide: only those have a guides index. */
export const guideLocales: Locale[] = locales.filter((l) => guidesFor(l).length > 0);

export function guideFromSlug(locale: Locale, slug: string): GuideMeta | undefined {
  return guides.find((g) => g.versions[locale]?.slug === slug);
}

/**
 * Guides to link from a tool or conversion page, in that page's language: the
 * ones written for it first, then (tool pages) those that use the tool. At most `max`.
 */
export function guidesForPage(locale: Locale, page: { tool?: ToolId; conversion?: string }, max = 2): GuideMeta[] {
  const published = guidesFor(locale);
  const main = published.filter(
    (g) => (page.tool && g.mainFor?.tools?.includes(page.tool)) || (page.conversion && g.mainFor?.conversions?.includes(page.conversion)),
  );
  const using = page.tool ? published.filter((g) => !main.includes(g) && g.tools.includes(page.tool!)) : [];
  return [...main, ...using].slice(0, max);
}

export function guidePath(guide: GuideMeta, locale: Locale): string | undefined {
  const version = guide.versions[locale];
  return version && `/${guidesSlugs[locale]}/${version.slug}`;
}
