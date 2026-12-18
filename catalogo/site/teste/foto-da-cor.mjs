/* Foto de cada cor: a loja marca no CRM "esta foto é da cor Preto" e o site
   mostra essa foto quando o cliente toca em Preto. Confere:

   1. a conta de qual foto mostrar (paginas.js);
   2. o endereço /imagem/<produto>/cor/<cor> devolve a foto certa;
   3. o atalho do CRM /ir/<empresa>/imagem/<produto>/<cor>;
   4. a página do produto: tocar na cor troca a foto grande e esconde as
      miniaturas das outras cores (conferido pela cor dos pixels);
   5. produto sem nenhuma foto marcada continua como antes;
   6. a sacola, a página do pedido e o aviso no celular mostram a foto da cor
      escolhida.

   Como rodar:
     cd site
     node montar-teste.mjs
     WHATSAPP_DE_TESTE=5511999999999 FOTOS_POR_COR=1 \
     EMPRESAS_DAS_LOJAS='{"b4da100e-1344-47de-a137-10dc041bf3ea":"av-representacoes"}' \
     PORTA=8815 node teste/servidor.mjs &
     SITE=http://localhost:8815 node teste/foto-da-cor.mjs
*/
import { createRequire } from "node:module";
import { indiceDaCor, chaveDaCor, urlFotoDaCor } from "../fonte/paginas.js";
import { avisoDoPedido } from "../fonte/avisos.js";
import { FOTO_AZUL, FOTO_PRETA, FOTO_GERAL } from "./fotos-cor.js";
import { FOTO_A } from "./fotos.js";

const { chromium } = createRequire("/opt/node-tools/")("playwright");

const RAIZ = process.env.SITE || "http://localhost:8815";
const SITE = RAIZ + "/av-representacoes";
const EMPRESA = "b4da100e-1344-47de-a137-10dc041bf3ea";
const MARCADA = "5a0d0000-0000-4000-8000-000000000001";
const SEM_MARCA = "5a0d0000-0000-4000-8000-000000000002";
const BATOM = "933787d3-1359-4426-b06d-a7825eab8b7b";
const PASTA = "/tmp/claude-0/s/156281188367/scratchpad/catalogo";

const resultados = [];
function marcar(nome, passou, detalhe) {
  resultados.push({ nome, passou });
  console.log((passou ? "ok   " : "FALHOU ") + nome + (detalhe ? "  -> " + detalhe : ""));
}

function bytesDe(dataUri) {
  return Buffer.from(dataUri.split(",")[1], "base64");
}
async function qualFoto(caminho) {
  const r = await fetch(RAIZ + caminho, { redirect: "manual" });
  const b = Buffer.from(await r.arrayBuffer());
  const nome = b.equals(bytesDe(FOTO_AZUL)) ? "azul" : b.equals(bytesDe(FOTO_PRETA)) ? "preta"
    : b.equals(bytesDe(FOTO_GERAL)) ? "geral" : b.equals(bytesDe(FOTO_A)) ? "batom" : "outra(" + b.length + ")";
  return { status: r.status, nome, cache: r.headers.get("cache-control") || "", tipo: r.headers.get("content-type") || "" };
}

/* ---------- 1. a conta ---------- */
const marcas = ["", "Azul", " Preto "];
marcar("conta: Azul pega a foto marcada Azul", indiceDaCor(marcas, 3, "Azul") === 1);
marcar("conta: maiuscula e espaco nao atrapalham", indiceDaCor(marcas, 3, "  pRETO") === 2);
marcar("conta: cor sem foto marcada pega a foto que vale para todas", indiceDaCor(marcas, 3, "Verde") === 0);
marcar("conta: sem cor escolhida fica na primeira", indiceDaCor(marcas, 3, "") === 0);
marcar("conta: todas marcadas e nenhuma da cor fica na primeira", indiceDaCor(["Azul", "Preto"], 2, "Verde") === 0);
marcar("conta: foto sem cor depois das marcadas", indiceDaCor(["Azul", "Preto", ""], 3, "Verde") === 2);
marcar("conta: produto antigo, sem marcacao", indiceDaCor(undefined, 2, "Azul") === 0 && indiceDaCor(null, 0, "Azul") === 0);
marcar("conta: lista maior que as fotos nao passa do fim", indiceDaCor(["", "", "Azul"], 2, "Azul") === 0);
marcar("chave da cor corta em 50", chaveDaCor("x".repeat(80)).length === 50);
marcar("endereco: com cor", urlFotoDaCor("/loja", MARCADA, "Azul Bebê") === `/loja/imagem/${MARCADA}/cor/azul%20beb%C3%AA`);
marcar("endereco: sem cor e a primeira foto", urlFotoDaCor("", MARCADA, "  ") === `/imagem/${MARCADA}/0`);

/* ---------- 2. /imagem/<produto>/cor/<cor> ---------- */
const casos = [
  ["azul", "azul"], ["Azul", "azul"], ["PRETO", "preta"], ["%20preto%20", "preta"],
  ["verde", "geral"], ["", "geral"], ["cor-que-nao-existe", "geral"], ["%E0%A4%A", "geral"]
];
for (const [cor, espera] of casos) {
  const r = await qualFoto(`/av-representacoes/imagem/${MARCADA}/cor/${cor}`);
  marcar(`/cor/${cor || "(vazio)"} devolve a foto ${espera}`, r.status === 200 && r.nome === espera, r.status + " " + r.nome);
}
const curta = await qualFoto(`/av-representacoes/imagem/${MARCADA}/cor/azul`);
marcar("foto da cor fica guardada pouco tempo (10 min)", /max-age=600\b/.test(curta.cache) && curta.tipo === "image/png", curta.cache);
const porNumero = await qualFoto(`/av-representacoes/imagem/${MARCADA}/1`);
marcar("a foto pelo numero continua igual", porNumero.nome === "azul" && /max-age=86400\b/.test(porNumero.cache), porNumero.nome + " " + porNumero.cache);
const antigo = await qualFoto(`/av-representacoes/imagem/${SEM_MARCA}/cor/preto`);
marcar("produto sem marcacao: a cor devolve a primeira foto", antigo.nome === "azul", antigo.nome);
const batom = await qualFoto(`/av-representacoes/imagem/${BATOM}/cor/azul`);
marcar("produto sem cor nenhuma: devolve a foto dele", batom.nome === "batom", batom.nome);
const ruim = await fetch(`${SITE}/imagem/nao-e-produto/cor/azul`);
marcar("produto invalido da 404", ruim.status === 404, String(ruim.status));

/* ---------- 3. atalho do CRM ---------- */
async function ir(caminho) {
  const r = await fetch(RAIZ + caminho, { redirect: "manual" });
  return { status: r.status, para: r.headers.get("location") || "" };
}
const i1 = await ir(`/ir/${EMPRESA}/imagem/${MARCADA}/Preto`);
marcar("atalho com cor vai para a foto da cor", i1.status === 302 && i1.para === `${SITE}/imagem/${MARCADA}/cor/preto`, i1.para);
const i2 = await ir(`/ir/${EMPRESA}/imagem/${MARCADA}`);
marcar("atalho sem cor continua na primeira foto", i2.status === 302 && i2.para === `${SITE}/imagem/${MARCADA}/0`, i2.para);
const i3 = await ir(`/ir/${EMPRESA}/imagem/${MARCADA}/Azul%20Beb%C3%AA`);
marcar("atalho com acento e espaco", i3.para === `${SITE}/imagem/${MARCADA}/cor/azul%20beb%C3%AA`, i3.para);
const i4 = await ir(`/ir/${EMPRESA}/imagem/${MARCADA}/%E0%A4%A`);
marcar("atalho com cor quebrada cai na primeira foto", i4.para === `${SITE}/imagem/${MARCADA}/0`, i4.para);

/* ---------- 4. a pagina do produto ---------- */
const navegador = await chromium.launch({ args: ["--no-sandbox"] });
const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const erros = [];
p.on("pageerror", (e) => erros.push(String(e)));

/* a cor do meio da foto grande, depois de ela carregar */
async function estado() {
  await p.waitForFunction(() => {
    const i = document.querySelector("[data-foto-principal]");
    return i && i.complete && i.naturalWidth > 0;
  });
  return p.evaluate(() => {
    const i = document.querySelector("[data-foto-principal]");
    const c = document.createElement("canvas");
    c.width = i.naturalWidth; c.height = i.naturalHeight;
    const g = c.getContext("2d");
    g.drawImage(i, 0, 0);
    const [r, gr, b] = g.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data;
    const pixel = b > 150 && r < 80 ? "azul" : r < 40 && gr < 40 && b < 40 ? "preta" : r > 150 && gr > 150 ? "geral" : `rgb(${r},${gr},${b})`;
    const fila = document.querySelector(".miniaturas");
    const vistas = Array.from(document.querySelectorAll("[data-ver-foto]"))
      .filter((m) => !m.parentNode.hidden && m.getBoundingClientRect().width > 0)
      .map((m) => m.getAttribute("data-ver-foto"));
    const atual = (document.querySelector('[data-ver-foto][aria-current="true"]') || {}).getAttribute
      ? document.querySelector('[data-ver-foto][aria-current="true"]').getAttribute("data-ver-foto") : null;
    return {
      src: i.getAttribute("src").split("/").slice(-1)[0], pixel, vistas: vistas.join(","), atual,
      filaVisivel: !!fila && !fila.hidden && fila.getBoundingClientRect().height > 0
    };
  });
}
async function tocarCor(cor) {
  await p.click(`[data-grupo="cor"] .opcao[data-valor="${cor}"]`);
}

await p.goto(`${SITE}/produto/${MARCADA}`, { waitUntil: "load" });
let e = await estado();
marcar("abre com a primeira foto e as tres miniaturas", e.src === "0" && e.pixel === "geral" && e.vistas === "0,1,2" && e.filaVisivel, JSON.stringify(e));

await tocarCor("Azul");
e = await estado();
marcar("tocar Azul mostra a foto azul", e.src === "1" && e.pixel === "azul" && e.atual === "1", JSON.stringify(e));
marcar("com Azul, a miniatura preta sai da fila", e.vistas === "0,1", e.vistas);
await p.screenshot({ path: PASTA + "/foto-da-cor-azul.png", fullPage: false });

await tocarCor("Preto");
e = await estado();
marcar("tocar Preto mostra a foto preta", e.src === "2" && e.pixel === "preta" && e.atual === "2", JSON.stringify(e));
marcar("com Preto, a miniatura azul sai da fila", e.vistas === "0,2", e.vistas);
await p.screenshot({ path: PASTA + "/foto-da-cor-preto.png", fullPage: false });

await tocarCor("Verde");
e = await estado();
marcar("cor sem foto marcada mostra a foto que vale para todas", e.src === "0" && e.pixel === "geral", JSON.stringify(e));
marcar("sobrando uma foto so, a fila de miniaturas some", !e.filaVisivel && e.vistas === "", JSON.stringify(e));

await tocarCor("Verde");
e = await estado();
marcar("desmarcar a cor volta todas as miniaturas", e.vistas === "0,1,2" && e.filaVisivel && e.src === "0", JSON.stringify(e));

await tocarCor("Preto");
await p.click('[data-ver-foto="0"]');
e = await estado();
marcar("com a cor escolhida, a cliente ainda pode tocar na miniatura", e.src === "0" && e.pixel === "geral" && e.atual === "0", JSON.stringify(e));
await tocarCor("Preto");

/* ---------- 5. produto sem marcacao: nada muda ---------- */
await p.goto(`${SITE}/produto/${SEM_MARCA}`, { waitUntil: "load" });
await p.click('[data-ver-foto="1"]');
e = await estado();
marcar("sem marcacao: a miniatura troca a foto como antes", e.src === "1" && e.pixel === "preta", JSON.stringify(e));
await tocarCor("Azul");
e = await estado();
marcar("sem marcacao: tocar a cor nao mexe na foto nem nas miniaturas", e.src === "1" && e.vistas === "0,1" && e.filaVisivel, JSON.stringify(e));

/* ---------- 6. sacola, pedido e aviso ---------- */
await p.evaluate((itens) => localStorage.setItem("av-sacola:av-representacoes", JSON.stringify(itens)), [
  { produto_id: MARCADA, variacao: "preto|33", quantidade: 1 },
  { produto_id: MARCADA, variacao: "verde|33", quantidade: 2 },
  { produto_id: BATOM, variacao: "", quantidade: 1 }
]);
await p.goto(`${SITE}/sacola`, { waitUntil: "load" });
await p.waitForSelector("[data-item] img");
await p.waitForFunction(() => Array.from(document.querySelectorAll("[data-item] img")).every((i) => i.complete && i.naturalWidth > 0));
const naSacola = await p.evaluate(() => Array.from(document.querySelectorAll("[data-item]")).map((li) => {
  const i = li.querySelector("img");
  if (!i) return null;
  const c = document.createElement("canvas");
  c.width = i.naturalWidth; c.height = i.naturalHeight;
  c.getContext("2d").drawImage(i, 0, 0);
  const [r, g, b] = c.getContext("2d").getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data;
  return { fim: i.getAttribute("src").split("/imagem/")[1].split("/").slice(1).join("/"), rgb: [r, g, b] };
}));
marcar("sacola: a sandalia preta aparece com a foto preta",
  naSacola[0] && naSacola[0].fim === "cor/preto" && naSacola[0].rgb.every((v) => v < 40), JSON.stringify(naSacola[0]));
marcar("sacola: a verde aparece com a foto que vale para todas",
  naSacola[1] && naSacola[1].fim === "cor/verde" && naSacola[1].rgb[0] > 150, JSON.stringify(naSacola[1]));
marcar("sacola: peca sem cor continua com a primeira foto", naSacola[2] && naSacola[2].fim === "0", JSON.stringify(naSacola[2]));

const fim = await fetch(SITE + "/api/finalizar", {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ itens: [{ produto_id: MARCADA, variacao: "preto|33", quantidade: 1 }], chave: "fotodacorfotodacorfotoda" })
});
const fimDados = await fim.json();
const texto = fimDados.url_whatsapp ? decodeURIComponent(fimDados.url_whatsapp.split("?text=")[1] || "") : "";
const link = (texto.match(/https?:\/\/\S+\/pedido\/[A-Za-z0-9_-]+/) || [""])[0];
marcar("o pedido de teste saiu com link", !!link, link || JSON.stringify(fimDados).slice(0, 200));
if (link) {
  await p.goto(link, { waitUntil: "load" });
  const noPedido = await p.evaluate(() => ({
    foto: (document.querySelector(".pedido-foto img") || {}).getAttribute
      ? document.querySelector(".pedido-foto img").getAttribute("src") : "",
    social: (document.querySelector('meta[property="og:image"]') || {}).content || ""
  }));
  marcar("pagina do pedido: a foto e a da cor escolhida", /\/imagem\/5a0d0000-0000-4000-8000-000000000001\/cor\/preto$/.test(noPedido.foto), noPedido.foto);
  marcar("pagina do pedido: a imagem do link compartilhado tambem", /\/cor\/preto$/.test(noPedido.social), noPedido.social);
  await p.screenshot({ path: PASTA + "/foto-da-cor-pedido.png", fullPage: false });
}

const loja = "https://catalogo.exemplo/av-representacoes";
const aviso1 = avisoDoPedido({ itens: [{ produto_id: MARCADA, nome: "Sandália", quantidade: 1, cor: "Preto", tem_foto: true }] }, { nome: "Ana" }, { loja, pedido: loja + "/pedido/x" });
marcar("aviso no celular: foto da cor escolhida", aviso1.imagem === `${loja}/imagem/${MARCADA}/cor/preto`, aviso1.imagem);
const aviso2 = avisoDoPedido({ itens: [{ produto_id: BATOM, nome: "Batom", quantidade: 1, tem_foto: true }] }, { nome: "Ana" }, { loja, pedido: loja + "/pedido/x" });
marcar("aviso no celular: peca sem cor continua com a primeira foto", aviso2.imagem === `${loja}/imagem/${BATOM}/0`, aviso2.imagem);

marcar("nenhum erro de JavaScript", erros.length === 0, erros.join(" | "));
await navegador.close();

const passou = resultados.filter((r) => r.passou).length;
console.log(`\n${passou} de ${resultados.length} passaram`);
process.exit(passou === resultados.length ? 0 : 1);
