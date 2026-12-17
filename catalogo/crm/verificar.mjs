import { createRequire } from "node:module";
const { chromium } = createRequire("/opt/node-tools/").call(null, "playwright");
const B = "http://127.0.0.1:8799/teste.html";
let ok = 0, falhou = 0;
const vale = (nome, cond, visto) => {
  if (cond) { ok++; console.log("  ok   " + nome); }
  else { falhou++; console.log("  FALHOU " + nome + (visto !== undefined ? "   -> vi: " + JSON.stringify(visto) : "")); }
};

const nav = await chromium.launch();
const pag = await (await nav.newContext({ timezoneId: "America/Sao_Paulo" })).newPage();
const erros = [];
pag.on("pageerror", (e) => erros.push(String(e)));
pag.on("console", (m) => { if (m.type() === "error") erros.push("console: " + m.text()); });
await pag.goto(B, { waitUntil: "networkidle" });
await pag.waitForSelector("#product-list .product-card, #product-list [data-id]", { timeout: 8000 }).catch(() => {});
await pag.waitForTimeout(400);

console.log("\n== a pagina carrega e lista ==");
vale("nenhum erro de JavaScript", erros.length === 0, erros);
const quantos = await pag.locator("#product-list").evaluate((e) => e.querySelectorAll("button[data-action='edit'], [data-action='edit']").length);
vale("os dois produtos apareceram na lista", quantos === 2, quantos);

console.log("\n== o sinal na lista ==");
const textoLista = await pag.locator("#product-list").innerText();
vale("o Batom aparece como 'No site'", /No site/.test(textoLista));
vale("o Perfume aparece como 'Fora do site'", /Fora do site/.test(textoLista));
vale("o Batom mostra 'destaque'", /destaque/.test(textoLista));
vale("o Batom mostra 'promoção'", /promoção/.test(textoLista));

console.log("\n== abrir um produto que ja esta no site ==");
await pag.locator("[data-action='edit']").first().click();
await pag.waitForTimeout(300);
vale("a secao No catálogo do site apareceu", await pag.locator("#av-site-secao").isVisible());
vale("Mostrar no site vem marcado", await pag.locator("#av-site-publicar").isChecked());
vale("Destaque vem marcado", await pag.locator("#av-site-destaque").isChecked());
vale("Novidade vem desmarcado", !(await pag.locator("#av-site-novidade").isChecked()));
vale("Mostrar o preço vem marcado", await pag.locator("#av-site-exibir_preco").isChecked());
vale("Mostrar estoque vem desmarcado", !(await pag.locator("#av-site-exibir_disponibilidade").isChecked()));
vale("a ordem veio 3", (await pag.locator("#av-site-ordem").inputValue()) === "3");
vale("o preço promocional veio 29.9", (await pag.locator("#av-site-preco_promocional").inputValue()) === "29.9");
const fim = await pag.locator("#av-site-promo_fim").inputValue();
vale("a data de fim virou hora local (2026-12-24T23:59 em UTC-3)", fim === "2026-12-24T23:59", fim);

console.log("\n== salvar leva o campo site junto ==");
await pag.locator("#av-site-ordem").fill("7");
await pag.locator("#av-site-novidade").check();
await pag.evaluate(() => { window.__envios.length = 0; });
await pag.locator("#btn-save-product").click();
await pag.waitForTimeout(600);
const envio = await pag.evaluate(() => window.__envios.find((e) => e.acao === "catalogo_salvar"));
vale("o pedido de salvar saiu", Boolean(envio));
const site = envio && envio.catalogo && envio.catalogo.site;
vale("o pedido leva catalogo.site", Boolean(site), envio && envio.catalogo && Object.keys(envio.catalogo));
if (site) {
  vale("publicar: true", site.publicar === true, site.publicar);
  vale("a ordem mudada foi junto (7)", site.ordem === 7, site.ordem);
  vale("novidade virou true", site.novidade === true, site.novidade);
  vale("o preço promocional vai como texto 29.90", site.preco_promocional === "29.90", site.preco_promocional);
  vale("a data de fim volta em UTC igual veio", site.promo_fim === "2026-12-25T02:59:00.000Z", site.promo_fim);
  vale("as variações continuam no pedido", Array.isArray(envio.catalogo.variacoes), envio.catalogo.variacoes);
  vale("a descrição continua no pedido", typeof envio.catalogo.descricao === "string", envio.catalogo.descricao);
}

console.log("\n== um produto que nunca foi configurado ==");
await pag.reload({ waitUntil: "networkidle" });
await pag.waitForTimeout(500);
await pag.locator("[data-action='edit']").nth(1).click();
await pag.waitForTimeout(300);
vale("Mostrar no site vem DESMARCADO (opt-in)", !(await pag.locator("#av-site-publicar").isChecked()));
vale("Mostrar o preço vem marcado por padrão", await pag.locator("#av-site-exibir_preco").isChecked());
vale("os detalhes ficam travados enquanto está fora do site", await pag.locator("#av-site-destaque").isDisabled());
vale("o preço promocional vem vazio", (await pag.locator("#av-site-preco_promocional").inputValue()) === "");
await pag.locator("#av-site-publicar").check();
await pag.waitForTimeout(150);
vale("marcar libera os detalhes", !(await pag.locator("#av-site-destaque").isDisabled()));

console.log("\n== o aviso de promoção errada ==");
await pag.locator("#av-site-preco_promocional").fill("999");
await pag.waitForTimeout(150);
const aviso = await pag.locator("#av-site-aviso").innerText().catch(() => "");
vale("avisa que a promoção não está abaixo do preço", /não está abaixo/.test(aviso), aviso);

console.log("\n== o botao Novo produto nao quebra ==");
await pag.locator("#close-modal, [data-fechar], .modal .fechar").first().click().catch(() => {});
await pag.keyboard.press("Escape");
await pag.waitForTimeout(200);
const novo = pag.locator("#btn-new-product, #new-product, #add-product").first();
if (await novo.count()) {
  await novo.click();
  await pag.waitForTimeout(300);
  vale("em produto novo vem desmarcado", !(await pag.locator("#av-site-publicar").isChecked()));
  vale("em produto novo a ordem vem 0", (await pag.locator("#av-site-ordem").inputValue()) === "0");
}

vale("continua sem erro de JavaScript no fim", erros.length === 0, erros);
await nav.close();
console.log(`\n===== ${ok} passaram, ${falhou} falharam =====`);
process.exit(falhou ? 1 : 0);
