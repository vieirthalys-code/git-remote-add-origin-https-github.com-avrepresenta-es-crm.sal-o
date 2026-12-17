/* Confere o rodape de quatro colunas: marca com a frase da loja, Explore com
   as categorias, Como comprar, Fale com a gente com o WhatsApp, e a linha de
   direitos e credito. No computador, no tablet, no celular e numa loja sem
   WhatsApp.

   Como rodar:
     node montar-teste.mjs
     WHATSAPP_DE_TESTE=5589981180154 LOGO_DE_TESTE="$(cat logo-uri.txt)" PORTA=8810 node teste/servidor.mjs &
     PORTA=8795 node teste/servidor.mjs &   # sem WhatsApp
     node teste/rodape.mjs
*/
import { createRequire } from "node:module";
const exigir = createRequire(import.meta.url);
const { chromium } = exigir("playwright");

const COM = process.env.COM || "http://localhost:8810/av-representacoes";
const SEM_WHATS = process.env.SEM_WHATS || "http://localhost:8795/av-representacoes";

const resultados = [];
function marcar(nome, passou, detalhe) {
  resultados.push(passou);
  console.log((passou ? "OK   " : "FALHA") + " | " + nome + (detalhe ? " | " + detalhe : ""));
}

const navegador = await chromium.launch({ args: ["--no-sandbox"] });
const erros = [];
const ANO = String(new Date().getFullYear());

function ler() {
  const f = document.querySelector(".rodape");
  const colunas = [...f.querySelectorAll(".rodape-grade > *")];
  const caixa = (e) => e.getBoundingClientRect();
  const titulos = [...f.querySelectorAll(".rodape-grade h2")].map((h) => h.textContent.trim());
  const explore = [...f.querySelectorAll(".rodape-explore a")].map((a) => ({ t: a.textContent.trim(), h: a.getAttribute("href") }));
  const img = f.querySelector(".rodape-marca img");
  const zap = f.querySelector(".botao-zap");
  const creditos = [...f.querySelectorAll(".creditos span")];
  return {
    qtdColunas: colunas.length,
    topos: colunas.map((c) => Math.round(caixa(c).top)),
    larguras: colunas.map((c) => Math.round(caixa(c).width)),
    fios: colunas.slice(1).map((c) => getComputedStyle(c).borderLeftStyle),
    titulos, explore,
    logo: img ? { carregou: img.complete && img.naturalWidth > 0, altura: Math.round(caixa(img).height) } : null,
    frase: (f.querySelector(".rodape-frase") || {}).textContent || "",
    passo: (f.querySelector(".rodape-passo") || {}).textContent || "",
    fone: ((f.querySelector(".rodape-fone") || {}).textContent || "").trim(),
    zap: zap ? { texto: zap.textContent.trim(), href: zap.getAttribute("href"), larg: Math.round(caixa(zap).width), alt: Math.round(caixa(zap).height) } : null,
    creditos: creditos.map((s) => s.textContent.trim()),
    creditosMesmaLinha: creditos.length === 2 && Math.abs(caixa(creditos[0]).top - caixa(creditos[1]).top) < 4,
    creditoDireita: creditos.length === 2 && caixa(creditos[1]).left > caixa(creditos[0]).right,
    largRodape: Math.round(caixa(f).width),
    tela: innerWidth,
    sobra: document.documentElement.scrollWidth - innerWidth,
    fundoRodape: getComputedStyle(f).backgroundColor,
    fundoRecado: document.querySelector(".aviso-topo") ? getComputedStyle(document.querySelector(".aviso-topo")).backgroundColor : null,
    linksBaixos: [...f.querySelectorAll("a")].filter((a) => !a.closest(".creditos") && caixa(a).height > 0 && caixa(a).height < 40).map((a) => a.textContent.trim())
  };
}

/* ---------- computador ---------- */
{
  const ctx = await navegador.newContext({ viewport: { width: 1366, height: 900 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(COM, { waitUntil: "load" });
  await p.evaluate(() => document.querySelector(".rodape").scrollIntoView());
  await p.waitForTimeout(300);
  const r = await p.evaluate(ler);
  marcar("quatro colunas lado a lado", r.qtdColunas === 4 && new Set(r.topos).size === 1, r.topos.join(", "));
  marcar("fio fino separando as colunas", r.fios.every((f) => f === "solid"), r.fios.join(", "));
  marcar("os titulos sao Explore, Como comprar e Fale com a gente",
    JSON.stringify(r.titulos) === JSON.stringify(["Explore", "Como comprar", "Fale com a gente"]), r.titulos.join(" / "));
  marcar("o logo aparece grande no rodape", !!r.logo && r.logo.carregou && r.logo.altura >= 100, JSON.stringify(r.logo));
  marcar("embaixo do logo vai a frase da loja", r.frase === "Escolha, monte a sacola e finalize pelo WhatsApp.", r.frase);
  marcar("Explore comeca no Inicio e lista as categorias da loja",
    r.explore[0] && r.explore[0].t === "Início" && r.explore.slice(1).map((e) => e.t).join(",") === "adada,Cosméticos",
    r.explore.map((e) => e.t).join(", "));
  marcar("Como comprar explica a sacola e o WhatsApp",
    r.passo.trim() === "Escolha suas peças, adicione à sacola e finalize seu pedido pelo WhatsApp.", r.passo.trim());
  marcar("o telefone aparece do jeito que se le", r.fone === "(89) 98118-0154", r.fone);
  marcar("botao Falar pelo WhatsApp vai para o numero da loja",
    !!r.zap && r.zap.texto === "Falar pelo WhatsApp" && r.zap.href === "https://wa.me/5589981180154" && r.zap.alt >= 44, JSON.stringify(r.zap));
  marcar("direitos a esquerda e credito a direita, na mesma linha",
    r.creditos[0] === `© ${ANO} AV Representações. Todos os direitos reservados.` &&
    r.creditos[1] === "Desenvolvido por AV Representações e Tecnologias" && r.creditosMesmaLinha && r.creditoDireita,
    r.creditos.join(" | "));
  marcar("o rodape vai de ponta a ponta, no mesmo tom da faixa de cima",
    r.largRodape === r.tela && r.fundoRodape === r.fundoRecado, r.fundoRodape + " / " + r.fundoRecado);
  marcar("todo link do rodape da para apertar com o dedo", r.linksBaixos.length === 0, r.linksBaixos.join(", ") || "todos");

  /* a categoria do rodape abre a vitrine ja filtrada */
  await Promise.all([
    p.waitForURL((u) => u.search.includes("categoria="), { timeout: 5000 }).catch(() => {}),
    p.click('.rodape-explore a:text-is("Cosméticos")')
  ]);
  const filtro = await p.evaluate(() => ({
    url: location.search,
    qtd: document.querySelectorAll(".cartao").length,
    marcado: (document.querySelector('.menu .chip[aria-pressed="true"]') || {}).textContent
  }));
  marcar("a categoria do rodape abre a vitrine filtrada",
    decodeURIComponent(filtro.url) === "?categoria=Cosméticos" && filtro.qtd === 1 && filtro.marcado === "Cosméticos", JSON.stringify(filtro));

  /* o mesmo rodape na pagina do produto e na sacola */
  const href = await p.evaluate(() => document.querySelector(".cartao h2 a").getAttribute("href"));
  for (const [nome, url] of [["produto", new URL(href, COM).href], ["sacola", COM + "/sacola"]]) {
    await p.goto(url, { waitUntil: "load" });
    const t = await p.evaluate(() => [...document.querySelectorAll(".rodape-grade h2")].map((h) => h.textContent.trim()).join("/") +
      " | " + document.querySelectorAll(".rodape-explore a").length);
    marcar(`na ${nome} o rodape e o mesmo`, t === "Explore/Como comprar/Fale com a gente | 3", t);
  }
  await ctx.close();
}

/* ---------- tablet ---------- */
{
  const ctx = await navegador.newContext({ viewport: { width: 820, height: 1180 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(COM, { waitUntil: "load" });
  const r = await p.evaluate(ler);
  marcar("no tablet, a marca fica sozinha em cima e o resto em duas colunas",
    r.larguras[0] > r.larguras[1] * 1.8 && r.topos[1] === r.topos[2] && r.topos[1] > r.topos[0] && r.sobra <= 0,
    "topos " + r.topos.join(", ") + " larguras " + r.larguras.join(", "));
  await ctx.close();
}

/* ---------- celular ---------- */
{
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(COM, { waitUntil: "load" });
  const r = await p.evaluate(ler);
  const empilhado = r.topos.every((t, i) => i === 0 || t > r.topos[i - 1]);
  marcar("no celular, as colunas empilham", empilhado, r.topos.join(", "));
  marcar("no celular, o botao do WhatsApp ocupa a largura toda", !!r.zap && r.zap.larg >= 340, r.zap && r.zap.larg + "px");
  marcar("no celular, nada escapa para o lado", r.sobra <= 0, r.sobra + "px");
  await ctx.close();
}

/* ---------- loja sem WhatsApp ---------- */
{
  const ctx = await navegador.newContext({ viewport: { width: 1366, height: 900 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(SEM_WHATS, { waitUntil: "load" });
  const r = await p.evaluate(ler);
  marcar("sem WhatsApp, a coluna de contato some", !r.titulos.includes("Fale com a gente") && !r.zap, r.titulos.join(" / "));
  marcar("sem WhatsApp, Como comprar nao promete WhatsApp", !/WhatsApp/.test(r.passo) && r.passo.includes("sacola"), r.passo.trim());
  await ctx.close();
}

marcar("nenhum erro de JavaScript", erros.length === 0, erros.join(" | ") || "nenhum");

await navegador.close();
const bons = resultados.filter(Boolean).length;
console.log(`\n${bons} de ${resultados.length} conferencias passaram`);
process.exit(bons === resultados.length ? 0 : 1);
