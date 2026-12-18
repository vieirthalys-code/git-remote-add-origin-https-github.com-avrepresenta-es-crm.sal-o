# Os controles do site dentro do CRM de Vendas

A página **Produtos e serviços** do CRM ganhou uma seção **"No catálogo do
site"** no cadastro de cada produto, um sinal na lista dizendo quem está
no site e quem não está, **dois botões de edição rápida** em cada item e,
no alto da página, o botão **Minha loja no site**.

Nada disso é um cadastro à parte. Tudo mora no mesmo campo `catalogo` do
produto, numa chave `site`, e vai junto no mesmo "Salvar" de sempre. Preço e
estoque continuam vindo do cadastro — o site não guarda cópia de nada.

## O que a pessoa vê

- **Mostrar este item no site** — enquanto estiver desmarcado, o produto não
  aparece. Produto novo nasce desmarcado.
- **Destaque**, **Novidade** — selos na vitrine.
- **Mostrar o preço**, **Mostrar se tem em estoque** — já vêm marcados.
- **Ordem na vitrine** — menor aparece primeiro.
- **Preço promocional**, **A promoção começa**, **A promoção acaba** — o
  servidor liga e desliga a promoção sozinho na hora marcada. Se o preço
  promocional não estiver abaixo do normal, ou se a data de fim vier antes da
  de início, a tela avisa na hora.

## Os dois botões de edição rápida

No rodapé de cada item da lista, ao lado de Editar e Excluir:

- **Pôr em promoção** (só para administrador) — abre ali mesmo, dentro do
  card, o preço promocional e as datas de começo e fim, sem precisar abrir o
  cadastro inteiro. Quem já está em promoção vê o botão escrito só
  **Promoção**, e ganha um **Tirar promoção** que zera os três campos de uma
  vez. A tela avisa antes de salvar quando o item está fora do site (ninguém
  veria a promoção), quando o valor não fica abaixo do preço normal, quando a
  promoção acabaria antes de começar e quando não há data de fim. Salva pelo
  mesmo `catalogo_salvar` de sempre, que por regra do servidor **nunca mexe em
  quantidade**; o resto do ajuste do site (ordem, destaque, novidade) vai
  junto sem se perder.
- **Ver no site** — abre a peça no catálogo em outra aba. Quando o item está
  fora do site não há link para abrir, então o botão explica em uma frase que
  é preciso marcar "Mostrar este item no site" no cadastro.

O endereço do link é `catalogo.avtecnologias.com.br/ir/<empresa>/<produto>`.
Esse desvio existe porque a página do CRM conhece a **empresa**, não o apelido
da loja no site; quem traduz um no outro é o worker do catálogo, pela
amarração `EMPRESAS_DAS_LOJAS`. Loja com domínio próprio cai no domínio dela.

## A tela da loja

O botão **Minha loja no site**, no alto da página, abre tudo o que é da loja
inteira e não de um produto:

- **Mostrar a loja no site** — desmarcado, a vitrine some.
- **Mostrar no site quantas peças tem de cada cor e tamanho** — marcado, o
  site mostra o total no cartão e, na página do produto, quantas peças tem
  da cor e do tamanho escolhidos, e o campo Quantidade para no que tem.
  Desmarcado, o site só diz se tem ou se está esgotado. Começa desmarcado em
  loja nova; a Fashion Kids saiu marcada (`catalogo/12-quantidade-na-loja.sql`).
- **Endereço da loja** — o apelido que vira o link. Em loja que já existe ele
  é só de leitura, e a tela mostra o endereço inteiro embaixo, do jeito que
  se manda para a cliente. Em loja nova dá para escolher, com aviso de que
  depois não muda.
- **Nome da loja** e **Frase de abertura** — o que aparece no topo do site.
- **Sobre a loja** e **Trocas e devoluções** — os dois textos do rodapé.
- **Logo** e **Banner** — escolhe a imagem do computador; a própria página
  encolhe antes de mandar (320 px o logo, 1400 px o banner). Tem **Tirar**
  para voltar a ficar sem. O encolhedor daqui **não** é o do sistema: o do
  sistema entrega sempre JPEG, que não guarda transparência, e logo de PNG
  vazado virava um quadrado branco aparecendo no rodapé bege do site. O
  `avLojaEncolher` olha os pontos da imagem e só vira JPEG quando não há
  transparência nenhuma; se o navegador não deixar ler os pontos, guarda em
  PNG, que no pior caso fica maior mas nunca estragado.
- **Cores** — letra, fundo e destaque, com um pedaço de vitrine de mentira ao
  lado que muda na hora, para a pessoa ver antes de salvar.
- **WhatsApp dos pedidos** — não se digita aqui. Vem do número ligado na
  Central de Atendimento; se não houver número, a tela avisa que a sacola
  fica guardada e ninguém consegue finalizar.

Quem não é administrador vê a tela, mas sem o botão de salvar.

Do lado do banco quem atende é `crm_catalogo_loja_api` (arquivo
`catalogo/06-loja-no-crm.sql`), com as ações `loja_ler` e `loja_salvar`, e
`crm_estoque_escalavel_api` passa essas duas para ela (arquivo
`catalogo/07-desvio-da-loja.sql`, e o `-desfazer` para voltar atrás). O
`whatsapp` nunca é escrito por aí. O endereço só pode ser escolhido na
criação, não pode repetir o de outra loja e não pode ser uma palavra
reservada do site.

## Pedidos do site

O botão **Pedidos do site**, ao lado de **Minha loja no site**, lista os
pedidos que os clientes finalizaram na sacola do site, do mais novo para o mais
antigo (os 60 mais recentes). É o mesmo pedido que chega no WhatsApp da loja,
para quem vai separar as peças:

- quando chegou ("Hoje às 16:22", "Ontem às 09:10" ou a data), quantas peças
  e o total;
- cada peça com a foto pequena, o nome, a cor, o tamanho, a quantidade e o
  valor; peça sem foto ou que já saiu do catálogo mostra "Sem foto";
- **Abrir o pedido com as fotos**, que abre em outra aba a mesma página do
  link que foi no WhatsApp, com as fotos grandes.

Sem pedido nenhum, a tela diz o que falta: loja ainda não criada ou escondida
leva direto para **Minha loja no site**; loja no ar só explica onde o pedido
vai aparecer. Se o servidor recusar, a tela diz por quê e tem **Tentar de
novo**. Não aparece código de pedido nem de produto na tela.

Só lê. Qualquer pessoa logada na empresa vê, não só o administrador, porque
quem separa a peça nem sempre é quem cadastra.

As fotos e o link passam pelo site: `/ir/<empresa>/imagem/<produto>` e
`/ir/<empresa>/pedido/<código>`. Esta página conhece a empresa, não o endereço
da loja; quem traduz é o worker do catálogo.

Do lado do banco quem atende é `crm_catalogo_pedidos_api`, com a ação
`pedidos_listar`, e `crm_estoque_escalavel_api` passa essa ação para ela, do
mesmo jeito do 07 (arquivo `catalogo/09-pedidos-no-crm.sql`, e o `-desfazer`
para voltar atrás).

## Aviso de pedido no celular

Dentro de **Pedidos do site** há o quadro **Aviso no celular**. Quem cuida da
loja liga o aviso no próprio aparelho e, a cada pedido finalizado no site, o
celular mostra uma notificação de aplicativo: "Pedido novo de Ana Souza",
quantas peças, o total e as três primeiras peças com cor e tamanho (no
Android, com a foto da primeira). Tocando, abre a página do pedido com as
fotos. Não passa por e-mail nem por WhatsApp.

Como ligar:

- **Android (Chrome):** CRM, Produtos e serviços, **Pedidos do site**,
  **Ligar o aviso neste aparelho**, **Permitir**. Depois **Mandar um aviso de
  teste** para conferir.
- **iPhone (iOS 16.4 ou mais novo):** o iPhone só deixa avisar se o CRM
  estiver na tela de início. No Safari, abrir a página de produtos, tocar em
  Compartilhar, **Adicionar à Tela de Início**. Abrir pelo ícone novo, entrar
  de novo com o login (o ícone tem a própria memória) e seguir os mesmos
  passos do Android. Se o quadro disser que as notificações estão
  bloqueadas (tocaram em "Não Permitir" uma vez e o iPhone não pergunta de
  novo): Ajustes, Notificações, **CRM Vendas**, ligar **Permitir
  Notificações**; fechar o CRM de vez, abrir pelo ícone e ligar de novo.

Cada aparelho liga o seu. **Desligar o aviso neste aparelho** tira só aquele.
Se a pessoa bloqueou as notificações, o quadro explica onde liberar no
navegador em vez de mostrar um botão que não funcionaria.

**O aviso se oferece sozinho.** Apple e Google não deixam nenhum site ligar
notificação sem a pessoa tocar em Permitir uma vez no aparelho. Por isso o CRM
faz o resto sozinho, ao abrir a página de produtos:

- Aparelho que já deu a permissão: o aviso liga (ou religa) sem perguntar
  nada e sem mostrar nada. Serve também para o aparelho que perdeu a inscrição
  (troca de chave, serviço de entrega que esqueceu o aparelho).
- Celular sem a permissão: aparece um cartão logo abaixo do título,
  **Aviso de pedido no celular**, com **Ativar aviso** e **Agora não**. Um
  toque em Ativar, depois em Permitir, e pronto; o cartão diz "Aviso ligado
  neste celular" e some em 6 segundos.
- iPhone no Safari (fora da tela de início): o cartão ensina a pôr o CRM na
  tela de início.
- Celular com as notificações bloqueadas: o cartão dá o caminho para liberar
  (iPhone: Ajustes, Notificações, CRM Vendas; Android: ícone ao lado do
  endereço, Permissões, Notificações).
- **Agora não** (ou **Entendi**) esconde o cartão por 3 dias naquele aparelho.
  Quem tocou em **Desligar o aviso neste aparelho** não é religado sozinho
  nem vê o cartão de novo; para voltar, liga em **Pedidos do site**.
- No computador não aparece cartão; lá continua pelo quadro em Pedidos do
  site.

**Ícone da tela de início.** O CRM na tela de início usa o ícone da AV: fundo
branco e o AV laranja da logo (180 px no iPhone, 192 e 512 no Android, com
folga para o recorte redondo). O selo pequeno da notificação é o AV em branco.
O endereço dos ícones leva `?v=2` para o celular não reaproveitar o antigo.
Quem já tinha o CRM na tela de início continua com o ícone velho, porque o
iPhone guarda o ícone na hora em que ele é adicionado: para trocar, apagar o
ícone antigo, abrir a página de produtos no Safari e adicionar de novo. O
ícone novo começa sem a permissão, então o cartão aparece e é só tocar em
**Ativar aviso** de novo. O ícone e o manifesto só vão na página de produtos:
é dela que se adiciona.

Por dentro:

- O banco guarda os aparelhos em `crm_catalogo_avisos`
  (`catalogo/10-avisos-no-celular.sql`, e o `-desfazer`). Só o dono do banco lê
  a tabela; o CRM liga, desliga e confere pela ação `avisos_*` da mesma porta
  do 09, e o site só chama três funções.
- Quem manda é o worker do catálogo (`av-catalogo-360`), com a chave guardada
  no segredo `AVISO_CHAVE`. A mensagem vai cifrada para cada aparelho; o
  serviço de entrega (Google, Apple, Mozilla, Microsoft) não lê. Cada pedido
  avisa uma vez só, mesmo que o cliente aperte "Finalizar" de novo.
- O worker `av-agenda-tema` serve o "aplicativo" do CRM e o botão de teste
  (`aplicativo/rotas.js`, montado por `aplicativo/montar.mjs`):
  `/av-avisos-sw.js`, `/av-avisos-app.webmanifest`, `/av-avisos-192.png`,
  `/av-avisos-512.png`, `/av-avisos-180.png`, `/av-avisos-selo.png` e
  `/av-avisos-teste`. Os nomes começam com `av-avisos-` de propósito:
  `/av-app*` é do worker `av-downloads` e `/api/*` vai direto para o
  servidor, sem passar por worker nenhum.
- O botão de teste confere a sessão e o aparelho no próprio CRM e pede o
  aviso ao worker do catálogo pelo elo `CATALOGO`, num endereço interno
  (`avisos.interno`) que não existe na internet.
- **Cache do celular.** O arquivo da página de produtos fica guardado no
  navegador por 7 dias. Para quem abriu a página na semana ver o quadro novo
  (e qualquer remendo futuro), a página de produtos passa a buscar o catálogo
  em `/av-cat-precos.js?v=<VERSAO.ux>-r<impressão dos remendos>`: mudou um
  remendo, muda o endereço. É o mesmo arquivo, servido pelo mesmo trecho do
  worker. Se o arquivo base do `crmvendas-av-fix` mudar, aumentar
  `VERSAO.ux` no `av-agenda-tema`.

## Foto de cada cor

Para o site mostrar a foto preta quando o cliente toca em Preto e a azul
quando toca em Azul:

1. CRM, Produtos e serviços, **Editar** o produto.
2. Em **Cores e tamanhos**, dentro de cada cor, tocar no quadrado azul
   tracejado **Adicionar foto** (com o nome da cor embaixo) e escolher a foto.
3. **Salvar.**

A foto entra junto das outras do produto (o limite continua 4), já marcada
com a cor. Depois disso, o quadrado mostra a foto (tocar nela troca), com
**Trocar foto** e **Remover foto** ao lado. Linha repetida da mesma cor (Azul
33 e Azul 34) usa a foto da primeira; linha sem nome de cor mostra o quadrado
apagado, pedindo o nome. Funciona com uma cor só.

Com cor, o botão grande de **Fotos do item** (escolher arquivos e **Remover
todas as fotos**) some: a foto entra só pelo quadrado da cor, e o título diz
isso. As fotos que já estão no produto continuam ali, cada uma com o **×** para
tirar; sem foto nenhuma, fica só o título. Cor nova ainda sem nome não esconde
o botão; apagar o nome, tirar a cor ou virar serviço traz o botão de volta.
Produto sem cor (um batom) e serviço ficam como sempre foram. Com duas cores
ou mais, aparece também, embaixo de cada foto, **Esta foto é da cor:**, para
marcar uma foto que já está lá; **Todas as cores** é o padrão. Em serviço,
nada disso aparece.

Apagar uma foto leva a marcação junto. Trocar o nome da cor leva a foto junto
(Preto vira Preta; com duas linhas Preto, vai quando a última muda), menos
quando o nome novo é de outra cor que já tem foto própria. Se a cor sair das
variações, a foto marcada com ela volta a valer para todas. A promoção rápida
e a importação guardam a marcação que já estava.

Em **Pedidos do site**, a foto de cada peça é a da cor pedida.

Por dentro: a marcação vai em `catalogo.fotos_cor` (`{ marca da foto: cor }`,
explicado em `catalogo/LEIA-ME.md`), no mesmo salvar de sempre; o banco grava
o `catalogo` inteiro como veio, então todo caminho que salva leva
`fotos_cor`. Remendos: as funções `avCorFotos*` ficam em `AJUDANTES` (que o
remendo 1 põe antes de `openModal`), o remendo 2 lê a marcação ao abrir, o 3
grava ao salvar, o 4 mantém na importação e o 9 desenha os campos depois das
fotos. O botão dentro de cada cor é `avCorLinhasPintar`, chamado pelo
remendo 10 (fim de `renderVariants`), pelo 9 e pelo 11 (grade sem foto
nenhuma).

## Como o arquivo é alterado

O `av-fix-catalogo.js` (75 KB) **não é reescrito**. O worker `av-agenda-tema`
busca o original pelo elo `AVFIX` e aplica remendos de texto. Cada remendo tem
uma âncora que **precisa casar exatamente uma vez**; se qualquer uma errar, o
worker devolve o arquivo original intacto e diz no cabeçalho
`x-av-remendo: parado-no-remendoNxM`. Nunca serve um arquivo meio remendado.

Os remendos deste módulo estão em `remendos.mjs`, no fim do array
`AV_CAT_EXTRA` dentro do worker.

## Refazer ou mexer

**Cuidado com o primeiro passo.** Baixar o `av-fix-catalogo.js` do CRM **não**
traz mais o arquivo de origem: o worker remenda antes de entregar, então o que
vem pela rede já está remendado e nenhuma âncora casa. Quem devolve o original
é o `tirar-remendos.mjs`, desfazendo um por um os remendos **que estão no ar**
— os do git, não os que você acabou de escrever.

```bash
cd catalogo/crm
curl -s https://crmvendas.avtecnologias.com.br/av-fix-catalogo.js -o av-fix-servido.js
curl -s https://crmvendas.avtecnologias.com.br/catalogo.html -o pagina-catalogo.html   # precisa estar logado
git show HEAD:catalogo/crm/remendos.mjs > remendos-no-ar.mjs
node tirar-remendos.mjs ./remendos-no-ar.mjs   # escreve av-fix-catalogo.js, o original de 75 KB
node aplicar.mjs        # confere que cada âncora casa 1 vez e gera o arquivo remendado
node --check av-fix-catalogo-remendado.js
node montar-teste.mjs   # monta a página de teste
python3 -m http.server 8799 --bind 127.0.0.1 &
node verificar.mjs      # 33 conferências no navegador (a seção do cadastro)
node edicao-rapida.mjs  # 57 conferências no navegador (os dois botões)
node loja.mjs           # 67 conferências no navegador (a tela da loja)
node pedidos.mjs        # 72 conferências no navegador (Pedidos do site)
node avisos.mjs         # 92 conferências no navegador (o quadro e o cartão do aviso)
node fotos-cor.mjs      # 98 conferências no navegador (foto de cada cor)
node aplicativo/montar.mjs       # monta o bloco do av-agenda-tema
node aplicativo/teste-rotas.mjs  # 65 conferências das rotas do aviso
node gerar.mjs          # escreve novo-trecho.txt e mostra a impressão digital
```

O `tirar-remendos.mjs` só escreve se, remendando de volta, der **byte a byte**
o mesmo arquivo que a produção serve. Se algum texto trocado não aparecer
exatamente uma vez, ele para e não escreve nada — é o sinal de que o sistema
mudou e aquele remendo precisa ser reescrito.

Para publicar, o trecho entra no worker `av-agenda-tema` trocando **tudo** que
está entre a âncora

```
if (action === \"edit\") return openModal(product);"]
```

e a linha `const AV_EST_REMENDOS`. Como troca o bloco inteiro, aplicar de novo
não acumula remendo.

A frase da âncora aparece **duas vezes** dentro do próprio trecho (no começo e
no fim do remendo 7, que termina com a mesma linha). Isso é esperado; o que
não pode é ela aparecer fora da região. Na publicação, a região que está no ar
é conferida pela impressão digital do trecho gerado a partir do
`remendos.mjs` do último commit, mais a quebra de linha final; só depois o
trecho novo entra, e de novo conferido pela impressão digital e pelo tamanho
final do worker.

Para voltar atrás, o worker guarda versões: basta reimplantar a anterior pelo
painel da Cloudflare.

## Conferido em produção

Em 17/12/2026, no CRM de verdade: a seção aparece, a lista mostra "No site" e
"Fora do site", e **abrir um produto que já estava no site e salvar sem mexer
em nada manteve tudo** (`publicar`, ordem 10, promoção 26,25). A vitrine
continuou com os mesmos 6 produtos, na mesma ordem. Sem nenhum erro de
JavaScript na página.

Ainda em 17/12/2026, com os botões de edição rápida já publicados: o arquivo
que o CRM serve é **byte a byte** o mesmo que passou nas 90 conferências
(`sha256 6edc21c3…`) e o cabeçalho veio `x-av-remendo: catalogo-precos-v1`,
ou seja, todas as sete âncoras casaram. O atalho do botão "Ver no site",
pedido com um produto de verdade da Fashion Kids, respondeu 302 para
`fashionkids.catalogo.avtecnologias.com.br/produto/<id>`. A peça em si ainda
abre o recado "Catálogo fora do ar por um instante" porque falta guardar o
`BANCO_URL` no painel — é o único passo que não é meu.

Em 17/12/2026, com a tela da loja publicada: o arquivo que o CRM serve é
**byte a byte** o mesmo que passou nas 144 conferências
(`sha256 cd6e5326…`), com o cabeçalho `x-av-remendo: catalogo-precos-v1`
— as oito âncoras casaram. No CRM de verdade, logado, o botão **Minha loja
no site** abriu com os dados reais da AV (endereço `av-representacoes`, nome,
frase de abertura, texto do rodapé, as três cores e o recado de que o
WhatsApp vem da Central), sem nenhum erro de JavaScript. Salvando sem mexer
em nada, a tela disse "Salvou" e a linha no banco ficou igual — só o
`atualizado_em` andou (02:00 → 15:07). A linha da Fashion Kids não foi
tocada.

Em 17/12/2026, com o conserto do logo publicado: o arquivo que o CRM serve é
**byte a byte** o mesmo que passou nas 147 conferências
(`sha256 e12fdf98…`), e as duas ligações do worker continuaram no lugar
(`AVFIX` para o `crmvendas-av-fix` e a chave da Meta). O worker foi de
360.955 para 363.603 caracteres; antes de publicar, o pedaço trocado foi
conferido pela impressão digital, de um lado e do outro, e a troca só sairia
se as duas batessem.

Em 18/12/2026, com **Pedidos do site** publicado: o arquivo que o CRM serve é
**byte a byte** o mesmo que passou nas 219 conferências (33 + 57 + 57 + 72,
`sha256 bd2515d4…`), com o cabeçalho `x-av-remendo: catalogo-precos-v1` — as
oito âncoras casaram. O worker foi de 363.603 para 377.189 caracteres, e as
duas ligações continuaram no lugar. No banco, `crm_catalogo_pedidos_api` ficou
com a mesma impressão do ensaio local (`md5 0c943273…`) e a porta do CRM
ganhou o desvio uma vez só (9.397 → 9.509 caracteres); com token errado, as
duas respondem `NAO_AUTORIZADO`. No site, `/ir/<empresa>/pedido/<código>` e
`/ir/<empresa>/imagem/<produto>` da Fashion Kids responderam 302 para o
endereço próprio da loja, e seguindo chegam na página do pedido (200) e na
foto (200, `image/jpeg`). A tela não foi aberta logada no CRM de verdade.

Em 18/12/2026, com o **aviso no celular** publicado, em três partes:

- Banco: o 10 entrou pela execução 805445 do n8n. As cinco funções ficaram com
  a mesma impressão do ensaio local, os três pedidos que já existiam foram
  marcados como avisados (para ninguém receber aviso de pedido velho) e não há
  aparelho ligado ainda. Com token errado, tudo responde `NAO_AUTORIZADO`.
- Site: o worker do catálogo continuou servindo vitrine, sacola e pedido
  (200), e o endereço interno do teste não responde de fora (404 pelo
  endereço público, 403 forçando o nome `avisos.interno`).
- CRM: o `av-agenda-tema` foi publicado três vezes no mesmo dia (versões 87,
  88 e 89 no painel; a 86 é a de antes do aviso). A segunda trocou os nomes
  `/av-app*` e `/api/avisos-teste`, que caíam em outro worker e no servidor; a
  terceira pôs a versão no endereço do catálogo. No ar: os seis arquivos do
  aplicativo iguais byte a byte aos do repositório, `/av-avisos-teste` sem
  login responde 401, de outro site 403, GET 405; a página de produtos tem o
  manifesto e o ícone do iPhone uma vez só e carrega
  `/av-cat-precos.js?v=20261213-cat5-rg9wv2`, que é byte a byte o arquivo
  remendado que passou em 33 + 57 + 57 + 72 + 49 conferências. O
  `/av-app.webmanifest` do `av-downloads` continuou igual.
- A prova final veio do iPhone da Fashion Kids, em 18/12/2026 às 17h19: o
  quadro deu primeiro "bloqueado"; liberado em Ajustes, Notificações, CRM
  Vendas, o aparelho ficou gravado em `crm_catalogo_avisos` ("iPhone ·
  Safari", serviço da Apple) e o aviso de teste saiu três segundos depois.

Para desfazer: reimplantar a versão 86 do `av-agenda-tema` pelo painel da
Cloudflare (ou tirar o bloco de `rotas.js`, as duas linhas que chamam
`avAvisosRota` e `avAvisosCabeca` e o elo `CATALOGO`), voltar o worker do
catálogo para a versão anterior (`d246fd5a…`) e rodar
`catalogo/10-avisos-no-celular-desfazer.sql`.

Em 18/12/2026, com a **foto de cada cor** publicada, em três partes:

- Banco: o 11 entrou pela execução 806562 do n8n. As três funções ficaram com
  a mesma impressão do ensaio local (vitrine `6723041c…`, cores `d79345ba…`,
  marca `0db59ebc…`) e a vitrine manteve as permissões. As duas lojas
  responderam, com uma cor por foto em todos os produtos (todas vazias, porque
  ainda não há foto marcada).
- Site: versão 29 do `av-catalogo-360`, byte a byte o arquivo testado
  (`98f3c4d6…`), mesmos segredos e ligações. Vitrine, página do produto,
  `/imagem/<id>/0` e `/imagem/<id>/cor/<cor>` responderam 200 (a da cor com
  cache de 10 minutos; cor que não existe, maiúscula ou endereço quebrado caem
  na foto de sempre), e o atalho `/ir/<empresa>/imagem/<id>/Unica` respondeu
  302 para `/imagem/<id>/cor/unica`.
- CRM: versão 90 do `av-agenda-tema` (só a lista de remendos trocada; o resto
  conferido igual antes do envio). A página de produtos passou a buscar
  `/av-cat-precos.js?v=20261213-cat5-rmndpop` (antes `…-rg9wv2`), que é byte a
  byte o arquivo remendado (`3a728ef7…`) que passou nas conferências: 33 + 57
  + 57 + 72 + 49 + 39, mais as 60 das rotas. A tela não foi aberta logada no
  CRM de verdade.

Para desfazer: reimplantar a versão 89 do `av-agenda-tema` e a 28 do
`av-catalogo-360` pelo painel da Cloudflare, e rodar
`catalogo/11-fotos-da-cor-desfazer.sql`. A marcação já feita fica guardada no
cadastro.

Ainda em 18/12/2026, a Sandália da Fashion Kids aberta com duas linhas
"Azul" não mostrava nada, e parecia que a função não estava lá. Entrou o
recado de "duas cores diferentes" (versão 91 do `av-agenda-tema`, só a lista
de remendos trocada). A página de produtos passou a buscar
`/av-cat-precos.js?v=20261213-cat5-r1f3248g`, byte a byte o arquivo testado
(`e27cb8a8…`): 33 + 57 + 57 + 72 + 49 + 42, mais as 60 das rotas. Para
desfazer só o recado, reimplantar a versão 90.

No mesmo dia, a dona da loja pediu o botão dentro da cor, em vez do recado:
versão 92 do `av-agenda-tema` (só a lista de remendos trocada; o resto
conferido igual antes do envio, ligações e segredo iguais depois). A página de
produtos passou a buscar `/av-cat-precos.js?v=20261213-cat5-r1s260i8`, byte a
byte o arquivo testado (`b448c833…`, 162.319 bytes): 33 + 57 + 57 + 72 + 49
+ 71, mais as 60 das rotas. Logo depois do envio, uma busca ainda trouxe o
arquivo velho no endereço novo (alguns segundos até chegar a todos os
servidores); 30 segundos depois, três buscas seguidas vieram com o novo. Esse
arquivo não fica guardado na Cloudflare (sem `cf-cache-status`), só no
navegador de quem abriu. A tela não foi aberta logada no CRM de verdade. Para
desfazer, reimplantar a versão 91.

Logo depois, com o botão no ar, ela pediu "um quadrado destacado, visível":
versão 93 do `av-agenda-tema` (só a lista de remendos; ligações e segredo
iguais). O botão virou um quadrado de 120 x 120, tracejado em azul `#2B5BD7`
sobre `#EDF3FF`, com câmera, "Adicionar foto" e o nome da cor; o estilo vai
com seletor de quatro ids porque o tema pinta a borda de todo botão com
`!important`. Esperei 40 segundos antes de buscar: a página passou a pedir
`/av-cat-precos.js?v=20261213-cat5-rg4faiv`, e as três buscas vieram byte a
byte com o arquivo testado (`f4b86e9b…`, 164.948 bytes): 33 + 57 + 57 + 72 +
49 + 78, mais as 60 das rotas. Para desfazer, reimplantar a versão 92.

Depois ela pediu "a quantidade de cada peça no site": versão 94 do
`av-agenda-tema` (só a lista de remendos; ligações e segredo iguais), com a
caixa **Mostrar no site quantas peças tem de cada cor e tamanho** nos Ajustes
da loja. O banco (`catalogo/12-quantidade-na-loja.sql`) e o site
(`av-catalogo-360` versão 30) foram antes, e a tela velha salvando sem o campo
não desliga nada. Esperei 40 segundos: a página passou a pedir
`/av-cat-precos.js?v=20261213-cat5-r1a10p1q`, e as três buscas vieram byte a
byte com o arquivo testado (`ba175644…`, 165.937 bytes), ainda com o quadrado
da foto: 33 + 57 + 67 + 72 + 49 + 78, mais as 60 das rotas. Para desfazer,
reimplantar a versão 93.

Em seguida ela pediu "tire o botão grande de fotos quando tiver cor": versão
95 do `av-agenda-tema` (só a lista de remendos; ligações e segredo iguais;
lido de volta, o worker no ar é byte a byte o montado, sha `4e5cde63…`,
450.404 caracteres). Com cor, o envio de **Fotos do item** some e a foto entra
pelo quadrado da cor. Esperei 40 segundos: a página passou a pedir
`/av-cat-precos.js?v=20261213-cat5-r1j1jmrx`, e as três buscas vieram byte a
byte com o arquivo testado (`d27e70dc…`, 167.679 bytes): 33 + 57 + 67 + 72 +
49 + 98, mais as 60 das rotas. Para desfazer, reimplantar a versão 94.

Depois ela pediu "uma logo bonita" na tela de início e as notificações "já
ativas automaticamente em todos os celulares": versão 96 do `av-agenda-tema`,
em 18/12/2026 às 21h20 UTC (18h20 em Brasília), trocando as duas regiões
que são minhas numa publicação só: o bloco do aplicativo (ícones novos,
`?v=2`, fundo branco no manifesto) e a lista de remendos (o cartão que oferece
o aviso e a religação sozinha). Ensaiada antes em worker falso (17
conferências, inclusive com as regiões na ordem trocada). Lido de volta, o
worker no ar é byte a byte o montado (sha `5c24c401…`, 464.378 caracteres),
com as mesmas ligações e o segredo herdado. No ar: os quatro ícones com `?v=2`,
o manifesto e o arquivo do aviso iguais byte a byte aos do repositório;
`/av-avisos-teste` sem login continua 401; a página de produtos tem o ícone
`/av-avisos-180.png?v=2` e passou a pedir
`/av-cat-precos.js?v=20261213-cat5-rif2wlf`, e as três buscas vieram byte a
byte com o arquivo testado (177.013 bytes): 33 + 57 + 67 + 72 + 92 + 98, mais
as 65 das rotas. A tela não foi aberta logada no CRM de verdade. Para
desfazer, reimplantar a versão 95.
