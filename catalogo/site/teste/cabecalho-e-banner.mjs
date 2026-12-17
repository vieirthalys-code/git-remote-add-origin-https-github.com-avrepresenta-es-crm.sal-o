/* Confere o cabecalho novo (recado do WhatsApp, menu de categorias, lupa e
   sacola) e a capa com a foto do banner, no computador e no celular.

   Como rodar:
     node montar-teste.mjs
     printf 'data:image/jpeg;base64,%s' "$(base64 -w0 foto.jpg)" > banner-uri.txt
     WHATSAPP_DE_TESTE=5589981180154 LOGO_DE_TESTE="$(cat logo-uri.txt)" \
       BANNER_DE_TESTE_ARQUIVO=banner-uri.txt PORTA=8810 node teste/servidor.mjs &
     WHATSAPP_DE_TESTE=5511999999999 PORTA=8787 node teste/servidor.mjs &   # sem banner
     PORTA=8795 node teste/servidor.mjs &                                    # sem WhatsApp
     node teste/cabecalho-e-banner.mjs
*/
import { createRequire } from "node:module";
const exigir = createRequire(import.meta.url);
const { chromium } = exigir("playwright");

const COM = process.env.COM || "http://localhost:8810/av-representacoes";
const SEM_BANNER = process.env.SEM_BANNER || "http://localhost:8787/av-representacoes";
const SEM_WHATS = process.env.SEM_WHATS || "http://localhost:8795/av-representacoes";
const PECA = "933787d3-1359-4426-b06d-a7825eab8b7b";

const resultados = [];
function marcar(nome, passou, detalhe) {
  resultados.push(passou);
  console.log((passou ? "OK   " : "FALHA") + " | " + nome + (detalhe ? " | " + detalhe : ""));
}

/* ---------- a foto vem por endereco proprio ---------- */
const html = await (await fetch(COM)).text();
const achou = /\/marca\/banner\?v=([a-z0-9]+)/.exec(html);
marcar("a pagina aponta para o endereco do banner", !!achou, achou ? achou[0] : "nao achei");
marcar("a foto nao vai colada dentro da pagina", !/data:image\/jpeg;base64/.test(html) && html.length < 30000,
  "pagina com " + html.length + " caracteres");
const foto = await fetch(COM + "/marca/banner?v=" + (achou ? achou[1] : ""));
const bytes = new Uint8Array(await foto.arrayBuffer());
marcar("o endereco do banner devolve a foto", foto.status === 200 && foto.headers.get("content-type") === "image/jpeg" && bytes.length > 50000,
  foto.status + " " + foto.headers.get("content-type") + " " + bytes.length + " bytes");

const navegador = await chromium.launch();
const erros = [];

/* ---------- computador ---------- */
{
  const ctx = await navegador.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push("computador: " + e.message));
  await p.goto(COM, { waitUntil: "load" });

  const r = await p.evaluate(() => {
    const caixa = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; };
    const h1 = document.querySelector(".capa-foto h1");
    const img = caixa(".capa-imagem"), titulo = caixa(".capa-foto h1");
    const fotoCarregou = (() => { const i = document.querySelector(".capa-imagem img"); return !!i && i.complete && i.naturalWidth > 1000; })();
    return {
      aviso: (document.querySelector(".aviso-topo") || {}).textContent || "",
      h1: h1 ? h1.textContent.replace(/\s+/g, " ").trim() : "",
      /* o que se ve: o titulo sem o pedaco escondido para leitor de tela */
      h1Visivel: h1 ? (() => { const c = h1.cloneNode(true); c.querySelectorAll(".so-leitor").forEach((x) => x.remove()); return c.textContent.replace(/\s+/g, " ").trim(); })() : "",
      textoSobreFoto: !!(img && titulo && titulo.top >= img.top && titulo.bottom <= img.bottom),
      fotoCarregou,
      larguraFoto: img ? Math.round(img.width) : 0, tela: document.documentElement.clientWidth,
      menu: [...document.querySelectorAll(".topo .menu .chip")].map((c) => c.textContent.trim()),
      marcado: (document.querySelector('.topo .menu .chip[aria-pressed="true"]') || {}).textContent || "",
      sacola: getComputedStyle(document.querySelector(".botao-sacola")).backgroundColor,
      gavetaFechada: document.getElementById("gaveta-busca").hidden,
      rolaLado: document.documentElement.scrollWidth - innerWidth
    };
  });
  marcar("o recado do WhatsApp aparece no alto", /Escolha suas peças e finalize pelo WhatsApp/.test(r.aviso), r.aviso.trim());
  marcar("a frase da loja vai grande sobre a foto", r.h1Visivel === "Escolha, monte a sacola e finalize pelo WhatsApp." && r.textoSobreFoto, r.h1Visivel);
  marcar("quem usa leitor de tela ouve o nome da loja junto", r.h1.startsWith("AV Representações"), r.h1);
  marcar("a foto carregou e vai de ponta a ponta", r.fotoCarregou && r.larguraFoto === r.tela, r.larguraFoto + " de " + r.tela);
  marcar("o menu comeca no Inicio e traz as categorias", r.menu[0] === "Início" && r.menu.length >= 3, r.menu.join(" / "));
  marcar("Inicio comeca marcado", r.marcado.trim() === "Início", r.marcado);
  marcar("o botao da sacola e vazado, como no modelo", r.sacola === "rgb(255, 255, 255)", r.sacola);
  marcar("a gaveta da busca comeca fechada", r.gavetaFechada === true);
  marcar("sem rolagem lateral no computador", r.rolaLado === 0, r.rolaLado + "px");

  /* a lupa abre, poe o cursor no campo, e Esc fecha */
  await p.click("[data-abre-busca]");
  const aberta = await p.evaluate(() => ({
    aberta: !document.getElementById("gaveta-busca").hidden,
    foco: document.activeElement && document.activeElement.hasAttribute("data-busca"),
    expandido: document.querySelector("[data-abre-busca]").getAttribute("aria-expanded")
  }));
  marcar("a lupa abre a busca com o cursor no campo", aberta.aberta && aberta.foco && aberta.expandido === "true", JSON.stringify(aberta));
  await p.keyboard.press("Escape");
  const fechada = await p.evaluate(() => ({
    fechada: document.getElementById("gaveta-busca").hidden,
    foco: document.activeElement && document.activeElement.hasAttribute("data-abre-busca")
  }));
  marcar("Esc fecha a busca e devolve o foco para a lupa", fechada.fechada && fechada.foco, JSON.stringify(fechada));

  /* o menu do cabecalho filtra a vitrine sem recarregar */
  await p.click('.topo .menu .chip[data-categoria="Cosméticos"]');
  await p.waitForFunction(() => document.querySelectorAll(".cartao").length === 1, null, { timeout: 5000 }).catch(() => {});
  const filtro = await p.evaluate(() => ({
    qtd: document.querySelectorAll(".cartao").length,
    url: location.search,
    marcado: (document.querySelector('.topo .menu .chip[aria-pressed="true"]') || {}).textContent || ""
  }));
  marcar("o menu do cabecalho filtra a vitrine", filtro.qtd === 1 && /categoria=Cosm/.test(decodeURIComponent(filtro.url)) && filtro.marcado.trim() === "Cosméticos",
    JSON.stringify(filtro));
  await p.waitForTimeout(700);
  const visivel = await p.evaluate(() => {
    const a = document.querySelector("[data-resultado]").getBoundingClientRect();
    return Math.round(a.top) < innerHeight * 0.6;
  });
  marcar("depois de filtrar, o resultado fica a vista", visivel);

  /* na pagina do produto, o menu leva de volta a vitrine ja filtrada */
  await p.goto(COM + "/produto/" + PECA, { waitUntil: "load" });
  const link = await p.evaluate(() => {
    const a = [...document.querySelectorAll(".topo .menu a.chip")].find((x) => x.textContent.trim() === "Cosméticos");
    return a ? a.getAttribute("href") : null;
  });
  marcar("no produto, o menu e feito de links para a vitrine", !!link && /\?categoria=Cosm/.test(decodeURIComponent(link)), link);
  if (link) {
    await Promise.all([p.waitForNavigation({ waitUntil: "load" }), p.click('.topo .menu a.chip:has-text("Cosméticos")')]);
    const qtd = await p.evaluate(() => document.querySelectorAll(".cartao").length);
    marcar("o link do menu abre a vitrine filtrada", qtd === 1, qtd + " produto(s)");
  }

  /* buscar fora da vitrine leva para a vitrine com a busca feita */
  await p.goto(COM + "/produto/" + PECA, { waitUntil: "load" });
  await p.click("[data-abre-busca]");
  await p.fill("[data-busca-link]", "batom");
  await Promise.all([p.waitForNavigation({ waitUntil: "load" }), p.keyboard.press("Enter")]);
  const busca = await p.evaluate(() => ({
    url: location.search,
    qtd: document.querySelectorAll(".cartao").length,
    gavetaAberta: !document.getElementById("gaveta-busca").hidden,
    termo: (document.querySelector("[data-busca]") || {}).value
  }));
  marcar("buscar no produto leva a vitrine com o resultado", busca.url === "?busca=batom" && busca.qtd === 2, JSON.stringify(busca));
  marcar("e a busca aparece aberta, com o que a pessoa digitou", busca.gavetaAberta && busca.termo === "batom", JSON.stringify(busca));

  await ctx.close();
}

/* ---------- o botao da sacola que acompanha a rolagem continua ---------- */
{
  const ctx = await navegador.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push("botao de baixo: " + e.message));
  await p.goto(COM + "/produto/" + PECA, { waitUntil: "load" });
  await p.click("[data-guardar]");
  await p.waitForTimeout(400);
  await p.goto(COM, { waitUntil: "load" });
  await p.evaluate(() => scrollTo(0, 700));
  await p.waitForTimeout(200);
  const c = await p.evaluate(() => {
    const b = document.querySelector("[data-carrinho]");
    const r = b.getBoundingClientRect();
    const conta = b.querySelector("[data-conta-sacola]");
    return {
      visivel: !b.hidden && r.width > 0, direita: Math.round(innerWidth - r.right), baixo: Math.round(innerHeight - r.bottom),
      vai: b.getAttribute("href"), numero: conta.textContent.trim(),
      bolinha: getComputedStyle(conta).backgroundColor, fundo: getComputedStyle(b).backgroundColor
    };
  });
  marcar("o botao da sacola continua no canto de baixo, a direita", c.visivel && c.direita <= 24 && c.baixo <= 24 && /\/sacola$/.test(c.vai), JSON.stringify(c));
  marcar("o numero do botao de baixo aparece em bolinha clara", c.numero === "1" && c.bolinha === "rgb(255, 255, 255)" && c.bolinha !== c.fundo, c.bolinha + " sobre " + c.fundo);
  await ctx.close();
}

/* ---------- celular ---------- */
{
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push("celular: " + e.message));
  await p.goto(COM, { waitUntil: "load" });
  const r = await p.evaluate(() => {
    const caixa = (s) => document.querySelector(s).getBoundingClientRect();
    const marca = caixa(".marca"), sacola = caixa(".botao-sacola"), lupa = caixa("[data-abre-busca]"), menu = caixa(".topo .menu");
    const img = caixa(".capa-imagem"), h1 = caixa(".capa-foto h1");
    return {
      umaLinha: Math.abs((marca.top + marca.bottom) / 2 - (sacola.top + sacola.bottom) / 2) < 6 &&
                Math.abs((lupa.top + lupa.bottom) / 2 - (sacola.top + sacola.bottom) / 2) < 6,
      menuEmbaixo: menu.top >= sacola.bottom - 1,
      fraseEmbaixoDaFoto: h1.top >= img.bottom - 1,
      corFrase: getComputedStyle(document.querySelector(".capa-foto h1")).color,
      alturaTopo: Math.round(caixa(".topo").height),
      rolaLado: document.documentElement.scrollWidth - innerWidth
    };
  });
  marcar("no celular, marca, lupa e sacola cabem numa linha so", r.umaLinha, JSON.stringify(r));
  marcar("no celular, o menu desce para a linha de baixo", r.menuEmbaixo);
  marcar("no celular, a frase fica embaixo da foto, sem cobrir as criancas", r.fraseEmbaixoDaFoto && r.corFrase === "rgb(32, 32, 30)", r.corFrase);
  marcar("no celular, o cabecalho grudado nao passa de 120 px", r.alturaTopo <= 120, r.alturaTopo + " px");
  marcar("sem rolagem lateral no celular", r.rolaLado === 0, r.rolaLado + "px");
  await ctx.close();
}

/* ---------- loja sem banner e loja sem WhatsApp ---------- */
{
  const ctx = await navegador.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push("sem banner: " + e.message));
  await p.goto(SEM_BANNER, { waitUntil: "load" });
  const s = await p.evaluate(() => ({
    temFoto: !!document.querySelector(".capa-foto"),
    h1: (document.querySelector(".capa h1") || {}).textContent || ""
  }));
  marcar("sem banner, a capa volta a mostrar o nome da loja", !s.temFoto && s.h1.trim() === "AV Representações", JSON.stringify(s));

  await p.goto(SEM_WHATS, { waitUntil: "load" });
  const w = await p.evaluate(() => !!document.querySelector(".aviso-topo"));
  marcar("sem WhatsApp, o recado de finalizar pelo WhatsApp nao aparece", w === false);
  await ctx.close();
}

marcar("nenhum erro de JavaScript", erros.length === 0, erros.join(" | ") || "nenhum");
await navegador.close();
const ok = resultados.filter(Boolean).length;
console.log(`\n${ok} de ${resultados.length} conferencias passaram`);
process.exit(ok === resultados.length ? 0 : 1);
