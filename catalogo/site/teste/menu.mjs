/* Confere o menu com topicos fixos (Inicio, Homens, Mulheres, Sapatos,
   Ofertas): cada topico filtra a vitrine, Ofertas mostra so o que esta em
   promocao, topico ainda sem peca explica e oferece voltar, e o rodape e a
   pagina do produto usam os mesmos topicos. Loja sem lista fixa continua com
   as categorias dos produtos.

   Como rodar:
     node montar-teste.mjs
     MENU_DAS_LOJAS='{"av-representacoes":["Homens","Mulheres","Sapatos","Ofertas"]}' \
       WHATSAPP_DE_TESTE=5589981180154 PORTA=8811 node teste/servidor.mjs &
     WHATSAPP_DE_TESTE=5511999999999 PORTA=8787 node teste/servidor.mjs &   # sem lista fixa
     node teste/menu.mjs
*/
import { createRequire } from "node:module";
const exigir = createRequire(import.meta.url);
const { chromium } = exigir("playwright");

const FIXO = process.env.FIXO || "http://localhost:8811/av-representacoes";
const LIVRE = process.env.LIVRE || "http://localhost:8787/av-representacoes";
const TOPICOS = ["Início", "Homens", "Mulheres", "Sapatos", "Ofertas"];

const resultados = [];
function marcar(nome, passou, detalhe) {
  resultados.push(passou);
  console.log((passou ? "OK   " : "FALHA") + " | " + nome + (detalhe ? " | " + detalhe : ""));
}

const navegador = await chromium.launch({ args: ["--no-sandbox"] });
const erros = [];

const estado = () => ({
  menu: [...document.querySelectorAll(".menu .chip")].map((c) => c.textContent.trim()),
  marcado: [...document.querySelectorAll('.menu .chip[aria-pressed="true"]')].map((c) => c.textContent.trim()).join(","),
  cartoes: [...document.querySelectorAll(".cartao h2")].map((h) => h.textContent.trim()),
  contagem: ((document.querySelector("[data-contagem]") || {}).textContent || "").trim(),
  vazio: ((document.querySelector(".vazio h2") || {}).textContent || "").trim(),
  verTudo: (document.querySelector(".vazio a") || { getAttribute: () => null }).getAttribute("href"),
  busca: location.search
});

async function clicar(p, rotulo) {
  await p.click(`.menu .chip:text-is("${rotulo}")`);
  await p.waitForFunction((r) => {
    const c = document.querySelector('.menu .chip[aria-pressed="true"]');
    return c && c.textContent.trim() === r && !document.querySelector("[data-resultado][aria-busy]");
  }, rotulo, { timeout: 5000 }).catch(() => {});
  await p.waitForTimeout(150);
  return p.evaluate(estado);
}

/* ---------- loja com lista fixa, no computador ---------- */
{
  const ctx = await navegador.newContext({ viewport: { width: 1366, height: 900 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(FIXO, { waitUntil: "load" });
  let r = await p.evaluate(estado);
  marcar("o menu mostra Inicio, Homens, Mulheres, Sapatos e Ofertas", JSON.stringify(r.menu) === JSON.stringify(TOPICOS), r.menu.join(" / "));
  marcar("Inicio comeca marcado e mostra todas as pecas", r.marcado === "Início" && r.cartoes.length === 6, r.marcado + " | " + r.cartoes.length + " pecas");

  r = await clicar(p, "Ofertas");
  marcar("Ofertas mostra so a peca em promocao", r.cartoes.join(",") === "Perfume Floral 30 ml" && r.marcado === "Ofertas", r.cartoes.join(", "));
  marcar("Ofertas diz quantas pecas estao em oferta", r.contagem === "1 produto em oferta", r.contagem);
  marcar("o endereco guarda o filtro de ofertas", r.busca === "?ofertas=1", r.busca);

  r = await clicar(p, "Sapatos");
  marcar("topico sem peca explica em vez de ficar em branco", r.vazio === "Ainda não tem peças em Sapatos" && r.cartoes.length === 0, r.vazio);
  marcar("e oferece voltar para todas as pecas", r.verTudo === "/av-representacoes", r.verTudo);

  r = await clicar(p, "Início");
  marcar("voltar ao Inicio mostra tudo de novo", r.cartoes.length === 6 && r.busca === "", r.cartoes.length + " pecas, " + (r.busca || "sem filtro"));

  /* entrando direto pelo endereco */
  await p.goto(FIXO + "?ofertas=1", { waitUntil: "load" });
  r = await p.evaluate(estado);
  marcar("abrir ?ofertas=1 ja chega com Ofertas marcado", r.marcado === "Ofertas" && r.cartoes.length === 1, r.marcado + " | " + r.cartoes.length);
  await p.goto(FIXO + "?categoria=sapatos", { waitUntil: "load" });
  r = await p.evaluate(estado);
  marcar("maiuscula ou minuscula no endereco nao importa", r.marcado === "Sapatos", r.marcado || "nada marcado");

  /* rodape com os mesmos topicos */
  const explore = await p.evaluate(() => [...document.querySelectorAll(".rodape-explore a")].map((a) => a.textContent.trim() + "=" + a.getAttribute("href")));
  marcar("o rodape lista os mesmos topicos", JSON.stringify(explore) === JSON.stringify([
    "Início=/av-representacoes", "Homens=/av-representacoes?categoria=Homens", "Mulheres=/av-representacoes?categoria=Mulheres",
    "Sapatos=/av-representacoes?categoria=Sapatos", "Ofertas=/av-representacoes?ofertas=1"]), explore.join(" | "));

  /* na pagina do produto o menu leva para a vitrine filtrada */
  await p.goto(FIXO, { waitUntil: "load" });
  const href = await p.evaluate(() => document.querySelector(".cartao h2 a").getAttribute("href"));
  await p.goto(new URL(href, FIXO).href, { waitUntil: "load" });
  const noProduto = await p.evaluate(() => [...document.querySelectorAll(".menu a.chip")].map((a) => a.textContent.trim()));
  marcar("na pagina do produto o menu e o mesmo", JSON.stringify(noProduto) === JSON.stringify(TOPICOS), noProduto.join(" / "));
  await Promise.all([
    p.waitForURL((u) => u.search === "?ofertas=1", { timeout: 5000 }).catch(() => {}),
    p.click('.menu a.chip:text-is("Ofertas")')
  ]);
  r = await p.evaluate(estado);
  marcar("Ofertas na pagina do produto abre a vitrine em oferta", r.marcado === "Ofertas" && r.cartoes.length === 1, r.busca + " | " + r.cartoes.length);
  await ctx.close();
}

/* ---------- celular ---------- */
{
  const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(FIXO, { waitUntil: "load" });
  const r = await p.evaluate(() => {
    const m = document.querySelector(".menu");
    const chips = [...m.querySelectorAll(".chip")];
    return {
      sobra: document.documentElement.scrollWidth - innerWidth,
      rolaDeLado: m.scrollWidth >= m.clientWidth,
      altura: Math.round(Math.min(...chips.map((c) => c.getBoundingClientRect().height))),
      qtd: chips.length
    };
  });
  marcar("no celular os cinco topicos cabem ou rolam de lado no menu", r.qtd === 5 && r.rolaDeLado && r.sobra <= 0, JSON.stringify(r));
  marcar("no celular cada topico da para tocar com o dedo", r.altura >= 40, r.altura + "px");
  await ctx.close();
}

/* ---------- loja no endereco proprio (fica na raiz, como a Fashion Kids) ---------- */
{
  const RAIZ = process.env.RAIZ_PROPRIA || "http://localhost:8812";
  const ctx = await navegador.newContext({ viewport: { width: 1366, height: 900 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(RAIZ + "/", { waitUntil: "load" });
  const pronto = () => p.waitForFunction(() => !document.querySelector("[data-resultado]").hasAttribute("aria-busy"), null, { timeout: 5000 }).catch(() => {});
  await p.click('.menu .chip[data-ofertas="1"]');
  await pronto();
  const emOfertas = new URL(p.url());
  marcar("no endereco proprio, Ofertas escreve ?ofertas=1 na barra", emOfertas.pathname === "/" && emOfertas.search === "?ofertas=1", emOfertas.pathname + emOfertas.search);
  await p.click('.menu .chip:text-is("Início")');
  await pronto();
  const deVolta = new URL(p.url());
  const r = await p.evaluate(estado);
  marcar("no endereco proprio, Inicio limpa a barra e volta as pecas", deVolta.pathname === "/" && deVolta.search === "" && r.cartoes.length === 6, deVolta.pathname + deVolta.search + " | " + r.cartoes.length);
  await p.reload({ waitUntil: "load" });
  const recarregou = await p.evaluate(estado);
  marcar("recarregar depois do Inicio continua no Inicio", recarregou.marcado === "Início" && recarregou.cartoes.length === 6, recarregou.marcado + " | " + recarregou.cartoes.length);
  await ctx.close();
}

/* ---------- loja sem lista fixa ---------- */
{
  const ctx = await navegador.newContext({ viewport: { width: 1366, height: 900 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(LIVRE, { waitUntil: "load" });
  const r = await p.evaluate(estado);
  marcar("loja sem lista fixa usa as categorias dos produtos", JSON.stringify(r.menu) === JSON.stringify(["Início", "adada", "Cosméticos"]), r.menu.join(" / "));
  await ctx.close();
}

marcar("nenhum erro de JavaScript", erros.length === 0, erros.join(" | ") || "nenhum");

await navegador.close();
const bons = resultados.filter(Boolean).length;
console.log(`\n${bons} de ${resultados.length} conferencias passaram`);
process.exit(bons === resultados.length ? 0 : 1);
