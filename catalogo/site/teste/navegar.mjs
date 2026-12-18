/* Abre o site num navegador de verdade e confere comportamento e layout. */
import { createRequire } from "node:module";
const exigir = createRequire(import.meta.url);
const { chromium } = exigir("playwright");

const SITE = process.env.SITE || "http://localhost:8787/av-representacoes";
const PASTA = "/tmp/claude-0/s/156281188367/scratchpad/catalogo";
const resultados = [];
function marcar(nome, passou, detalhe) {
  resultados.push({ nome, passou, detalhe });
  console.log((passou ? "OK   " : "FALHA") + " | " + nome + (detalhe ? " | " + detalhe : ""));
}

async function medir(pagina) {
  return pagina.evaluate(() => {
    const doc = document.documentElement;
    const estoura = [...document.querySelectorAll("body *")].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && (r.left < -1 || r.right > doc.clientWidth + 1);
    }).length;
    const grade = document.querySelector(".grade");
    return {
      rolaLado: Math.max(0, doc.scrollWidth - doc.clientWidth),
      estoura,
      colunas: grade ? getComputedStyle(grade).gridTemplateColumns.split(" ").length : 0,
      cartoes: document.querySelectorAll(".cartao").length,
      corpoFundo: getComputedStyle(document.body).backgroundColor,
      corpoTinta: getComputedStyle(document.body).color,
      fonte: getComputedStyle(document.body).fontFamily.split(",")[0]
    };
  });
}

const navegador = await chromium.launch();
const erros = [];

/* ---------- computador ---------- */
let ctx = await navegador.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
let p = await ctx.newPage();
p.on("pageerror", (e) => erros.push("computador: " + e.message));
await p.goto(SITE, { waitUntil: "networkidle" });

let m = await medir(p);
marcar("vitrine no computador sem rolagem lateral", m.rolaLado === 0 && m.estoura === 0, `rola ${m.rolaLado}px, estouram ${m.estoura}`);
marcar("seis produtos na vitrine", m.cartoes === 6, `${m.cartoes} cartoes em ${m.colunas} colunas`);
marcar("paleta do portfolio aplicada", m.corpoTinta === "rgb(32, 32, 30)" && m.fonte.includes("DM Sans"), `tinta ${m.corpoTinta}, fonte ${m.fonte}`);

const selos = await p.evaluate(() => [...document.querySelectorAll(".selo")].map((s) => s.textContent.trim()));
marcar("selos de promocao, novidade e esgotado", selos.includes("-25%") && selos.includes("Novidade") && selos.includes("Esgotado"), selos.join(" / "));

const precoPerfume = await p.evaluate(() => {
  const cartao = [...document.querySelectorAll(".cartao")].find((c) => c.textContent.includes("Perfume"));
  return cartao ? cartao.querySelector(".precos").textContent.replace(/\s+/g, " ").trim() : "";
});
marcar("perfume mostra preco novo e o antigo riscado", precoPerfume.includes("R$ 26,25") && precoPerfume.includes("R$ 35,00"), precoPerfume);

const precoDelineador = await p.evaluate(() => {
  const cartao = [...document.querySelectorAll(".cartao")].find((c) => c.textContent.includes("Delineador"));
  return cartao ? cartao.querySelector(".precos").textContent.replace(/\s+/g, " ").trim() : "";
});
marcar("promocao vencida voltou ao preco cheio", precoDelineador === "R$ 14,90", precoDelineador);

await p.screenshot({ path: PASTA + "-vitrine-computador.png", fullPage: true });

/* busca: o campo fica numa gaveta, que a lupa do cabecalho abre */
await p.click("[data-abre-busca]");
await p.fill("[data-busca]", "batom");
await p.waitForFunction(() => document.querySelectorAll(".cartao").length === 2, null, { timeout: 5000 }).catch(() => {});
let qtd = await p.evaluate(() => document.querySelectorAll(".cartao").length);
marcar("busca filtra sem recarregar", qtd === 2, `${qtd} produtos` + " | url " + new URL(p.url()).search);

/* categoria */
await p.fill("[data-busca]", "");
await p.click('.chip[data-categoria="Cosméticos"]');
await p.waitForFunction(() => document.querySelectorAll(".cartao").length === 1, null, { timeout: 5000 }).catch(() => {});
qtd = await p.evaluate(() => document.querySelectorAll(".cartao").length);
marcar("categoria filtra a vitrine", qtd === 1, `${qtd} produto`);

/* ---------- produto esgotado com variacao ---------- */
await p.goto(SITE + "/produto/98629501-6bda-4cd3-a4e1-191f8d789ba3", { waitUntil: "networkidle" });
const esgotado = await p.evaluate(() => {
  const b = document.querySelector("[data-guardar]");
  const op = document.querySelector('[data-grupo="cor"] .opcao');
  return { texto: b.textContent.trim(), travado: b.disabled, opcaoTravada: op ? op.disabled : null, opcaoNome: op ? op.textContent.trim() : "" };
});
marcar("produto esgotado nao deixa guardar", esgotado.travado && esgotado.texto === "Esgotado", JSON.stringify(esgotado));
await p.screenshot({ path: PASTA + "-produto-computador.png", fullPage: true });

/* ---------- guardar na sacola ---------- */
await p.goto(SITE + "/produto/933787d3-1359-4426-b06d-a7825eab8b7b", { waitUntil: "networkidle" });
await p.fill("[data-quantidade]", "9");
await p.click("[data-guardar]");
await p.waitForTimeout(250);
const depoisDeGuardar = await p.evaluate(() => ({
  conta: (document.querySelector("[data-conta-sacola]") || {}).textContent,
  recado: (document.querySelector("[data-recado]") || {}).textContent
}));
marcar("guardou na sacola e o topo contou", depoisDeGuardar.conta === "9", JSON.stringify(depoisDeGuardar));

/* ---------- sacola: o servidor corta para o estoque ---------- */
await p.goto(SITE + "/sacola", { waitUntil: "networkidle" });
await p.waitForSelector(".item", { timeout: 5000 });
const naSacola = await p.evaluate(() => ({
  itens: document.querySelectorAll(".item").length,
  qtd: (document.querySelector("[data-qtd]") || {}).value,
  total: (document.querySelector("[data-soma-total]") || {}).textContent,
  aviso: (document.querySelector(".item .recado") || {}).textContent,
  conta: (document.querySelector("[data-conta-sacola]") || {}).textContent
}));
marcar("o servidor cortou 9 para 3 e avisou", naSacola.qtd === "3" && naSacola.total === "R$ 60,00" && /Temos 3/.test(naSacola.aviso || ""), JSON.stringify(naSacola));
marcar("o topo acompanhou o corte", naSacola.conta === "3", naSacola.conta);
await p.screenshot({ path: PASTA + "-sacola-computador.png", fullPage: true });

/* ---------- finalizar pelo WhatsApp ---------- */
const resumo = await p.evaluate(() => {
  const r = document.querySelector("[data-resumo]");
  return {
    campos: r.querySelectorAll("input, textarea").length,
    botao: (r.querySelector("[data-finalizar]") || {}).textContent,
    rotulos: [...r.querySelectorAll("dt")].map((d) => d.textContent.trim()).join(","),
    recados: [...r.querySelectorAll(".obs")].length
  };
});
marcar("o resumo traz so itens, total e o botao Finalizar pedido",
  resumo.campos === 0 && resumo.botao === "Finalizar pedido" && resumo.rotulos === "Itens,Total" && resumo.recados === 0, JSON.stringify(resumo));
let paraOnde = "";
await p.route("https://wa.me/**", (rota) => { paraOnde = rota.request().url(); return rota.abort(); });
await p.click("[data-finalizar]");
await p.waitForTimeout(1200);
const texto = paraOnde.includes("text=") ? decodeURIComponent(paraOnde.split("text=")[1].replace(/\+/g, " ")) : "";
marcar("abriu o WhatsApp da loja com o pedido escrito", paraOnde.startsWith("https://wa.me/5511999999999"), paraOnde.split("?")[0]);
marcar("o pedido vai com as pecas e o total, sem pedir nome", /^Oi! Quero fazer este pedido pelo catálogo:\n/.test(texto) && /\*1\. Batom\*\nQuantidade: 3/.test(texto) && /\*Total: R\$ 60,00\* \(3 peças\)/.test(texto) && !/Meu nome/.test(texto), JSON.stringify(texto));
marcar("a mensagem nao tem nada de sistema", texto.length > 0 && !/[0-9a-f]{8}-[0-9a-f]{4}/i.test(texto) && !/SKU|pedido n|#\d/i.test(texto), JSON.stringify(texto));
await p.unroute("https://wa.me/**");
await p.goto(SITE + "/sacola", { waitUntil: "networkidle" });
await p.waitForTimeout(400);
const esvaziou = await p.evaluate(() => {
  let guardado = "nao-li";
  try { guardado = localStorage.getItem("av-sacola:av-representacoes"); } catch (e) { guardado = "erro"; }
  return { guardado, vazioNaTela: !document.querySelector("[data-sacola-vazia]").hasAttribute("hidden") };
});
marcar("a sacola esvaziou depois de enviar", esvaziou.guardado === null && esvaziou.vazioNaTela, JSON.stringify(esvaziou));

/* ---------- celular ---------- */
const ctx2 = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const p2 = await ctx2.newPage();
p2.on("pageerror", (e) => erros.push("celular: " + e.message));
await p2.goto(SITE, { waitUntil: "networkidle" });
const mc = await medir(p2);
marcar("vitrine no celular sem rolagem lateral", mc.rolaLado === 0 && mc.estoura === 0, `rola ${mc.rolaLado}px, estouram ${mc.estoura}, ${mc.colunas} colunas`);
await p2.screenshot({ path: PASTA + "-vitrine-celular.png", fullPage: true });
await p2.goto(SITE + "/produto/933787d3-1359-4426-b06d-a7825eab8b7b", { waitUntil: "networkidle" });
const mp = await medir(p2);
marcar("produto no celular sem rolagem lateral", mp.rolaLado === 0 && mp.estoura === 0, `rola ${mp.rolaLado}px, estouram ${mp.estoura}`);
await p2.screenshot({ path: PASTA + "-produto-celular.png", fullPage: true });

marcar("nenhum erro de JavaScript", erros.length === 0, erros.join(" | ") || "nenhum");

await navegador.close();
const falhas = resultados.filter((r) => !r.passou).length;
console.log("\n" + (resultados.length - falhas) + " de " + resultados.length + " conferencias passaram");
process.exit(falhas ? 1 : 0);
