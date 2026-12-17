# Os controles do site dentro do CRM de Vendas

A página **Produtos e serviços** do CRM ganhou uma seção **"No catálogo do
site"** no cadastro de cada produto, um sinal na lista dizendo quem está
no site e quem não está, e **dois botões de edição rápida** em cada item.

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

## Como o arquivo é alterado

O `av-fix-catalogo.js` (75 KB) **não é reescrito**. O worker `av-agenda-tema`
busca o original pelo elo `AVFIX` e aplica remendos de texto. Cada remendo tem
uma âncora que **precisa casar exatamente uma vez**; se qualquer uma errar, o
worker devolve o arquivo original intacto e diz no cabeçalho
`x-av-remendo: parado-no-remendoNxM`. Nunca serve um arquivo meio remendado.

Os remendos deste módulo estão em `remendos.mjs`, no fim do array
`AV_CAT_EXTRA` dentro do worker.

## Refazer ou mexer

```bash
cd catalogo/crm
curl -s https://crmvendas.avtecnologias.com.br/av-fix-catalogo.js -o av-fix-catalogo.js
curl -s https://crmvendas.avtecnologias.com.br/catalogo.html -o pagina-catalogo.html   # precisa estar logado
node aplicar.mjs        # confere que cada âncora casa 1 vez e gera o arquivo remendado
node --check av-fix-catalogo-remendado.js
node montar-teste.mjs   # monta a página de teste
python3 -m http.server 8799 --bind 127.0.0.1 &
node verificar.mjs      # 33 conferências no navegador (a seção do cadastro)
node edicao-rapida.mjs  # 57 conferências no navegador (os dois botões)
node gerar.mjs          # escreve novo-trecho.txt e mostra a impressão digital
```

Para publicar, o trecho entra no worker `av-agenda-tema` trocando **tudo** que
está entre a âncora

```
if (action === \"edit\") return openModal(product);"]
```

e a linha `const AV_EST_REMENDOS`. Como troca o bloco inteiro, aplicar de novo
não acumula remendo.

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
