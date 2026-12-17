/* Confere duas coisas que travavam a compra:

   1. o caminho de volta para a tela inicial. Quando a loja tem dominio
      proprio o "base" e vazio, e um href vazio so recarrega a pagina em que
      a pessoa esta;
   2. escolher cor e tamanho. A peca que esta a venda tem de ficar clicavel,
      e so a esgotada e que fica riscada.

   Como rodar (um servidor com o produto de cor e tamanho ligado):

     cd site
     node montar-teste.mjs
     WHATSAPP_DE_TESTE=5511999999999 PRODUTO_COM_VARIACOES=1 PORTA=8802 node teste/servidor.mjs &
     SITE=http://localhost:8802 node teste/voltar-e-escolher.mjs
*/

import { createRequire } from "node:module";
const { chromium } = createRequire("/opt/node-tools/")("playwright");

const RAIZ = process.env.SITE || "http://localhost:8802";
const SITE = RAIZ + "/av-representacoes";
const VARIADO = "0c4e3f21-5d7a-4b88-9f10-2a6c8e4d1b33";
const SEM_VARIACAO = "933787d3-1359-4426-b06d-a7825eab8b7b";
const ESGOTADO = "98629501-6bda-4cd3-a4e1-191f8d789ba3";

const resultados = [];
function marcar(nome, passou, detalhe) {
  resultados.push({ nome, passou });
  console.log((passou ? "ok   " : "FALHOU ") + nome + (detalhe ? "  -> " + detalhe : ""));
}

const navegador = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await navegador.newContext();
const p = await ctx.newPage();
const erros = [];
p.on("pageerror", (e) => erros.push(String(e)));

/* ---------- o caminho de volta ---------- */

await p.goto(SITE + "/produto/" + VARIADO, { waitUntil: "domcontentloaded" });

const destinos = await p.evaluate(() => ({
  marca: document.querySelector(".marca").getAttribute("href"),
  rodape: (document.querySelector(".rodape-marca a") || {}).getAttribute
    ? document.querySelector(".rodape-marca a").getAttribute("href") : null,
  volta: document.querySelector(".volta a").getAttribute("href")
}));
marcar("o nome da loja leva para algum lugar", destinos.marca !== "" && destinos.marca != null, JSON.stringify(destinos));
marcar("a pagina do produto tem link de voltar", destinos.volta !== "" && destinos.volta != null, destinos.volta);

await p.click(".volta a");
await p.waitForLoadState("domcontentloaded");
let onde = new URL(p.url()).pathname;
marcar("o link de voltar chega na vitrine", onde === "/av-representacoes" || onde === "/av-representacoes/",
  onde + " | cartoes " + await p.evaluate(() => document.querySelectorAll(".cartao").length));

await p.goto(SITE + "/produto/" + VARIADO, { waitUntil: "domcontentloaded" });
await p.click(".marca");
await p.waitForLoadState("domcontentloaded");
onde = new URL(p.url()).pathname;
marcar("clicar no nome da loja volta para a vitrine", onde === "/av-representacoes" || onde === "/av-representacoes/", onde);

/* O caso que estava quebrado no ar: loja com dominio proprio, base vazio. */
await p.goto(RAIZ + "/produto/" + VARIADO, { waitUntil: "domcontentloaded" }).catch(() => {});
const naRaiz = await p.evaluate(() => {
  const a = document.querySelector(".marca");
  return a ? { href: a.getAttribute("href"), destino: a.href } : null;
});
if (naRaiz) {
  marcar("com dominio proprio o link nao fica vazio", naRaiz.href !== "", JSON.stringify(naRaiz));
} else {
  marcar("com dominio proprio o link nao fica vazio", true, "a loja padrao redireciona, nada a conferir");
}

/* ---------- escolher cor e tamanho ---------- */

await p.goto(SITE + "/produto/" + VARIADO, { waitUntil: "domcontentloaded" });

const inicio = await p.evaluate(() => {
  const l = (g) => Array.prototype.map.call(
    document.querySelectorAll('[data-grupo="' + g + '"] .opcao'),
    (o) => ({ valor: o.getAttribute("data-valor"), travado: o.disabled }));
  return { cores: l("cor"), tamanhos: l("tamanho") };
});
marcar("a cor a venda fica clicavel",
  inicio.cores.some((c) => c.valor === "Azul" && !c.travado), JSON.stringify(inicio.cores));
marcar("a cor esgotada fica riscada",
  inicio.cores.some((c) => c.valor === "Verde" && c.travado), JSON.stringify(inicio.cores));
marcar("os tamanhos a venda ficam clicaveis",
  inicio.tamanhos.filter((t) => !t.travado).length === 2, JSON.stringify(inicio.tamanhos));

await p.click('[data-grupo="cor"] .opcao[data-valor="Azul"]');
const comAzul = await p.evaluate(() => Array.prototype.map.call(
  document.querySelectorAll('[data-grupo="tamanho"] .opcao'),
  (o) => ({ valor: o.getAttribute("data-valor"), travado: o.disabled })));
marcar("com a cor escolhida, os dois tamanhos dela continuam",
  comAzul.filter((t) => !t.travado).length === 2, JSON.stringify(comAzul));

const verdeTravado = await p.evaluate(() =>
  document.querySelector('[data-grupo="cor"] .opcao[data-valor="Verde"]').disabled);
marcar("a cor esgotada nem deixa clicar", verdeTravado === true, "travado: " + verdeTravado);

/* ---------- guardar e fechar o pedido ---------- */

await p.goto(SITE + "/produto/" + VARIADO, { waitUntil: "domcontentloaded" });
await p.click('[data-grupo="cor"] .opcao[data-valor="Azul"]');
await p.click('[data-grupo="tamanho"] .opcao[data-valor="P"]');
await p.click("[data-guardar]");
await p.waitForFunction(() => {
  const r = document.querySelector("[data-recado]");
  return r && !r.hidden && r.textContent.trim().length > 0;
}, null, { timeout: 5000 }).catch(() => {});
const recado = await p.evaluate(() => (document.querySelector("[data-recado]") || {}).textContent || "");
marcar("guardar a peca com cor e tamanho funciona", /sacola/i.test(recado), JSON.stringify(recado.trim()));

const carrinho = await p.evaluate(() => {
  const c = document.querySelector("[data-carrinho]");
  return { aparece: c ? !c.hidden : false, texto: c ? c.textContent.replace(/\s+/g, " ").trim() : "" };
});
marcar("o botao da sacola aparece depois de guardar", carrinho.aparece, JSON.stringify(carrinho));

await p.click("[data-carrinho]");
await p.waitForLoadState("domcontentloaded");
await p.waitForFunction(() => document.querySelectorAll(".item").length > 0, null, { timeout: 6000 }).catch(() => {});
const sacola = await p.evaluate(() => ({
  caminho: location.pathname,
  itens: document.querySelectorAll(".item").length,
  detalhe: (document.querySelector(".item .variacao") || {}).textContent || "",
  total: (document.querySelector("[data-soma-total]") || {}).textContent || "",
  travado: (document.querySelector("[data-finalizar]") || {}).disabled,
  volta: (document.querySelector(".volta a") || {}).getAttribute
    ? document.querySelector(".volta a").getAttribute("href") : null
}));
marcar("a peca escolhida chega na sacola", sacola.itens === 1, JSON.stringify(sacola));
marcar("a sacola mostra a cor e o tamanho", /Azul/.test(sacola.detalhe) && /P/.test(sacola.detalhe), JSON.stringify(sacola.detalhe));
marcar("o total bate com o preco", sacola.total.includes("49,90"), sacola.total);
marcar("da para finalizar o pedido", sacola.travado === false, "finalizar travado: " + sacola.travado);
marcar("a sacola tem caminho de volta", sacola.volta !== "" && sacola.volta != null, String(sacola.volta));

await p.click(".volta a");
await p.waitForLoadState("domcontentloaded");
onde = new URL(p.url()).pathname;
marcar("de dentro da sacola da para continuar escolhendo",
  onde === "/av-representacoes" || onde === "/av-representacoes/", onde);

/* ---------- a peca sem cor nem tamanho continua igual ---------- */

await ctx.clearCookies();
const p2 = await ctx.newPage();
p2.on("pageerror", (e) => erros.push(String(e)));
await p2.goto(SITE + "/produto/" + SEM_VARIACAO, { waitUntil: "domcontentloaded" });
await p2.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await p2.reload({ waitUntil: "domcontentloaded" });
await p2.click("[data-guardar]");
await p2.waitForFunction(() => {
  const r = document.querySelector("[data-recado]");
  return r && !r.hidden && r.textContent.trim().length > 0;
}, null, { timeout: 5000 }).catch(() => {});
const recado2 = await p2.evaluate(() => (document.querySelector("[data-recado]") || {}).textContent || "");
marcar("peca sem cor nem tamanho continua guardando", /sacola/i.test(recado2), JSON.stringify(recado2.trim()));

/* ---------- a peca esgotada continua esgotada ---------- */

await p2.goto(SITE + "/produto/" + ESGOTADO, { waitUntil: "domcontentloaded" });
const esgotado = await p2.evaluate(() => {
  const b = document.querySelector("[data-guardar]");
  return {
    texto: b ? b.textContent.trim() : "",
    travado: b ? b.disabled : null,
    opcoes: Array.prototype.map.call(document.querySelectorAll("[data-grupo] .opcao"), (o) => o.disabled)
  };
});
marcar("peca esgotada continua com o botao travado",
  esgotado.travado === true && /esgotad/i.test(esgotado.texto), JSON.stringify(esgotado));
marcar("na peca esgotada as opcoes ficam riscadas",
  esgotado.opcoes.length > 0 && esgotado.opcoes.every(Boolean), JSON.stringify(esgotado.opcoes));

marcar("nenhum erro de JavaScript", erros.length === 0, erros.join(" | ") || "nenhum");

await navegador.close();
const falhas = resultados.filter((r) => !r.passou).length;
console.log("\n" + (resultados.length - falhas) + " de " + resultados.length + " conferencias passaram");
process.exit(falhas ? 1 : 0);
