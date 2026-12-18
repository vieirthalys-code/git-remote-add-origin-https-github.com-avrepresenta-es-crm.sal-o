/* Confere a tela "Pedidos do site": o que ela pede ao servidor, o que mostra
   de cada pedido (foto, cor, tamanho, quantidade, valor), o link do pedido
   com as fotos, os estados vazios com o proximo passo e o erro. Roda contra a
   copia dublada do montar-teste.mjs, servida em 127.0.0.1:8799.
   As fotos vem do site da loja; aqui elas sao respondidas pelo proprio teste:
   uma existe, outra da 404 (para provar o "Sem foto"). */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const { chromium } = createRequire("/opt/node-tools/").call(null, "playwright");

const B = "http://127.0.0.1:8799/teste.html";
const SITE = "https://catalogo.avtecnologias.com.br";
const FOTO = readFileSync(new URL("../site/teste/foto-a.jpg", import.meta.url));
const COM_FOTO = ["11111111-2222-4333-8444-555555555555", "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee"];
const SEM_FOTO = "66666666-7777-4888-8999-000000000000";

let ok = 0, falhou = 0;
const vale = (nome, cond, visto) => {
  if (cond) { ok++; console.log("  ok   " + nome); }
  else { falhou++; console.log("  FALHOU " + nome + (visto !== undefined ? "   -> vi: " + JSON.stringify(visto) : "")); }
};

/* A mesma conta da tela: dia e hora no fuso da loja. */
const partes = (d) => {
  const p = {};
  new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit",
    year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(d).forEach((x) => { p[x.type] = x.value; });
  return p;
};

const nav = await chromium.launch();
const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo" });
const pedidosDeFoto = [];
await ctx.route(SITE + "/**", (rota) => {
  const u = rota.request().url();
  pedidosDeFoto.push(u);
  if (COM_FOTO.some((id) => new RegExp("/imagem/" + id + "(/[^/]+)?$").test(u)))
    return rota.fulfill({ status: 200, contentType: "image/jpeg", body: FOTO });
  return rota.fulfill({ status: 404, contentType: "text/plain", body: "nao achei" });
});

async function abrirPagina(busca) {
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  pag.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) erros.push("console: " + m.text()); });
  await pag.goto(B + (busca || ""), { waitUntil: "networkidle" });
  await pag.waitForSelector("#product-list .product-card", { timeout: 8000 });
  await pag.waitForTimeout(200);
  return { pag, erros };
}
const aberto = (pag) => pag.locator("#av-pedidos-modal").evaluate((e) => e.classList.contains("open") && e.style.display === "flex");
const envios = (pag) => pag.evaluate(() => window.__envios.filter((e) => e.acao === "pedidos_listar"));

/* ------------------------------------------------------------------ */
const { pag, erros } = await abrirPagina("");

console.log("\n== o botao na barra de cima ==");
const botao = pag.locator("#av-pedidos-abrir");
vale("o botão 'Pedidos do site' apareceu", (await botao.count()) === 1);
vale("com esse nome", (await botao.innerText()).trim() === "Pedidos do site");
vale("fica na barra, logo depois de 'Minha loja no site'",
  await botao.evaluate((b) => b.parentElement.classList.contains("topbar-actions")
    && b.previousElementSibling && b.previousElementSibling.id === "av-loja-abrir"));
vale("nada é pedido ao servidor antes de clicar", (await envios(pag)).length === 0);
vale("a tela começa fechada", (await pag.locator("#av-pedidos-modal").count()) === 0);

console.log("\n== abrir a lista ==");
await botao.click();
await pag.waitForSelector("#av-pedidos-modal .av-p-lista", { timeout: 5000 });
await pag.waitForTimeout(400);
vale("a tela abriu", await aberto(pag));
const env = await envios(pag);
vale("pediu a lista uma vez", env.length === 1, env.length);
vale("com a empresa e a ação, e nada mais", env[0] && Object.keys(env[0]).sort().join(",") === "acao,empresa_id"
  && env[0].empresa_id === "empresa-de-teste", env[0]);
vale("o título é 'Pedidos do site'", (await pag.locator("#av-pedidos-titulo").innerText()).trim() === "Pedidos do site");
vale("a página de trás não rola com a tela aberta", (await pag.evaluate(() => document.body.style.overflow)) === "hidden");
vale("o foco vai para dentro da tela", await pag.evaluate(() => document.getElementById("av-pedidos-modal").contains(document.activeElement)));
vale("diz quantos são e a ordem", (await pag.locator("#av-pedidos-corpo .av-p-dica").innerText()).trim()
  === "3 pedidos, do mais novo para o mais antigo.");

const pedidos = pag.locator(".av-p-pedido");
vale("três pedidos na tela", (await pedidos.count()) === 3, await pedidos.count());

console.log("\n== quando cada um chegou ==");
const quando = await pag.locator(".av-p-quando").allInnerTexts();
const agora = await pag.evaluate(() => window.__pedidos.map((p) => p.criado_em));
const h0 = partes(new Date(agora[0])), h1 = partes(new Date(agora[1]));
vale("o de agora diz 'Hoje às HH:MM'", quando[0] === "Hoje às " + h0.hour + ":" + h0.minute, quando[0]);
vale("o de ontem diz 'Ontem às HH:MM'", quando[1] === "Ontem às " + h1.hour + ":" + h1.minute, quando[1]);
vale("o mais antigo tem a data inteira, no fuso da loja", quando[2] === "10/12/2026 às 16:22", quando[2]);

console.log("\n== o resumo de cada pedido ==");
const resumos = (await pag.locator(".av-p-resumo").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
vale("peças e total do primeiro", resumos[0] === "3 peças · Total R$ 139,70", resumos[0]);
vale("o de uma peça diz '1 peça'", resumos[1] === "1 peça · Total R$ 49,90", resumos[1]);
vale("sem valor, não mostra total zerado", resumos[2] === "1 peça", resumos[2]);

console.log("\n== cada peca ==");
const p1 = pedidos.nth(0);
vale("o primeiro pedido tem as duas peças", (await p1.locator(".av-p-item").count()) === 2);
vale("na ordem em que foram pedidas", (await p1.locator(".av-p-nome").allInnerTexts()).join("|") === "Vestido Floral|Sandália");
const ficha1 = (await p1.locator(".av-p-ficha").first().innerText()).replace(/\s+/g, " ").trim();
vale("cor, tamanho e quantidade juntos", ficha1 === "Cor Rosa Tamanho 4 Quantidade 2", ficha1);
vale("o valor da peça", (await p1.locator(".av-p-valor").first().innerText()).replace(/\s+/g, " ").trim() === "R$ 99,80");
const img1 = p1.locator(".av-p-foto img").first();
vale("a foto vem do site da loja, pela empresa, na cor que o cliente escolheu",
  (await img1.getAttribute("src")) === SITE + "/ir/empresa-de-teste/imagem/11111111-2222-4333-8444-555555555555/rosa",
  await img1.getAttribute("src"));
await img1.scrollIntoViewIfNeeded();
await pag.waitForTimeout(400);
vale("e carregou", await img1.evaluate((i) => i.complete && i.naturalWidth > 0));
const caixa2 = p1.locator(".av-p-foto").nth(1);
await caixa2.scrollIntoViewIfNeeded();
await pag.waitForTimeout(400);
vale("peça cuja foto não existe mostra 'Sem foto'",
  (await caixa2.innerText()).trim() === "Sem foto" && (await caixa2.locator("img").count()) === 0);
vale("e não deixa ícone de imagem quebrada em lugar nenhum",
  await pag.evaluate(() => [...document.querySelectorAll("#av-pedidos-modal img")].every((i) => !i.complete || i.naturalWidth > 0)));

const p3 = pedidos.nth(2);
vale("peça sem produto não pede foto nenhuma", (await p3.locator("img").count()) === 0
  && !pedidosDeFoto.some((u) => /\/imagem\/(null|undefined)?$/.test(u)));
vale("e mostra 'Sem foto'", (await p3.locator(".av-p-foto").innerText()).trim() === "Sem foto");
vale("o nome aparece como texto, sem virar HTML",
  (await p3.locator(".av-p-nome").innerText()).trim() === "Peça <b>apagada</b>" && (await p3.locator(".av-p-nome b").count()) === 0);
const ficha3 = (await p3.locator(".av-p-ficha").innerText()).replace(/\s+/g, " ").trim();
vale("sem cor e sem tamanho, só a quantidade", ficha3 === "Quantidade 1", ficha3);
vale("sem valor, não mostra R$ 0,00", (await p3.locator(".av-p-valor").count()) === 0);

console.log("\n== o link do pedido com as fotos ==");
const links = pag.locator("a.av-p-abrir");
vale("cada pedido tem o seu", (await links.count()) === 3);
vale("diz o que faz", (await links.first().innerText()).trim() === "Abrir o pedido com as fotos");
const hrefs = await links.evaluateAll((as) => as.map((a) => a.href));
vale("aponta para o mesmo pedido que foi no WhatsApp", hrefs[0] === SITE + "/ir/empresa-de-teste/pedido/Abc123Def456Ghi7", hrefs[0]);
vale("cada um com o seu código", hrefs[1].endsWith("/pedido/Zyx987Wvu654Tsr3") && hrefs[2].endsWith("/pedido/h-u1J5-HZT_vB2Zj"), hrefs);
vale("abre em outra aba, sem levar a página junto", await links.evaluateAll((as) =>
  as.every((a) => a.target === "_blank" && /noopener/.test(a.rel))));

console.log("\n== nada do sistema na tela ==");
const texto = await pag.locator("#av-pedidos-modal").innerText();
vale("nenhum código de pedido escrito", !/Abc123Def456Ghi7|Zyx987|h-u1J5/.test(texto));
vale("nenhum identificador de produto escrito", !/[0-9a-f]{8}-[0-9a-f]{4}-/.test(texto));
vale("nenhum nome técnico", !/pedidos_listar|empresa-de-teste|produto_id|null|undefined|NaN/.test(texto), texto.match(/pedidos_listar|empresa-de-teste|produto_id|null|undefined|NaN/));

console.log("\n== atualizar e fechar ==");
await pag.locator("#av-pedidos-atualizar").click();
await pag.waitForTimeout(500);
vale("'Atualizar lista' pede de novo", (await envios(pag)).length === 2);
vale("e a lista continua lá", (await pedidos.count()) === 3);
await pag.keyboard.press("Escape");
await pag.waitForTimeout(200);
vale("Esc fecha", !(await aberto(pag)));
vale("a página volta a rolar", (await pag.evaluate(() => document.body.style.overflow)) === "");
vale("o foco volta para o botão", await pag.evaluate(() => document.activeElement && document.activeElement.id === "av-pedidos-abrir"));
await botao.click(); await pag.waitForTimeout(400);
vale("abre de novo e pede a lista fresca", (await aberto(pag)) && (await envios(pag)).length === 3);
await pag.locator("#av-pedidos-x").click(); await pag.waitForTimeout(200);
vale("o 'Fechar' de cima fecha", !(await aberto(pag)));
await botao.click(); await pag.waitForTimeout(400);
await pag.locator("#av-pedidos-fechar").click(); await pag.waitForTimeout(200);
vale("o 'Fechar' de baixo fecha", !(await aberto(pag)));
await botao.click(); await pag.waitForTimeout(400);
/* Na copia de teste o CSS do CRM nao vem, entao o fundo do modal nao cobre a
   tela; o clique vai direto no fundo, que e o que o CSS de verdade estica. */
await pag.locator("#av-pedidos-modal").evaluate((m) => m.dispatchEvent(new MouseEvent("click", { bubbles: true })));
await pag.waitForTimeout(200);
vale("clicar fora fecha", !(await aberto(pag)));
vale("sem erro de JavaScript", erros.length === 0, erros);

/* ------------------------------------------------------------------ */
console.log("\n== sem pedido nenhum ==");
async function vazio(busca, esperaBotao) {
  const { pag: p, erros: e } = await abrirPagina(busca);
  await p.locator("#av-pedidos-abrir").click();
  await p.waitForSelector("#av-pedidos-modal .av-p-vazio", { timeout: 5000 });
  const t = (await p.locator("#av-pedidos-corpo").innerText()).replace(/\s+/g, " ").trim();
  const b = p.locator("#av-pedidos-ir-loja");
  return { p, e, t, b, temBotao: (await b.count()) === 1, rotulo: esperaBotao && (await b.count()) ? (await b.innerText()).trim() : "" };
}
const v1 = await vazio("?pedidos=vazio");
vale("diz que ainda não há pedido", v1.t.startsWith("Nenhum pedido pelo site ainda"), v1.t);
vale("e explica onde o pedido vai aparecer", /aparece aqui e chega no WhatsApp da loja/.test(v1.t), v1.t);
vale("com a loja no ar, não há botão para empurrar ajuste", !v1.temBotao);
vale("sem erro de JavaScript", v1.e.length === 0, v1.e);

const v2 = await vazio("?pedidos=sem-loja", true);
vale("sem loja, diz que a loja ainda não está no site", /ainda não está no site/.test(v2.t), v2.t);
vale("e oferece o próximo passo", v2.rotulo === "Criar minha loja no site", v2.rotulo);
await v2.b.click();
await v2.p.waitForTimeout(600);
vale("o botão leva para a tela da loja",
  !(await aberto(v2.p)) && await v2.p.locator("#av-loja-modal").evaluate((e) => e.classList.contains("open")));
vale("sem erro de JavaScript", v2.e.length === 0, v2.e);

const v3 = await vazio("?pedidos=escondida", true);
vale("loja escondida: diz por que ninguém consegue pedir", /escondida/.test(v3.t) && /Mostrar a loja no site/.test(v3.t), v3.t);
vale("e oferece abrir os ajustes", v3.rotulo === "Abrir os ajustes da loja", v3.rotulo);
vale("sem erro de JavaScript", v3.e.length === 0, v3.e);

console.log("\n== quando o servidor recusa ==");
const { pag: pe, erros: ee } = await abrirPagina("?pedidos=erro");
await pe.locator("#av-pedidos-abrir").click();
await pe.waitForSelector("#av-pedidos-de-novo", { timeout: 5000 });
const te = (await pe.locator("#av-pedidos-corpo").innerText()).replace(/\s+/g, " ").trim();
vale("diz que não deu, em palavras de gente", /^Não deu para abrir os pedidos agora/.test(te), te);
vale("e o que fazer", /Entre novamente/.test(te) && !/NAO_AUTORIZADO/.test(te), te);
await pe.locator("#av-pedidos-de-novo").click();
await pe.waitForTimeout(400);
vale("'Tentar de novo' pede outra vez", (await envios(pe)).length === 2);
vale("sem erro de JavaScript", ee.length === 0, ee);

console.log("\n== quem nao e administrador ==");
const { pag: pv, erros: ev } = await abrirPagina("?perfil=VENDEDOR");
vale("o vendedor também vê o botão", (await pv.locator("#av-pedidos-abrir").count()) === 1);
await pv.locator("#av-pedidos-abrir").click();
await pv.waitForSelector("#av-pedidos-modal .av-p-lista", { timeout: 5000 });
vale("e a lista, para separar as peças", (await pv.locator(".av-p-pedido").count()) === 3);
vale("sem erro de JavaScript", ev.length === 0, ev);

console.log("\n== no celular ==");
const cel = await nav.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Sao_Paulo" });
await cel.route(SITE + "/**", (rota) => {
  const u = rota.request().url();
  if (COM_FOTO.some((id) => new RegExp("/imagem/" + id + "(/[^/]+)?$").test(u)))
    return rota.fulfill({ status: 200, contentType: "image/jpeg", body: FOTO });
  return rota.fulfill({ status: 404, body: "" });
});
const pc = await cel.newPage();
const ec = [];
pc.on("pageerror", (e) => ec.push(String(e)));
await pc.goto(B, { waitUntil: "networkidle" });
await pc.waitForSelector("#product-list .product-card", { timeout: 8000 });
await pc.locator("#av-pedidos-abrir").click();
await pc.waitForSelector("#av-pedidos-modal .av-p-lista", { timeout: 5000 });
await pc.waitForTimeout(400);
const larg = await pc.evaluate(() => {
  const corpo = document.getElementById("av-pedidos-corpo");
  return { tela: document.documentElement.clientWidth, corpo: corpo.scrollWidth, visivel: corpo.clientWidth };
});
vale("a lista cabe na largura, sem rolar para o lado", larg.corpo <= larg.visivel + 1, larg);
const lado = await pc.locator(".av-p-item").first().evaluate((li) => {
  const f = li.querySelector(".av-p-foto").getBoundingClientRect();
  const t = li.querySelector(".av-p-info").getBoundingClientRect();
  return { foto: Math.round(f.width), juntos: t.left >= f.right && Math.abs(t.top - f.top) < f.height };
});
vale("a foto fica do lado das informações, num tamanho que dá para ver", lado.juntos && lado.foto >= 70, lado);
vale("sem erro de JavaScript", ec.length === 0, ec);

vale("continua sem erro de JavaScript no fim", erros.length === 0, erros);
await nav.close();
console.log(`\n===== ${ok} passaram, ${falhou} falharam =====`);
process.exit(falhou ? 1 : 0);
