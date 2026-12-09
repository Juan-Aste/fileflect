const body = `
Uma captura de tela de um e-mail, a foto de uma nota fiscal ou a página de um livro têm um texto que você não consegue copiar: para o celular ou o navegador, é só uma imagem. O reconhecimento óptico de caracteres (OCR) lê essa imagem e devolve o texto. Com [Imagem para texto (OCR)](tool:image-to-text) você faz isso no navegador, sem enviar a imagem a nenhum servidor. Este guia explica os passos, quais fotos funcionam bem, como conferir os erros típicos e o que fazer se você tem um PDF digitalizado.

## Quais fotos funcionam bem (e quais não)

O OCR acerta quase tudo quando o texto é impresso, nítido, reto e com bom contraste. Ele erra mais com:

- **Letra manuscrita**: o mecanismo foi feito para texto impresso. Com letra de mão, espere muitos erros.
- **Fotos borradas, tortas ou com pouca luz**: se a folha está inclinada, o texto é lido pior. Tire a foto de novo, de frente e com luz uniforme.
- **Texto pequeno ou de baixa resolução**: uma captura muito reduzida perde os detalhes que diferenciam um «e» de um «c». Se puder, faça a captura em tamanho real.
- **Fundos com desenhos ou texto sobre fotos**: o texto se mistura com o fundo.

Se a sua imagem é de uma folha de papel fotografada com o celular, vale endireitá-la antes com [Escanear documento](tool:scan-document), como explica [Como escanear um documento com o celular](guide:scan-document).

## Como extrair o texto de uma imagem passo a passo

1. Abra [Imagem para texto (OCR)](tool:image-to-text) e arraste as imagens, ou clique para escolhê-las. Aceita JPG, PNG, WEBP, BMP, GIF, TIFF, HEIC (o formato das fotos do iPhone) e AVIF, de até 50 MB cada. Você pode escolher várias de uma vez.
2. Em **Idioma do texto**, escolha o idioma em que o texto está escrito: espanhol, inglês, português, francês ou chinês simplificado. O idioma da página já vem selecionado. Acertar o idioma importa: com o idioma errado, os acentos e letras como o «ç» saem errados.
3. Clique em **Extrair texto**. Na primeira vez, o modelo do idioma (de 2 a 4 MB, do nosso próprio site) é baixado e fica salvo no navegador; nas próximas começa na hora.
4. Quando terminar, você verá uma **Pré-visualização** com o texto. Clique em **Copiar** para levá-lo à área de transferência ou baixe o arquivo \`.txt\`, que leva o nome da imagem.
5. Se você escolheu várias imagens, recebe um arquivo \`.txt\` por imagem, que pode baixar todos juntos em um ZIP.

![O texto extraído de uma imagem, com o botão para copiá-lo](shot:imagen-a-texto-resultado "O resultado aparece na Pré-visualização: você pode copiá-lo ou baixá-lo como arquivo .txt.")

## Conferir o resultado

Nenhum OCR é perfeito, então confira o texto antes de usá-lo, principalmente se for um dado importante:

- **Aviso de confiança baixa**: se o mecanismo não tem certeza (menos de 60 %), a ferramenta avisa («Confiança baixa»). Em geral, significa que a imagem está borrada ou torta: melhore a foto e repita.
- **Erros típicos**: ele confunde facilmente «0» e «O», «1», «l» e «I», e «rn» com «m». Confira com cuidado valores, códigos, e-mails e números de conta.
- **Quebras de linha**: o texto sai linha por linha, como na imagem. Se quiser um parágrafo corrido, será preciso juntar as linhas à mão.
- **Colunas e tabelas**: o mecanismo lê o texto, não a estrutura. Uma tabela sai como linhas de texto; para tabelas em PDF existe [PDF para Excel](tool:pdf-to-excel).

## Se o que você tem é um PDF digitalizado

Um PDF digitalizado é uma imagem de cada página. Com [OCR de PDF digitalizado](tool:ocr-pdf) você pode:

1. Enviar o PDF (até 100 MB e 100 páginas).
2. Escolher o idioma e, em **Resultado**, **PDF pesquisável** ou **Só o texto (.txt)**.
3. Deixar marcada a opção **Manter como estão as páginas que já têm texto** se o PDF mistura páginas digitalizadas com páginas que já são texto: assim só as que precisam são reconhecidas.
4. Clicar em **Reconhecer texto**. Cada página leva alguns segundos, então um documento longo demora; não feche a aba.

O PDF pesquisável é baixado com o sufixo \`-ocr.pdf\`. As páginas ficam iguais, com uma camada de texto invisível por cima: dá para pesquisar e copiar, mas a aparência não muda. Se essa opção estiver marcada e todas as páginas do PDF já tiverem texto, a ferramenta avisa que ele já é pesquisável.

## Dicas para um resultado melhor

- **Um idioma por vez**: a ferramenta reconhece com um idioma de cada vez. Se o texto mistura dois, escolha o predominante e confira as palavras do outro.
- **Imagens muito grandes**: se o lado mais longo passa de 4000 pixels, a imagem é reduzida antes de ser lida; não precisa aumentá-la.
- **Uma foto por página**: se fotografar um livro aberto, tire cada página separadamente para o texto não ficar curvo perto da lombada.
- **Texto claro sobre fundo escuro**: pode ser lido, mas com mais erros; se puder, use a versão com letra escura sobre fundo claro, que o mecanismo reconhece melhor.

## Privacidade

O reconhecimento acontece no seu dispositivo. Só são baixados, do nosso site, o mecanismo de OCR e o modelo do idioma escolhido; as imagens e os PDFs não são enviados a nenhum servidor.

## Resumo

- O OCR funciona melhor com texto impresso, nítido, reto e bem iluminado; letra manuscrita dá maus resultados.
- Em [Imagem para texto (OCR)](tool:image-to-text), escolha o idioma certo e clique em **Extrair texto**; copie ou baixe o \`.txt\`.
- Confira valores, códigos e nomes: o aviso de confiança baixa indica uma imagem que vale a pena refazer.
- Para um PDF digitalizado, use [OCR de PDF digitalizado](tool:ocr-pdf) e escolha **PDF pesquisável**.
- Tudo é processado no navegador: nada é enviado a um servidor.
`;

export default body;
