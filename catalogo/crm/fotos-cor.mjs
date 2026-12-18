/* Confere o "Esta foto é da cor:" embaixo de cada foto do cadastro: a marca
   que ja estava gravada aparece, a escolha vai junto ao salvar, a cor segue a
   foto quando outra e apagada, some quando o produto nao tem duas cores (com uma so, fica o recado do que falta), e
   ninguem que salva por outro caminho (promocao rapida, importacao) apaga a
   marcacao. Tambem a lista "Pedidos do site" pedindo a foto da cor.

   Roda contra a copia dublada que o montar-teste.mjs gera, servida em
   127.0.0.1:8799:
     cd catalogo/crm
     node aplicar.mjs && node montar-teste.mjs
     python3 -m http.server 8799 --bind 127.0.0.1 &
     node fotos-cor.mjs
*/
import { createRequire } from "node:module";
import { readFileSync, existsSync } from "node:fs";
const { chromium } = createRequire("/opt/node-tools/").call(null, "playwright");

const B = "http://127.0.0.1:8799/teste.html?cores=1";
const PASTA = "/tmp/claude-0/s/156281188367/scratchpad/catalogo";
const CSS = PASTA + "/css";
let ok = 0, falhou = 0;
const vale = (nome, cond, visto) => {
  if (cond) { ok++; console.log("  ok   " + nome); }
  else { falhou++; console.log("  FALHOU " + nome + (visto !== undefined ? "   -> vi: " + JSON.stringify(visto) : "")); }
};
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const nav = await chromium.launch();
const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo" });
const pag = await ctx.newPage();
const erros = [];
pag.on("pageerror", (e) => erros.push(String(e)));
pag.on("console", (m) => { if (m.type() === "error") erros.push("console: " + m.text()); });

const card = (id) => pag.locator('.product-card[data-id="' + id + '"]');
async function abrir(url) {
  await pag.goto(url, { waitUntil: "networkidle" });
  await pag.waitForSelector("#product-list .product-card", { timeout: 8000 });
  await pag.waitForTimeout(300);
}
async function editar(id) {
  await card(id).locator('button[data-action="edit"]').click();
  await pag.waitForSelector("#modal-product.open", { timeout: 4000 });
  await pag.waitForTimeout(150);
}
/* o que a grade de fotos mostra: qual foto, e o campo de cor embaixo dela */
const estado = () => pag.evaluate(() => {
  const nomes = {};
  Object.keys(window.__fotosCor).forEach((k) => { nomes[window.__fotosCor[k]] = k.toLowerCase(); });
  const g = document.getElementById("photo-preview-grid");
  const caixas = Array.from(g.querySelectorAll(".av-cor-foto"));
  return {
    fotos: g.querySelectorAll(".photo-preview-item").length,
    quais: caixas.map((c) => nomes[(c.querySelector("img") || {}).getAttribute ? c.querySelector("img").getAttribute("src") : ""] || "outra"),
    rotulos: caixas.map((c) => (c.querySelector(".av-cor-foto-campo span") || {}).textContent || ""),
    valores: caixas.map((c) => (c.querySelector("select") ? c.querySelector("select").value : null)),
    opcoes: caixas.map((c) => (c.querySelector("select") ? Array.from(c.querySelector("select").options).map((o) => o.text) : [])),
    dica: (g.querySelector(".av-cor-foto-dica") || {}).textContent || ""
  };
});
const escolher = (i, cor) => pag.locator("#photo-preview-grid .av-cor-foto").nth(i).locator("select").selectOption(cor);
const ultimoSalvar = () => pag.evaluate(() => {
  const l = window.__envios.filter((e) => e.acao === "catalogo_salvar");
  return l[l.length - 1] || null;
});
const marca = (nome) => pag.evaluate((n) => window.__marca(window.__fotosCor[n]), nome);
async function salvar() {
  await pag.evaluate(() => { window.__envios.length = 0; });
  await pag.locator("#btn-save-product").click();
  await pag.waitForTimeout(500);
  return ultimoSalvar();
}

await abrir(B);
const AZUL = await marca("AZUL"), PRETA = await marca("PRETA"), GERAL = await marca("GERAL");

console.log("\n== abrir a sandalia que ja tem a foto azul marcada ==");
await editar("p3");
let e = await estado();
vale("as tres fotos, cada uma com o campo embaixo", e.fotos === 3 && igual(e.quais, ["geral", "azul", "preta"]), e.quais);
vale('o campo diz "Esta foto é da cor:"', e.rotulos.every((r) => r === "Esta foto é da cor:"), e.rotulos);
vale('as opções são "Todas as cores" e as cores do produto, sem repetir', e.opcoes.every((o) => igual(o, ["Todas as cores", "Azul", "Preto"])), e.opcoes[0]);
vale("a foto azul aparece marcada como Azul, as outras em Todas", igual(e.valores, ["", "Azul", ""]), e.valores);
vale("tem a dica de como o site usa isso", /aparece a foto marcada/.test(e.dica), e.dica);

console.log("\n== marcar a preta e salvar ==");
await escolher(2, "Preto");
let envio = await salvar();
vale("salvar leva a cor de cada foto", envio && igual(envio.catalogo.fotos_cor, { [AZUL]: "Azul", [PRETA]: "Preto" }), envio && envio.catalogo.fotos_cor);
vale("e continua levando fotos, variações e o site", envio && envio.catalogo.imagens.length === 3 && envio.catalogo.variacoes.length === 3 && envio.catalogo.site && envio.catalogo.site.publicar === true);
vale("a janela fechou depois de salvar", !(await pag.locator("#modal-product.open").count()));

console.log("\n== apagar uma foto: a cor vai junto com a foto certa ==");
await editar("p3");
await escolher(2, "Preto");
await pag.locator('#photo-preview-grid [data-remove-photo-index="0"]').click();
await pag.waitForTimeout(150);
e = await estado();
vale("sobram a azul e a preta, cada uma com a sua cor", igual(e.quais, ["azul", "preta"]) && igual(e.valores, ["Azul", "Preto"]), e);
envio = await salvar();
vale("e salva assim", envio && igual(envio.catalogo.fotos_cor, { [AZUL]: "Azul", [PRETA]: "Preto" }) && envio.catalogo.imagens.length === 2, envio && envio.catalogo.fotos_cor);

console.log("\n== trocar o nome da cor ==");
await editar("p3");
await escolher(2, "Preto");
const corInputs = pag.locator('#variant-list input[data-variant-field="cor"]');
await corInputs.nth(1).fill("Preta");
await pag.waitForTimeout(150);
e = await estado();
vale("as opções acompanham o nome novo", igual(e.opcoes[0], ["Todas as cores", "Azul", "Preta", "Preto"]) && e.valores[2] === "Preto", e);
await corInputs.nth(2).fill("Preta");
await pag.waitForTimeout(150);
e = await estado();
vale('quando nenhuma variação usa mais "Preto", ele sai da lista', igual(e.opcoes[0], ["Todas as cores", "Azul", "Preta"]), e.opcoes[0]);
vale("e a foto que era Preto volta para Todas", e.valores[2] === "", e.valores);
envio = await salvar();
vale("a cor que não existe mais não vai para o banco", envio && igual(envio.catalogo.fotos_cor, { [AZUL]: "Azul" }), envio && envio.catalogo.fotos_cor);

console.log("\n== produto com uma cor só, ou serviço ==");
await editar("p3");
await pag.locator('#variant-list [data-remove-variant="0"]').click();
await pag.waitForTimeout(150);
e = await estado();
/* sobraram Preto 33 e Preto 34: duas linhas, uma cor so (como Azul 36 e Azul 34) */
vale("com uma cor só (duas linhas Preto), o campo some", e.valores.every((v) => v === null), e);
vale("e no lugar fica o recado do que falta: duas cores diferentes", /pelo menos duas cores diferentes/.test(e.dica) && !/aparece a foto marcada/.test(e.dica), e.dica);
await corInputs.nth(1).fill("Azul");
await corInputs.nth(1).dispatchEvent("input");
await pag.waitForTimeout(150);
e = await estado();
vale("escrevendo Azul numa delas, os campos aparecem embaixo de cada foto", e.valores.length === 3 && e.valores.every((v) => v !== null) && /aparece a foto marcada/.test(e.dica), e);
/* produto com fotos e sem cor nenhuma (um batom): nem campo, nem recado */
await pag.locator('#variant-list [data-remove-variant="0"]').click();
await pag.waitForTimeout(100);
await pag.locator('#variant-list [data-remove-variant="0"]').click();
await pag.waitForTimeout(150);
e = await estado();
vale("com fotos e sem cor nenhuma, não aparece campo nem recado", e.fotos === 3 && e.valores.every((v) => v === null) && !e.dica, e);
await pag.locator("#btn-cancel").click();
await editar("p3");
await pag.locator("#product-type").selectOption("Serviço");
await pag.waitForTimeout(150);
e = await estado();
vale("virando serviço, o campo some", e.valores.every((v) => v === null) && !e.dica, e.valores);
await pag.locator("#btn-cancel").click();
await editar("p1");
e = await estado();
vale("produto sem cores e sem fotos não ganha nada", e.quais.length === 0 && e.fotos === 0 && !e.dica, e);
await pag.locator("#btn-cancel").click();

console.log("\n== cadastro novo, como a Flávia faz ==");
await pag.locator("#btn-new-product").click();
await pag.waitForSelector("#modal-product.open");
await pag.locator("#product-name").fill("Rasteirinha");
await pag.locator("#product-price").fill("39.90");
await pag.locator("#btn-add-color").click();
await pag.locator('#variant-list input[data-variant-field="cor"]').nth(0).fill("Azul");
await pag.locator("#btn-add-color").click();
await pag.locator('#variant-list input[data-variant-field="cor"]').nth(1).fill("Preto");
const png = (n) => Buffer.from(readFileSync(new URL("../site/teste/fotos-cor.js", import.meta.url), "utf8")
  .match(new RegExp("export const " + n + ' = "data:image/png;base64,([^"]+)"'))[1], "base64");
await pag.locator("#product-photo").setInputFiles([
  { name: "azul.png", mimeType: "image/png", buffer: png("FOTO_AZUL") },
  { name: "preta.png", mimeType: "image/png", buffer: png("FOTO_PRETA") }
]);
await pag.waitForFunction(() => document.querySelectorAll("#photo-preview-grid .av-cor-foto select").length === 2, null, { timeout: 5000 });
e = await estado();
vale("as fotos novas chegam com o campo, em Todas as cores", igual(e.valores, ["", ""]) && igual(e.opcoes[0], ["Todas as cores", "Azul", "Preto"]), e);
await escolher(0, "Azul");
await escolher(1, "Preto");
envio = await salvar();
const marcasNovas = envio ? envio.catalogo.imagens.map((t) => t.length + ":" + t.slice(-32)) : [];
vale("salva a cor presa a cada foto nova", envio && igual(envio.catalogo.fotos_cor, { [marcasNovas[0]]: "Azul", [marcasNovas[1]]: "Preto" }), envio && envio.catalogo.fotos_cor);

console.log("\n== quem salva por outro caminho não apaga a marcação ==");
await abrir(B);
await card("p3").locator('button[data-action="av-promo"]').click();
await card("p3").locator('[data-campo="preco"]').fill("49.90");
await card("p3").locator('[data-campo="fim"]').fill("2026-12-28T23:59");
await pag.waitForTimeout(150);
await pag.evaluate(() => { window.__envios.length = 0; });
await card("p3").locator('button:has-text("Salvar promoção")').click();
await pag.waitForTimeout(500);
envio = await ultimoSalvar();
vale("a promoção rápida guarda a cor das fotos", envio && igual(envio.catalogo.fotos_cor, { [AZUL]: "Azul" }) && envio.catalogo.site.preco_promocional === "49.90", envio && envio.catalogo);
const remendado = readFileSync(new URL("./av-fix-catalogo-remendado.js", import.meta.url), "utf8");
vale("a importação de planilha guarda a cor das fotos de quem já existia", remendado.includes("fotos_cor:avCorFotosGuardadas(existing)"));

console.log("\n== Pedidos do site pede a foto da cor ==");
const fotos = [];
await pag.route("https://catalogo.avtecnologias.com.br/**", (r) => {
  fotos.push(r.request().url());
  return r.fulfill({ status: 200, contentType: "image/png", body: png("FOTO_GERAL") });
});
await pag.locator("#av-pedidos-abrir").click();
await pag.waitForSelector("#av-pedidos-modal .av-p-lista", { timeout: 5000 });
await pag.locator("#av-pedidos-modal .av-p-foto img").last().scrollIntoViewIfNeeded();
await pag.waitForTimeout(500);
vale("Vestido Rosa pede /rosa", fotos.some((u) => /\/imagem\/11111111-2222-4333-8444-555555555555\/rosa$/.test(u)), fotos);
vale("Sandália Preto pede /preto", fotos.some((u) => /\/imagem\/66666666-7777-4888-8999-000000000000\/preto$/.test(u)), fotos);
await pag.locator("#av-pedidos-x").click();

vale("nenhum erro de JavaScript", erros.length === 0, erros);

/* ---------- como fica na tela de verdade (estilos do CRM no ar) ---------- */
const folhas = ["catalogo.css", "unified-theme.css", "escala-padrao-monitor.css", "crm-menu-fixo.css", "crm-integracao.css",
  "av-visual-global.css", "crm-ux-profissional.css", "crm-ajustes-responsivos.css", "av-layout-total.css", "av-ux.css", "av-fix-visual.css"]
  .filter((f) => existsSync(CSS + "/" + f));
if (folhas.length) {
  for (const [nome, largura] of [["computador", 1280], ["notebook", 1024], ["celular", 390]]) {
    const c2 = await nav.newContext({ viewport: { width: largura, height: 900 }, deviceScaleFactor: 2, timezoneId: "America/Sao_Paulo" });
    const p2 = await c2.newPage();
    const errosTela = [];
    p2.on("pageerror", (x) => errosTela.push(String(x)));
    await p2.goto(B, { waitUntil: "networkidle" });
    for (const f of folhas) await p2.addStyleTag({ content: readFileSync(CSS + "/" + f, "utf8") });
    await p2.waitForSelector("#product-list .product-card");
    await p2.locator('.product-card[data-id="p3"] button[data-action="edit"]').click();
    await p2.waitForSelector("#modal-product.open");
    await p2.locator("#photo-preview-grid .av-cor-foto").nth(2).locator("select").selectOption("Preto");
    const area = p2.locator(".photo-area");
    await area.scrollIntoViewIfNeeded();
    await p2.waitForTimeout(300);
    const medida = await p2.evaluate(() => {
      const g = document.getElementById("photo-preview-grid");
      const sels = Array.from(g.querySelectorAll(".av-cor-foto select"));
      const fotos = Array.from(g.querySelectorAll(".photo-preview-item"));
      return {
        selVisiveis: sels.filter((s) => { const r = s.getBoundingClientRect(); return r.width > 80 && r.height >= 36; }).length,
        textoCabe: sels.every((s) => {
          const c = document.createElement("canvas").getContext("2d");
          const st = getComputedStyle(s);
          c.font = st.fontWeight + " " + st.fontSize + " " + st.fontFamily;
          const maior = Math.max(...Array.from(s.options).map((o) => c.measureText(o.text).width));
          return maior <= s.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight) + 1;
        }),
        abaixoDaFoto: sels.every((s, i) => s.getBoundingClientRect().top >= fotos[i].getBoundingClientRect().bottom - 1),
        fotoInteira: fotos.every((f) => f.getBoundingClientRect().height >= 120),
        rolaDeLado: document.documentElement.scrollWidth > window.innerWidth + 1
      };
    });
    vale(nome + ": os três campos aparecem inteiros, com altura de toque", medida.selVisiveis === 3, medida);
    vale(nome + ": cada campo fica embaixo da sua foto, sem cobrir a foto", medida.abaixoDaFoto && medida.fotoInteira, medida);
    vale(nome + ": a tela não rola para o lado", !medida.rolaDeLado, medida);
    vale(nome + ': "Todas as cores" cabe inteiro na caixa', medida.textoCabe, medida);
    vale(nome + ": sem erro de JavaScript", errosTela.length === 0, errosTela);
    await area.screenshot({ path: PASTA + "/crm-foto-cor-" + nome + ".png" });
    await c2.close();
  }
} else {
  console.log("  (sem os estilos do CRM em " + CSS + ": pulei a parte da tela de verdade)");
}

await nav.close();
console.log(`\n${ok} de ${ok + falhou} passaram`);
process.exit(falhou ? 1 : 0);
