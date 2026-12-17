/* Confere a moldura de cada peca na vitrine: borda, cantos redondos, cartoes
   do mesmo tamanho lado a lado, o cartao inteiro abrindo o produto e o teclado
   passando uma vez so por peca. No computador e no celular.

   Como rodar:
     node montar-teste.mjs
     WHATSAPP_DE_TESTE=5511999999999 PORTA=8787 node teste/servidor.mjs &
     node teste/cartoes.mjs
*/
import { createRequire } from "node:module";
const exigir = createRequire(import.meta.url);
const { chromium } = exigir("playwright");

const SITE = process.env.SITE || "http://localhost:8787/av-representacoes";

const resultados = [];
function marcar(nome, passou, detalhe) {
  resultados.push(passou);
  console.log((passou ? "OK   " : "FALHA") + " | " + nome + (detalhe ? " | " + detalhe : ""));
}

const navegador = await chromium.launch({ args: ["--no-sandbox"] });
const erros = [];

/* ---------- computador ---------- */
{
  const ctx = await navegador.newContext({ viewport: { width: 1366, height: 900 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(SITE, { waitUntil: "load" });

  const r = await p.evaluate(() => {
    const cartoes = [...document.querySelectorAll(".cartao")];
    const c = cartoes[0];
    const est = getComputedStyle(c);
    const linhaDeCima = cartoes.filter((x) => Math.abs(x.getBoundingClientRect().top - c.getBoundingClientRect().top) < 2);
    const alturas = linhaDeCima.map((x) => Math.round(x.getBoundingClientRect().height));
    const fundosDoPreco = linhaDeCima.map((x) => Math.round(x.querySelector(".precos").getBoundingClientRect().bottom));
    const foto = c.querySelector("a.foto").getBoundingClientRect();
    const caixa = c.getBoundingClientRect();
    return {
      qtd: cartoes.length,
      borda: est.borderTopWidth + " " + est.borderTopStyle + " " + est.borderTopColor,
      raio: parseFloat(est.borderTopLeftRadius),
      fundo: est.backgroundColor,
      corpo: getComputedStyle(document.body).backgroundColor,
      porLinha: linhaDeCima.length,
      alturas, fundosDoPreco,
      fotoDentro: foto.left >= caixa.left && foto.right <= caixa.right && foto.top >= caixa.top,
      textoComFolga: c.querySelector("h2").getBoundingClientRect().left - caixa.left,
      todosComBorda: cartoes.every((x) => getComputedStyle(x).borderTopStyle === "solid" && parseFloat(getComputedStyle(x).borderTopWidth) >= 1)
    };
  });
  marcar("a vitrine mostra os cartoes", r.qtd >= 3, r.qtd + " pecas");
  marcar("cada peca tem borda em volta", r.todosComBorda && r.borda.startsWith("1px solid"), r.borda);
  marcar("os cantos da moldura sao redondos", r.raio >= 6, r.raio + "px");
  marcar("o cartao e branco", r.fundo === "rgb(255, 255, 255)", r.fundo);
  marcar("a foto fica dentro da moldura", r.fotoDentro);
  marcar("o nome nao encosta na borda", r.textoComFolga >= 12, Math.round(r.textoComFolga) + "px");
  marcar("varias pecas por linha no computador", r.porLinha >= 3, r.porLinha + " por linha");
  marcar("cartoes da mesma linha tem a mesma altura", new Set(r.alturas).size === 1, r.alturas.join(", "));
  marcar("os precos da mesma linha ficam alinhados embaixo", new Set(r.fundosDoPreco).size === 1, r.fundosDoPreco.join(", "));

  /* passar o mouse destaca a peca */
  const antes = await p.evaluate(() => getComputedStyle(document.querySelector(".cartao")).boxShadow);
  await p.hover(".cartao >> nth=0");
  await p.waitForTimeout(350);
  const depois = await p.evaluate(() => getComputedStyle(document.querySelector(".cartao")).boxShadow);
  marcar("passar o mouse destaca a peca", antes === "none" && depois !== "none", depois);

  /* clicar no preco, longe do nome e da foto, abre o produto */
  const destino = await p.evaluate(() => document.querySelector(".cartao h2 a").getAttribute("href"));
  const preco = await p.locator(".cartao >> nth=0").locator(".precos").boundingBox();
  await Promise.all([
    p.waitForURL((u) => u.pathname.includes("/produto/"), { timeout: 5000 }).catch(() => {}),
    p.mouse.click(preco.x + preco.width - 4, preco.y + preco.height / 2)
  ]);
  marcar("clicar em qualquer lugar do cartao abre a peca", new URL(p.url()).pathname === destino, new URL(p.url()).pathname);

  /* a foto grande do produto tambem tem moldura */
  const principal = await p.evaluate(() => {
    const e = document.querySelector(".galeria .principal");
    if (!e) return null;
    const s = getComputedStyle(e);
    return s.borderTopWidth + " " + s.borderTopStyle + " / " + s.borderTopLeftRadius;
  });
  marcar("a foto grande do produto tem a mesma moldura", !!principal && principal.startsWith("1px solid"), principal || "sem foto");

  /* teclado: uma parada por peca, com contorno visivel no cartao */
  await p.goto(SITE, { waitUntil: "load" });
  const paradas = await p.evaluate(() => {
    const focaveis = [...document.querySelectorAll(".cartao a")].filter((a) => a.tabIndex >= 0);
    return { focaveis: focaveis.length, cartoes: document.querySelectorAll(".cartao").length };
  });
  marcar("o teclado passa uma vez so por peca", paradas.focaveis === paradas.cartoes, paradas.focaveis + " paradas para " + paradas.cartoes + " pecas");
  await p.focus(".cartao h2 a >> nth=0");
  await p.keyboard.press("Shift+Tab");
  await p.keyboard.press("Tab");
  const contorno = await p.evaluate(() => {
    const a = document.activeElement;
    const c = a && a.closest(".cartao");
    return c ? getComputedStyle(c).outlineStyle + " " + getComputedStyle(c).outlineWidth : "foco fora do cartao";
  });
  marcar("com o teclado, o cartao em foco ganha contorno", contorno.startsWith("solid"), contorno);
  await ctx.close();
}

/* ---------- celular ---------- */
{
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(SITE, { waitUntil: "load" });
  const r = await p.evaluate(() => {
    const cartoes = [...document.querySelectorAll(".cartao")];
    const c = cartoes[0];
    const linha = cartoes.filter((x) => Math.abs(x.getBoundingClientRect().top - c.getBoundingClientRect().top) < 2);
    return {
      porLinha: linha.length,
      larg: Math.round(c.getBoundingClientRect().width),
      sobra: document.documentElement.scrollWidth - innerWidth,
      folga: Math.round(c.querySelector("h2").getBoundingClientRect().left - c.getBoundingClientRect().left)
    };
  });
  marcar("no celular, duas pecas por linha", r.porLinha === 2, r.porLinha + " de " + r.larg + "px");
  marcar("no celular, o texto tem folga da borda", r.folga >= 8, r.folga + "px");
  marcar("no celular, nada escapa para o lado", r.sobra <= 0, r.sobra + "px");
  await ctx.close();
}

marcar("nenhum erro de JavaScript", erros.length === 0, erros.join(" | ") || "nenhum");

await navegador.close();
const bons = resultados.filter(Boolean).length;
console.log(`\n${bons} de ${resultados.length} conferencias passaram`);
process.exit(bons === resultados.length ? 0 : 1);
