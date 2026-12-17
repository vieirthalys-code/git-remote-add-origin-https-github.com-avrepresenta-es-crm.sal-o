/* Confere os dois botoes de edicao rapida do card: por em promocao sem abrir o
   cadastro inteiro, e abrir a peca no site. Roda contra a copia dublada que o
   montar-teste.mjs gera, servida em 127.0.0.1:8799. */
import { createRequire } from "node:module";
const { chromium } = createRequire("/opt/node-tools/").call(null, "playwright");

const B = "http://127.0.0.1:8799/teste.html";
let ok = 0, falhou = 0;
const vale = (nome, cond, visto) => {
  if (cond) { ok++; console.log("  ok   " + nome); }
  else { falhou++; console.log("  FALHOU " + nome + (visto !== undefined ? "   -> vi: " + JSON.stringify(visto) : "")); }
};

const nav = await chromium.launch();
const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo" });
const pag = await ctx.newPage();
const erros = [];
pag.on("pageerror", (e) => erros.push(String(e)));
pag.on("console", (m) => { if (m.type() === "error") erros.push("console: " + m.text()); });

const card = (id) => pag.locator('.product-card[data-id="' + id + '"]');
const esperar = async () => {
  await pag.waitForSelector("#product-list .product-card", { timeout: 8000 });
  await pag.waitForTimeout(350);
};

await pag.goto(B, { waitUntil: "networkidle" });
await esperar();

console.log("\n== os botoes aparecem no card ==");
vale("nenhum erro de JavaScript", erros.length === 0, erros);
const textoP1 = await card("p1").innerText();
const textoP2 = await card("p2").innerText();
vale("quem ja tem promoção mostra só 'Promoção'", /Promoção/.test(textoP1) && !/Pôr em promoção/.test(textoP1), textoP1);
vale("quem não tem mostra 'Pôr em promoção'", /Pôr em promoção/.test(textoP2), textoP2);
vale("os dois mostram 'Ver no site'", /Ver no site/.test(textoP1) && /Ver no site/.test(textoP2));

console.log("\n== o link para a peça no site ==");
const link = card("p1").locator('a:has-text("Ver no site")');
vale("no item que está no site, é link de verdade", (await link.count()) === 1);
const href = await link.getAttribute("href");
vale("o endereço é /ir/<empresa>/<produto>", href === "https://catalogo.avtecnologias.com.br/ir/empresa-de-teste/p1", href);
vale("abre em outra aba", (await link.getAttribute("target")) === "_blank");
vale("sem deixar a aba nova mexer nesta", /noopener/.test(await link.getAttribute("rel") || ""));
vale("no item fora do site não é link", (await card("p2").locator('a:has-text("Ver no site")').count()) === 0);
vale("no item fora do site é botão", (await card("p2").locator('button[data-action="av-fora"]').count()) === 1);

console.log("\n== clicar em Ver no site de um item fora do site ==");
const antes = pag.url();
await card("p2").locator('button[data-action="av-fora"]').click();
await pag.waitForTimeout(250);
const recado = await pag.locator("#toast").innerText();
vale("avisa em vez de abrir uma página vazia", /fora do site/.test(recado) && /Mostrar este item no site/.test(recado), recado);
vale("não saiu da página", pag.url() === antes);

console.log("\n== abrir a promoção rápida ==");
await card("p1").locator('button[data-action="av-promo"]').click();
await pag.waitForTimeout(250);
const caixa = card("p1").locator(".av-promo-caixa");
vale("a caixa abriu dentro do card", await caixa.isVisible());
vale("ela diz de qual produto é", /Promoção de Batom Vermelho/.test(await caixa.innerText()));
vale("o rótulo mostra o preço cheio", /De R\$\s?39,90 por/.test(await caixa.innerText()), await caixa.innerText());
vale("o preço promocional veio preenchido", (await caixa.locator('[data-campo="preco"]').inputValue()) === "29.90");
vale("a data de começo veio em hora local", (await caixa.locator('[data-campo="inicio"]').inputValue()) === "2026-12-20T00:00");
vale("a data de fim veio em hora local", (await caixa.locator('[data-campo="fim"]').inputValue()) === "2026-12-24T23:59");
vale("quem já tem promoção pode tirar", (await caixa.locator('button:has-text("Tirar promoção")').count()) === 1);
vale("o cadastro inteiro continua fechado", !(await pag.locator("#modal-product").evaluate((e) => e.classList.contains("open"))));

console.log("\n== uma caixa de cada vez ==");
await card("p2").locator('button[data-action="av-promo"]').click();
await pag.waitForTimeout(250);
vale("abrir no outro item fecha a primeira", (await card("p1").locator(".av-promo-caixa").count()) === 0);
vale("e abre a do outro", await card("p2").locator(".av-promo-caixa").isVisible());
vale("sem promoção não oferece 'Tirar promoção'", (await card("p2").locator('button:has-text("Tirar promoção")').count()) === 0);
vale("sem preço posto, não enche de aviso", (await card("p2").locator(".av-promo-aviso").isVisible()) === false);
await card("p2").locator('[data-campo="preco"]').fill("100");
await pag.waitForTimeout(200);
vale("com preço posto, avisa que fora do site ninguém vê", /não vai aparecer para ninguém/.test(await card("p2").locator(".av-promo-aviso").innerText()));
await card("p2").locator('button:has-text("Fechar")').click();
await pag.waitForTimeout(200);
vale("Fechar fecha", (await card("p2").locator(".av-promo-caixa").count()) === 0);

console.log("\n== os avisos antes de salvar ==");
await card("p1").locator('button[data-action="av-promo"]').click();
await pag.waitForTimeout(250);
await card("p1").locator('[data-campo="preco"]').fill("50");
await pag.waitForTimeout(200);
vale("avisa quando a promoção não fica abaixo do preço", /não está abaixo/.test(await card("p1").locator(".av-promo-aviso").innerText()));
await card("p1").locator('[data-campo="preco"]').fill("25");
await card("p1").locator('[data-campo="fim"]').fill("2026-12-19T10:00");
await pag.waitForTimeout(200);
vale("avisa quando acaba antes de começar", /acaba antes de começar/.test(await card("p1").locator(".av-promo-aviso").innerText()));
await pag.evaluate(() => { window.__envios.length = 0; });
await card("p1").locator('button:has-text("Salvar promoção")').click();
await pag.waitForTimeout(400);
vale("e recusa salvar com data trocada", (await pag.evaluate(() => window.__envios.filter((e) => e.acao === "catalogo_salvar").length)) === 0);
vale("dizendo o motivo", /acaba antes de começar/.test(await pag.locator("#toast").innerText()));
await card("p1").locator('[data-campo="fim"]').fill("2026-12-28T23:59");
await pag.waitForTimeout(150);

console.log("\n== salvar a promoção ==");
await pag.evaluate(() => { window.__envios.length = 0; });
await card("p1").locator('button:has-text("Salvar promoção")').click();
await pag.waitForTimeout(700);
const envio = await pag.evaluate(() => window.__envios.find((e) => e.acao === "catalogo_salvar"));
vale("o pedido de salvar saiu", Boolean(envio));
const s = envio && envio.catalogo && envio.catalogo.site;
vale("vai o campo site", Boolean(s), envio && envio.catalogo && Object.keys(envio.catalogo));
if (s) {
  vale("o preço promocional vai como texto 25.00", s.preco_promocional === "25.00", s.preco_promocional);
  vale("a data de começo volta em UTC", s.promo_inicio === "2026-12-20T03:00:00.000Z", s.promo_inicio);
  vale("a data de fim volta em UTC", s.promo_fim === "2026-12-29T02:59:00.000Z", s.promo_fim);
  vale("continua no site", s.publicar === true, s.publicar);
  vale("continua em destaque", s.destaque === true, s.destaque);
  vale("a ordem na vitrine não se perdeu", s.ordem === 3, s.ordem);
  vale("'mostrar o preço' não se perdeu", s.exibir_preco === true, s.exibir_preco);
}
if (envio) {
  vale("o nome vai junto", envio.nome === "Batom Vermelho", envio.nome);
  vale("o preço normal vai junto e inteiro", envio.preco === "39.90", envio.preco);
  vale("a categoria vai junto", envio.categoria === "Maquiagem", envio.categoria);
  vale("o código interno vai junto", envio.sku === "BAT01", envio.sku);
  vale("a descrição não se perde", envio.catalogo.descricao === "Batom de longa duracao", envio.catalogo.descricao);
  vale("as variações vão junto", Array.isArray(envio.catalogo.variacoes), envio.catalogo.variacoes);
  const chaves = Object.keys(envio);
  vale("nada de quantidade no pedido", !chaves.some((k) => /quantidade|estoque/.test(k)), chaves);
}
vale("a caixa fecha depois de salvar", (await card("p1").locator(".av-promo-caixa").count()) === 0);
vale("e avisa que salvou", /Promoção salva/.test(await pag.locator("#toast").innerText()));

console.log("\n== tirar a promoção ==");
await pag.evaluate(() => { window.__envios.length = 0; });
await card("p1").locator('button[data-action="av-promo"]').click();
await pag.waitForTimeout(250);
await card("p1").locator('button:has-text("Tirar promoção")').click();
await pag.waitForTimeout(700);
const tirou = await pag.evaluate(() => window.__envios.find((e) => e.acao === "catalogo_salvar"));
const st = tirou && tirou.catalogo && tirou.catalogo.site;
vale("o pedido saiu", Boolean(st));
if (st) {
  vale("o preço promocional fica vazio", st.preco_promocional === "", st.preco_promocional);
  vale("as datas ficam vazias", st.promo_inicio === "" && st.promo_fim === "", [st.promo_inicio, st.promo_fim]);
  vale("o item continua no site", st.publicar === true, st.publicar);
}
vale("avisa que o preço voltou ao normal", /voltou ao normal/.test(await pag.locator("#toast").innerText()));

console.log("\n== quem não é administrador ==");
const pag2 = await ctx.newPage();
const erros2 = [];
pag2.on("pageerror", (e) => erros2.push(String(e)));
await pag2.goto(B + "?perfil=VENDEDOR", { waitUntil: "networkidle" });
await pag2.waitForSelector("#product-list .product-card", { timeout: 8000 });
await pag2.waitForTimeout(350);
vale("não vê botão de promoção", (await pag2.locator('[data-action="av-promo"]').count()) === 0);
vale("mas continua podendo ver a peça no site", (await pag2.locator('a:has-text("Ver no site")').count()) === 1);
vale("sem erro de JavaScript nessa tela", erros2.length === 0, erros2);

vale("continua sem erro de JavaScript no fim", erros.length === 0, erros);
await nav.close();
console.log(`\n===== ${ok} passaram, ${falhou} falharam =====`);
process.exit(falhou ? 1 : 0);
