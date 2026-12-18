# AV Catálogo 360

Catálogo público das lojas do CRM de Vendas 360. O cliente entra, escolhe cor,
tamanho e quantidade, monta uma sacola e manda o pedido para o WhatsApp da loja.
Não tem pagamento e não tem login de cliente.

**No ar em:** https://catalogo.avtecnologias.com.br/av-representacoes
**Fashion Kids:** https://fashionkids.catalogo.avtecnologias.com.br

## O endereço de cada loja

Cada loja aprovada ganha um nome embaixo do domínio da AV, de graça e em dois
minutos. Não precisa comprar domínio nem mexer no domínio do cliente.

| Loja | Endereço |
| --- | --- |
| AV Representações | `catalogo.avtecnologias.com.br/av-representacoes` |
| Fashion Kids | `fashionkids.catalogo.avtecnologias.com.br` |

Funciona assim: o nome vira um *domínio de worker* na Cloudflare, que ganha
certificado próprio (até com dois níveis, como `fashionkids.catalogo...`, que o
certificado automático do plano Free sozinho não cobriria), e entra no mapa
`DOMINIOS_DAS_LOJAS` apontando para o apelido da loja. Sem o mapa, o domínio
novo cai no redirecionamento padrão e mostra o catálogo da loja errada — esse é
o passo que não pode ser esquecido.

Pelo caminho (`/apelido-da-loja`) também continua funcionando sempre.

## O que é cada coisa

| Arquivo | Para que serve |
| --- | --- |
| `01-base.sql` | As quatro tabelas do catálogo |
| `02-funcoes-site.sql` | `crm_catalogo_conferir` e `crm_catalogo_intencao_criar` |
| `03-funcao-vitrine.sql` | `crm_catalogo_publico` e `crm_catalogo_reservado` |
| `04-site-no-cadastro.sql` | O ajuste do site dentro do cadastro do produto |
| `05-whatsapp-do-crm.sql` | O número da sacola, lido da Central de Atendimento |
| `06-loja-no-crm.sql` | `crm_catalogo_loja_api`: ler e salvar os ajustes da loja |
| `07-desvio-da-loja.sql` | Faz `crm_estoque_escalavel_api` passar `loja_ler` e `loja_salvar` adiante (o `-desfazer` volta atrás) |
| `99-desfazer.sql` | Roteiro para desfazer tudo, na ordem inversa |
| `site/fonte/` | O código do site |
| `site/teste/` | Banco de mentira, servidor local e os testes de navegador |

## Os dois passos que só você pode dar

O papel `crm_catalogo_site` já existe no banco, com as permissões prontas e
**sem senha de login** — de propósito: senha não passa por aqui.

1. No painel do Cloudfy, no SQL do Postgres:

   ```sql
   ALTER ROLE crm_catalogo_site LOGIN PASSWORD 'a-senha-que-voce-escolher';
   ```

2. No painel da Cloudflare, no worker `av-catalogo-360`, em *Variables and
   Secrets* → *Add* → **Secret** (nunca "Text"), com o nome `BANCO_URL` e o
   valor:

   ```
   postgres://crm_catalogo_site:A-SENHA@possessivebull-postgres.cloudfy.live:8000/db
   ```

   Se a senha tiver `@`, `:`, `/` ou `#`, troque esses caracteres pelo código
   `%40`, `%3A`, `%2F` e `%23`, ou escolha uma senha só com letras e números.

Assim que o secret entrar, o catálogo passa a mostrar os produtos sozinho, sem
precisar publicar nada de novo.

### O que esse papel pode e não pode

Medido no banco de produção, não no papel:

| | |
| --- | --- |
| É superusuário | não |
| Tabelas da aplicação que enxerga | nenhuma |
| Funções que pode chamar | 3 |
| Limite de conexões | 25 |
| Tempo máximo por consulta | 8 s |

Ele enxerga só as duas views de estatística que a extensão `pg_stat_statements`
abre para todo mundo no banco (`pg_stat_statements` e `pg_stat_statements_info`).
Não têm dado de cliente, e o texto das consultas de outros usuários vem
mascarado. Se quiser fechar nem isso, dá para pôr as três funções num schema
só delas e tirar o `USAGE` no `public` — é só pedir.

## Como o site conversa com o banco

O site **não passa pelo n8n**. Ele fala direto com o Postgres do Cloudfy por
TCP, e só pode chamar três funções — nada mais. O papel `crm_catalogo_site`
não enxerga nenhuma tabela: se alguém puser a mão na senha dele, não consegue
ler produto, cliente nem pedido, só o que as três funções devolvem.

Preço de custo e margem nunca saem do banco: a função da vitrine não
seleciona `custo_medio`.

Cada loja é resolvida no servidor, pelo endereço (`/av-representacoes`), nunca
por nada que venha do navegador. Produto de uma loja no endereço de outra dá
404.

## Montar e publicar

```
cd site
npm install
node montar.mjs                  # gera pronto/worker.js
```

O pacote vai para a Cloudflare no worker `av-catalogo-360`
(`nodejs_compat`, data de compatibilidade 2026-11-01).

Variáveis do worker:

- `LOJA_PADRAO` — para onde a raiz redireciona (`av-representacoes`)
- `BANCO_URL` — **secret**, nunca variável comum nem arquivo
- `DOMINIOS_DAS_LOJAS` — opcional, JSON de domínio → loja
- `MENU_DAS_LOJAS` — opcional, JSON de loja → lista fixa do menu, por exemplo
  `{"fashion-kids":["Homens","Mulheres","Calçados","Ofertas"]}`. Sem ela, o menu
  mostra as categorias que os produtos publicados têm.

## Rodar na sua máquina

```
cd site
node montar-teste.mjs                     # banco de mentira
WHATSAPP_DE_TESTE=5511999999999 PORTA=8787 node teste/servidor.mjs &
node teste/navegar.mjs                    # ja aponta para .../av-representacoes
```

Os outros testes precisam do site no ar em mais de uma porta ao mesmo tempo
(com e sem logo, com e sem banner, com e sem WhatsApp). Cada arquivo de teste
comeca com um "Como rodar" dizendo quais portas subir e com quais variaveis.

## O que foi conferido

| Arquivo em `site/teste/` | Conferências | O que cobre |
| --- | --- | --- |
| `navegar.mjs` | 20 | vitrine, busca, filtro, produto, sacola e pedido (rodou também contra um PostgreSQL de verdade com os produtos reais) |
| `sem-whatsapp.mjs` | 13 | loja sem número de WhatsApp |
| `atalho-do-crm.mjs` | 8 | o atalho `/ir/<empresa>/<produto>` do botão "Ver no site" do CRM |
| `marca-e-carrinho.mjs` | 26 | logo, botão da sacola, tons das faixas e tamanho dos alvos de toque |
| `voltar-e-escolher.mjs` | 22 | caminho de volta à vitrine e escolha de cor e tamanho |
| `cabecalho-e-banner.mjs` | 30 | cabeçalho (recado, menu, lupa, sacola) e a foto da capa, no computador e no celular |
| `cartoes.mjs` | 18 | moldura de cada peça na vitrine, cartão inteiro clicável, teclado |
| `rodape.mjs` | 22 | rodapé de quatro colunas no computador, tablet, celular e loja sem WhatsApp |
| `menu.mjs` | 20 | menu fixo (Início, Homens, Mulheres, Sapatos, Ofertas), tópico vazio, endereço próprio na raiz |
| `botoes-e-interface.mjs` | 46 | todos os botões da sacola em peça com cor e tamanho, confirmação, aviso com Desfazer, esqueleto, sacola vazia |

São 225 ao todo. Sem rolagem na horizontal no computador nem no celular, sem
erro de JavaScript, sacola sempre reconferida no servidor, pedido repetido não
vira dois, e isolamento entre lojas testado nos dois sentidos.

## O logo da loja e o botão da sacola

O logo fica guardado no banco (`crm_catalogo_lojas.logo_url`) como texto, mas a
página nunca carrega esse texto: ela aponta para `/marca/logo?v=<assinatura>`,
o worker devolve a imagem e o navegador guarda por um ano. A assinatura muda
sozinha quando a loja troca o logo, então o novo aparece na hora, sem ninguém
limpar cache. O mesmo vale para `/marca/banner`. Sem logo cadastrado, a loja
mostra só o nome, como antes.

O logo aparece em dois lugares: pequeno no cabeçalho, ao lado do nome da loja,
e maior no rodapé. No cabeçalho também fica o botão "Sacola", com o número de
peças. Depois que o cliente guarda a primeira peça, aparece um botão que
acompanha a rolagem, "Ver a sacola", que leva direto para fechar o pedido; no
celular ele ocupa a largura da tela. Na própria página da sacola esse botão não
aparece, porque não teria para onde levar.

A tela "Minha loja no site", no CRM, encolhia a imagem com o `resizeImage` do
sistema, que achata tudo em JPEG com fundo branco: logo PNG com fundo
transparente enviado por lá virava um quadrado branco aparecendo no rodapé
bege. Desde 17/12/2026 ela usa o `avLojaEncolher`, que só vira JPEG quando a
imagem não tem transparência nenhuma (`catalogo/crm/remendos.mjs`).

## Cabeçalho, capa, cartões e rodapé

Desde 17/12/2026 a página segue o modelo enviado naquele dia, na mesma letra
(DM Sans) e nas cores da própria loja, sem rosa:

- **Cabeçalho**: uma faixa fina no tom de fundo da loja com "Escolha suas
  peças e finalize pelo WhatsApp" (só aparece se a loja tem WhatsApp); embaixo,
  a barra branca que fica grudada no alto, com logo e nome, o menu de
  tópicos (com "Início" sublinhado quando nada está filtrado), a lupa que abre
  a busca e o botão "Sacola" vazado. No celular, logo, lupa e sacola ficam numa
  linha e o menu rola de lado embaixo.
- **Capa**: com banner cadastrado, a foto vai de ponta a ponta com o logo e a
  chamada da loja por cima (no celular a chamada desce para baixo da foto, para
  não cobrir as crianças). Sem banner, fica só o nome e a chamada.
- **Cartões**: cada peça numa moldura com borda fina e cantos redondos, foto em
  cima e nome, categoria e preço embaixo; os preços da mesma linha ficam
  alinhados e o cartão inteiro abre o produto.
- **Rodapé**: quatro colunas separadas por fio fino. Logo com a chamada da
  loja; "Explore" com Início e as categorias; "Como comprar"; "Fale com a
  gente" com o número e o botão "Falar pelo WhatsApp". Embaixo, os direitos da
  loja à esquerda e "Desenvolvido por AV Representações e Tecnologias" à
  direita. O que a loja ainda não preencheu (sobre a loja, trocas) não aparece.

A faixa de cima e o rodapé usam o mesmo tom (`--superficie`, a cor de fundo
escolhida no CRM), de ponta a ponta da tela; só o conteúdo de dentro respeita a
largura de leitura. Cada link do rodapé tem pelo menos 40 px de altura, para o
dedo acertar no celular.

O visual e o comportamento ficam guardados no navegador por um ano, para a
loja abrir rápido, mas só quando a versão pedida é a desta cópia; versão que
não bate volta com `no-store`, para uma cópia antiga respondendo durante a
troca não prender o visual velho por um ano. Com um número de versão escrito na mão, quem já tinha
visitado continuava um ano vendo o visual antigo. Agora a versão **sai do
próprio conteúdo** dos dois arquivos (`assinatura(ESTILO + NAVEGADOR)`):
mudou uma vírgula, o endereço `/assets/estilo.css?v=…` muda junto e o
navegador baixa o novo na hora, sem ninguém precisar limpar nada.

## Menu da loja

A lista do menu fica na configuração `MENU_DAS_LOJAS` do worker (painel da
Cloudflare). A Fashion Kids usa Início, Homens, Mulheres, Calçados e Ofertas
(o tópico era "Sapatos" até 18/12/2026; a Sandália passou de "Calçado" para
"Calçados" no cadastro para cair nele).

- Cada tópico filtra pela **categoria do produto com o mesmo nome**. Maiúscula
  e minúscula não importam; acento importa ("Calcado" não é "Calçado").
- **Ofertas** não é categoria: mostra as peças com preço promocional ativo.
- Tópico sem peça ainda mostra "Ainda não tem peças em …" e o botão "Ver todas
  as peças", nunca tela em branco.

## Resumo da sacola

A sacola não pede nome nem observação. O resumo tem só Itens, Total e o botão
preto "Finalizar pedido", que abre o WhatsApp da loja com as peças e o total
escritos; a loja já sabe quem é pelo número de quem mandou. O servidor continua
aceitando `nome` e `observacao`, caso um dia voltem para a tela.

## Sistema de interface

Cinco peças, as mesmas em todas as telas:

1. **Reação antes do clique.** Com mouse, o botão sobe um fio e escurece ao
   passar por cima; ao apertar, afunda um pouco. Passar o mouse (ou encostar o
   dedo) num tópico do menu já começa a buscar as peças, então o clique chega
   com a resposta pronta. Tópico já visto volta na hora, sem buscar de novo.
2. **Esqueleto.** Se a vitrine demora mais que um instante, aparecem cartões
   cinza no formato dos de verdade. A sacola abre com duas linhas assim
   enquanto confere preço e estoque no servidor.
3. **Aviso rápido.** "Sandália · Preto · 32 foi para a sacola." com atalho
   "Ver sacola"; "… saiu da sacola." com "Desfazer". Some sozinho (3,5 s, ou
   6 s quando tem botão), espera enquanto o mouse está em cima, no máximo dois
   ao mesmo tempo, e no celular fica acima do botão da sacola.
4. **Janela de decisão.** Tirar uma peça pergunta antes ("Tirar da sacola?",
   com Manter e Tirar). O foco começa em Manter; Esc e toque fora contam como
   manter. O "−" na quantidade 1 abre a mesma pergunta em vez de não fazer nada.
5. **Vazio com próximo passo.** Sacola vazia diz o que fazer, tem "Ver as
   peças" e atalhos para os tópicos. Vitrine sem resultado oferece "Ver todas
   as peças"; sem internet, "Tentar de novo".

A opção escolhida (cor, tamanho) fica preta. A bolinha da cor ganha um anel
claro quando está marcada; sem ele, "Preto" sumia dentro do botão preto. Um
bege foi testado no ar em 17/12/2026 e voltou para o preto a pedido.

## Detalhes que já travaram a compra

Quando a loja tem domínio próprio, o `base` é vazio, e `href="${base}"` vira um
link vazio: o navegador só recarrega a página em que a pessoa está. Todo link
para a tela inicial passa pela função `inicio(base)`, que devolve `/` nesse
caso. A página do produto e a sacola também têm um link de voltar escrito.

Na sacola, cada peça era identificada por `produto|variação`, mas a chave da
variação já tem barra (`preto|32`). Separando pela barra, a peça nunca era
achada: "+", "−", quantidade digitada e "Tirar da sacola" não faziam nada em
peça com cor e tamanho. Agora produto e variação vão em atributos separados
(`data-produto`, `data-variacao`).

Com `base` vazio, trocar o endereço da barra para `""` não muda nada: depois de
"Ofertas", tocar em "Início" mostrava as peças mas deixava `?ofertas=1`, e
recarregar voltava para Ofertas. O endereço usa `/` quando a base é vazia.

A página proíbe estilo escrito dentro da tag (`style="…"`), por segurança.
Por isso a cor da bolinha vai num bloco `<style>` com a mesma chave da página,
e nada no HTML usa `style=`.

Quem decide se uma cor ou um tamanho pode ser vendido é o campo `disponivel`,
que o banco já devolve pronto. A quantidade só aparece quando a loja escolhe
mostrar o estoque, então ela nunca pode ser a única resposta: lendo só a
quantidade, toda opção de toda peça ficava riscada e ninguém conseguia comprar.

## O WhatsApp da loja sai do CRM, ninguém digita duas vezes

O número que o catálogo usa vem do **canal conectado na Central de
Atendimento** (`crm_atend_canais`, o ativo de menor slot). Quando a pessoa
trocar o número lá, o site acompanha sozinho.

O campo `whatsapp` do cadastro da loja virou reserva: só vale quando a
empresa ainda não tem canal nenhum conectado. Sem os dois, o botão
"Finalizar pedido" fica desligado.

Nesse caso o cliente lê, na sacola e também se o servidor recusar o pedido:

> Esta loja ainda não está recebendo pedidos por aqui. Sua sacola fica
> guardada, então é só voltar mais tarde para finalizar.

O recado não cita tela nenhuma do sistema. A página é pública, e quem
precisa resolver é a loja, não quem está comprando. Para a loja, o caminho
é conectar o canal na Central de Atendimento ou preencher o campo do
cadastro. O teste disso é `site/teste/sem-whatsapp.mjs`, que sobe o site duas
vezes, com e sem número, e compara.

Quem faz essa escolha é `crm_catalogo_whatsapp(empresa_id, guardado)`, em
`05-whatsapp-do-crm.sql`. Ela roda dentro das funções do site, que são
SECURITY DEFINER, então o papel do site continua sem enxergar a tabela de
canais.

**Atenção para a AV Representações:** o canal conectado hoje é o número de
teste da Meta (`+1 555-323-6067`), então é ele que o catálogo oferece. Assim
que o número de verdade entrar na Central, o catálogo troca sozinho.

## Guia da loja, para quem vende

A dona da loja tem um passo a passo proprio, com a foto da tela real:
https://claude.ai/artifact/NjeM9wh2arQXHqefWNczYw

Ele cobre entrar no CRM, cadastrar o produto, cores e tamanhos, marcar
"Mostrar este item no site", destaque, ordem e promocao com data, e o que o
cliente ve e o que nao ve. Nao fala de tabela, funcao nem worker.

## Produtos de teste da Fashion Kids

`teste/produtos-fashion-kids.sql` cria seis produtos com SKU `FK-TESTE-xx`:
com variação, com promoção ativa, esgotado, sem variação, um mostrando a
quantidade e um **fora do site de propósito**. Para tirar todos, rode só os
dois `DELETE` do começo do arquivo.

## Uma armadilha do n8n, para não cair de novo

O nó Postgres do n8n, quando a consulta é uma **expressão** (`{{ $json.sql }}`),
coloca o valor com `String.replace` do JavaScript. Aí qualquer `$'` dentro do
SQL vira um comando especial e **some**. Foi o que corrompeu a expressão
regular de UUID (`{12}$'` virou `{12};`) e derrubou a primeira tentativa de
trocar as funções.

Quando o SQL vier de fora, não passe por expressão: faça o trabalho dentro
do banco (`DO $do$ ... EXECUTE ... $do$`), que é como está hoje.
