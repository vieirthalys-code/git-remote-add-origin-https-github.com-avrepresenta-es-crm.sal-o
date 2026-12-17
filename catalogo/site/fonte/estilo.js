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
/* A faixa de cima e o rodape usam o mesmo bege, para a pagina ter um comeco
   e um fim do mesmo tom. Vao de ponta a ponta da tela; so o conteudo de
   dentro e que respeita a largura de leitura. */
.topo{background:var(--superficie);position:sticky;top:0;z-index:20}
.abertura{background:var(--superficie);border-bottom:1px solid var(--linha)}
.abertura+.faixa{padding-top:var(--entre-blocos)}
.topo-grade{display:flex;align-items:center;gap:.9rem;min-height:4.75rem}
.marca{display:flex;align-items:center;gap:.75rem;text-decoration:none;margin-right:auto;min-width:0}
.marca img.logo-topo{height:3rem;width:auto;max-width:min(40vw,11rem);object-fit:contain;flex:none}
.marca-nome{font-weight:500;letter-spacing:-.01em;font-size:1.05rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.botao-sacola{
  display:inline-flex;align-items:center;gap:.5rem;min-height:var(--area-toque);flex:none;
  padding:0 1.1rem;border:1px solid var(--tinta);background:var(--tinta);color:var(--papel);
  border-radius:999px;cursor:pointer;text-decoration:none;white-space:nowrap;
}
.botao-sacola:hover{background:var(--acao-sobre);border-color:var(--acao-sobre)}
.icone{flex:none}
.conta-sacola{
  display:inline-grid;place-items:center;min-width:1.45rem;height:1.45rem;padding:0 .35rem;
  background:var(--papel);color:var(--tinta);border-radius:999px;font-size:.78rem;font-weight:500
}
.conta-sacola[hidden]{display:none}
@media (max-width:40rem){
  .marca img.logo-topo{height:2.6rem}
  .topo-grade{min-height:4.25rem;gap:.7rem}
  .botao-sacola{padding:0 .9rem}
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
.carrinho[hidden]{display:none}
@media (max-width:40rem){
  .carrinho{left:max(1rem,env(safe-area-inset-left,0px))}
}

/* ---------- capa ---------- */
.capa{padding-block:var(--entre-blocos) 1.2rem}
.capa h1{margin:0 0 .4rem;font-size:clamp(1.65rem,4.2vw,2.6rem);line-height:1.15;letter-spacing:-.02em;font-weight:500}
.capa p{margin:0;max-width:46ch;color:var(--apagado)}
.capa-banner{margin-bottom:1.4rem;border-radius:var(--raio);overflow:hidden;background:var(--moldura);aspect-ratio:21/6}
.capa-banner img{width:100%;height:100%;object-fit:cover}

/* ---------- filtros ---------- */
.filtros{padding-block:1.2rem;display:flex;flex-wrap:wrap;gap:.6rem;align-items:center}
.busca{flex:1 1 16rem;min-width:0;max-width:26rem;display:flex;align-items:center;gap:.5rem;border:1px solid var(--linha-controle);border-radius:var(--raio);padding-inline:.75rem;min-height:var(--area-toque);background:var(--papel)}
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
@media (max-width:40rem){
  .grade{grid-template-columns:repeat(auto-fill,minmax(min(100%,10.5rem),1fr));gap:1rem .8rem}
  .cartao h2{font-size:.95rem;margin-top:.6rem}
  .cartao .categoria{font-size:.8rem}
}
.cartao{display:flex;flex-direction:column;height:100%}
.cartao a.foto{display:block;text-decoration:none;background:var(--moldura);border-radius:var(--raio);overflow:hidden;aspect-ratio:4/5;position:relative}
.cartao a.foto img{width:100%;height:100%;object-fit:cover;transition:transform .35s ease}
.cartao a.foto:hover img{transform:scale(1.03)}
.sem-foto{width:100%;height:100%;display:grid;place-items:center;color:var(--apagado);font-size:.85rem;text-align:center;padding:1rem;text-decoration:none}
.selos{position:absolute;inset:auto auto .6rem .6rem;display:flex;gap:.35rem;flex-wrap:wrap}
.selo{background:var(--tinta);color:var(--papel);font-size:.72rem;letter-spacing:.02em;padding:.25rem .5rem;border-radius:var(--raio)}
.selo.claro{background:var(--aviso);color:var(--aviso-tinta)}
.selo.esgotado{background:var(--papel);color:var(--apagado);border:1px solid var(--linha-controle)}
.cartao h2{margin:.75rem 0 .2rem;font-size:1rem;font-weight:500;line-height:1.35}
.cartao h2 a{text-decoration:none}
.cartao h2 a:hover{text-decoration:underline;text-underline-offset:.18em}
.cartao .categoria{margin:0;color:var(--apagado);font-size:.85rem}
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
.galeria .principal{background:var(--moldura);border-radius:var(--raio);overflow:hidden;aspect-ratio:4/5}
.galeria .principal img{width:100%;height:100%;object-fit:cover}
.miniaturas{display:flex;gap:.5rem;flex-wrap:wrap;list-style:none;margin:0;padding:0}
.miniaturas button{width:4.25rem;height:4.25rem;padding:0;border:1px solid var(--linha);background:var(--moldura);border-radius:var(--raio);overflow:hidden;cursor:pointer}
.miniaturas button[aria-current="true"]{border-color:var(--tinta)}
.miniaturas img{width:100%;height:100%;object-fit:cover}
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
.estoque{margin-top:.8rem;color:var(--apagado);font-size:.9rem}

/* ---------- sacola ---------- */
.sacola{padding-block:var(--entre-blocos);display:grid;gap:var(--entre-blocos);grid-template-columns:1fr}
@media (min-width:58rem){.sacola{grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);align-items:start}}
.itens{list-style:none;margin:0;padding:0;border-top:1px solid var(--linha)}
.item{display:grid;grid-template-columns:5rem 1fr;gap:1rem;padding:1.1rem 0;border-bottom:1px solid var(--linha)}
.item .foto{background:var(--moldura);border-radius:var(--raio);overflow:hidden;aspect-ratio:4/5}
.item .foto img{width:100%;height:100%;object-fit:cover}
.item h3{margin:0 0 .2rem;font-size:1rem;font-weight:500}
.item .variacao{margin:0 0 .5rem;color:var(--apagado);font-size:.88rem}
.item .linha-fim{display:flex;flex-wrap:wrap;gap:.75rem;align-items:center;justify-content:space-between}
.tirar{border:0;background:none;padding:.35rem 0;color:var(--apagado);cursor:pointer;text-decoration:underline;text-underline-offset:.2em;font-size:.9rem}
.tirar:hover{color:var(--tinta)}
.resumo{background:var(--superficie);border-radius:var(--raio);padding:1.3rem}
.resumo h2{margin:0 0 .9rem;font-size:1.1rem;font-weight:500}
.resumo dl{margin:0 0 1rem;display:grid;grid-template-columns:1fr auto;gap:.5rem 1rem}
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
.rodape{border-top:1px solid var(--linha);background:var(--superficie);margin-top:var(--entre-blocos)}
.rodape-marca{padding-top:2rem}
.rodape-marca img{height:4.5rem;width:auto;max-width:min(66vw,16rem);object-fit:contain}
.rodape-grade{display:grid;gap:1.5rem;padding-block:2rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))}
.rodape-marca+.rodape-grade{padding-top:1.2rem}
.rodape h2{margin:0 0 .5rem;font-size:.82rem;letter-spacing:.08em;text-transform:uppercase;color:var(--apagado);font-weight:500}
.rodape p,.rodape ul{margin:0;color:var(--apagado);font-size:.92rem}
.rodape ul{list-style:none;padding:0;display:grid}
/* no celular o dedo precisa de alvo, entao cada link do rodape ocupa a
   altura minima de toque em vez da altura da letra */
.rodape a{text-decoration:none;display:inline-flex;align-items:center;min-height:var(--area-toque)}
.rodape a:hover{text-decoration:underline;text-underline-offset:.18em}
.creditos{border-top:1px solid var(--linha);padding-block:1rem;color:var(--apagado);font-size:.85rem}
body.com-carrinho .creditos{padding-bottom:calc(5.5rem + env(safe-area-inset-bottom,0px))}

/* ---------- aviso de página ---------- */
.aviso-pagina{max-width:46ch;margin:0 auto;padding:5rem var(--respiro)}
.aviso-pagina h1{font-size:1.5rem;font-weight:500;margin:0 0 .6rem;letter-spacing:-.01em}
.aviso-pagina p{color:var(--apagado);margin:0 0 1.2rem}

@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{animation-duration:.01ms !important;transition-duration:.01ms !important}
}
`;
