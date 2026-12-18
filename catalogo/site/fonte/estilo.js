/* Visual do catálogo público. Paleta e proporções tiradas do portfólio
   https://ab-portfolio.avtecnologias.com.br/catalogo/ — mesma família DM Sans,
   mesmos tons de papel, moldura de foto e linha. */

export const ESTILO = `
*,*::before,*::after{box-sizing:border-box}
:root{
  --papel:#fff;
  --superficie:#f6f5f2;
  --moldura:#eeede8;
  --tinta:#20201e;
  --apagado:#5b5a55;
  --linha:#e2e1db;
  --linha-controle:#85847c;
  --acao-sobre:#393934;
  --aviso:#d4edfb;
  --aviso-tinta:#1f3746;
  --foco:#2b6e93;
  --largura:104rem;
  --respiro:clamp(1rem,3.5vw,4.5rem);
  --entre-blocos:clamp(1.1rem,2.8vw,3rem);
  --area-toque:3rem;
  --raio:.25rem;
  --raio-cartao:.6rem;
}
html{-webkit-text-size-adjust:100%}
body{
  margin:0;background:var(--papel);color:var(--tinta);
  font:1rem/1.55 "DM Sans","DM Sans Fallback",system-ui,-apple-system,"Segoe UI",sans-serif;
  font-synthesis-weight:none;-webkit-font-smoothing:antialiased;
}
img{display:block;max-width:100%;height:auto}
a{color:inherit}
button,input,select,textarea{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--foco);outline-offset:2px;border-radius:2px}
.so-leitor{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.pular{position:absolute;left:var(--respiro);top:-4rem;z-index:30;background:var(--tinta);color:var(--papel);padding:.7rem 1rem;transition:top .15s}
.pular:focus{top:.6rem}

.faixa{max-width:var(--largura);margin-inline:auto;padding-inline:var(--respiro)}

/* ---------- topo ---------- */
/* Tres andares. O recado de como se compra fica na faixa bege, a mesma do
   rodape, para a pagina ter um comeco e um fim do mesmo tom; ele rola junto
   com a pagina. A barra branca com a marca, o menu e a sacola fica grudada
   no alto. A gaveta da busca so abre quando a pessoa toca na lupa. Tudo vai
   de ponta a ponta da tela; so o conteudo de dentro respeita a largura. */
.aviso-topo{background:var(--superficie);border-bottom:1px solid var(--linha)}
.aviso-topo p{margin:0;min-height:2.6rem;display:flex;align-items:center;justify-content:center;gap:.5rem;font-size:.9rem;text-align:center;padding-block:.35rem}
.icone-aviso{flex:none}
.topo{background:var(--papel);border-bottom:1px solid var(--linha);position:sticky;top:0;z-index:20}
.topo-grade{display:flex;align-items:center;gap:.4rem 1rem;min-height:5rem}
.marca{display:flex;align-items:center;gap:.75rem;text-decoration:none;min-width:0;flex:none;max-width:22rem}
.marca img.logo-topo{height:3.2rem;width:auto;max-width:min(40vw,11rem);object-fit:contain;flex:none}
.marca-nome{font-weight:500;letter-spacing:-.01em;font-size:1.2rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

/* o menu: texto em caixa alta, e a categoria escolhida ganha um traco
   embaixo, como aba. Entre a marca e o menu, um fio fino separa os dois. */
.menu{display:flex;align-items:stretch;gap:.2rem;margin-right:auto;min-width:0;padding-left:1.1rem;border-left:1px solid var(--linha);align-self:center}
.menu .chip{
  position:relative;display:inline-flex;align-items:center;min-height:var(--area-toque);padding:0 .8rem;
  border:0;background:none;border-radius:0;cursor:pointer;white-space:nowrap;text-decoration:none;
  text-transform:uppercase;letter-spacing:.06em;font-size:.86rem;color:var(--apagado)
}
.menu .chip:hover{color:var(--tinta)}
.menu .chip[aria-pressed="true"]{color:var(--tinta);background:none}
.menu .chip[aria-pressed="true"]::after{content:"";position:absolute;left:.8rem;right:.8rem;bottom:.35rem;height:2px;background:var(--tinta);border-radius:2px}
.topo-grade>.botao-icone{margin-left:auto}
.menu+.botao-icone{margin-left:0}

.botao-icone{
  display:inline-grid;place-items:center;width:var(--area-toque);height:var(--area-toque);flex:none;
  border:0;background:none;border-radius:999px;cursor:pointer;color:var(--tinta)
}
.botao-icone:hover,.botao-icone[aria-expanded="true"]{background:var(--superficie)}
.botao-sacola{
  display:inline-flex;align-items:center;gap:.55rem;min-height:var(--area-toque);flex:none;
  padding:0 1.15rem;border:1px solid var(--tinta);background:var(--papel);color:var(--tinta);
  border-radius:var(--raio);cursor:pointer;text-decoration:none;white-space:nowrap;
}
.botao-sacola:hover{background:var(--tinta);color:var(--papel)}
.icone{flex:none}
.conta-sacola{
  display:inline-grid;place-items:center;min-width:1.45rem;height:1.45rem;padding:0 .35rem;
  background:var(--tinta);color:var(--papel);border-radius:999px;font-size:.78rem;font-weight:500
}
.botao-sacola:hover .conta-sacola{background:var(--papel);color:var(--tinta)}
.conta-sacola[hidden]{display:none}

.gaveta{border-top:1px solid var(--linha);background:var(--papel)}
.gaveta[hidden]{display:none}
.gaveta .faixa{padding-block:.8rem}
.gaveta .busca{max-width:40rem;margin-inline:auto}

/* No celular o menu desce para uma segunda linha que corre de lado com o
   dedo, e cada aba encaixa no lugar quando para. */
@media (max-width:60rem){
  .topo-grade{
    display:grid;grid-template-columns:minmax(0,1fr) auto auto;
    grid-template-areas:"marca lupa sacola" "menu menu menu";
    column-gap:.5rem;row-gap:0;min-height:0;padding-block:.5rem 0
  }
  .marca{grid-area:marca;max-width:none}
  .topo-grade>.botao-icone{grid-area:lupa;margin-left:0}
  .botao-sacola{grid-area:sacola}
  .menu{
    grid-area:menu;margin:0 calc(-1 * var(--respiro));padding:0 calc(var(--respiro) - .8rem);border-left:0;
    overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;min-width:0
  }
  .menu::-webkit-scrollbar{display:none}
  .menu .chip{scroll-snap-align:start}
}
@media (max-width:40rem){
  .marca img.logo-topo{height:2.6rem}
  .marca-nome{font-size:1.05rem}
  .botao-sacola{padding:0 .85rem}
  .aviso-topo p{font-size:.84rem}
}

/* ---------- o botao que acompanha a rolagem ---------- */
.carrinho{
  position:fixed;z-index:25;
  right:max(1rem,env(safe-area-inset-right,0px));
  bottom:calc(1rem + env(safe-area-inset-bottom,0px));
  display:inline-flex;align-items:center;justify-content:center;gap:.6rem;
  min-height:3.25rem;padding:0 1.35rem;border-radius:999px;font-weight:500;
  background:var(--tinta);color:var(--papel);text-decoration:none;
  box-shadow:0 .35rem 1.3rem rgba(0,0,0,.28)
}
.carrinho:hover{background:var(--acao-sobre)}
/* no botao escuro de baixo, o numero volta a ser bolinha clara */
.carrinho .conta-sacola{background:var(--papel);color:var(--tinta)}
.carrinho[hidden]{display:none}
@media (max-width:40rem){
  .carrinho{left:max(1rem,env(safe-area-inset-left,0px))}
}

/* ---------- capa ---------- */
.capa{padding-block:var(--entre-blocos) .4rem}
.capa h1{margin:0 0 .4rem;font-size:clamp(1.65rem,4.2vw,2.6rem);line-height:1.15;letter-spacing:-.02em;font-weight:500}
.capa p{margin:0;max-width:46ch;color:var(--apagado)}

/* A capa com foto vai de ponta a ponta. No computador, o logo e a frase da
   loja ficam a esquerda, sobre uma sombra que escurece so aquele lado: letra
   branca precisa de fundo escuro para ser lida em qualquer foto. No celular
   nao cabe texto sobre a foto sem cobrir as criancas, entao a frase desce
   para baixo dela, em letra escura sobre o branco. */
.capa-foto{position:relative;background:var(--moldura)}
.capa-imagem{position:relative;aspect-ratio:12/5;max-height:34rem;width:100%;overflow:hidden}
.capa-imagem img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 35%}
.capa-texto{position:absolute;inset:0;margin-inline:auto;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:1rem;color:#fff}
.capa-foto::before{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;background:linear-gradient(90deg,rgba(15,15,13,.6) 0%,rgba(15,15,13,.32) 34%,rgba(15,15,13,0) 58%)}
.capa-texto{z-index:2}
.capa-logo{width:auto;height:clamp(6rem,13vw,10rem);filter:drop-shadow(0 .25rem .6rem rgba(0,0,0,.25))}
.capa-texto h1{margin:0;font-size:clamp(1.9rem,4.2vw,3.4rem);line-height:1.08;letter-spacing:-.025em;font-weight:500;max-width:13ch;text-wrap:balance;text-shadow:0 1px 14px rgba(0,0,0,.25)}
@media (max-width:40rem){
  .capa-foto{background:var(--papel)}
  .capa-foto::before{content:none}
  .capa-imagem{aspect-ratio:4/3}
  .capa-imagem img{object-position:56% 35%}
  .capa-texto{position:static;color:var(--tinta);padding-block:1.2rem .2rem;gap:.6rem}
  .capa-logo{display:none}
  .capa-texto h1{font-size:1.75rem;max-width:none;text-shadow:none}
}

/* ---------- busca ---------- */
.busca{flex:1 1 16rem;min-width:0;max-width:26rem;display:flex;align-items:center;gap:.55rem;border:1px solid var(--linha-controle);border-radius:var(--raio);padding-inline:.8rem;min-height:var(--area-toque);background:var(--papel);color:var(--apagado)}
.busca:focus-within{border-color:var(--tinta)}
.busca input{flex:1;min-width:0;border:0;background:none;padding:.5rem 0}
.busca input:focus{outline:none}
.chip{
  min-height:var(--area-toque);padding:0 .95rem;border:1px solid var(--linha-controle);
  background:var(--papel);border-radius:999px;cursor:pointer;white-space:nowrap
}
.chip:hover{border-color:var(--tinta)}
.chip[aria-pressed="true"]{background:var(--tinta);color:var(--papel);border-color:var(--tinta)}

/* ---------- grade de produtos ---------- */
.contagem{padding-block:1rem .2rem;color:var(--apagado);font-size:.92rem}
.grade{
  list-style:none;margin:0;padding:0 0 var(--entre-blocos);
  display:grid;gap:clamp(1rem,2.2vw,1.8rem);
  grid-template-columns:repeat(auto-fill,minmax(min(100%,15.5rem),1fr));
}
/* Cada peca fica numa moldura propria: borda fina, cantos redondos, foto em
   cima e o texto embaixo com folga. O cartao inteiro abre o produto. */
.cartao{
  position:relative;display:flex;flex-direction:column;height:100%;
  background:var(--papel);border:1px solid var(--linha);border-radius:var(--raio-cartao);overflow:hidden;
  transition:border-color .2s ease,box-shadow .2s ease,transform .2s ease
}
.cartao:hover{border-color:var(--linha-controle);box-shadow:0 .9rem 1.6rem -1rem rgba(32,32,30,.45);transform:translateY(-2px)}
.cartao:focus-within{border-color:var(--tinta)}
.cartao a.foto{display:block;text-decoration:none;background:var(--moldura);border-bottom:1px solid var(--linha);overflow:hidden;aspect-ratio:4/5;position:relative}
.cartao a.foto img{width:100%;height:100%;object-fit:cover;transition:transform .35s ease}
.cartao:hover a.foto img{transform:scale(1.03)}
.cartao-texto{display:flex;flex-direction:column;flex:1;padding:.85rem 1rem 1rem}
.sem-foto{width:100%;height:100%;display:grid;place-items:center;color:var(--apagado);font-size:.85rem;text-align:center;padding:1rem;text-decoration:none}
.selos{position:absolute;inset:auto auto .6rem .6rem;display:flex;gap:.35rem;flex-wrap:wrap}
.selo{background:var(--tinta);color:var(--papel);font-size:.72rem;letter-spacing:.02em;padding:.25rem .5rem;border-radius:var(--raio)}
.selo.claro{background:var(--aviso);color:var(--aviso-tinta)}
.selo.esgotado{background:var(--papel);color:var(--apagado);border:1px solid var(--linha-controle)}
.cartao h2{margin:0 0 .2rem;font-size:1rem;font-weight:500;line-height:1.35}
.cartao h2 a{text-decoration:none}
.cartao h2 a::after{content:"";position:absolute;inset:0;z-index:1}
.cartao h2 a:focus-visible{outline:none}
.cartao:has(h2 a:focus-visible){outline:3px solid var(--foco);outline-offset:2px}
.cartao:hover h2 a{text-decoration:underline;text-underline-offset:.18em}
.cartao .categoria{margin:0;color:var(--apagado);font-size:.85rem}
.cartao .precos{margin-top:auto;padding-top:.6rem}
.cartao .preco{font-size:1.05rem}
.cartao .precos:has(+ .cartao-pecas){margin-bottom:.3rem}
.cartao .cartao-pecas{margin:0;color:var(--apagado);font-size:.8rem}
@media (max-width:40rem){
  .grade{grid-template-columns:repeat(auto-fill,minmax(min(100%,10rem),1fr));gap:.8rem .7rem}
  .cartao-texto{padding:.65rem .7rem .8rem}
  .cartao h2{font-size:.95rem}
  .cartao .categoria{font-size:.8rem}
}
@media (prefers-reduced-motion:reduce){.cartao,.cartao a.foto img{transition:none}.cartao:hover{transform:none}.cartao:hover a.foto img{transform:none}}
.precos{margin-top:.45rem;display:flex;align-items:baseline;gap:.5rem;flex-wrap:wrap}
.preco{font-weight:500}
.preco-antigo{color:var(--apagado);text-decoration:line-through;font-size:.9rem}
.desconto{color:var(--aviso-tinta);background:var(--aviso);font-size:.78rem;padding:.1rem .4rem;border-radius:var(--raio)}
.sob-consulta{color:var(--apagado)}

.vazio{padding:3rem 0 4rem;color:var(--apagado);max-width:44ch}
.vazio h2{color:var(--tinta);font-weight:500;font-size:1.2rem;margin:0 0 .5rem}

/* ---------- produto ---------- */
.volta{grid-column:1/-1;margin:0}
.volta a{display:inline-flex;align-items:center;gap:.45rem;min-height:var(--area-toque);color:var(--apagado);text-decoration:none}
.volta a::before{content:"\\2190";font-size:1.05em}
.volta a:hover{color:var(--tinta)}
.produto{display:grid;gap:clamp(1.5rem,4vw,3.5rem);padding-block:var(--entre-blocos);grid-template-columns:1fr}
@media (min-width:60rem){.produto{grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr);align-items:start}}
.galeria{display:grid;gap:.6rem;max-width:32rem;align-self:start}
.galeria .principal{background:var(--moldura);border:1px solid var(--linha);border-radius:var(--raio-cartao);overflow:hidden;aspect-ratio:4/5}
.galeria .principal img{width:100%;height:100%;object-fit:cover}
.miniaturas{display:flex;gap:.5rem;flex-wrap:wrap;list-style:none;margin:0;padding:0}
.miniaturas button{width:4.25rem;height:4.25rem;padding:0;border:1px solid var(--linha);background:var(--moldura);border-radius:var(--raio);overflow:hidden;cursor:pointer}
.miniaturas button[aria-current="true"]{border-color:var(--tinta)}
.miniaturas img{width:100%;height:100%;object-fit:cover}
.miniaturas[hidden],.miniaturas li[hidden]{display:none}
.ficha h1{margin:0 0 .35rem;font-size:clamp(1.5rem,3.4vw,2.1rem);line-height:1.2;letter-spacing:-.02em;font-weight:500}
.ficha .categoria{margin:0 0 1rem;color:var(--apagado)}
.ficha .precos{margin:0 0 1.1rem;font-size:1.3rem}
.ficha .descricao{margin:0 0 1.4rem;color:var(--apagado);white-space:pre-line;max-width:52ch}
.escolha{margin:0 0 1.2rem;border:0;padding:0}
.escolha legend{padding:0;margin-bottom:.5rem;font-size:.92rem;color:var(--apagado)}
.opcoes{display:flex;flex-wrap:wrap;gap:.5rem}
.opcao{
  min-height:var(--area-toque);padding:0 .9rem;border:1px solid var(--linha-controle);
  background:var(--papel);border-radius:var(--raio);cursor:pointer;display:inline-flex;align-items:center;gap:.5rem
}
.opcao:hover:not(:disabled){border-color:var(--tinta)}
.opcao[aria-pressed="true"]{background:var(--tinta);color:var(--papel);border-color:var(--tinta)}
/* no botao preto, a bolinha ganha um anel claro: sem ele, "Preto" e
   "Azul-marinho" sumiam dentro do botao escolhido */
.opcao[aria-pressed="true"] .bolinha{border-color:var(--papel);box-shadow:0 0 0 1px var(--papel)}
.opcao:disabled{opacity:.45;cursor:not-allowed;text-decoration:line-through}
.bolinha{width:1rem;height:1rem;border-radius:999px;border:1px solid rgba(0,0,0,.25);flex:none}
.quantidade{display:inline-flex;align-items:center;border:1px solid var(--linha-controle);border-radius:var(--raio);overflow:hidden}
.quantidade button{width:var(--area-toque);height:var(--area-toque);border:0;background:var(--papel);cursor:pointer;font-size:1.1rem}
.quantidade button:hover:not(:disabled){background:var(--superficie)}
.quantidade button:disabled{opacity:.4;cursor:not-allowed}
.quantidade input{width:3.25rem;height:var(--area-toque);border:0;border-inline:1px solid var(--linha);text-align:center;background:var(--papel)}
.quantidade input:focus{outline:none;background:var(--superficie)}
.acoes{display:flex;flex-wrap:wrap;gap:.75rem;align-items:center;margin-top:1.3rem}
.botao{
  min-height:var(--area-toque);padding:0 1.4rem;border:1px solid var(--tinta);background:var(--tinta);color:var(--papel);
  border-radius:var(--raio);cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:.5rem
}
.botao:hover:not(:disabled){background:var(--acao-sobre);border-color:var(--acao-sobre)}
.botao:disabled{background:var(--papel);color:var(--apagado);border-color:var(--linha-controle);cursor:not-allowed}
.botao.vazado{background:var(--papel);color:var(--tinta);border-color:var(--linha-controle)}
.botao.vazado:hover{background:var(--superficie);border-color:var(--tinta)}
.recado{margin-top:.9rem;padding:.7rem .9rem;background:var(--aviso);color:var(--aviso-tinta);border-radius:var(--raio);font-size:.92rem}
.recado[hidden]{display:none}
.estoque{margin:-.3rem 0 1.2rem;color:var(--tinta);font-size:.95rem;font-weight:500}
.estoque[hidden]{display:none}

/* ---------- sacola ---------- */
.sacola{padding-block:var(--entre-blocos);display:grid;gap:var(--entre-blocos);grid-template-columns:1fr}
@media (min-width:58rem){.sacola{grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);align-items:start}}
.itens{list-style:none;margin:0;padding:0;border-top:1px solid var(--linha)}
.item{display:grid;grid-template-columns:5rem 1fr;gap:1rem;padding:1.1rem 0;border-bottom:1px solid var(--linha)}
.item .foto{background:var(--moldura);border:1px solid var(--linha);border-radius:var(--raio-cartao);overflow:hidden;aspect-ratio:4/5}
.item .foto img{width:100%;height:100%;object-fit:cover}
.item h3{margin:0 0 .2rem;font-size:1rem;font-weight:500}
.item .variacao{margin:0 0 .5rem;color:var(--apagado);font-size:.88rem}
.item .linha-fim{display:flex;flex-wrap:wrap;gap:.75rem;align-items:center;justify-content:space-between}
.tirar{border:0;background:none;padding:.35rem 0;color:var(--apagado);cursor:pointer;text-decoration:underline;text-underline-offset:.2em;font-size:.9rem}
.tirar:hover{color:var(--tinta)}
.resumo{background:var(--superficie);border-radius:var(--raio);padding:1.3rem}
.resumo h2{margin:0 0 .9rem;font-size:1.1rem;font-weight:500}
/* sem vao entre as colunas, o fio acima do Total sai inteiro (com vao, partia em dois) */
.resumo dl{margin:0 0 1rem;display:grid;grid-template-columns:1fr auto;gap:.5rem 0}
.resumo dd{padding-left:1rem}
.resumo dt{color:var(--apagado)}
.resumo dd{margin:0;text-align:right}
.resumo .total{font-size:1.2rem;font-weight:500;border-top:1px solid var(--linha);padding-top:.7rem;margin-top:.2rem}
.resumo .total+dd{border-top:1px solid var(--linha);padding-top:.7rem;margin-top:.2rem}
.resumo .botao{width:100%}
.resumo .obs{margin:.9rem 0 0;color:var(--apagado);font-size:.86rem}
.campo{display:block;margin-bottom:.9rem}
.campo span{display:block;margin-bottom:.3rem;font-size:.9rem;color:var(--apagado)}
.campo input,.campo textarea{width:100%;min-height:var(--area-toque);border:1px solid var(--linha-controle);border-radius:var(--raio);padding:.55rem .75rem;background:var(--papel)}
.campo textarea{min-height:5rem;resize:vertical}
.campo input:focus,.campo textarea:focus{outline:none;border-color:var(--tinta)}

/* ---------- rodapé ---------- */
/* Quatro colunas separadas por fio fino no computador; no tablet a marca fica
   sozinha em cima e o resto em duas colunas; no celular tudo empilha. */
.rodape{border-top:1px solid var(--linha);background:var(--superficie);margin-top:var(--entre-blocos)}
.rodape-grade{
  display:grid;gap:2rem 0;padding-block:clamp(2rem,4vw,3.2rem);
  grid-template-columns:minmax(0,1.1fr) minmax(0,.8fr) minmax(0,1.3fr) minmax(0,1.2fr)
}
.rodape-grade>*{min-width:0}
.rodape-grade>*+*{border-left:1px solid var(--linha);padding-left:clamp(1.5rem,2.6vw,2.6rem)}
.rodape-grade>:not(:last-child){padding-right:clamp(1.5rem,2.6vw,2.6rem)}
.rodape-loja{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:.7rem}
.rodape-marca img{display:block;height:7.5rem;width:auto;max-width:min(66vw,15rem);object-fit:contain}
.rodape .rodape-nome{margin:0;font-size:1.5rem;font-weight:500;color:var(--tinta)}
.rodape .rodape-frase{margin:0;max-width:18ch;font-size:1.2rem;line-height:1.3;color:var(--tinta);text-wrap:balance}
.rodape h2{margin:0 0 .9rem;font-size:1.3rem;font-weight:500;letter-spacing:-.01em;color:var(--tinta)}
.rodape p,.rodape ul{margin:0;color:var(--tinta);font-size:1rem}
.rodape ul{list-style:none;padding:0;display:grid}
/* cada link do rodape ocupa altura de dedo, nao so a altura da letra */
.rodape a{text-decoration:none;display:inline-flex;align-items:center;min-height:var(--area-toque)}
.rodape a:hover{text-decoration:underline;text-underline-offset:.18em}
.rodape-explore a{min-height:2.5rem}
.rodape-passo{display:flex;align-items:flex-start;gap:1rem;max-width:30ch}
.rodape-passo span{padding-top:.35rem;line-height:1.5}
.icone-grande{flex:none}
.rodape .rodape-fone{display:flex;align-items:center;gap:.75rem;font-size:1.3rem;letter-spacing:.01em;margin-bottom:1.1rem;font-variant-numeric:tabular-nums}
.rodape .botao-zap{
  display:inline-flex;align-items:center;justify-content:center;min-height:3rem;padding:0 1.5rem;
  border:1px solid var(--tinta);border-radius:var(--raio-cartao);background:transparent;color:var(--tinta);font-weight:500
}
.rodape .botao-zap:hover{background:var(--tinta);color:var(--papel);text-decoration:none}
.rodape-contato p+p{margin-top:.5rem;color:var(--apagado)}
.rodape-mais{display:grid;gap:1.5rem;padding-block:0 2rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr))}
.rodape-mais h2{font-size:1.05rem;margin-bottom:.4rem}
.rodape-mais p{color:var(--apagado);font-size:.95rem}
.creditos{
  border-top:1px solid var(--linha);padding-block:1.1rem;color:var(--apagado);font-size:.88rem;
  display:flex;flex-wrap:wrap;justify-content:space-between;gap:.4rem 2rem
}
body.com-carrinho .creditos{padding-bottom:calc(5.5rem + env(safe-area-inset-bottom,0px))}
@media (max-width:60rem){
  .rodape-grade{grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:2rem 2rem}
  .rodape-grade>*+*{border-left:0;padding-left:0}
  .rodape-grade>:not(:last-child){padding-right:0}
  .rodape-loja{grid-column:1/-1;padding-bottom:1.8rem;border-bottom:1px solid var(--linha)}
}
@media (max-width:40rem){
  .rodape-grade{grid-template-columns:minmax(0,1fr);gap:1.8rem}
  .rodape-marca img{height:6rem}
  .rodape h2{font-size:1.15rem;margin-bottom:.6rem}
  .rodape .rodape-frase{font-size:1.1rem}
  .rodape .rodape-fone{font-size:1.2rem}
  .rodape .botao-zap{width:100%}
  .creditos{flex-direction:column}
}

/* ---------- pedido aberto pelo link do WhatsApp ---------- */
/* Uma coluna so, como uma lista de separacao: a foto grande de um lado e, do
   outro, o que se confere com a peca na mao. Cor, tamanho e quantidade vem em
   letra maior que o resto. O topo so tem a marca, sem menu nem sacola. */
.topo-pedido{position:static}
.topo-pedido .topo-grade{display:flex;min-height:4.5rem;padding-block:.5rem}
.pedido{max-width:46rem;padding-block:var(--entre-blocos) 0}
.pedido-cabeca{margin-bottom:1.2rem}
.pedido-quando{margin:0 0 .25rem;color:var(--apagado);font-size:.95rem;font-variant-numeric:tabular-nums}
.pedido h1{margin:0;font-size:clamp(1.4rem,3vw,1.9rem);font-weight:500;letter-spacing:-.02em;line-height:1.2;text-wrap:balance}
.pedido-itens{list-style:none;margin:0;padding:0;border-top:1px solid var(--linha)}
.pedido-item{display:grid;grid-template-columns:minmax(0,13rem) minmax(0,1fr);gap:1.4rem;padding:1.3rem 0;border-bottom:1px solid var(--linha);align-items:start}
.pedido-foto{display:block;background:var(--moldura);border:1px solid var(--linha);border-radius:var(--raio-cartao);overflow:hidden;aspect-ratio:4/5;max-width:100%;text-decoration:none;color:var(--apagado)}
.pedido-foto img{width:100%;height:100%;object-fit:cover}
.pedido-foto .sem-foto{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.4rem;height:100%;font-size:.85rem}
.pedido-info{min-width:0}
.pedido-info h2{margin:0 0 .8rem;font-size:1.2rem;font-weight:500;line-height:1.3;letter-spacing:-.01em;overflow-wrap:anywhere}
.pedido-ficha{margin:0;display:grid;gap:.45rem}
.pedido-ficha div{display:grid;grid-template-columns:6.5rem minmax(0,1fr);align-items:baseline;gap:.75rem}
.pedido-ficha dt{color:var(--apagado);font-size:.9rem}
.pedido-ficha dd{margin:0;font-size:1.15rem;font-weight:500;overflow-wrap:anywhere}
.pedido-valor{margin:.9rem 0 0;display:flex;flex-wrap:wrap;align-items:baseline;gap:.2rem .7rem;font-variant-numeric:tabular-nums}
.pedido-valor span{color:var(--apagado);font-size:.9rem}
.pedido-valor strong{font-weight:500}
.pedido-total{margin:0;display:flex;justify-content:space-between;align-items:baseline;gap:1rem;padding:1.1rem 0;font-size:1.25rem;font-variant-numeric:tabular-nums}
.pedido-total strong{font-weight:500}
.pedido-volta{margin:.2rem 0 0}
.pedido-volta a{display:inline-flex;align-items:center;min-height:var(--area-toque);color:var(--apagado)}
.pedido-volta a:hover{color:var(--tinta)}
.rodape-pedido .creditos{border-top:0}
.topo-pedido .topo-grade,.rodape-pedido .creditos{max-width:46rem}
@media (max-width:40rem){
  .pedido-item{grid-template-columns:minmax(0,40%) minmax(0,1fr);gap:1rem;padding:1rem 0}
  .pedido-info h2{font-size:1.05rem;margin-bottom:.6rem}
  .pedido-ficha{gap:.35rem}
  .pedido-ficha div{grid-template-columns:minmax(0,1fr);gap:0}
  .pedido-ficha dd{font-size:1.05rem}
  .pedido-total{font-size:1.15rem}
}

/* ---------- aviso de página ---------- */
.aviso-pagina{max-width:46ch;margin:0 auto;padding:5rem var(--respiro)}
.aviso-pagina h1{font-size:1.5rem;font-weight:500;margin:0 0 .6rem;letter-spacing:-.01em}
.aviso-pagina p{color:var(--apagado);margin:0 0 1.2rem}

/* ---------- pecas soltas que antes tinham estilo na propria tag ---------- */
.paginacao{display:flex;flex-wrap:wrap;gap:.6rem;padding-bottom:var(--entre-blocos)}
.paginacao .chip{display:inline-grid;place-items:center;min-width:var(--area-toque);text-decoration:none}
.sacola-titulo{margin:0 0 1rem;font-size:clamp(1.4rem,3vw,1.9rem);font-weight:500;letter-spacing:-.02em}

/* ---------- 1. reacao antes do clique ----------
   Com mouse, o botao sobe um fio e escurece ao passar por cima; ao apertar,
   afunda um pouco. No celular nao ha "passar por cima", so o afundar. */
.botao,.chip,.opcao,.botao-icone,.botao-sacola,.carrinho,.quantidade button,.tirar,.miniaturas button,.botao-zap,.aviso-acao,.aviso-fechar{
  transition:background-color .16s ease,border-color .16s ease,color .16s ease,box-shadow .16s ease,transform .12s ease
}
@media (hover:hover){
  .botao:hover:not(:disabled),.botao-sacola:hover,.carrinho:hover{transform:translateY(-1px);box-shadow:0 .45rem 1rem -.55rem rgba(32,32,30,.55)}
  .carrinho:hover{box-shadow:0 .55rem 1.5rem rgba(0,0,0,.3)}
  .chip:hover,.opcao:hover:not(:disabled){transform:translateY(-1px)}
  .menu .chip:hover{transform:none;color:var(--tinta)}
  .menu .chip:hover::after{content:"";position:absolute;left:.8rem;right:.8rem;bottom:.35rem;height:2px;background:var(--linha-controle);border-radius:2px}
  .menu .chip[aria-pressed="true"]:hover::after{background:var(--tinta)}
}
.botao:active:not(:disabled),.chip:active,.opcao:active:not(:disabled),.botao-icone:active,.botao-sacola:active,
.carrinho:active,.quantidade button:active:not(:disabled),.miniaturas button:active,.aviso-acao:active{transform:scale(.97);box-shadow:none}
.menu .chip:active{transform:none;color:var(--tinta)}

/* ---------- 2. esqueleto: a espera com forma ---------- */
.esqueleto{
  display:block;border-radius:var(--raio);
  background:linear-gradient(90deg,var(--moldura) 0%,var(--superficie) 45%,var(--moldura) 90%) 0 0/220% 100%;
  animation:brilho 1.3s ease-in-out infinite
}
@keyframes brilho{from{background-position:100% 0}to{background-position:-120% 0}}
.esq-foto{aspect-ratio:4/5;border-radius:0;border-bottom:1px solid var(--linha)}
.esq-linha{height:.8rem;margin:.35rem 0;width:78%}
.esq-linha.curta{width:46%}
.esq-linha.preco{width:34%;height:1rem;margin-top:auto}
.esq-linha.botoes{width:9rem;height:var(--area-toque);margin-top:.8rem}
.esq-texto{display:inline-block;width:7rem;height:.8rem;vertical-align:middle}
.esqueleto-cartao{pointer-events:none}
.esqueleto-cartao:hover{transform:none;box-shadow:none;border-color:var(--linha)}
.esqueleto-item .foto{border:0}
[data-resultado][aria-busy="true"] .grade:not([aria-hidden]){opacity:.55;transition:opacity .2s ease}
.itens[aria-busy="true"]:not(:has(.esqueleto-item)) .item{opacity:.6;transition:opacity .2s ease}

/* ---------- 3. aviso rapido ---------- */
.avisos{
  position:fixed;z-index:40;left:50%;transform:translateX(-50%);
  bottom:calc(1rem + env(safe-area-inset-bottom,0px));
  width:min(26rem,calc(100% - 2rem));display:flex;flex-direction:column;gap:.5rem;pointer-events:none
}
body.com-carrinho .avisos{bottom:calc(5.1rem + env(safe-area-inset-bottom,0px))}
.aviso{
  pointer-events:auto;display:flex;align-items:center;gap:.4rem .75rem;
  padding:.55rem .55rem .55rem 1rem;border-radius:var(--raio-cartao);
  background:var(--tinta);color:var(--papel);font-size:.94rem;line-height:1.35;
  box-shadow:0 .7rem 1.8rem -.6rem rgba(0,0,0,.45);
  opacity:0;transform:translateY(.6rem);transition:opacity .22s ease,transform .22s ease
}
.aviso.aberto{opacity:1;transform:none}
.aviso>span{flex:1;min-width:0;padding-block:.35rem}
.aviso-acao{
  flex:none;display:inline-flex;align-items:center;min-height:2.5rem;padding:0 .8rem;border-radius:var(--raio);
  border:1px solid rgba(255,255,255,.35);background:none;color:var(--papel);font-weight:500;text-decoration:none;cursor:pointer;white-space:nowrap
}
.aviso-acao:hover{background:var(--papel);color:var(--tinta);border-color:var(--papel)}
.aviso-fechar{flex:none;width:2.5rem;height:2.5rem;border:0;border-radius:999px;background:none;color:var(--papel);opacity:.75;cursor:pointer;font-size:1.3rem;line-height:1}
.aviso-fechar:hover{opacity:1;background:rgba(255,255,255,.12)}
.aviso :focus-visible{outline-color:var(--papel)}

/* ---------- 4. janela de decisao ---------- */
.modal{
  width:min(25rem,calc(100% - 2rem));padding:0;border:0;border-radius:var(--raio-cartao);
  background:var(--papel);color:var(--tinta);box-shadow:0 1.4rem 3rem -1rem rgba(0,0,0,.45);
  animation:entrar .18s ease
}
.modal::backdrop{background:rgba(32,32,30,.48);animation:aparecer .18s ease}
.modal.fechando{opacity:0;transform:scale(.97);transition:opacity .14s ease,transform .14s ease}
.modal-miolo{padding:1.4rem 1.4rem 1.2rem}
.modal h2{margin:0 0 .45rem;font-size:1.2rem;font-weight:500;letter-spacing:-.01em}
.modal p{margin:0 0 1.3rem;color:var(--apagado)}
.modal-acoes{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:.6rem}
.modal-acoes .botao{flex:1 1 8rem}
@keyframes entrar{from{opacity:0;transform:translateY(.5rem) scale(.98)}to{opacity:1;transform:none}}
@keyframes aparecer{from{opacity:0}to{opacity:1}}

/* ---------- 5. vazio com proximo passo ---------- */
.vazio .botao{margin-top:.4rem}
.vazio-sacola{max-width:30rem;padding-top:2rem}
.vazio-sacola>svg{color:var(--linha-controle);margin-bottom:.9rem}
.atalhos{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem;margin-top:1.6rem;padding-top:1.2rem;border-top:1px solid var(--linha)}
.atalhos span{width:100%;font-size:.9rem}
.atalhos .chip{display:inline-flex;align-items:center;text-decoration:none;color:var(--tinta)}

@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{animation-duration:.01ms !important;transition-duration:.01ms !important}
  .esqueleto{animation:none}
  .botao:hover,.chip:hover,.opcao:hover,.botao-sacola:hover,.carrinho:hover,
  .botao:active,.chip:active,.opcao:active,.botao-sacola:active,.carrinho:active{transform:none}
}
`;
