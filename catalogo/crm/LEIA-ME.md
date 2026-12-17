# Os controles do site dentro do CRM de Vendas

A página **Produtos e serviços** do CRM ganhou uma seção **"No catálogo do
site"** no cadastro de cada produto, e um sinal na lista dizendo quem está
no site e quem não está.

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
node verificar.mjs      # 33 conferências no navegador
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
