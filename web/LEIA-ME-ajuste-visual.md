# Ajuste de proporcao e espacamento do CRM de Vendas

Data: 2026-12-15. Worker `av-agenda-tema`, versao `despesas: 20261215-dsp2`.
Tudo e camada de apresentacao. Nao toca em dado, login, API nem regra.

## O que estava errado, medido no navegador

1. **Titulo da pagina saindo da caixa.** A folha `av-fix-visual.css` define
   `font-size: clamp(30px,3.3vw,46px)` com `line-height: 1.08`. A caixa da linha
   ficava 8px menor que as proprias letras, entao o rabo do "p", do "g" e do "c"
   cedilha passava para fora e encostava no subtitulo. Medido: letras 3px abaixo
   da caixa, em todas as paginas e em todas as larguras.

2. **Cabecalho de tabela saindo da celula.** A mesma folha define, para
   `table thead th`, maiusculo com `.07em` entre as letras, `padding 14px 16px`
   e `white-space: nowrap`. Em 1366px ou menos o texto saia da celula:
   "EM ESTOQUE" +22px, "LUCRO/UN." +15px, "CUSTO UN." +10px, "VENDA UN." +9px.

3. **Faixa laranja atras do filtro de mes.** O `unified-theme.css` tem
   `[class*="-bar"] { background:#f47721 !important }`, que pega qualquer classe
   com "-bar" no nome. Pegava a minha classe `av-dsp-barra`, que e barra de
   filtro, nao grafico.

4. **Duas telas de Despesas brigando.** O sistema ganhou a sua propria tela
   (`av-fix-despesas.js`), que carrega depois da minha na mesma caixa
   `#avDespesasApp`. As duas desenhavam e quem recebia a resposta do servidor
   por ultimo apagava a da outra. Resultado: a tela mudava de forma conforme a
   demora da internet. Medido: servidor em 0ms mostrava a tela do sistema;
   servidor em 600ms mostrava a minha, com a faixa laranja junto.

5. **Painel de Relatorios sem icone.** "Lucro real e despesas" era o unico
   painel sem o quadradinho de icone, entao o titulo dele nao alinhava com os
   vizinhos.

## O que foi feito

- `web/av-ajuste-proporcao.css`: bloco injetado no fim do `<body>` pelo worker
  (por isso vence as folhas do `<head>` sem precisar editar nenhuma delas).
  Corrige 1, 2 e 3. Para desfazer, basta tirar o bloco do worker.
- `web/av-despesas.js`: classe `av-dsp-barra` virou `av-dsp-filtro`; o modulo
  desiste de desenhar quando a caixa ja tem `data-pronto` (corrige 4); o titulo
  do painel de Relatorios ganhou o mesmo icone dos vizinhos (corrige 5).

Nenhuma folha de estilo de terceiro foi editada.

## Prova

Replica das paginas reais rodando os scripts de verdade, em 1280, 1366 e
1920px, com o servidor respondendo em 0ms e em 700ms:

| medida                         | antes            | depois            |
|--------------------------------|------------------|-------------------|
| titulo (1366px)                | 45px, 3px fora   | 29px, 2px dentro  |
| cabecalhos de tabela fora      | 4 por pagina     | nenhum            |
| faixa do filtro                | #f47721          | transparente      |
| modulos desenhando a caixa     | 2 (sorteio)      | 1 (sempre o mesmo)|
| rolagem horizontal             | 0                | 0                 |
| erros de javascript            | nenhum           | nenhum            |

## Fica para decidir

- `unified-theme.css` continua com `[class*="-bar"]`, que vai pintar de laranja
  qualquer classe futura com "-bar" no nome. Hoje nao pega mais nada no site.
  Estreitar essa regra mexe em arquivo que nao e meu: so com combinado antes.
- Hoje a tela de Despesas que aparece e a do sistema. A minha tinha "Ver todos
  os meses", que a do sistema nao tem. Da para inverter em um minuto.
