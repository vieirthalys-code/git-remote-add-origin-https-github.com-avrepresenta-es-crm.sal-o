/* Confere o "Esta foto é da cor:" embaixo de cada foto do cadastro: a marca
   que ja estava gravada aparece, a escolha vai junto ao salvar, a cor segue a
   foto quando outra e apagada, segue a cor quando ela troca de nome, some
   quando o produto nao tem duas cores, e ninguem que salva por outro caminho
   (promocao rapida, importacao) apaga a marcacao. Tambem o botao de foto
   dentro de cada cor em "Cores e tamanhos" (pôr, trocar, remover, limite de
   4, cor repetida, cor sem nome) e a lista "Pedidos do site" pedindo a foto
   da cor. Com cor, "Fotos do item" perde o botao grande de por fotos e o
   Remover todas (a foto entra pelo quadrado da cor); as fotos que ja
   existem continuam ali com o x. Sem cor, ou servico, o botao volta.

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
/* o que cada cor em "Cores e tamanhos" mostra: a foto (qual da grade), os botoes, o texto */
const linhas = () => pag.evaluate(() => {
  const nomes = {};
  Object.keys(window.__fotosCor).forEach((k) => { nomes[window.__fotosCor[k]] = k.toLowerCase(); });
  const grade = Array.from(document.querySelectorAll("#photo-preview-grid .photo-preview-item img")).map((i) => i.getAttribute("src"));
  return Array.from(document.querySelectorAll("#variant-list .variant-row")).map((r) => {
    const c = r.querySelector(".av-cor-linha-foto");
    if (!c) return null;
    const img = c.querySelector("img");
    const src = img ? img.getAttribute("src") : "";
    const q = c.querySelector(".av-cor-quadro");
    return {
      quadro: q ? (q.disabled ? "apagado" : "ativo") : "",
      quadroTexto: q ? Array.from(q.querySelectorAll("span")).map((x) => x.textContent.trim()).join(" ") : "",
      foto: img ? (nomes[src] || "nova") : "",
      posicao: img ? grade.indexOf(src) : -1,
      botoes: Array.from(c.querySelectorAll("button:not(.av-cor-quadro)")).map((b) => b.textContent.trim()),
      texto: (c.querySelector(".av-cor-linha-nota, .av-cor-linha-texto") || {}).textContent || ""
    };
  });
});
/* "Fotos do item": o botao grande de por fotos, o Remover todas, o "Sem fotos", as fotos com o x e o recado do titulo */
const envioFotos = () => pag.evaluate(() => {
  const vis = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  const entrada = document.getElementById("product-photo");
  const bloco = entrada.closest(".full");
  return {
    botao: vis(entrada),
    removerTodas: vis(document.getElementById("btn-remove-photo")),
    area: vis(bloco.querySelector(".photo-area")),
    semFotos: vis(bloco.querySelector(".photo-empty")),
    fotos: Array.from(bloco.querySelectorAll(".photo-preview-item")).filter(vis).length,
    xis: Array.from(bloco.querySelectorAll(".photo-remove-one")).filter(vis).length,
    recado: (bloco.querySelector(".field-title-row small") || {}).textContent || ""
  };
});
const png = (n) => Buffer.from(readFileSync(new URL("../site/teste/fotos-cor.js", import.meta.url), "utf8")
  .match(new RegExp("export const " + n + ' = "data:image/png;base64,([^"]+)"'))[1], "base64");
const nFotos = (n) => pag.waitForFunction((x) => document.querySelectorAll("#photo-preview-grid .photo-preview-item").length === x, n, { timeout: 5000 });
const marcasDe = (envio) => (envio ? envio.catalogo.imagens.map((t) => t.length + ":" + t.slice(-32)) : []);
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
let f = await envioFotos();
vale("produto com cor: some o botão grande de pôr fotos e o Remover todas", !f.botao && !f.removerTodas, f);
vale("as fotos que já existem continuam em Fotos do item, cada uma com o x para tirar", f.area && f.fotos === 3 && f.xis === 3, f);
vale("o recado do título manda pôr a foto no quadrado de cada cor", f.recado === "A foto de cada cor entra pelo quadrado dela, em Cores e tamanhos. A primeira foto é a principal.", f.recado);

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
vale("e a foto que era do Preto vai junto para Preta", e.valores[2] === "Preta", e.valores);
envio = await salvar();
vale("salva com o nome novo", envio && igual(envio.catalogo.fotos_cor, { [AZUL]: "Azul", [PRETA]: "Preta" }), envio && envio.catalogo.fotos_cor);

console.log("\n== produto com uma cor só, ou serviço ==");
await editar("p3");
await pag.locator('#variant-list [data-remove-variant="0"]').click();
await pag.waitForTimeout(150);
e = await estado();
/* sobraram Preto 33 e Preto 34: duas linhas, uma cor so (como Azul 36 e Azul 34) */
vale("com uma cor só (duas linhas Preto), o campo some", e.valores.every((v) => v === null), e);
vale("e não fica recado embaixo das fotos (o botão de foto está dentro da cor)", !e.dica, e.dica);
let l = await linhas();
vale('dentro da cor Preto aparece o quadrado "Adicionar foto"; a segunda linha Preto usa a mesma', l.length === 2 && l[0].quadro === "ativo" && l[0].quadroTexto === "Adicionar foto Preto" && !l[1].quadro && /mesma foto da primeira linha Preto/.test(l[1].texto), l);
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
f = await envioFotos();
vale("tirando todas as cores, o botão grande de pôr fotos volta, com o recado de antes", f.botao && f.removerTodas && f.fotos === 3 && /^Adicione até 4 fotos/.test(f.recado), f);
await pag.locator("#btn-cancel").click();
await editar("p3");
await pag.locator("#product-type").selectOption("Serviço");
await pag.waitForTimeout(150);
e = await estado();
vale("virando serviço, o campo some", e.valores.every((v) => v === null) && !e.dica, e.valores);
f = await envioFotos();
vale("serviço tem o botão grande de pôr fotos", f.botao && f.removerTodas, f);
await pag.locator("#btn-cancel").click();
await editar("p1");
e = await estado();
vale("produto sem cores e sem fotos não ganha nada", e.quais.length === 0 && e.fotos === 0 && !e.dica, e);
f = await envioFotos();
vale("produto sem cor tem o botão grande e o Sem fotos, como antes", f.botao && f.semFotos && /^Adicione até 4 fotos/.test(f.recado), f);
await pag.locator("#btn-add-color").click();
await pag.waitForTimeout(100);
f = await envioFotos();
vale("cor nova ainda sem nome não esconde o botão", f.botao, f);
await corInputs.nth(0).fill("Azul");
await pag.waitForTimeout(100);
f = await envioFotos();
vale("escrevendo o nome da cor, o botão grande some; sem foto nenhuma, some também o Sem fotos", !f.botao && !f.area && !f.semFotos && /quadrado dela/.test(f.recado), f);
await corInputs.nth(0).fill("");
await pag.waitForTimeout(100);
f = await envioFotos();
vale("apagando o nome da cor, o botão volta", f.botao && f.semFotos && /^Adicione até 4 fotos/.test(f.recado), f);
await corInputs.nth(0).fill("Azul");
await pag.waitForTimeout(100);
await pag.locator('#variant-list [data-remove-variant="0"]').click();
await pag.waitForTimeout(100);
f = await envioFotos();
vale("tirando a cor, o botão volta", f.botao && f.semFotos, f);
await pag.locator("#btn-cancel").click();

console.log("\n== o botão de foto dentro de cada cor ==");
await editar("p3");
l = await linhas();
vale("a cor Azul mostra a foto dela no quadrado, com Trocar e Remover", l[0] && l[0].quadro === "ativo" && l[0].foto === "azul" && l[0].posicao === 1 && igual(l[0].botoes, ["Trocar foto", "Remover foto"]), l[0]);
vale('a cor Preto, sem foto marcada, tem o quadrado "Adicionar foto Preto"', l[1] && l[1].quadro === "ativo" && l[1].quadroTexto === "Adicionar foto Preto" && l[1].foto === "" && !l[1].botoes.length, l[1]);
vale("a segunda linha Preto não repete o quadrado", l[2] && !l[2].quadro && !l[2].botoes.length && /mesma foto da primeira linha Preto/.test(l[2].texto), l[2]);
await pag.locator('#variant-list [data-av-cor-arquivo="1"]').setInputFiles({ name: "x.gif", mimeType: "image/gif", buffer: Buffer.from("GIF89a") });
await pag.waitForTimeout(150);
e = await estado();
vale("arquivo que não é JPG, PNG ou WEBP não entra", e.fotos === 3 && /JPG, PNG ou WEBP/.test(await pag.locator("#toast").textContent()), e.fotos);
const [escolha] = await Promise.all([pag.waitForEvent("filechooser"), pag.locator('#variant-list [data-av-cor-escolher="1"]').click()]);
vale("tocar no botão abre a escolha de uma foto, só imagem", !escolha.isMultiple() && (await escolha.element().getAttribute("accept")) === "image/jpeg,image/png,image/webp");
await escolha.setFiles({ name: "preta.png", mimeType: "image/png", buffer: png("FOTO_PRETA") });
await nFotos(4);
await pag.waitForTimeout(150);
e = await estado(); l = await linhas();
vale("a foto entra como a quarta, já marcada como Preto", e.fotos === 4 && igual(e.valores, ["", "Azul", "", "Preto"]), e.valores);
vale("e a cor Preto passa a mostrar a foto nova", l[1].posicao === 3 && l[1].foto === "nova" && igual(l[1].botoes, ["Trocar foto", "Remover foto"]), l[1]);
vale("o Salvar volta ao normal depois da foto", (await pag.locator("#btn-save-product").textContent()).trim() === "Salvar" && !(await pag.locator("#btn-save-product").isDisabled()));
await pag.locator("#btn-add-color").click();
await pag.waitForTimeout(100);
l = await linhas();
vale("cor nova, ainda sem nome: o quadrado aparece apagado, pedindo o nome", l[3] && l[3].quadro === "apagado" && /Escreva o nome da cor/.test(l[3].quadroTexto) && !l[3].botoes.length, l[3]);
await corInputs.nth(3).fill("Verde");
await pag.waitForTimeout(100);
await pag.locator('#variant-list [data-av-cor-arquivo="3"]').setInputFiles({ name: "verde.png", mimeType: "image/png", buffer: png("FOTO_GERAL") });
await pag.waitForTimeout(300);
e = await estado();
const aviso = await pag.locator("#toast").textContent();
vale("com 4 fotos, a cor nova avisa do limite e não entra foto", e.fotos === 4 && /limite/.test(aviso) && /Fotos do item/.test(aviso), aviso);
const [troca] = await Promise.all([pag.waitForEvent("filechooser"), pag.locator('#variant-list .variant-row[data-variant-index="0"] button:has-text("Trocar foto")').click()]);
await troca.setFiles({ name: "azul-nova.jpg", mimeType: "image/jpeg", buffer: readFileSync(new URL("../site/teste/foto-a.jpg", import.meta.url)) });
await pag.waitForFunction(() => !/^data:image\/png/.test(document.querySelectorAll("#photo-preview-grid .photo-preview-item img")[1].getAttribute("src")), null, { timeout: 5000 });
await pag.waitForTimeout(150);
e = await estado(); l = await linhas();
vale("Trocar foto põe a nova no lugar da antiga, mesmo com 4", e.fotos === 4 && !e.quais.includes("azul") && e.quais[1] === "outra" && e.valores[1] === "Azul", e);
vale("e a cor Azul mostra a nova", l[0].posicao === 1 && l[0].foto === "nova", l[0]);
await pag.locator('#variant-list [data-av-cor-remover="1"]').click();
await pag.waitForTimeout(150);
e = await estado(); l = await linhas();
vale("Remover foto tira a foto do Preto (sobram 3) e volta o quadrado de pôr", e.fotos === 3 && igual(e.valores, ["", "Azul", ""]) && l[1].quadro === "ativo" && !l[1].foto && !l[1].botoes.length, { valores: e.valores, linha: l[1] });
await pag.locator('#variant-list [data-av-cor-arquivo="3"]').setInputFiles({ name: "verde.png", mimeType: "image/png", buffer: png("FOTO_GERAL") });
await nFotos(4);
await corInputs.nth(3).fill("");
await corInputs.nth(3).fill("Verde Musgo");
await pag.waitForTimeout(150);
e = await estado(); l = await linhas();
vale("apagando o nome e escrevendo outro, a foto vai junto", l[3].posicao === 3 && e.valores[3] === "Verde Musgo", { valores: e.valores, linha: l[3] });
envio = await salvar();
let m = marcasDe(envio);
vale("salvar leva cada foto com a sua cor", envio && m.length === 4 && m[0] === GERAL && m[2] === PRETA && igual(envio.catalogo.fotos_cor, { [m[1]]: "Azul", [m[3]]: "Verde Musgo" }), envio && envio.catalogo.fotos_cor);

console.log("\n== uma cor só, como a Sandália da Fashion Kids ==");
await pag.locator("#btn-new-product").click();
await pag.waitForSelector("#modal-product.open");
await pag.locator("#product-name").fill("Sandália");
await pag.locator("#product-price").fill("59.90");
await pag.locator("#product-photo").setInputFiles({ name: "geral.png", mimeType: "image/png", buffer: png("FOTO_GERAL") });
await nFotos(1);
await pag.locator("#btn-add-color").click();
await corInputs.nth(0).fill("Vermelho");
await pag.waitForTimeout(100);
l = await linhas();
vale('escrevendo Vermelho, aparece o quadrado "Adicionar foto Vermelho" dentro da cor', l.length === 1 && l[0].quadro === "ativo" && l[0].quadroTexto === "Adicionar foto Vermelho", l);
f = await envioFotos();
vale("com a cor escrita, o botão grande some e a foto que já tinha entrado continua ali", !f.botao && f.fotos === 1 && f.xis === 1, f);
const [esc2] = await Promise.all([pag.waitForEvent("filechooser"), pag.locator('#variant-list [data-av-cor-escolher="0"]').click()]);
await esc2.setFiles({ name: "vermelho.jpg", mimeType: "image/jpeg", buffer: readFileSync(new URL("../site/teste/foto-b.jpg", import.meta.url)) });
await nFotos(2);
await pag.waitForTimeout(150);
e = await estado(); l = await linhas();
vale("a foto entra como segunda; a primeira continua a principal", e.fotos === 2 && l[0].posicao === 1 && igual(l[0].botoes, ["Trocar foto", "Remover foto"]), l[0]);
vale("com uma cor só, embaixo das fotos não aparece campo nem recado", e.valores.every((v) => v === null) && !e.dica, e);
const [esc3] = await Promise.all([pag.waitForEvent("filechooser"), pag.locator("#variant-list .av-cor-quadro.av-com-foto").click()]);
await esc3.setFiles({ name: "vermelho.jpg", mimeType: "image/jpeg", buffer: readFileSync(new URL("../site/teste/foto-b.jpg", import.meta.url)) });
await pag.waitForTimeout(300);
e = await estado(); l = await linhas();
vale("tocar na foto do quadrado também troca (a mesma foto de novo não duplica)", e.fotos === 2 && l[0].posicao === 1, { fotos: e.fotos, linha: l[0] });
envio = await salvar();
m = marcasDe(envio);
vale("salva a foto marcada como Vermelho", envio && m.length === 2 && igual(envio.catalogo.fotos_cor, { [m[1]]: "Vermelho" }) && igual(envio.catalogo.variacoes.map((v) => v.cor), ["Vermelho"]), envio && envio.catalogo.fotos_cor);

console.log("\n== cadastro novo, como a Flávia faz ==");
await pag.locator("#btn-new-product").click();
await pag.waitForSelector("#modal-product.open");
await pag.locator("#product-name").fill("Rasteirinha");
await pag.locator("#product-price").fill("39.90");
f = await envioFotos();
vale("cadastro novo, ainda sem cor: tem o botão grande de pôr fotos", f.botao && f.semFotos, f);
await pag.locator("#btn-add-color").click();
await corInputs.nth(0).fill("Azul");
await pag.locator("#btn-add-color").click();
await corInputs.nth(1).fill("Preto");
await pag.waitForTimeout(100);
f = await envioFotos();
vale("com Azul e Preto escritos, o botão grande some e fica só o recado", !f.botao && !f.area && /quadrado dela/.test(f.recado), f);
await pag.locator('#variant-list [data-av-cor-arquivo="0"]').setInputFiles({ name: "azul.png", mimeType: "image/png", buffer: png("FOTO_AZUL") });
await nFotos(1);
await pag.locator('#variant-list [data-av-cor-arquivo="1"]').setInputFiles({ name: "preta.png", mimeType: "image/png", buffer: png("FOTO_PRETA") });
await nFotos(2);
await pag.waitForTimeout(150);
e = await estado(); l = await linhas(); f = await envioFotos();
vale("cada foto entra pelo quadrado da cor, já marcada com ela", igual(e.valores, ["Azul", "Preto"]) && l[0].posicao === 0 && l[1].posicao === 1, { valores: e.valores, linhas: l });
vale("e aparece em Fotos do item, com o x, sem o botão grande", f.area && f.fotos === 2 && f.xis === 2 && !f.botao, f);
envio = await salvar();
const marcasNovas = marcasDe(envio);
vale("salva a cor presa a cada foto nova", envio && marcasNovas.length === 2 && igual(envio.catalogo.fotos_cor, { [marcasNovas[0]]: "Azul", [marcasNovas[1]]: "Preto" }), envio && envio.catalogo.fotos_cor);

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
    const fotosItem = await p2.evaluate(() => {
      const entrada = document.getElementById("product-photo");
      const area = entrada.closest(".photo-area"), grade = document.getElementById("photo-preview-grid");
      return {
        botao: entrada.getClientRects().length > 0,
        removerTodas: document.getElementById("btn-remove-photo").getClientRects().length > 0,
        grade: Math.round(grade.getBoundingClientRect().width),
        area: Math.round(area.getBoundingClientRect().width)
      };
    });
    vale(nome + ": com cor, o botão grande de fotos e o Remover todas não aparecem", !fotosItem.botao && !fotosItem.removerTodas, fotosItem);
    vale(nome + ": as fotos ocupam a largura toda da caixa", fotosItem.grade >= fotosItem.area - 40, fotosItem);
    await p2.locator("#product-photo").locator("xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' full ')][1]").screenshot({ path: PASTA + "/crm-fotos-item-" + nome + ".png" });
    vale(nome + ': "Todas as cores" cabe inteiro na caixa', medida.textoCabe, medida);
    await p2.locator("#btn-add-color").click();
    await p2.locator('#variant-list input[data-variant-field="cor"]').nth(3).fill("Vermelho");
    const secao = p2.locator("#variant-section");
    await secao.scrollIntoViewIfNeeded();
    await p2.waitForTimeout(300);
    const cores = await p2.evaluate(() => Array.from(document.querySelectorAll("#variant-list .variant-row")).map((r) => {
      const rr = r.getBoundingClientRect();
      const c = r.querySelector(".av-cor-linha-foto");
      if (!c) return { falta: true };
      const cr = c.getBoundingClientRect();
      const campos = Array.from(r.querySelectorAll("input:not([type=file]), .variant-remove")).map((i) => i.getBoundingClientRect().bottom);
      const botoes = Array.from(c.querySelectorAll("button")).map((b) => b.getBoundingClientRect());
      return {
        dentro: cr.left >= rr.left - 1 && cr.right <= rr.right + 1 && cr.bottom <= rr.bottom + 1,
        larguraToda: cr.width >= rr.width - 40,
        embaixo: cr.top >= Math.max(...campos) - 1,
        botoes: botoes.length,
        botoesOk: botoes.every((b) => b.height >= 40 && b.right <= rr.right + 1 && b.left >= rr.left - 1),
        quadro: (() => {
          const q = c.querySelector(".av-cor-quadro");
          if (!q) return null;
          const b = q.getBoundingClientRect(), st = getComputedStyle(q);
          return { w: Math.round(b.width), h: Math.round(b.height), borda: st.borderTopStyle + " " + st.borderTopColor, fundo: st.backgroundColor, foto: q.classList.contains("av-com-foto") };
        })()
      };
    }));
    vale(nome + ": em cada cor, a parte da foto fica embaixo dos campos, dentro da caixa, na largura toda", cores.length === 4 && cores.every((c) => c.dentro && c.embaixo && c.larguraToda), cores);
    vale(nome + ": os botões de foto aparecem inteiros, com altura de toque", cores[0].botoes === 3 && cores[3].botoes === 1 && cores.every((c) => c.botoesOk), cores);
    const vazio = cores[3].quadro, cheio = cores[0].quadro;
    vale(nome + ": o quadrado de pôr foto é grande (120 x 120), tracejado em azul, com fundo azul claro", vazio && vazio.w === 120 && vazio.h === 120 && vazio.borda === "dashed rgb(43, 91, 215)" && vazio.fundo === "rgb(237, 243, 255)", vazio);
    vale(nome + ": com foto, o quadrado mostra a foto do mesmo tamanho, com borda azul", cheio && cheio.foto && cheio.w === 120 && cheio.h === 120 && cheio.borda === "solid rgb(43, 91, 215)", cheio);
    vale(nome + ": com a cor nova, a tela continua sem rolar para o lado", await p2.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await secao.screenshot({ path: PASTA + "/crm-cor-botao-" + nome + ".png" });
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
