const body = `
Você não precisa de um scanner para enviar um contrato, uma fatura ou um formulário em PDF: uma boa foto feita com o celular basta, desde que depois seja endireitada e limpa. Com [Escanear documento](tool:scan-document) você transforma uma ou várias fotos de folhas em um único PDF, no navegador e sem enviar as fotos a nenhum servidor. Este guia explica como tirar a foto, como marcar a folha, que modo escolher e o que fazer depois se precisar buscar texto no PDF ou reduzir o peso dele.

## Antes da foto: luz, fundo e enquadramento

O resultado depende mais da foto do que da ferramenta. Alguns minutos de cuidado evitam refazer o trabalho:

- **Fundo escuro e liso**: apoie a folha numa mesa que contraste com o papel. Assim fica fácil ver onde a folha termina ao marcar os cantos.
- **Boa luz, sem flash direto**: o flash deixa um reflexo branco que apaga o texto. Melhor a luz de uma janela, sem que a sua sombra caia sobre o papel.
- **A folha inteira, com um pouco de margem**: os quatro cantos precisam aparecer. Se faltar um, a ferramenta não pode inventá-lo.
- **Celular o mais paralelo possível ao papel**: não precisa ficar perfeito, porque a perspectiva é corrigida depois, mas quanto mais reta a foto, mais nítido o texto.
- **Uma foto por página**, na ordem em que você quer que sejam lidas.

## Como escanear, passo a passo

1. Abra [Escanear documento](tool:scan-document) e arraste as fotos, ou clique para escolhê-las. Aceita JPG, PNG, WEBP, AVIF e HEIC (o formato das fotos do iPhone), de até 50 MB cada. Você pode escolher várias de uma vez: cada uma será uma página.
2. Quando a foto terminar de carregar, você verá a imagem com quatro círculos. **Arraste-os para os quatro cantos da folha**, com o mouse ou o dedo. Também é possível selecionar um círculo com Tab e movê-lo com as setas do teclado (com Shift, em passos grandes).
3. Se você carregou várias fotos, aparecem os botões **Página 1**, **Página 2**… Escolha cada um e marque os cantos dessa foto. Cada página guarda os seus próprios cantos.
4. Em **Modo**, escolha como quer que o papel apareça (a diferença é explicada abaixo). Em **Tamanho da página**, escolha **A4**, **Carta** ou **Do tamanho da folha**.
5. Clique em **Criar PDF**. A barra de progresso avança enquanto cada página é endireitada.
6. Quando aparecer **Seu arquivo está pronto**, com o aviso “PDF com N páginas”, baixe o resultado com **Baixar**. Ele tem o nome da primeira foto, com a extensão \`.pdf\`.
7. Para escanear outro documento, clique em **Começar de novo**.

![Uma foto de uma folha inclinada com os quatro círculos para marcar seus cantos](shot:escanear-documento-esquinas "Os círculos começam perto das bordas da foto: arraste-os até os cantos da folha, mesmo que ela esteja torta.")

## Que modo escolher

- **Preto e branco (texto)**: limpa as sombras e a luz irregular para que a folha fique branca e o texto preto, como uma fotocópia. É o melhor para contratos, faturas e anotações, e o PDF fica leve.
- **Tons de cinza**: mantém os tons intermediários. Vale a pena se houver assinaturas com traço leve, carimbos ou fotos pequenas que você não quer perder.
- **Cor**: para documentos em que a cor importa, como um gráfico ou uma carteira de identidade.

Em **Preto e branco**, o que não for texto bem marcado pode desaparecer: se o seu documento tiver um carimbo fraco ou uma foto, teste antes com **Tons de cinza** e compare.

## Marcar bem os cantos

Os cantos são marcados à mão: a ferramenta não detecta a folha sozinha. Por isso vale ajustá-los com cuidado:

- Coloque cada círculo exatamente no canto do papel, não na borda da mesa nem dentro do texto.
- Se a folha estiver dobrada ou amassada, a correção trata a página como um retângulo plano, então as dobras podem aparecer um pouco curvas. Alise o papel antes da foto.
- **Do tamanho da folha** respeita as proporções do quadro que você marcou; **A4** e **Carta** ajustam a página a essas medidas.
- Cada página é endireitada até no máximo 2400 pixels no lado mais longo (cerca de 200 pontos por polegada em uma folha A4). Basta para ler e para imprimir texto; não é a resolução de um scanner profissional.

## Depois de escanear

Um PDF escaneado é uma imagem de cada página, então duas coisas podem ser necessárias:

- **Poder buscar e copiar o texto**: passe o PDF por [OCR de PDF digitalizado](tool:ocr-pdf) (botão **Reconhecer texto**). Ele adiciona uma camada de texto invisível sobre as páginas, que continuam iguais. Processa até 100 páginas por PDF e pode demorar se o documento for longo.
- **Que pese menos**: se o e-mail ou um portal impuser um limite, use [Comprimir PDF](tool:compress-pdf). O guia [Como diminuir o tamanho de um PDF](guide:reduce-pdf-size) explica que nível escolher.

Se o procedimento pedir vários documentos em um só arquivo, escaneie cada um e junte os PDFs com [Juntar PDF](tool:merge-pdf), como explica [Como juntar vários PDFs em um só](guide:merge-pdf). Se você já tem imagens limpas, como capturas de tela, não precisa endireitar nada: use [Imagens para PDF](tool:images-to-pdf).

## Se algo der errado

- **O texto sai cortado**: algum canto ficou dentro da folha. Escolha essa página de novo e leve o círculo até a borda do papel.
- **O círculo não vai até onde você quer**: o editor não aceita posições que cruzem os lados ou deixem um quadrilátero pequeno demais. Os círculos devem manter a ordem: superior esquerdo, superior direito, inferior direito e inferior esquerdo.
- **Manchas pretas em preto e branco**: a foto tem muita sombra. Refaça a foto com luz mais uniforme ou teste **Tons de cinza**.
- **Uma foto não abre**: ela pode estar danificada ou não ser um dos tipos de imagem aceitos. Aparece um aviso com o nome do arquivo; tire-o da lista e tente de novo.
- **As páginas saem em outra ordem**: o PDF segue a ordem da lista de arquivos. Comece de novo e escolha as fotos na ordem certa, ou reordene o resultado com [Organizar páginas de PDF](tool:organize-pdf).

## Resumo

- Fotografe sobre fundo escuro, com boa luz, sem flash e com os quatro cantos à vista.
- Em [Escanear documento](tool:scan-document), arraste os círculos aos cantos de cada página (os cantos não são detectados sozinhos).
- **Preto e branco** para texto, **Tons de cinza** se houver carimbos ou assinaturas leves, **Cor** se a cor importar.
- O PDF resultante é feito de imagens: use [OCR de PDF digitalizado](tool:ocr-pdf) para poder buscar texto e [Comprimir PDF](tool:compress-pdf) se ficar pesado demais.
- Tudo acontece no seu navegador: as fotos não são enviadas a nenhum servidor.
`;

export default body;
