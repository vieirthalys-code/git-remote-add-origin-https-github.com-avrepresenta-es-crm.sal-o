/* Aperta todos os botoes da sacola e confere o sistema de interface:
   1. reacao antes do clique (hover e o topico que ja busca ao passar o mouse)
   2. esqueleto enquanto a vitrine e a sacola carregam
   3. aviso rapido que some sozinho, com Desfazer
   4. janela de decisao antes de tirar uma peca
   5. sacola vazia mostrando o proximo passo

   A peca usada tem cor e tamanho (chave "azul|p"): era nela que o mais, o
   menos, a quantidade digitada e o "Tirar da sacola" nao faziam nada.

   Como rodar:
     node montar-teste.mjs
     WHATSAPP_DE_TESTE=5511999999999 PRODUTO_COM_VARIACOES=1 PORTA=8802 node teste/servidor.mjs &
     node teste/botoes-e-interface.mjs
*/
import { createRequire } from "node:module";
const exigir = createRequire(import.meta.url);
const { chromium } = exigir("playwright");

const RAIZ = process.env.RAIZ || "http://localhost:8802";
const SITE = RAIZ + "/av-representacoes";
const VARIADO = "0c4e3f21-5d7a-4b88-9f10-2a6c8e4d1b33";
const CHAVE = "av-sacola:av-representacoes";

const resultados = [];
function marcar(nome, passou, detalhe) {
  resultados.push(passou);
  console.log((passou ? "OK   " : "FALHA") + " | " + nome + (detalhe ? " | " + detalhe : ""));
}

const navegador = await chromium.launch({ args: ["--no-sandbox"] });
const erros = [];
const bloqueios = [];
function vigiar(p) {
  p.on("pageerror", (e) => erros.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && /Content Security Policy|violates/i.test(m.text())) bloqueios.push(m.text().slice(0, 160)); });
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const ctx = await navegador.newContext({ viewport: { width: 1366, height: 900 } });
const p = await ctx.newPage();
vigiar(p);

/* ---------- produto: a cor tem tinta, o menos comeca apagado ---------- */
await p.goto(SITE + "/produto/" + VARIADO, { waitUntil: "load" });
await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
await p.reload({ waitUntil: "load" });
const tinta = await p.evaluate(() => {
  const b = document.querySelector('.opcao[data-valor="Azul"] .bolinha');
  return b ? getComputedStyle(b).backgroundColor : "sem bolinha";
});
marcar("a bolinha da cor aparece pintada", tinta === "rgb(96, 165, 250)", tinta);
await p.click('[data-grupo="cor"] .opcao[data-valor="Azul"]');
await espera(300);
const escolhida = await p.evaluate(() => {
  const o = document.querySelector('.opcao[data-valor="Azul"]');
  return { fundo: getComputedStyle(o).backgroundColor, anel: getComputedStyle(o.querySelector(".bolinha")).boxShadow };
});
marcar("a opcao escolhida fica preta e a bolinha ganha anel claro", escolhida.fundo === "rgb(32, 32, 30)" && /255, 255, 255/.test(escolhida.anel), JSON.stringify(escolhida));
await p.click('[data-grupo="cor"] .opcao[data-valor="Azul"]');
const menosNoUm = await p.evaluate(() => document.querySelector("[data-menos]").disabled);
marcar("no produto, o menos fica apagado na quantidade 1", menosNoUm === true, String(menosNoUm));
await p.click("[data-mais]");
const menosNoDois = await p.evaluate(() => document.querySelector("[data-menos]").disabled);
marcar("ao subir para 2, o menos acende", menosNoDois === false, String(menosNoDois));
await p.click("[data-menos]");

/* hover: o botao reage antes do clique */
const guardar = p.locator("[data-guardar]");
const antes = await guardar.evaluate((b) => getComputedStyle(b).transform);
await guardar.hover();
await espera(300);
const sobre = await guardar.evaluate((b) => getComputedStyle(b).transform);
marcar("o botao sobe um pouco quando o mouse passa por cima", antes !== sobre && /-1\)$/.test(sobre), antes + " -> " + sobre);

/* guardar duas pecas: Azul P e Azul M */
await p.click('[data-grupo="cor"] .opcao[data-valor="Azul"]');
await p.click('[data-grupo="tamanho"] .opcao[data-valor="P"]');
await p.click("[data-guardar]");
await p.waitForSelector("[data-toast]", { timeout: 4000 }).catch(() => {});
const aviso = await p.evaluate(() => {
  const t = document.querySelector("[data-toast]");
  const a = t && t.querySelector("a");
  return { texto: t ? t.textContent : "", link: a ? a.getAttribute("href") : null, falado: !!document.querySelector('.avisos[aria-live="polite"]') };
});
marcar("guardar mostra o aviso rapido com o nome da peca", /Camiseta Listrada · Azul · P foi para a sacola/.test(aviso.texto), JSON.stringify(aviso.texto));
marcar("o aviso tem atalho para a sacola", aviso.link === "/av-representacoes/sacola", String(aviso.link));
marcar("o aviso e lido pelo leitor de tela", aviso.falado, "");
const recadoEscondido = await p.evaluate(() => document.querySelector("[data-recado]").hidden);
marcar("o recado de erro fica escondido quando deu certo", recadoEscondido === true, String(recadoEscondido));
await p.click('[data-grupo="tamanho"] .opcao[data-valor="M"]');
await p.click("[data-guardar]");
await espera(300);
const naCaixa = await p.evaluate(() => document.querySelectorAll(".avisos [data-toast]").length);
marcar("no maximo dois avisos ao mesmo tempo", naCaixa >= 1 && naCaixa <= 2, String(naCaixa));

/* ---------- sacola: esqueleto enquanto confere com o servidor ---------- */
await p.route("**/api/sacola", async (rota) => { await espera(900); return rota.continue(); });
await p.goto(SITE + "/sacola", { waitUntil: "domcontentloaded" });
const esqueletoSacola = await p.evaluate(() => ({
  esqueletos: document.querySelectorAll(".esqueleto-item").length,
  ocupada: document.querySelector("[data-itens]").getAttribute("aria-busy")
}));
marcar("a sacola mostra o esqueleto enquanto carrega", esqueletoSacola.esqueletos === 2 && esqueletoSacola.ocupada === "true", JSON.stringify(esqueletoSacola));
await p.waitForFunction(() => document.querySelectorAll(".item:not(.esqueleto-item)").length === 2, null, { timeout: 6000 }).catch(() => {});
await p.unroute("**/api/sacola");
const carregada = await p.evaluate(() => ({
  esqueletos: document.querySelectorAll(".esqueleto-item").length,
  ocupada: document.querySelector("[data-itens]").getAttribute("aria-busy"),
  nomes: [...document.querySelectorAll(".item h3")].map((h) => h.textContent)
}));
marcar("depois de carregar, o esqueleto sai e as pecas aparecem", carregada.esqueletos === 0 && carregada.ocupada === null && carregada.nomes.length === 2, JSON.stringify(carregada));

const linha = (n) => p.locator(".item").nth(n);
const qtd = (n) => linha(n).locator("[data-qtd]").inputValue();
const guardado = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]").map((i) => i.variacao + "=" + i.quantidade).join(","), CHAVE);
const esperarQtd = (n, valor) => p.waitForFunction(([n, v]) => {
  const i = document.querySelectorAll(".item")[n];
  return i && i.querySelector("[data-qtd]").value === v;
}, [n, valor], { timeout: 4000 }).catch(() => {});

/* + , quantidade digitada e - na peca com barra na chave */
await linha(0).locator('[data-passo="1"]').click();
await esperarQtd(0, "2");
marcar("o mais da sacola sobe a quantidade", (await qtd(0)) === "2", (await guardado()));
await linha(0).locator("[data-qtd]").fill("3");
await linha(0).locator("[data-qtd]").press("Tab");
await esperarQtd(0, "3");
marcar("digitar a quantidade na sacola vale", (await qtd(0)) === "3", (await guardado()));
await linha(0).locator('[data-passo="-1"]').click();
await esperarQtd(0, "2");
marcar("o menos da sacola desce a quantidade", (await qtd(0)) === "2", (await guardado()));
const total = await p.evaluate(() => document.querySelector("[data-soma-total]").textContent);
marcar("o total acompanha (2 + 1 camisetas)", total.includes("149,70"), total);
await linha(0).locator('[data-passo="-1"]').click();
await esperarQtd(0, "1");

/* - no 1 abre a pergunta; Manter nao tira nada */
await linha(0).locator('[data-passo="-1"]').click();
await p.waitForSelector("dialog.modal[open]", { timeout: 3000 }).catch(() => {});
const janela = await p.evaluate(() => {
  const d = document.querySelector("dialog.modal[open]");
  return d ? { titulo: d.querySelector("h2").textContent, texto: d.querySelector("p").textContent,
    foco: document.activeElement && document.activeElement.textContent, botoes: [...d.querySelectorAll("button")].map((b) => b.textContent) } : null;
});
marcar("o menos na quantidade 1 pergunta antes de tirar", janela && janela.titulo === "Tirar da sacola?", JSON.stringify(janela));
marcar("a pergunta diz qual peca vai sair", janela && /Camiseta Listrada · Azul · P/.test(janela.texto), janela && janela.texto);
marcar("o foco comeca no botao que nao apaga", janela && janela.foco === "Manter", janela && janela.foco);
await p.click("dialog.modal [data-nao]");
await p.waitForSelector("dialog.modal", { state: "detached", timeout: 3000 }).catch(() => {});
marcar("Manter fecha a janela e a peca fica", (await p.locator(".item").count()) === 2 && (await guardado()) === "azul|p=1,azul|m=1", await guardado());

/* Esc e clique fora tambem contam como manter */
await linha(1).locator(".tirar").click();
await p.waitForSelector("dialog.modal[open]", { timeout: 3000 }).catch(() => {});
await p.keyboard.press("Escape");
await p.waitForSelector("dialog.modal", { state: "detached", timeout: 3000 }).catch(() => {});
marcar("Esc fecha a janela sem tirar", (await p.locator(".item").count()) === 2, await guardado());
await linha(1).locator(".tirar").click();
await p.waitForSelector("dialog.modal[open]", { timeout: 3000 }).catch(() => {});
await p.mouse.click(8, 8);
await p.waitForSelector("dialog.modal", { state: "detached", timeout: 3000 }).catch(() => {});
marcar("clicar fora da janela tambem nao tira", (await p.locator(".item").count()) === 2, await guardado());

/* Tirar de verdade, depois Desfazer devolve no mesmo lugar */
await linha(0).locator(".tirar").click();
await p.waitForSelector("dialog.modal[open]", { timeout: 3000 }).catch(() => {});
await p.click("dialog.modal [data-sim]");
await p.waitForFunction(() => document.querySelectorAll(".item").length === 1, null, { timeout: 4000 }).catch(() => {});
const tirou = await p.evaluate(() => ({
  itens: [...document.querySelectorAll(".item .variacao")].map((v) => v.textContent),
  aviso: [...document.querySelectorAll("[data-toast]")].map((t) => t.textContent).pop() || "",
  conta: (document.querySelector("[data-conta-sacola]") || {}).textContent
}));
marcar("Tirar da sacola tira a peca com cor e tamanho", tirou.itens.length === 1 && /M/.test(tirou.itens[0]) && (await guardado()) === "azul|m=1", JSON.stringify(tirou));
marcar("o aviso avisa o que saiu e oferece Desfazer", /saiu da sacola/.test(tirou.aviso) && /Desfazer/.test(tirou.aviso), tirou.aviso);
marcar("o numero do topo acompanha", tirou.conta === "1", String(tirou.conta));
await p.locator("[data-toast] button.aviso-acao", { hasText: "Desfazer" }).last().click();
await p.waitForFunction(() => document.querySelectorAll(".item").length === 2, null, { timeout: 4000 }).catch(() => {});
marcar("Desfazer devolve a peca no mesmo lugar", (await guardado()) === "azul|p=1,azul|m=1", await guardado());

/* o aviso sem botao some sozinho; com o mouse em cima, espera */
const voltou = p.locator("[data-toast]", { hasText: "voltou para a sacola" });
const apareceu = await voltou.count();
await voltou.hover().catch(() => {});
await espera(4200);
const seguraComMouse = await voltou.count();
await p.mouse.move(5, 300);
await espera(3200);
const sumiu = await voltou.count();
marcar("o aviso espera enquanto o mouse esta em cima", apareceu === 1 && seguraComMouse === 1, apareceu + " -> " + seguraComMouse);
marcar("e some sozinho depois", sumiu === 0, String(sumiu));

/* tirar as duas: a sacola vazia aponta o proximo passo */
for (let n = 0; n < 2; n++) {
  await linha(0).locator(".tirar").click();
  await p.waitForSelector("dialog.modal[open]", { timeout: 3000 }).catch(() => {});
  await p.click("dialog.modal [data-sim]");
  await p.waitForSelector("dialog.modal", { state: "detached", timeout: 3000 }).catch(() => {});
  await espera(400);
}
const vazia = await p.evaluate(() => {
  const v = document.querySelector("[data-sacola-vazia]");
  return {
    aparece: v && !v.hidden,
    titulo: v && v.querySelector("h2").textContent,
    botao: v && v.querySelector("a.botao") && v.querySelector("a.botao").getAttribute("href"),
    atalhos: v ? [...v.querySelectorAll(".atalhos a")].map((a) => a.textContent + "=" + a.getAttribute("href")) : [],
    resumo: document.querySelector("[data-resumo]").hidden
  };
});
marcar("sacola vazia diz o que fazer", vazia.aparece && vazia.titulo === "Sua sacola está vazia" && vazia.botao === "/av-representacoes", JSON.stringify(vazia));
marcar("sacola vazia oferece os topicos da loja", vazia.atalhos.length === 2 && vazia.atalhos[1] === "Cosméticos=/av-representacoes?categoria=Cosm%C3%A9ticos", vazia.atalhos.join(" | "));
marcar("o resumo some com a sacola vazia", vazia.resumo === true, String(vazia.resumo));
await p.screenshot({ path: "/tmp/claude-0/s/156281188367/scratchpad/interface-sacola-vazia.png", fullPage: true });

/* ---------- vitrine: esqueleto e topico adiantado ---------- */
await p.goto(SITE, { waitUntil: "load" });
let pedidos = 0;
await p.route("**/api/vitrine**", async (rota) => { pedidos++; await espera(700); return rota.continue(); });
await p.locator('.menu .chip[data-categoria="Cosméticos"]').hover();
await espera(150);
const adiantou = pedidos;
await p.locator('.menu .chip[data-categoria="Cosméticos"]').click();
await espera(300);
const meio = await p.evaluate(() => ({
  esqueletos: document.querySelectorAll("[data-resultado] .esqueleto-cartao").length,
  ocupada: document.querySelector("[data-resultado]").getAttribute("aria-busy")
}));
marcar("o topico comeca a buscar quando o mouse passa por cima", adiantou === 1, "pedidos no hover: " + adiantou);
marcar("enquanto a vitrine carrega aparece o esqueleto, nao tela vazia", meio.esqueletos >= 2 && meio.ocupada === "true", JSON.stringify(meio));
await p.waitForFunction(() => !document.querySelector("[data-resultado]").hasAttribute("aria-busy"), null, { timeout: 5000 }).catch(() => {});
const fim = await p.evaluate(() => ({
  esqueletos: document.querySelectorAll(".esqueleto-cartao").length,
  cartoes: document.querySelectorAll("[data-resultado] .cartao").length
}));
marcar("o clique aproveitou a busca do hover (um pedido so)", pedidos === 1, "pedidos: " + pedidos);
marcar("depois chegam as pecas de verdade", fim.esqueletos === 0 && fim.cartoes > 0, JSON.stringify(fim));
await p.locator(".menu .chip", { hasText: "Início" }).click();
await espera(200);
marcar("voltar ao Inicio usa o que ja estava na tela, sem buscar de novo", pedidos === 1, "pedidos: " + pedidos);
await p.unroute("**/api/vitrine**");

/* falha de rede: explica e oferece tentar de novo */
await p.route("**/api/vitrine**", (rota) => rota.abort());
await p.locator('.menu .chip[data-categoria="adada"]').click();
await p.waitForSelector("[data-tentar]", { timeout: 4000 }).catch(() => {});
const falhou = await p.evaluate(() => ((document.querySelector("[data-resultado] .vazio") || {}).textContent || "").replace(/\s+/g, " ").trim());
marcar("sem internet, a vitrine explica e oferece tentar de novo", /Tentar de novo/.test(falhou), falhou);
await p.unroute("**/api/vitrine**");
await p.click("[data-tentar]");
await p.waitForFunction(() => document.querySelectorAll("[data-resultado] .cartao").length > 0, null, { timeout: 5000 }).catch(() => {});
marcar("Tentar de novo traz as pecas", (await p.locator("[data-resultado] .cartao").count()) > 0, "");

/* ---------- celular: aviso acima do botao da sacola ---------- */
const cel = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const c = await cel.newPage();
vigiar(c);
await c.goto(SITE + "/produto/" + VARIADO, { waitUntil: "load" });
await c.tap('[data-grupo="cor"] .opcao[data-valor="Azul"]');
await c.tap('[data-grupo="tamanho"] .opcao[data-valor="M"]');
await c.tap("[data-guardar]");
await c.waitForSelector("[data-toast].aberto", { timeout: 4000 }).catch(() => {});
await espera(300);
const lugar = await c.evaluate(() => {
  const t = document.querySelector("[data-toast]").getBoundingClientRect();
  const k = document.querySelector("[data-carrinho]").getBoundingClientRect();
  return { avisoEmbaixo: Math.round(t.bottom), carrinhoEmCima: Math.round(k.top), largura: Math.round(t.width), sobra: document.documentElement.scrollWidth - innerWidth };
});
marcar("no celular o aviso fica acima do botao da sacola", lugar.avisoEmbaixo <= lugar.carrinhoEmCima, JSON.stringify(lugar));
marcar("o aviso cabe na tela do celular", lugar.largura <= 390 - 32 && lugar.sobra <= 0, JSON.stringify(lugar));
await c.screenshot({ path: "/tmp/claude-0/s/156281188367/scratchpad/interface-aviso-celular.png" });
await c.goto(SITE + "/sacola", { waitUntil: "load" });
await c.waitForSelector(".item:not(.esqueleto-item)", { timeout: 5000 }).catch(() => {});
await c.tap(".item .tirar");
await c.waitForSelector("dialog.modal[open]", { timeout: 3000 }).catch(() => {});
await espera(250);
const jc = await c.evaluate(() => {
  const r = document.querySelector("dialog.modal[open]").getBoundingClientRect();
  return { esquerda: Math.round(r.left), direita: Math.round(r.right), alturaBotao: Math.round(document.querySelector("dialog.modal [data-sim]").getBoundingClientRect().height) };
});
marcar("a janela cabe no celular com botoes de dedo", jc.esquerda >= 16 && jc.direita <= 390 - 16 && jc.alturaBotao >= 44, JSON.stringify(jc));
await c.screenshot({ path: "/tmp/claude-0/s/156281188367/scratchpad/interface-janela-celular.png" });
await c.tap("dialog.modal [data-sim]");
await c.waitForSelector("[data-sacola-vazia]:not([hidden])", { timeout: 4000 }).catch(() => {});
marcar("no celular tambem tira e mostra a sacola vazia", await c.evaluate(() => !document.querySelector("[data-sacola-vazia]").hidden), "");
await cel.close();

/* ---------- arquivos do visual: versao certa guarda, versao estranha nao ---------- */
const cab = async (q) => (await fetch(RAIZ + "/assets/catalogo.js" + q)).headers.get("cache-control");
const versao = await p.evaluate(() => new URL(document.querySelector('script[src*="catalogo.js"]').src).searchParams.get("v"));
const certo = await cab("?v=" + versao);
const estranho = await cab("?v=versao-que-nao-existe");
marcar("o arquivo da versao certa fica guardado por um ano", /immutable/.test(certo), certo);
marcar("versao que nao bate nao fica presa no navegador", /no-store/.test(estranho), estranho);

marcar("nenhum estilo bloqueado pela protecao da pagina", bloqueios.length === 0, bloqueios.join(" | ") || "nenhum");
marcar("nenhum erro de JavaScript", erros.length === 0, erros.join(" | ") || "nenhum");

await ctx.close();
await navegador.close();
const bons = resultados.filter(Boolean).length;
console.log(`\n${bons} de ${resultados.length} conferencias passaram`);
process.exit(bons === resultados.length ? 0 : 1);
