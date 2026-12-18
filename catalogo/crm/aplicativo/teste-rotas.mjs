/* Confere o bloco do av-agenda-tema sem tocar em nada no ar.
   Monta um worker falso com as mesmas ancoras do de verdade, aplica as
   insercoes do jeito que a publicacao aplica e chama as rotas.
   Uso: node montar.mjs && node teste-rotas.mjs */
import { readFileSync } from "node:fs";

const pronto = JSON.parse(readFileSync(new URL("pronto-agenda.json", import.meta.url), "utf8"));
const arquivo = (nome) => readFileSync(new URL(nome, import.meta.url));

const FALSO = [
  'const css = "<style>.tema{}</style>";',
  "function corrigirScripts(rw) { return rw; }",
  "export default {",
  "  async fetch(request, env) {",
  "    const url = new URL(request.url);",
  '    if (url.pathname === "/api/whatsapp-meta") return new Response("meta");',
  '    const vendas = url.hostname.startsWith("crmvendas.");',
  "    const resp = await fetch(request);",
  "    try {",
  '      const ct = resp.headers.get("content-type") || "";',
  '      if (!ct.includes("text/html")) return resp;',
  "      let rw = new HTMLRewriter()",
  '        .on("head", { element(el) { el.append(css, { html: true }); } });',
  "      if (!vendas) return rw.transform(resp);",
  "      rw = corrigirScripts(rw);",
  "      return rw.transform(new Response(resp.body, { status: resp.status, headers: resp.headers }));",
  "    } catch (e) {",
  "      return resp;",
  "    }",
  "  }",
  "};",
  "",
].join("\n");

/* As mesmas contas da publicacao. */
const vezes = (t, s) => t.split(s).length - 1;
function montarWorker(corpo) {
  for (const a of [pronto.antesDe, pronto.ancoraRota, pronto.ancoraCabeca]) {
    if (vezes(corpo, a) !== 1) throw new Error("ancora nao aparece uma vez so: " + JSON.stringify(a));
  }
  let novo = corpo.replace(pronto.ancoraCabeca, pronto.ancoraCabeca + pronto.linhaCabeca);
  novo = novo.replace(pronto.ancoraRota, pronto.ancoraRota + pronto.linhaRota);
  const i = novo.indexOf(pronto.antesDe);
  return novo.slice(0, i) + pronto.bloco + "\n" + novo.slice(i);
}

let passou = 0, falhou = 0;
function confere(nome, ok, extra) {
  if (ok) { passou++; console.log("ok    " + nome); }
  else { falhou++; console.log("FALHA " + nome + (extra !== undefined ? "  -> " + JSON.stringify(extra) : "")); }
}

/* HTMLRewriter falso: so o que o worker usa (head + append). */
globalThis.HTMLRewriter = class {
  constructor() { this.cabeca = []; this.scripts = []; }
  on(seletor, h) {
    if (seletor === "head") this.cabeca.push(h);
    else if (seletor.startsWith("script[src^=")) {
      const inicios = [...seletor.matchAll(/src\^="([^"]+)"/g)].map((m) => m[1]);
      this.scripts.push([inicios, h]);
    } else throw new Error("seletor que o falso nao conhece: " + seletor);
    return this;
  }
  async transform(resp) {
    let html = await resp.text();
    let extra = "";
    for (const h of this.cabeca) h.element({ append(s) { extra += s; } });
    html = html.replace("</head>", extra + "</head>");
    html = html.replace(/<script src="([^"]*)"/g, (tudo, src) => {
      for (const [inicios, h] of this.scripts) {
        if (inicios.some((i) => src.startsWith(i))) h.element({ setAttribute(n, v) { if (n === "src") src = v; } });
      }
      return '<script src="' + src + '"';
    });
    return new Response(html, { status: resp.status, headers: resp.headers });
  }
};

/* O CRM de verdade (origem) e o worker do catalogo, de mentira. */
const ORIGEM = "https://crmvendas.avtecnologias.com.br";
const TOKEN = "a".repeat(64);
const EMPRESA = "11111111-2222-4333-8444-555555555555";
const ENDERECO = "https://fcm.googleapis.com/fcm/send/abc123def456ghi789";
let cena = {};
let pedidosAoCrm = [];
let pedidosAoCatalogo = [];
globalThis.fetch = async (entrada, opcoes) => {
  const req = entrada instanceof Request ? entrada : new Request(entrada, opcoes);
  const url = new URL(req.url);
  if (url.pathname === "/api/estoque") {
    pedidosAoCrm.push({ url: req.url, metodo: req.method, cab: Object.fromEntries(req.headers), corpo: await req.text() });
    if (cena.crm === "cai") throw new Error("rede");
    if (cena.crm === "negado") return Response.json({ ok: false, erro: "NAO_AUTORIZADO" }, { status: 401 });
    if (cena.crm === "sessao") return Response.json({ ok: false, erro: "SESSAO_INVALIDA" }, { status: 401 });
    if (cena.crm === "html") return new Response("<html>login</html>", { status: 302, headers: { location: "/login.html" } });
    return Response.json({ ok: true, aparelhos: 1, este_aparelho: cena.crm !== "outro" });
  }
  if (url.pathname === "/catalogo.html" || url.pathname === "/catalogo" || url.pathname === "/dashboard.html") {
    return new Response('<html><head><title>x</title></head><body><script src="catalogo-card.js"></script><script src="catalogo.js?v=20261020"></script><script src="/av-rede.js?v=1"></script></body></html>', { headers: { "content-type": "text/html; charset=utf-8" } });
  }
  return new Response("da origem", { status: 404 });
};
const CATALOGO = {
  async fetch(req) {
    pedidosAoCatalogo.push({ url: req.url, metodo: req.method, corpo: await req.text() });
    if (cena.cat === "espere") return Response.json({ ok: false, erro: "ESPERE" });
    if (cena.cat === "sem-chave") return Response.json({ ok: false, erro: "AVISOS_DESLIGADOS" }, { status: 503 });
    if (cena.cat === "lixo") return new Response("oops", { status: 500 });
    if (cena.cat === "estranho") return Response.json({ ok: false, erro: "<b>x</b>Y_Z" });
    return Response.json({ ok: true });
  }
};

const codigo = montarWorker(FALSO);
const mod = await import("data:text/javascript;base64," + Buffer.from(codigo).toString("base64"));
const worker = mod.default;
const env = { CATALOGO };
const chamar = (caminho, opcoes = {}, e = env, host = ORIGEM) => worker.fetch(new Request(host + caminho, opcoes), e);
const zerar = (c = {}) => { cena = c; pedidosAoCrm = []; pedidosAoCatalogo = []; };

console.log("\n-- arquivos do aplicativo");
{
  const r = await chamar("/av-avisos-sw.js");
  const t = await r.text();
  confere("service worker: 200", r.status === 200, r.status);
  confere("service worker: tipo javascript", (r.headers.get("content-type") || "").startsWith("application/javascript"));
  confere("service worker: sem cache longo (atualiza logo)", r.headers.get("cache-control") === "no-cache");
  confere("service worker: e o arquivo do repositorio", t === arquivo("av-avisos-sw.js").toString("utf8"));
  const h = await chamar("/av-avisos-sw.js", { method: "HEAD" });
  confere("service worker: HEAD sem corpo", h.status === 200 && (await h.text()) === "");
  const p = await chamar("/av-avisos-sw.js", { method: "POST", body: "x" });
  confere("service worker: POST recusado", p.status === 405, p.status);
  const m = await chamar("/av-avisos-app.webmanifest");
  const mj = await m.json();
  confere("manifesto: tipo certo", (m.headers.get("content-type") || "").startsWith("application/manifest+json"));
  confere("manifesto: abre na pagina de produtos", mj.start_url === "/catalogo.html" && mj.display === "standalone");
  for (const nome of ["av-avisos-192.png", "av-avisos-512.png", "av-avisos-180.png", "av-avisos-selo.png"]) {
    const r2 = await chamar("/" + nome);
    const b = Buffer.from(await r2.arrayBuffer());
    confere(nome + ": igual ao arquivo", r2.status === 200 && r2.headers.get("content-type") === "image/png" && b.equals(arquivo(nome)));
  }
  const r3 = await chamar("/av-avisos-192.png");
  const r4 = await chamar("/av-avisos-192.png");
  confere("icone: serve igual duas vezes seguidas", Buffer.from(await r3.arrayBuffer()).equals(Buffer.from(await r4.arrayBuffer())));
  /* os icones vao com ?v=2 para o celular buscar a logo nova */
  for (const nome of ["av-avisos-180.png", "av-avisos-192.png", "av-avisos-512.png", "av-avisos-selo.png"]) {
    const r5 = await chamar("/" + nome + "?v=2");
    confere(nome + "?v=2: o mesmo arquivo", r5.status === 200 && Buffer.from(await r5.arrayBuffer()).equals(arquivo(nome)));
  }
  confere("manifesto: icones com ?v=2 e fundo branco", mj.icons.length === 3 && mj.icons.every((i) => /^[/]av-avisos-(192|512)[.]png[?]v=2$/.test(i.src)) && mj.background_color === "#ffffff", mj.icons);
  for (const velho of ["/av-app.webmanifest", "/av-app-192.png", "/api/avisos-teste"]) {
    const rv = await chamar(velho);
    confere("nome que e de outro worker fica com a origem: " + velho, rv.status === 404 && (await rv.text()) === "da origem");
  }
  const outro = await chamar("/av-avisos-sw.js", {}, env, "https://agenda.avtecnologias.com.br");
  confere("outro site: nao serve o aplicativo (segue para a origem)", outro.status === 404 && (await outro.text()) === "da origem");
  const meta = await chamar("/api/whatsapp-meta");
  confere("rota antiga continua respondendo", (await meta.text()) === "meta");
  const nada = await chamar("/qualquer.js");
  confere("caminho comum segue para a origem", nada.status === 404 && (await nada.text()) === "da origem");
}

console.log("\n-- manifesto na pagina");
{
  const cat = await (await chamar("/catalogo.html")).text();
  confere("produtos: tem o manifesto", cat.includes('<link rel="manifest" href="/av-avisos-app.webmanifest">'));
  confere("produtos: tem o icone do iPhone", cat.includes('<link rel="apple-touch-icon" href="/av-avisos-180.png?v=2">'));
  confere("produtos: o tema continua entrando", cat.includes("<style>.tema{}</style>"));
  confere("produtos: manifesto uma vez so", vezes(cat, 'rel="manifest"') === 1);
  const v = (cat.match(/<script src="\/av-cat-precos\.js\?v=([^"]+)"/) || [])[1];
  confere("produtos: o catalogo vem por endereco com versao nova", !!v && /^1-r[0-9a-z]+$/.test(v), cat);
  confere("produtos: nao sobra o catalogo.js original", !cat.includes('src="catalogo.js'));
  confere("produtos: os outros scripts ficam como estavam", cat.includes('src="catalogo-card.js"') && cat.includes('src="/av-rede.js?v=1"'));
  const cat2 = await (await chamar("/catalogo.html")).text();
  confere("produtos: a versao e a mesma de uma visita para outra", cat2.includes("/av-cat-precos.js?v=" + v + '"'));
  const sem = await (await chamar("/catalogo")).text();
  confere("produtos sem .html: tem o manifesto", sem.includes('rel="manifest"'));
  const dash = await (await chamar("/dashboard.html")).text();
  confere("outra pagina do CRM: sem manifesto", !dash.includes("manifest") && dash.includes(".tema"));
  confere("outra pagina do CRM: scripts intocados", dash.includes('src="catalogo.js?v=20261020"') && !dash.includes("av-cat-precos"));
  const fora = await (await chamar("/catalogo.html", {}, env, "https://agenda.avtecnologias.com.br")).text();
  confere("outro site: sem manifesto", !fora.includes("manifest"));
}

console.log("\n-- aviso de teste: portas fechadas");
const pedido = (corpo, cab = {}) => ({
  method: "POST",
  headers: { "Content-Type": "application/json", "Authorization": "Bearer " + TOKEN, "Origin": ORIGEM, "Cookie": "crm=1", ...cab },
  body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
});
const bom = { empresa_id: EMPRESA, endpoint: ENDERECO };
async function caso(nome, opcoes, status, erro, e = env) {
  const r = await chamar("/av-avisos-teste", opcoes, e);
  const d = await r.json().catch(() => null);
  const ok = r.status === status && d && (erro === true ? d.ok === true : d.ok === false && d.erro === erro);
  confere(nome, ok, { status: r.status, d });
  return d;
}
zerar();
await caso("GET recusado", { method: "GET" }, 405, "METODO");
await caso("outro site chamando", pedido(bom, { Origin: "https://ruim.example" }), 403, "NAO_AUTORIZADO");
await caso("sem login", pedido(bom, { Authorization: "" }), 401, "NAO_AUTORIZADO");
await caso("login torto", pedido(bom, { Authorization: "Bearer 123" }), 401, "NAO_AUTORIZADO");
await caso("sem JSON", pedido(bom, { "Content-Type": "text/plain" }), 415, "DADOS_INVALIDOS");
await caso("JSON quebrado", pedido("{x"), 400, "DADOS_INVALIDOS");
await caso("corpo grande demais", pedido({ ...bom, sobra: "x".repeat(5000) }), 400, "DADOS_INVALIDOS");
await caso("empresa torta", pedido({ ...bom, empresa_id: "1 OR 1=1" }), 400, "DADOS_INVALIDOS");
await caso("endereco sem https", pedido({ ...bom, endpoint: "http://fcm.googleapis.com/fcm/send/abc123def456" }), 400, "DADOS_INVALIDOS");
await caso("sem a ligacao com o catalogo", pedido(bom), 503, "INDISPONIVEL", {});
confere("nada disso chegou ao CRM nem ao catalogo", pedidosAoCrm.length === 0 && pedidosAoCatalogo.length === 0, [pedidosAoCrm.length, pedidosAoCatalogo.length]);

console.log("\n-- aviso de teste: o CRM decide");
zerar({ crm: "negado" });
await caso("sessao vencida no CRM", pedido(bom), 401, "NAO_AUTORIZADO");
zerar({ crm: "sessao" });
await caso("guarda de sessao do CRM", pedido(bom), 401, "SESSAO_INVALIDA");
zerar({ crm: "html" });
await caso("CRM mandando para o login", pedido(bom), 502, "INDISPONIVEL");
zerar({ crm: "cai" });
await caso("CRM fora do ar", pedido(bom), 502, "INDISPONIVEL");
confere("nada chegou ao catalogo", pedidosAoCatalogo.length === 0);
zerar({ crm: "outro" });
await caso("aparelho que nao e desta empresa", pedido(bom), 409, "APARELHO_DESLIGADO");
confere("aparelho alheio nao chega ao catalogo", pedidosAoCatalogo.length === 0);

console.log("\n-- aviso de teste: tudo certo");
zerar({});
await caso("manda o teste", pedido(bom), 200, true);
const crm = pedidosAoCrm[0] || {};
const corpoCrm = JSON.parse(crm.corpo || "{}");
confere("perguntou ao CRM pelo caminho de sempre", crm.url === ORIGEM + "/api/estoque" && crm.metodo === "POST");
confere("com o mesmo login e o cookie", crm.cab && crm.cab.authorization === "Bearer " + TOKEN && crm.cab.cookie === "crm=1");
confere("perguntou so o estado do aparelho", corpoCrm.acao === "avisos_estado" && corpoCrm.empresa_id === EMPRESA && corpoCrm.endpoint === ENDERECO && Object.keys(corpoCrm).length === 3, corpoCrm);
const cat = pedidosAoCatalogo[0] || {};
confere("pediu ao catalogo pelo endereco interno", cat.url === "https://avisos.interno/teste" && cat.metodo === "POST");
confere("o catalogo recebe so o endereco do aparelho", cat.corpo === JSON.stringify({ endpoint: ENDERECO }));
zerar({ cat: "espere" });
await caso("teste repetido logo em seguida", pedido(bom), 200, "ESPERE");
zerar({ cat: "sem-chave" });
await caso("catalogo sem a chave", pedido(bom), 503, "AVISOS_DESLIGADOS");
zerar({ cat: "lixo" });
await caso("catalogo respondeu errado", pedido(bom), 502, "INDISPONIVEL");
zerar({ cat: "estranho" });
await caso("codigo de erro estranho e limpo", pedido(bom), 200, "Y_Z");
zerar({});
await caso("sem Origin (mesmo site) tambem vale", pedido(bom, { Origin: "" }), 200, true);

console.log(`\n${passou} de ${passou + falhou} conferencias passaram`);
process.exit(falhou ? 1 : 0);
