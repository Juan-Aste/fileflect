const body = `
Inutile de posséder un scanner pour envoyer un contrat, une facture ou un formulaire en PDF : une bonne photo prise avec le téléphone suffit, à condition de la redresser et de la nettoyer ensuite. Avec [Scanner un document](tool:scan-document), vous transformez une ou plusieurs photos de feuilles en un seul PDF, dans votre navigateur, sans envoyer les photos à un serveur. Ce guide explique comment prendre la photo, comment marquer la feuille, quel mode choisir et que faire ensuite si vous avez besoin de chercher du texte dans le PDF ou d’en réduire le poids.

## Avant la photo : lumière, fond et cadrage

Le résultat dépend davantage de la photo que de l’outil. Quelques minutes de soin évitent de tout refaire :

- **Un fond sombre et uni** : posez la feuille sur une table qui contraste avec le papier. Il est alors facile de voir où la feuille s’arrête quand vous marquez les coins.
- **Une bonne lumière, sans flash direct** : le flash laisse un reflet blanc qui efface le texte. Préférez la lumière d’une fenêtre, sans que votre ombre tombe sur le papier.
- **La feuille entière, avec un peu de marge** : les quatre coins doivent être visibles. S’il en manque un, l’outil ne peut pas l’inventer.
- **Le téléphone le plus parallèle possible au papier** : inutile que ce soit parfait, car la perspective est corrigée ensuite, mais plus la photo est droite, plus le texte est net.
- **Une photo par page**, dans l’ordre où vous voulez qu’elles soient lues.

## Comment scanner, pas à pas

1. Ouvrez [Scanner un document](tool:scan-document) et glissez les photos, ou cliquez pour les choisir. L’outil accepte JPG, PNG, WEBP, AVIF et HEIC (le format des photos de l’iPhone), jusqu’à 50 Mo chacune. Vous pouvez en choisir plusieurs à la fois : chacune devient une page.
2. Quand la photo est chargée, vous la voyez avec quatre cercles. **Faites-les glisser sur les quatre coins de la feuille**, à la souris ou au doigt. Vous pouvez aussi sélectionner un cercle avec Tab et le déplacer avec les flèches du clavier (avec Maj, par grands pas).
3. Si vous avez chargé plusieurs photos, les boutons **Page 1**, **Page 2**… apparaissent. Choisissez chacun d’eux et marquez les coins de cette photo. Chaque page garde ses propres coins.
4. Dans **Mode**, choisissez l’aspect voulu pour le papier (la différence est expliquée plus bas). Dans **Taille de la page**, choisissez **A4**, **Lettre US** ou **Taille de la feuille**.
5. Cliquez sur **Créer le PDF**. La barre de progression avance pendant que chaque page est redressée.
6. Quand **Votre fichier est prêt** apparaît, avec la mention « PDF de N pages », téléchargez le résultat avec **Télécharger**. Il porte le nom de la première photo, avec l’extension \`.pdf\`.
7. Pour scanner un autre document, cliquez sur **Recommencer**.

![Une photo de feuille inclinée avec les quatre cercles servant à marquer ses coins](shot:escanear-documento-esquinas "Les cercles démarrent près des bords de la photo : faites-les glisser jusqu’aux coins de la feuille, même si elle est de travers.")

## Quel mode choisir

- **Noir et blanc (texte)** : supprime les ombres et l’éclairage inégal pour que la feuille soit blanche et le texte noir, comme une photocopie. C’est le meilleur choix pour les contrats, les factures et les notes, et le PDF reste léger.
- **Niveaux de gris** : conserve les tons intermédiaires. À privilégier s’il y a des signatures au trait léger, des tampons ou de petites photos à garder.
- **Couleur** : pour les documents où la couleur compte, comme un graphique ou une carte d’identité.

En **Noir et blanc**, ce qui n’est pas du texte bien marqué peut disparaître : si votre document contient un tampon pâle ou une photo, essayez d’abord **Niveaux de gris** et comparez.

## Bien marquer les coins

Les coins se marquent à la main : l’outil ne détecte pas la feuille tout seul. Mieux vaut donc les ajuster avec soin :

- Placez chaque cercle exactement sur le coin du papier, pas sur le bord de la table ni dans le texte.
- Si la feuille est pliée ou froissée, la correction la traite comme un rectangle plat ; les plis peuvent donc paraître légèrement courbés. Lissez le papier avant la photo.
- **Taille de la feuille** respecte les proportions du cadre que vous avez marqué ; **A4** et **Lettre US** adaptent la page à ces dimensions.
- Chaque page est redressée à 2400 pixels au maximum sur son plus grand côté (environ 200 points par pouce sur une feuille A4). C’est suffisant pour lire et imprimer du texte, mais ce n’est pas la résolution d’un scanner professionnel.

## Après le scan

Un PDF scanné est une image de chaque page ; deux choses peuvent donc manquer :

- **Du texte que l’on peut chercher et copier** : passez le PDF dans [OCR de PDF numérisé](tool:ocr-pdf) (bouton **Reconnaître le texte**). L’outil ajoute une couche de texte invisible sur les pages, qui restent identiques. Il traite jusqu’à 100 pages par PDF et peut être long si le document l’est aussi.
- **Un fichier plus léger** : si votre messagerie ou un portail impose une limite, utilisez [Compresser un PDF](tool:compress-pdf). Le guide [Comment réduire le poids d’un PDF](guide:reduce-pdf-size) explique quel niveau choisir.

Si la démarche demande plusieurs documents dans un seul fichier, scannez chacun d’eux et assemblez les PDF avec [Fusionner des PDF](tool:merge-pdf), comme l’explique [Comment fusionner plusieurs PDF en un seul](guide:merge-pdf). Si vous avez déjà des images propres, comme des captures d’écran, il n’y a rien à redresser : utilisez [Images en PDF](tool:images-to-pdf).

## En cas de problème

- **Le texte est coupé** : un coin est resté à l’intérieur de la feuille. Sélectionnez de nouveau cette page et amenez le cercle jusqu’au bord du papier.
- **Un cercle ne va pas où vous voulez** : l’éditeur refuse les positions qui font se croiser les côtés ou qui laissent un quadrilatère trop petit. Les cercles doivent garder leur ordre : haut gauche, haut droit, bas droit et bas gauche.
- **Des taches grises en noir et blanc** : la photo comporte beaucoup d’ombre. Refaites-la avec une lumière plus uniforme ou essayez **Niveaux de gris**.
- **Une photo ne s’ouvre pas** : elle est peut-être endommagée ou d’un type d’image non pris en charge. Un message avec le nom du fichier s’affiche ; retirez-la de la liste et réessayez.
- **Les pages sont dans le mauvais ordre** : le PDF suit l’ordre de la liste de fichiers. Recommencez en choisissant les photos dans le bon ordre, ou réordonnez le résultat avec [Organiser les pages d’un PDF](tool:organize-pdf).

## Résumé

- Photographiez sur un fond sombre, avec une bonne lumière, sans flash et avec les quatre coins visibles.
- Dans [Scanner un document](tool:scan-document), faites glisser les cercles sur les coins de chaque page (les coins ne sont pas détectés automatiquement).
- **Noir et blanc** pour le texte, **Niveaux de gris** pour les tampons ou signatures légères, **Couleur** si la couleur compte.
- Le PDF obtenu est fait d’images : utilisez [OCR de PDF numérisé](tool:ocr-pdf) pour pouvoir chercher du texte et [Compresser un PDF](tool:compress-pdf) s’il est trop lourd.
- Tout se passe dans votre navigateur : les photos ne sont envoyées à aucun serveur.
`;

export default body;
