const body = `
Une capture d’écran d’un e-mail, la photo d’une facture ou la page d’un livre contiennent du texte que vous ne pouvez pas copier : pour le téléphone ou le navigateur, ce n’est qu’une image. La reconnaissance optique de caractères (OCR) la lit et vous rend le texte. Avec [Image en texte (OCR)](tool:image-to-text), tout se passe dans votre navigateur, sans envoyer l’image à un serveur. Ce guide explique les étapes, les photos qui donnent de bons résultats, comment vérifier les erreurs habituelles et que faire si vous avez un PDF numérisé.

## Quelles photos fonctionnent bien (et lesquelles non)

L’OCR réussit presque tout quand le texte est imprimé, net, droit et bien contrasté. Il se trompe davantage avec :

- **L’écriture manuscrite** : le moteur est conçu pour le texte imprimé. Avec de l’écriture à la main, attendez-vous à beaucoup d’erreurs.
- **Les photos floues, penchées ou sombres** : si la feuille est inclinée, le texte est moins bien lu. Reprenez la photo de face, avec une lumière uniforme.
- **Le texte petit ou en basse résolution** : une capture très réduite perd les détails qui distinguent un « e » d’un « c ». Si possible, faites la capture en taille réelle.
- **Les fonds chargés ou le texte sur une photo** : le texte se confond avec le fond.

Si votre image est une feuille de papier photographiée au téléphone, il vaut mieux la redresser d’abord avec [Scanner un document](tool:scan-document), comme l’explique [Comment scanner un document avec son téléphone](guide:scan-document).

## Extraire le texte d’une image, étape par étape

1. Ouvrez [Image en texte (OCR)](tool:image-to-text) et glissez les images, ou cliquez pour les choisir. Les formats JPG, PNG, WEBP, BMP, GIF, TIFF, HEIC (celui des photos d’iPhone) et AVIF sont acceptés, jusqu’à 50 Mo chacune. Vous pouvez en choisir plusieurs à la fois.
2. Sous **Langue du texte**, choisissez la langue dans laquelle il est écrit : espagnol, anglais, portugais, français ou chinois simplifié. La langue de la page est présélectionnée. Bien choisir compte : avec la mauvaise langue, les accents et les lettres comme « ç » ressortent mal.
3. Cliquez sur **Extraire le texte**. La première fois, le modèle de la langue (2 à 4 Mo, depuis notre propre site) est téléchargé et conservé dans votre navigateur ; ensuite, le traitement démarre tout de suite.
4. À la fin, un **Aperçu** affiche le texte. Cliquez sur **Copier** pour le mettre dans le presse-papiers, ou téléchargez le fichier \`.txt\`, qui porte le nom de l’image.
5. Si vous avez choisi plusieurs images, vous obtenez un fichier \`.txt\` par image, que vous pouvez télécharger ensemble dans un ZIP.

![Le texte extrait d’une image, avec le bouton pour le copier](shot:imagen-a-texto-resultado "Le résultat apparaît dans l’Aperçu : copiez-le ou téléchargez-le en fichier .txt.")

## Vérifier le résultat

Aucun OCR n’est parfait : relisez le texte avant de l’utiliser, surtout s’il est important :

- **Avertissement de confiance faible** : si le moteur n’est pas sûr (moins de 60 %), l’outil le signale (« Confiance faible »). Cela veut généralement dire que l’image est floue ou penchée : améliorez la photo et recommencez.
- **Erreurs habituelles** : il confond facilement « 0 » et « O », « 1 », « l » et « I », ou « rn » et « m ». Vérifiez soigneusement les chiffres, codes, adresses e-mail et numéros de compte.
- **Retours à la ligne** : le texte sort ligne par ligne, comme dans l’image. Pour obtenir un paragraphe continu, il faudra joindre les lignes à la main.
- **Colonnes et tableaux** : le moteur lit le texte, pas la structure. Un tableau sort en lignes de texte ; pour les tableaux d’un PDF, il y a [PDF en Excel](tool:pdf-to-excel).

## Si vous avez un PDF numérisé

Un PDF numérisé est une image de chaque page. Avec [OCR de PDF numérisé](tool:ocr-pdf), vous pouvez :

1. Importer le PDF (jusqu’à 100 Mo et 100 pages).
2. Choisir la langue puis, sous **Résultat**, **PDF avec texte recherchable** ou **Texte seulement (.txt)**.
3. Laisser cochée l’option **Laisser telles quelles les pages qui ont déjà du texte** si le PDF mêle des pages numérisées et des pages déjà en texte : seules celles qui en ont besoin sont reconnues.
4. Cliquer sur **Reconnaître le texte**. Chaque page prend quelques secondes ; un long document demande donc du temps. Ne fermez pas l’onglet.

Le PDF recherchable est téléchargé avec le suffixe \`-ocr.pdf\`. Les pages ont le même aspect, avec une couche de texte invisible par-dessus : vous pouvez chercher et copier, mais l’apparence ne change pas. Si cette case est cochée et que toutes les pages du PDF contiennent déjà du texte, l’outil vous indique qu’il est déjà recherchable.

## Conseils pour un meilleur résultat

- **Une langue à la fois** : l’outil reconnaît avec une seule langue à la fois. Si le texte en mélange deux, choisissez la principale et vérifiez les mots de l’autre.
- **Images très grandes** : si le plus grand côté dépasse 4000 pixels, l’image est réduite avant d’être lue ; inutile de l’agrandir.
- **Une photo par page** : si vous photographiez un livre ouvert, prenez chaque page séparément pour que le texte ne s’incurve pas près de la reliure.
- **Texte clair sur fond sombre** : il peut être lu, mais avec plus d’erreurs ; si possible, utilisez la version à texte sombre sur fond clair, que le moteur gère le mieux.

## Confidentialité

La reconnaissance se fait sur votre appareil. Seuls le moteur d’OCR et le modèle de la langue choisie sont téléchargés depuis notre site ; les images et les PDF ne sont envoyés à aucun serveur.

## En résumé

- L’OCR fonctionne mieux avec un texte imprimé, net, droit et bien éclairé ; l’écriture manuscrite donne de mauvais résultats.
- Dans [Image en texte (OCR)](tool:image-to-text), choisissez la bonne langue et cliquez sur **Extraire le texte** ; copiez ou téléchargez le \`.txt\`.
- Vérifiez chiffres, codes et noms : un avertissement de confiance faible signale une image à reprendre.
- Pour un PDF numérisé, utilisez [OCR de PDF numérisé](tool:ocr-pdf) et choisissez **PDF avec texte recherchable**.
- Tout est traité dans votre navigateur : rien n’est envoyé à un serveur.
`;

export default body;
