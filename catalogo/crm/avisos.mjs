/* Confere o "Aviso no celular" dentro de Pedidos do site.

   Parte 1, com o navegador de verdade: o arquivo do aviso registra no escopo
   proprio (/av-avisos/) e nao assume nenhuma pagina do CRM.
   Parte 2, com o aparelho dublado (permissao, inscricao, servico de entrega):
   ligar, mandar teste, desligar, permissao negada, iPhone fora da tela de
   inicio, aparelho que sumiu, chave trocada e erro de sessao.
   Parte 3, o cartao que oferece o aviso sozinho no celular ao abrir a
   pagina (Android e iPhone dublados), a religacao sem perguntar quando a
   permissao ja existe, "Agora nao" por 3 dias, quem desligou nao e
   religado, e a tela com os estilos do CRM no ar.

   Sobe o proprio servidor em 127.0.0.1:8803, servindo a copia dublada do
   montar-teste.mjs e o aplicativo/av-avisos-sw.js. */
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const { chromium } = createRequire("/opt/node-tools/").call(null, "playwright");

const AQUI = new URL(".", import.meta.url);
const ARQUIVOS = {
  "/teste.html": ["teste.html", "text/html; charset=utf-8"],
  "/av-fix-catalogo-remendado.js": ["av-fix-catalogo-remendado.js", "application/javascript; charset=utf-8"],
  "/av-avisos-sw.js": ["aplicativo/av-avisos-sw.js", "application/javascript; charset=utf-8"]
};
const servidor = createServer((req, res) => {
  const a = ARQUIVOS[new URL(req.url, "http://x").pathname];
  if (!a) { res.statusCode = 404; return res.end("nao achei"); }
  res.setHeader("content-type", a[1]);
  res.end(readFileSync(new URL(a[0], AQUI)));
});
await new Promise((ok) => servidor.listen(8803, "127.0.0.1", ok));
const B = "http://127.0.0.1:8803/teste.html";
const CHAVE = readFileSync(new URL("aplicativo/chave-publica.txt", AQUI), "utf8").trim();
const CHAVE_BYTES = Array.from(Buffer.from(CHAVE, "base64url"));

let ok = 0, falhou = 0;
const vale = (nome, cond, visto) => {
  if (cond) { ok++; console.log("  ok   " + nome); }
  else { falhou++; console.log("  FALHOU " + nome + (visto !== undefined ? "   -> vi: " + JSON.stringify(visto) : "")); }
};

const nav = await chromium.launch();

async function abrir(ctx, busca) {
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(B + (busca || ""), { waitUntil: "networkidle" });
  await pag.waitForSelector("#product-list .product-card", { timeout: 8000 });
  await pag.click("#av-pedidos-abrir");
  await pag.waitForSelector("#av-pedidos-corpo .av-p-lista, #av-pedidos-corpo .av-p-vazio", { timeout: 8000 });
  return { pag, erros };
}
const estado = (pag) => pag.locator("#av-avisos").getAttribute("data-estado");
const esperarEstado = async (pag, qual) => {
  try { await pag.waitForFunction((q) => document.querySelector("#av-avisos")?.getAttribute("data-estado") === q, qual, { timeout: 5000 }); } catch (e) {}
  return estado(pag);
};
const texto = async (pag) => (await pag.locator("#av-avisos").innerText()).replace(/\s+/g, " ").trim();
const recado = async (pag) => (await pag.locator("#av-avisos-recado").innerText()).trim();
const envios = (pag, acao) => pag.evaluate((a) => window.__envios.filter((e) => e.acao === a), acao);

/* ------------------------------------------------------------------ */
console.log("\n== 1. navegador de verdade: o arquivo do aviso ==");
{
  /* O Chromium sem tela sempre diz "negado" para notificacao; aqui so essa
     resposta e trocada por "permitido". O resto (registro do arquivo do aviso
     e a inscricao) e do navegador de verdade. */
  const ctx = await nav.newContext({ permissions: ["notifications"] });
  await ctx.addInitScript(() => {
    Object.defineProperty(window, "Notification", { configurable: true,
      value: { permission: "granted", requestPermission: async () => "granted" } });
  });
  const { pag, erros } = await abrir(ctx, "");
  const fim = await esperarEstado(pag, "desligado");
  vale("abre desligado, com o botao de ligar", fim === "desligado" && await pag.locator("#av-avisos-ligar").isVisible(), fim);
  const reg = await pag.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration("/av-avisos/");
    return r ? { escopo: r.scope, arquivo: r.active && r.active.scriptURL, estado: r.active && r.active.state } : null;
  });
  vale("o arquivo do aviso fica registrado e ativo", reg && reg.estado === "activated" && /[/]av-avisos-sw[.]js$/.test(reg.arquivo), reg);
  vale("no escopo proprio /av-avisos/", reg && /[/]av-avisos[/]$/.test(reg.escopo), reg && reg.escopo);
  vale("nao assume a pagina do CRM", await pag.evaluate(() => navigator.serviceWorker.controller === null));
  const outra = await ctx.newPage();
  await outra.goto(B, { waitUntil: "networkidle" });
  vale("nem a proxima pagina aberta", await outra.evaluate(() => navigator.serviceWorker.controller === null));
  /* Sem servico de entrega aqui dentro: ligar tem que falhar com recado claro. */
  await pag.click("#av-avisos-ligar");
  await pag.waitForFunction(() => (document.querySelector("#av-avisos-recado")?.textContent || "") && !/Ligando/.test(document.querySelector("#av-avisos-recado").textContent), null, { timeout: 15000 }).catch(() => {});
  const r = await recado(pag);
  vale("sem servico de entrega: recado em portugues, sem termo tecnico", /servi.o de notifica..es do aparelho n.o respondeu/.test(r) && !/push|error|DOMException/i.test(r), r);
  vale("e o botao de ligar volta", await pag.locator("#av-avisos-ligar").isEnabled());
  vale("sem erro na pagina", erros.length === 0, erros);
  await ctx.close();
}

/* ------------------------------------------------------------------ */
/* O aparelho dublado. */
function dublagem({ permissao = "default", resposta = "granted", iphone = false, android = false, telaDeInicio = false, semPush = false, chaveAntiga = false, subExistente = false, falha = false } = {}) {
  return { permissao, resposta, iphone, android, telaDeInicio, semPush, chaveAntiga, subExistente, falha };
}
const INICIO = (o) => {
  const p = window.__push = { permissao: o.permissao, resposta: o.resposta, sub: null, registrado: false,
    pediu: 0, inscreveu: 0, falha: Boolean(o.falha), desinscreveu: 0 };
  const ENDPOINT = "https://fcm.googleapis.com/fcm/send/aparelho-de-teste-123456789";
  class Sub {
    constructor(chave) { this.endpoint = ENDPOINT; this.options = { applicationServerKey: chave }; }
    toJSON() { return { endpoint: this.endpoint, expirationTime: null, keys: { p256dh: "B" + "x".repeat(86), auth: "y".repeat(21) + "=" } }; }
    async unsubscribe() { p.desinscreveu++; p.sub = null; return true; }
  }
  const reg = { active: { state: "activated" }, pushManager: {
    getSubscription: async () => p.sub,
    subscribe: async (op) => {
      if (p.falha) throw new DOMException("Registration failed - push service error", "AbortError");
      p.inscreveu++; p.opcoes = { userVisibleOnly: op.userVisibleOnly, chave: Array.from(new Uint8Array(op.applicationServerKey)) };
      p.sub = new Sub(op.applicationServerKey.buffer || op.applicationServerKey); return p.sub;
    } } };
  if (o.subExistente) { p.registrado = true; p.sub = new Sub(o.chaveAntiga ? new Uint8Array(65).fill(7).buffer : null); }
  if (o.iphone) Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1" });
  if (o.android) Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36" });
  if (o.telaDeInicio) Object.defineProperty(navigator, "standalone", { get: () => true });
  if (o.semPush) { delete window.PushManager; Object.defineProperty(window, "PushManager", { get: () => undefined }); return; }
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: {
    getRegistration: async () => (p.registrado ? reg : undefined),
    register: async (url, op) => { p.registrado = true; p.registro = { url, escopo: op && op.scope }; return reg; },
    controller: null } });
  window.PushManager = function () {};
  window.Notification = { get permission() { return p.permissao; },
    requestPermission: async () => { p.pediu++; p.permissao = p.resposta; return p.permissao; } };
};
async function aparelho(op, busca) {
  const ctx = await nav.newContext(op.iphone || op.android ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {});
  await ctx.addInitScript(INICIO, op);
  const r = await abrir(ctx, busca || "");
  r.ctx = ctx;
  return r;
}
const push = (pag) => pag.evaluate(() => {
  const p = window.__push;
  return { permissao: p.permissao, pediu: p.pediu, inscreveu: p.inscreveu, opcoes: p.opcoes, registro: p.registro,
    tem: Boolean(p.sub), desinscreveu: p.desinscreveu };
});

console.log("\n== 2. ligar, testar e desligar ==");
{
  const { pag, erros, ctx } = await aparelho(dublagem());
  vale("abre desligado", await esperarEstado(pag, "desligado") === "desligado");
  const t0 = await texto(pag);
  vale("explica o que e, sem termo tecnico", /Aviso no celular/.test(t0) && /notificação a cada pedido novo do site, mesmo com o CRM fechado/.test(t0) && !/push|service worker|endpoint/i.test(t0), t0);
  const p0 = await push(pag);
  vale("ao abrir, ja deixa o arquivo do aviso pronto no escopo proprio", p0.registro && p0.registro.url === "/av-avisos-sw.js" && p0.registro.escopo === "/av-avisos/", p0.registro);
  vale("ao abrir, nao pergunta nada ao aparelho", p0.pediu === 0 && p0.inscreveu === 0, p0);
  vale("no computador, sem cartao oferecendo o aviso na pagina", await pag.locator("#av-avisos-cartao").count() === 0);
  const e0 = await envios(pag, "avisos_estado");
  vale("confere o estado no CRM", e0.length === 1 && e0[0].endpoint === "", e0);
  vale("a lista de pedidos continua embaixo", await pag.locator("#av-pedidos-corpo .av-p-pedido").count() === 3);

  await pag.click("#av-avisos-ligar");
  vale("ligar deixa ligado", await esperarEstado(pag, "ligado") === "ligado");
  const p1 = await push(pag);
  vale("pergunta a permissao uma vez", p1.pediu === 1, p1.pediu);
  vale("inscreve com a chave da AV e so aviso visivel", p1.inscreveu === 1 && p1.opcoes.userVisibleOnly === true && JSON.stringify(p1.opcoes.chave) === JSON.stringify(CHAVE_BYTES), p1.opcoes);
  const lig = await envios(pag, "avisos_ligar");
  vale("guarda no CRM o endereco e as duas chaves", lig.length === 1 && lig[0].inscricao.endpoint.startsWith("https://fcm.googleapis.com/") && lig[0].inscricao.keys.p256dh.length === 87, lig[0] && lig[0].inscricao);
  vale("a chave curta chega sem o = do fim", lig[0] && lig[0].inscricao.keys.auth === "y".repeat(21), lig[0] && lig[0].inscricao.keys.auth);
  vale("diz que aparelho e", lig[0] && /^Computador · Chrome$/.test(lig[0].aparelho), lig[0] && lig[0].aparelho);
  const t1 = await texto(pag);
  vale("mostra Ligado e o que acontece agora", /Ligado/.test(t1) && /Cada pedido novo do site chega neste aparelho/.test(t1), t1);
  vale("recado de pronto", /Pronto, aviso ligado/.test(await recado(pag)));

  await pag.click("#av-avisos-testar");
  await pag.waitForFunction(() => /Mandei/.test(document.querySelector("#av-avisos-recado")?.textContent || ""), null, { timeout: 5000 }).catch(() => {});
  const tt = await pag.evaluate(() => window.__testesDeAviso);
  vale("teste vai pelo proprio CRM, com a sessao", tt.length === 1 && tt[0].url === "/av-avisos-teste" && tt[0].headers.Authorization === "Bearer token-de-teste", tt);
  vale("teste leva a empresa e o aparelho", tt[0] && tt[0].corpo.empresa_id === "empresa-de-teste" && tt[0].corpo.endpoint.startsWith("https://fcm.googleapis.com/"), tt[0] && tt[0].corpo);
  vale("recado do teste", /Mandei. O aviso aparece em alguns segundos/.test(await recado(pag)), await recado(pag));

  await pag.evaluate(() => { window.__avisos.teste = "ESPERE"; });
  await pag.click("#av-avisos-testar");
  await pag.waitForFunction(() => /Espere/.test(document.querySelector("#av-avisos-recado")?.textContent || ""), null, { timeout: 5000 }).catch(() => {});
  vale("teste seguido pede para esperar", /Acabei de mandar um/.test(await recado(pag)), await recado(pag));

  await pag.evaluate(() => { window.__avisos.teste = "ok"; });
  await pag.click("#av-avisos-desligar");
  vale("desligar deixa desligado", await esperarEstado(pag, "desligado") === "desligado");
  const des = await envios(pag, "avisos_desligar");
  const p2 = await push(pag);
  vale("tira do CRM e do aparelho", des.length === 1 && des[0].endpoint.startsWith("https://fcm.googleapis.com/") && p2.desinscreveu === 1 && !p2.tem, { des, p2 });
  vale("recado de desligado", /Aviso desligado neste aparelho/.test(await recado(pag)));

  /* Fechar e abrir de novo lembra que esta ligado. */
  await pag.click("#av-avisos-ligar");
  await esperarEstado(pag, "ligado");
  await pag.click("#av-pedidos-fechar");
  await pag.evaluate(() => { window.__avisos.outros = 2; });
  await pag.click("#av-pedidos-abrir");
  vale("abrir de novo mostra ligado", await esperarEstado(pag, "ligado") === "ligado");
  vale("e conta os outros aparelhos", /Também está ligado em mais 2 aparelhos/.test(await texto(pag)), await texto(pag));
  vale("sem perguntar a permissao de novo", (await push(pag)).pediu === 1);
  vale("sem erro na pagina", erros.length === 0, erros);
  await pag.setViewportSize({ width: 390, height: 844 });
  await pag.locator("#av-avisos").scrollIntoViewIfNeeded();
  await pag.screenshot({ path: "/tmp/claude-0/s/156281188367/scratchpad/avisos/crm-ligado-celular.png" });
  await ctx.close();
}

console.log("\n== 3. aparelho que sumiu e CRM que esqueceu ==");
{
  const { pag, ctx } = await aparelho(dublagem({ permissao: "granted", subExistente: true }));
  vale("aparelho inscrito que o CRM nao conhece e guardado de novo, sem perguntar", await esperarEstado(pag, "ligado") === "ligado" && (await envios(pag, "avisos_ligar")).length === 1 && (await push(pag)).pediu === 0);
  await pag.evaluate(() => { window.__avisos.teste = "APARELHO_SUMIU"; });
  await pag.click("#av-avisos-testar");
  vale("o servico disse que o aparelho sumiu: volta para desligado", await esperarEstado(pag, "desligado") === "desligado");
  vale("e pede para ligar de novo", /parou de receber. Ligue o aviso de novo/.test(await recado(pag)), await recado(pag));
  await ctx.close();
}
{
  const { pag, ctx } = await aparelho(dublagem({ permissao: "granted", subExistente: true, chaveAntiga: true }));
  const fim = await esperarEstado(pag, "ligado");
  const p = await push(pag);
  vale("inscricao com chave antiga e trocada pela nova, sozinha e sem perguntar", fim === "ligado" && p.desinscreveu === 1 && p.inscreveu === 1 && p.pediu === 0 && JSON.stringify(p.opcoes.chave) === JSON.stringify(CHAVE_BYTES), { fim, p });
  vale("e guardada no CRM uma vez so", (await envios(pag, "avisos_ligar")).length === 1, (await envios(pag, "avisos_ligar")).length);
  await ctx.close();
}

console.log("\n== 4. permissao negada e falhas ==");
{
  const { pag, ctx } = await aparelho(dublagem({ resposta: "denied" }));
  await esperarEstado(pag, "desligado");
  await pag.click("#av-avisos-ligar");
  vale("negou na pergunta: explica como liberar", await esperarEstado(pag, "bloqueado") === "bloqueado" && /bloqueadas neste aparelho/.test(await texto(pag)), await texto(pag));
  vale("bloqueado nao tem botao", await pag.locator("#av-avisos button").count() === 0);
  vale("e nada foi guardado no CRM", (await envios(pag, "avisos_ligar")).length === 0);
  await ctx.close();
}
{
  const { pag, ctx } = await aparelho(dublagem({ permissao: "denied" }));
  vale("ja bloqueado antes: mostra direto", await esperarEstado(pag, "bloqueado") === "bloqueado");
  vale("no computador bloqueado, sem cartao na pagina", await pag.locator("#av-avisos-cartao").count() === 0);
  vale("sem registrar nada", !(await push(pag)).registro);
  await ctx.close();
}
{
  const { pag, ctx } = await aparelho(dublagem({ resposta: "default" }));
  await esperarEstado(pag, "desligado");
  await pag.click("#av-avisos-ligar");
  await pag.waitForFunction(() => /Permitir/.test(document.querySelector("#av-avisos-recado")?.textContent || ""), null, { timeout: 5000 }).catch(() => {});
  vale("fechou a pergunta sem responder: explica", /toque em Permitir/.test(await recado(pag)), await recado(pag));
  await ctx.close();
}
{
  const { pag, ctx } = await aparelho(dublagem());
  await esperarEstado(pag, "desligado");
  await pag.evaluate(() => { window.__push.falha = true; });
  await pag.click("#av-avisos-ligar");
  await pag.waitForFunction(() => /respondeu/.test(document.querySelector("#av-avisos-recado")?.textContent || ""), null, { timeout: 5000 }).catch(() => {});
  vale("servico de entrega fora: recado claro e continua desligado", (await estado(pag)) === "desligado" && /não respondeu/.test(await recado(pag)), await recado(pag));
  await ctx.close();
}
{
  const ctx = await nav.newContext();
  await ctx.addInitScript(INICIO, dublagem());
  await ctx.addInitScript(() => { window.addEventListener("DOMContentLoaded", () => { window.__avisos.erro = "NAO_AUTORIZADO"; }); });
  const { pag } = await abrir(ctx, "");
  await esperarEstado(pag, "desligado");
  await pag.waitForFunction(() => (document.querySelector("#av-avisos-recado")?.textContent || "").length > 0, null, { timeout: 5000 }).catch(() => {});
  vale("sessao vencida ao conferir: avisa", /sessão expirou/.test(await recado(pag)), await recado(pag));
  await ctx.close();
}

console.log("\n== 5. iPhone e navegador sem notificacao ==");
{
  const { pag, ctx } = await aparelho(dublagem({ iphone: true, semPush: true }));
  vale("iPhone no Safari: ensina a por na tela de inicio", await esperarEstado(pag, "iphone") === "iphone" && /Compartilhar, depois em “Adicionar à Tela de Início”/.test(await texto(pag)), await texto(pag));
  vale("sem botao que nao funcionaria", await pag.locator("#av-avisos button").count() === 0);
  await pag.locator("#av-avisos").scrollIntoViewIfNeeded();
  await pag.screenshot({ path: "/tmp/claude-0/s/156281188367/scratchpad/avisos/crm-iphone.png" });
  await ctx.close();
}
{
  const { pag, ctx } = await aparelho(dublagem({ iphone: true, telaDeInicio: true, semPush: true }));
  vale("iPhone antigo na tela de inicio: pede para atualizar", await esperarEstado(pag, "iphone-antigo") === "iphone-antigo" && /iOS 16.4/.test(await texto(pag)));
  await ctx.close();
}
{
  const { pag, ctx } = await aparelho(dublagem({ semPush: true }));
  vale("navegador sem notificacao: diz onde funciona", await esperarEstado(pag, "sem-suporte") === "sem-suporte" && /não mostra notificações/.test(await texto(pag)));
  await ctx.close();
}

console.log("\n== 6. o aviso se oferece sozinho no celular ==");
async function pagina(op) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(INICIO, op);
  const pag = await ctx.newPage();
  const erros = [];
  pag.on("pageerror", (e) => erros.push(String(e)));
  await pag.goto(B, { waitUntil: "networkidle" });
  await pag.waitForSelector("#product-list .product-card", { timeout: 8000 });
  return { pag, ctx, erros };
}
const cartao = (pag) => pag.locator("#av-avisos-cartao");
const cartaoEstado = async (pag, qual) => {
  try { await pag.waitForFunction((q) => document.querySelector("#av-avisos-cartao")?.getAttribute("data-estado") === q, qual, { timeout: 5000 }); } catch (e) {}
  return pag.evaluate(() => document.querySelector("#av-avisos-cartao")?.getAttribute("data-estado") || null);
};
const cartaoTexto = async (pag) => (await cartao(pag).innerText()).replace(/\s+/g, " ").trim();
const semRolarDeLado = (pag) => pag.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const calma = (ms) => new Promise((ok) => setTimeout(ok, ms));
{
  const { pag, ctx, erros } = await pagina(dublagem({ android: true }));
  vale("Android sem permissao: o cartao aparece sozinho ao abrir", await cartaoEstado(pag, "perguntar") === "perguntar");
  const lugar = await pag.evaluate(() => { const c = document.getElementById("av-avisos-cartao"); return c && c.previousElementSibling && c.previousElementSibling.classList.contains("page-head"); });
  vale("logo abaixo do titulo da pagina", lugar === true, lugar);
  const t = await cartaoTexto(pag);
  vale("explica em portugues simples, sem termo tecnico", /Aviso de pedido no celular/.test(t) && /notificação a cada pedido novo do site, mesmo com o CRM fechado/.test(t) && /Ativar aviso/.test(t) && /Agora não/.test(t) && !/push|service worker|endpoint|token/i.test(t), t);
  const p0 = await push(pag);
  vale("abrir nao pergunta nada nem inscreve", p0.pediu === 0 && p0.inscreveu === 0 && (await envios(pag, "avisos_ligar")).length === 0, p0);
  vale("sem rolar de lado no celular", await semRolarDeLado(pag));
  await pag.screenshot({ path: "/tmp/claude-0/s/156281188367/scratchpad/avisos/crm-cartao-celular.png" });
  await pag.locator("#av-avisos-cartao [data-av-ac=ativar]").tap();
  vale("um toque em Ativar: liga", await cartaoEstado(pag, "ligado") === "ligado", await cartaoTexto(pag).catch(() => ""));
  const p1 = await push(pag);
  vale("pergunta a permissao uma vez e inscreve uma vez, com a chave da AV", p1.pediu === 1 && p1.inscreveu === 1 && JSON.stringify(p1.opcoes.chave) === JSON.stringify(CHAVE_BYTES), p1);
  const lig = await envios(pag, "avisos_ligar");
  vale("guarda no CRM uma vez, como Android · Chrome", lig.length === 1 && lig[0].aparelho === "Android · Chrome", lig.map((x) => x.aparelho));
  vale("mostra que ligou", /Aviso ligado neste celular/.test(await cartaoTexto(pag)), await cartaoTexto(pag));
  await pag.screenshot({ path: "/tmp/claude-0/s/156281188367/scratchpad/avisos/crm-cartao-ligado.png" });
  await pag.waitForSelector("#av-avisos-cartao", { state: "detached", timeout: 9000 }).catch(() => {});
  vale("e o cartao some sozinho depois", await cartao(pag).count() === 0);
  await pag.click("#av-pedidos-abrir");
  vale("em Pedidos do site aparece ligado", await esperarEstado(pag, "ligado") === "ligado");
  vale("sem guardar de novo", (await envios(pag, "avisos_ligar")).length === 1);
  vale("sem erro na pagina", erros.length === 0, erros);
  await ctx.close();
}
{
  const { pag, ctx } = await pagina(dublagem({ android: true, permissao: "granted" }));
  await pag.waitForFunction(() => window.__envios.some((e) => e.acao === "avisos_ligar"), null, { timeout: 5000 }).catch(() => {});
  const p = await push(pag);
  vale("permissao ja dada: liga sozinho, sem perguntar nada", p.pediu === 0 && p.inscreveu === 1 && (await envios(pag, "avisos_ligar")).length === 1, p);
  vale("e sem cartao", await cartao(pag).count() === 0);
  await pag.click("#av-pedidos-abrir");
  await esperarEstado(pag, "ligado");
  await pag.click("#av-avisos-desligar");
  await esperarEstado(pag, "desligado");
  await pag.reload({ waitUntil: "networkidle" });
  await pag.waitForSelector("#product-list .product-card", { timeout: 8000 });
  await calma(800);
  const p2 = await push(pag);
  vale("quem desligou neste aparelho nao e religado sozinho", p2.inscreveu === 0 && (await envios(pag, "avisos_ligar")).length === 0 && await cartao(pag).count() === 0, p2);
  await ctx.close();
}
{
  const { pag, ctx } = await pagina(dublagem({ android: true }));
  await cartaoEstado(pag, "perguntar");
  await pag.locator("#av-avisos-cartao [data-av-ac=adiar]").tap();
  vale("Agora não: o cartao sai", await cartao(pag).count() === 0);
  await pag.reload({ waitUntil: "networkidle" });
  await pag.waitForSelector("#product-list .product-card", { timeout: 8000 });
  await calma(800);
  vale("e nao volta ao abrir de novo", await cartao(pag).count() === 0 && (await push(pag)).pediu === 0);
  await pag.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.indexOf("av-avisos-adiado") === 0) localStorage.setItem(k, String(Date.now() - 4 * 86400000)); });
  await pag.reload({ waitUntil: "networkidle" });
  await pag.waitForSelector("#product-list .product-card", { timeout: 8000 });
  vale("depois de 3 dias oferece de novo", await cartaoEstado(pag, "perguntar") === "perguntar");
  await ctx.close();
}
{
  const { pag, ctx } = await pagina(dublagem({ android: true, resposta: "default" }));
  await cartaoEstado(pag, "perguntar");
  await pag.locator("#av-avisos-cartao [data-av-ac=ativar]").tap();
  await pag.waitForFunction(() => /Permitir/.test(document.querySelector("#av-avisos-cartao .av-ac-recado")?.textContent || ""), null, { timeout: 5000 }).catch(() => {});
  vale("fechou a pergunta sem responder: o cartao fica e explica", await cartaoEstado(pag, "perguntar") === "perguntar" && /toque em Permitir/.test(await cartaoTexto(pag)), await cartaoTexto(pag));
  vale("e o botao Ativar volta", await pag.locator("#av-avisos-cartao [data-av-ac=ativar]").isEnabled());
  await ctx.close();
}
{
  const { pag, ctx } = await pagina(dublagem({ android: true, resposta: "denied" }));
  await cartaoEstado(pag, "perguntar");
  await pag.locator("#av-avisos-cartao [data-av-ac=ativar]").tap();
  vale("negou na pergunta: o cartao ensina a liberar", await cartaoEstado(pag, "bloqueado") === "bloqueado" && /Permissões/.test(await cartaoTexto(pag)), await cartaoTexto(pag));
  vale("e nada foi guardado no CRM", (await envios(pag, "avisos_ligar")).length === 0);
  await ctx.close();
}
{
  const { pag, ctx } = await pagina(dublagem({ android: true, permissao: "denied" }));
  vale("Android ja bloqueado: o cartao ensina a liberar", await cartaoEstado(pag, "bloqueado") === "bloqueado" && /bloqueadas neste celular/.test(await cartaoTexto(pag)) && /Permissões/.test(await cartaoTexto(pag)), await cartaoTexto(pag));
  vale("sem registrar nada", !(await push(pag)).registro);
  await ctx.close();
}
{
  const { pag, ctx } = await pagina(dublagem({ iphone: true, telaDeInicio: true, permissao: "denied" }));
  const t = await cartaoEstado(pag, "bloqueado") && await cartaoTexto(pag);
  vale("iPhone bloqueado: Ajustes, Notificações, CRM Vendas", /Ajustes, Notificações, CRM Vendas e ligue Permitir Notificações/.test(t || ""), t);
  await pag.screenshot({ path: "/tmp/claude-0/s/156281188367/scratchpad/avisos/crm-cartao-iphone-bloqueado.png" });
  await pag.click("#av-pedidos-abrir");
  vale("e o mesmo passo a passo em Pedidos do site", await esperarEstado(pag, "bloqueado") === "bloqueado" && /Ajustes, Notificações, CRM Vendas/.test(await texto(pag)), await texto(pag));
  await ctx.close();
}
{
  const { pag, ctx } = await pagina(dublagem({ iphone: true, semPush: true }));
  vale("iPhone no Safari: o cartao ensina a por na tela de inicio", await cartaoEstado(pag, "iphone") === "iphone" && /Adicionar à Tela de Início/.test(await cartaoTexto(pag)) && /ícone da AV/.test(await cartaoTexto(pag)), await cartaoTexto(pag).catch(() => ""));
  await pag.screenshot({ path: "/tmp/claude-0/s/156281188367/scratchpad/avisos/crm-cartao-iphone-safari.png" });
  await pag.locator("#av-avisos-cartao [data-av-ac=adiar]").tap();
  vale("Entendi tira o cartao", await cartao(pag).count() === 0);
  await ctx.close();
}
{
  const { pag, ctx } = await pagina(dublagem({ iphone: true, telaDeInicio: true }));
  vale("iPhone na tela de inicio, sem permissao: oferece Ativar", await cartaoEstado(pag, "perguntar") === "perguntar");
  await pag.locator("#av-avisos-cartao [data-av-ac=ativar]").tap();
  vale("um toque e liga no iPhone", await cartaoEstado(pag, "ligado") === "ligado");
  const lig = await envios(pag, "avisos_ligar");
  vale("guardado como iPhone · Safari", lig.length === 1 && lig[0].aparelho === "iPhone · Safari", lig.map((x) => x.aparelho));
  await ctx.close();
}
{
  /* No iPhone a inscricao pode exigir um toque mesmo com a permissao dada. */
  const { pag, ctx } = await pagina(dublagem({ android: true, permissao: "granted", falha: true }));
  vale("permissao dada mas o aparelho nao inscreveu sozinho: oferece o toque", await cartaoEstado(pag, "perguntar") === "perguntar");
  await pag.evaluate(() => { window.__push.falha = false; });
  await pag.locator("#av-avisos-cartao [data-av-ac=ativar]").tap();
  vale("e com o toque liga, sem perguntar de novo", await cartaoEstado(pag, "ligado") === "ligado" && (await push(pag)).pediu === 0);
  await ctx.close();
}

/* Como fica com os estilos do CRM no ar (copiados para a pasta de rascunho). */
{
  const CSS = "/tmp/claude-0/s/156281188367/scratchpad/catalogo/css";
  const { existsSync } = await import("node:fs");
  const folhas = ["catalogo.css", "unified-theme.css", "escala-padrao-monitor.css", "crm-menu-fixo.css", "crm-integracao.css",
    "av-visual-global.css", "crm-ux-profissional.css", "crm-ajustes-responsivos.css", "av-layout-total.css", "av-ux.css", "av-fix-visual.css"]
    .filter((f) => existsSync(CSS + "/" + f));
  if (!folhas.length) console.log("  (sem os estilos do CRM: pulei a tela de verdade)");
  for (const [nome, op] of folhas.length ? [["android", dublagem({ android: true })], ["iphone-safari", dublagem({ iphone: true, semPush: true })]] : []) {
    const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await ctx.addInitScript(INICIO, op);
    const pag = await ctx.newPage();
    await pag.goto(B, { waitUntil: "networkidle" });
    for (const f of folhas) await pag.addStyleTag({ content: readFileSync(CSS + "/" + f, "utf8") });
    await pag.waitForSelector("#av-avisos-cartao", { timeout: 5000 }).catch(() => {});
    await calma(300);
    const caixa = await cartao(pag).boundingBox();
    vale("tela de verdade (" + nome + "): o cartao aparece inteiro na largura", caixa && caixa.x >= 0 && caixa.x + caixa.width <= 390 && caixa.width > 300, caixa);
    vale("tela de verdade (" + nome + "): sem rolar de lado", await semRolarDeLado(pag));
    const botoes = await pag.locator("#av-avisos-cartao button").evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().height));
    vale("tela de verdade (" + nome + "): botoes com altura boa de tocar", botoes.length > 0 && botoes.every((h) => h >= 36), botoes);
    await cartao(pag).scrollIntoViewIfNeeded();
    await pag.screenshot({ path: "/tmp/claude-0/s/156281188367/scratchpad/avisos/crm-cartao-real-" + nome + ".png" });
    await ctx.close();
  }
}

await nav.close();
servidor.close();
console.log(`\n${ok} de ${ok + falhou} conferencias passaram`);
process.exit(falhou ? 1 : 0);
