/* Quantidade de cada peça. Quando a loja liga "Mostrar quantas peças tem" no
   CRM, o banco manda o número do produto e de cada cor e tamanho. Confere:

   1. a conta e o texto (paginas.js);
   2. com a loja ligada: o cartão mostra o total, a página do produto mostra
      o total e troca o número ao escolher cor e tamanho, e o campo
      Quantidade para no que tem da peça escolhida;
   3. com a loja desligada: nada de número, e o campo Quantidade sobe livre
      como antes;
   4. sem rolagem para o lado no celular.

   Como rodar:
     cd site
     node montar-teste.mjs
     WHATSAPP_DE_TESTE=5511999999999 PRODUTO_COM_VARIACOES=1 QUANTIDADE_NA_LOJA=1 PORTA=8816 node teste/servidor.mjs &
     WHATSAPP_DE_TESTE=5511999999999 PRODUTO_COM_VARIACOES=1 PORTA=8802 node teste/servidor.mjs &
     LIGADA=http://localhost:8816 DESLIGADA=http://localhost:8802 node teste/quantidade.mjs
*/
import { createRequire } from "node:module";
import { pecasDisponiveis, textoDasPecas } from "../fonte/paginas.js";

const { chromium } = createRequire("/opt/node-tools/")("playwright");

const LIGADA = (process.env.LIGADA || "http://localhost:8816") + "/av-representacoes";
const DESLIGADA = (process.env.DESLIGADA || "http://localhost:8802") + "/av-representacoes";
const CAMISETA = "0c4e3f21-5d7a-4b88-9f10-2a6c8e4d1b33";
const BATOM = "933787d3-1359-4426-b06d-a7825eab8b7b";
const MAQUIAGEM = "98629501-6bda-4cd3-a4e1-191f8d789ba3";
const PASTA = "/tmp/claude-0/s/156281188367/scratchpad/catalogo";

const resultados = [];
function marcar(nome, passou, detalhe) {
  resultados.push({ nome, passou });
  console.log((passou ? "ok   " : "FALHOU ") + nome + (passou || detalhe == null ? "" : "  -> " + detalhe));
}

/* ---------- 1. a conta e o texto ---------- */
const camiseta = { variacoes: [
  { cor: "Azul", tamanho: "P", quantidade_disponivel: 4 },
  { cor: "Azul", tamanho: "M", quantidade_disponivel: "2.0000" },
  { cor: "Verde", tamanho: "P", quantidade_disponivel: 0 }] };
marcar("conta: sem escolha soma tudo", pecasDisponiveis(camiseta) === 6);
marcar("conta: so a cor soma os tamanhos dela", pecasDisponiveis(camiseta, { cor: "Azul" }) === 6);
marcar("conta: so o tamanho soma as cores dele", pecasDisponiveis(camiseta, { tamanho: "P" }) === 4);
marcar("conta: cor e tamanho dao a peca exata (numero com casas do banco)", pecasDisponiveis(camiseta, { cor: "Azul", tamanho: "M" }) === 2);
marcar("conta: combinacao que nao existe fica sem numero", pecasDisponiveis(camiseta, { cor: "Verde", tamanho: "M" }) === null);
marcar("conta: loja desligada (null) fica sem numero",
  pecasDisponiveis({ variacoes: [{ cor: "Azul", quantidade_disponivel: null }] }) === null &&
  pecasDisponiveis({ variacoes: [], quantidade_disponivel: null }) === null);
marcar("conta: produto sem cor usa o numero do produto", pecasDisponiveis({ variacoes: [], quantidade_disponivel: 3 }) === 3);
marcar("conta: fracao e negativo nao viram peca", pecasDisponiveis({ quantidade_disponivel: 2.7 }) === 2 && pecasDisponiveis({ quantidade_disponivel: -1 }) === 0);
marcar("texto: varias pecas", textoDasPecas(6) === "6 peças disponíveis", textoDasPecas(6));
marcar("texto: uma peca", textoDasPecas(1) === "1 peça disponível", textoDasPecas(1));
marcar("texto: com cor", textoDasPecas(6, { cor: "Azul" }) === "Azul: 6 peças disponíveis");
marcar("texto: com tamanho", textoDasPecas(4, { tamanho: "P" }) === "Tamanho P: 4 peças disponíveis");
marcar("texto: com cor e tamanho", textoDasPecas(2, { cor: "Azul", tamanho: "M" }) === "Azul, tamanho M: 2 peças disponíveis");
marcar("texto: zero sem escolha fica vazio (o botao ja diz Esgotado)", textoDasPecas(0) === "");
marcar("texto: zero na peca escolhida", textoDasPecas(0, { cor: "Verde", tamanho: "P" }) === "Verde, tamanho P: esgotado");
marcar("texto: sem numero fica vazio", textoDasPecas(null, { cor: "Azul" }) === "");

/* ---------- 2. loja ligada ---------- */
const navegador = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const erros = [];
p.on("pageerror", (e) => erros.push(e.message));

async function linha() {
  return p.evaluate(() => {
    const el = document.querySelector("[data-estoque]");
    return el ? (el.hidden ? "(escondida)" : el.textContent.trim()) : "(nao existe)";
  });
}
async function campo() {
  return p.evaluate(() => {
    const c = document.querySelector("[data-quantidade]");
    return { valor: c.value, max: c.getAttribute("max") || "", maisApagado: document.querySelector("[data-mais]").disabled };
  });
}
async function tocar(grupo, valor) {
  await p.click(`[data-grupo="${grupo}"] .opcao[data-valor="${valor}"]`);
}
async function maisVezes(n) {
  for (let i = 0; i < n; i++) {
    const apagado = await p.evaluate(() => document.querySelector("[data-mais]").disabled);
    if (apagado) break;
    await p.click("[data-mais]");
  }
}
async function semRolagemDeLado() {
  return p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
}

await p.goto(LIGADA, { waitUntil: "load" });
const cartoes = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll(".cartao")].map((c) => [
  c.querySelector("h2").textContent.trim(),
  (c.querySelector(".cartao-pecas") || { textContent: "" }).textContent.trim()])));
marcar("cartao do Batom mostra 3 pecas", cartoes["Batom"] === "3 peças disponíveis", JSON.stringify(cartoes));
marcar("cartao da Camiseta soma as cores e tamanhos: 6", cartoes["Camiseta Listrada"] === "6 peças disponíveis", cartoes["Camiseta Listrada"]);
marcar("cartao da Maquiagem esgotada nao mostra numero (ja tem o selo Esgotado)", cartoes["Maquiagem"] === "", cartoes["Maquiagem"]);
marcar("vitrine sem rolagem para o lado", await semRolagemDeLado());
await p.screenshot({ path: PASTA + "/quantidade-vitrine.png", fullPage: false });

await p.goto(LIGADA + "/produto/" + CAMISETA, { waitUntil: "load" });
const doServidor = await p.evaluate(() => {
  const el = document.querySelector("[data-estoque]");
  return el ? el.outerHTML : "";
});
marcar("produto: a linha ja vem pronta do servidor", /6 peças disponíveis/.test(doServidor), doServidor);
marcar("produto: sem escolha mostra o total", (await linha()) === "6 peças disponíveis", await linha());
marcar("produto: a linha fica entre as escolhas e a Quantidade", await p.evaluate(() => {
  const el = document.querySelector("[data-estoque]");
  const tamanho = document.querySelector('[data-grupo="tamanho"]').closest("fieldset");
  return el.previousElementSibling === tamanho && el.nextElementSibling.querySelector("[data-quantidade]") !== null;
}));
let c = await campo();
marcar("produto: sem escolher a peca, o Quantidade nao tem limite", c.max === "" && !c.maisApagado, JSON.stringify(c));

await tocar("cor", "Azul");
marcar("tocar Azul: Azul: 6 peças disponíveis", (await linha()) === "Azul: 6 peças disponíveis", await linha());
await tocar("tamanho", "M");
marcar("tocar M: Azul, tamanho M: 2 peças disponíveis", (await linha()) === "Azul, tamanho M: 2 peças disponíveis", await linha());
await p.screenshot({ path: PASTA + "/quantidade-produto.png", fullPage: false });
await maisVezes(5);
c = await campo();
marcar("Azul M: o mais para em 2", c.valor === "2" && c.max === "2" && c.maisApagado, JSON.stringify(c));
await p.fill("[data-quantidade]", "9");
await p.dispatchEvent("[data-quantidade]", "change");
c = await campo();
marcar("Azul M: digitar 9 volta para 2", c.valor === "2", JSON.stringify(c));
await tocar("tamanho", "P");
c = await campo();
marcar("trocar para P: Azul, tamanho P: 4 peças disponíveis", (await linha()) === "Azul, tamanho P: 4 peças disponíveis", await linha());
marcar("trocar para P: o mais volta a subir ate 4", c.max === "4" && !c.maisApagado, JSON.stringify(c));
await maisVezes(9);
c = await campo();
marcar("Azul P: o mais para em 4", c.valor === "4" && c.maisApagado, JSON.stringify(c));
await tocar("tamanho", "M");
c = await campo();
marcar("voltar para M com 4 escolhidas: o campo desce para 2", c.valor === "2" && c.maisApagado, JSON.stringify(c));
await tocar("cor", "Azul");
marcar("desmarcar Azul: Tamanho M: 2 peças disponíveis", (await linha()) === "Tamanho M: 2 peças disponíveis", await linha());
c = await campo();
marcar("sem cor escolhida o limite sai", c.max === "" && !c.maisApagado, JSON.stringify(c));
await tocar("cor", "Verde");
marcar("Verde com M (combinacao que nao existe): a linha some em vez de mostrar numero errado", (await linha()) === "(escondida)", await linha());
await tocar("cor", "Verde");
await tocar("tamanho", "M");
await tocar("tamanho", "P");
marcar("so o P: Tamanho P: 4 peças disponíveis (Verde P esta zerado)", (await linha()) === "Tamanho P: 4 peças disponíveis", await linha());

await tocar("cor", "Azul");
await p.click("[data-guardar]");
const sacola = await p.evaluate(() => JSON.parse(localStorage.getItem("av-sacola:av-representacoes") || "[]"));
marcar("a sacola recebe a peca com a quantidade dentro do limite",
  sacola.length === 1 && sacola[0].variacao === "azul|p" && sacola[0].quantidade <= 4, JSON.stringify(sacola));
marcar("produto sem rolagem para o lado", await semRolagemDeLado());

await p.goto(LIGADA + "/produto/" + BATOM, { waitUntil: "load" });
marcar("Batom sem cor: 3 peças disponíveis", (await linha()) === "3 peças disponíveis", await linha());
await maisVezes(6);
c = await campo();
marcar("Batom: o mais para em 3", c.valor === "3" && c.maisApagado, JSON.stringify(c));

await p.goto(LIGADA + "/produto/" + MAQUIAGEM, { waitUntil: "load" });
marcar("Maquiagem esgotada: linha escondida e botao Esgotado", (await linha()) === "(escondida)" &&
  await p.evaluate(() => document.querySelector("[data-guardar]").disabled), await linha());

/* ---------- 3. loja desligada: como era ---------- */
await p.goto(DESLIGADA, { waitUntil: "load" });
marcar("desligada: nenhum cartao com numero", await p.evaluate(() => document.querySelectorAll(".cartao-pecas").length === 0));
await p.goto(DESLIGADA + "/produto/" + CAMISETA, { waitUntil: "load" });
marcar("desligada: produto sem a linha", (await linha()) === "(nao existe)", await linha());
await tocar("cor", "Azul");
await tocar("tamanho", "M");
await maisVezes(5);
c = await campo();
marcar("desligada: o Quantidade sobe livre como antes", c.valor === "6" && c.max === "" && !c.maisApagado, JSON.stringify(c));
await p.goto(DESLIGADA + "/produto/" + BATOM, { waitUntil: "load" });
marcar("desligada: Batom sem a linha", (await linha()) === "(nao existe)", await linha());

marcar("nenhum erro de JavaScript", erros.length === 0, erros.join(" | "));
await navegador.close();

const passou = resultados.filter((r) => r.passou).length;
console.log(`\n${passou} de ${resultados.length} passaram`);
process.exit(passou === resultados.length ? 0 : 1);
