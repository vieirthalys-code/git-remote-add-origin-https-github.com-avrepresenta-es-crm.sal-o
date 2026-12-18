/* ===== AV: aviso de pedido no celular (CRM Vendas 360) =====
   Mora no worker av-agenda-tema. Faz tres coisas e nada mais:
   1. entrega o "aplicativo" do CRM: manifesto, icones e o service worker do
      aviso (AV_APP_ARQUIVOS, montado por aplicativo/montar.mjs);
   2. /av-avisos-teste: confere a sessao e o aparelho no proprio CRM e pede
      ao worker do catalogo (que guarda a chave do aviso) o aviso de teste;
   3. poe o manifesto so na pagina de produtos do CRM, para o iPhone deixar
      instalar na tela de inicio.
   Para desfazer: tirar este bloco e as duas linhas que chamam
   avAvisosRota e avAvisosCabeca. */
const AV_AVISOS_PAGINA = /^\/catalogo(\.html)?$/;
const AV_AVISOS_CABECA = '<link rel="manifest" href="/av-avisos-app.webmanifest">'
  + '<link rel="apple-touch-icon" href="/av-avisos-180.png?v=2">'
  + '<meta name="apple-mobile-web-app-capable" content="yes">'
  + '<meta name="mobile-web-app-capable" content="yes">'
  + '<meta name="apple-mobile-web-app-title" content="CRM Vendas">';
const AV_AVISOS_EMPRESA = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AV_AVISOS_ENDERECO = /^https:\/\/[^\s]{20,800}$/;

function avAvisosJson(dados, status) {
  return new Response(JSON.stringify(dados), {
    status: status || 200,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }
  });
}

function avAvisosBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function avAvisosRota(request, env, url) {
  if (!url.hostname.startsWith("crmvendas.")) return null;
  const arquivo = AV_APP_ARQUIVOS.get(url.pathname);
  if (arquivo) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
    }
    const corpo = request.method === "HEAD" ? null : (arquivo.texto !== undefined ? arquivo.texto : avAvisosBytes(arquivo.b64));
    return new Response(corpo, {
      headers: { "content-type": arquivo.tipo, "cache-control": arquivo.cache, "x-content-type-options": "nosniff", "x-av-modulo": "avisos" }
    });
  }
  if (url.pathname === "/av-avisos-teste") return avAvisosTeste(request, env, url);
  return null;
}

async function avAvisosTeste(request, env, url) {
  if (request.method !== "POST") return avAvisosJson({ ok: false, erro: "METODO" }, 405);
  const origem = request.headers.get("Origin");
  if (origem && origem !== url.origin) return avAvisosJson({ ok: false, erro: "NAO_AUTORIZADO" }, 403);
  const autorizacao = request.headers.get("Authorization") || "";
  if (!/^Bearer [0-9a-f]{64}$/i.test(autorizacao)) return avAvisosJson({ ok: false, erro: "NAO_AUTORIZADO" }, 401);
  if (!/^application\/json\b/i.test(request.headers.get("Content-Type") || "")) return avAvisosJson({ ok: false, erro: "DADOS_INVALIDOS" }, 415);
  let dados = null;
  try {
    const texto = await request.text();
    if (texto.length <= 4000) dados = JSON.parse(texto);
  } catch (e) {
    dados = null;
  }
  const empresa = String((dados && dados.empresa_id) || "");
  const endpoint = String((dados && dados.endpoint) || "");
  if (!AV_AVISOS_EMPRESA.test(empresa) || !AV_AVISOS_ENDERECO.test(endpoint)) return avAvisosJson({ ok: false, erro: "DADOS_INVALIDOS" }, 400);
  if (!env || !env.CATALOGO) return avAvisosJson({ ok: false, erro: "INDISPONIVEL" }, 503);

  /* Quem confere a sessao e o aparelho e o proprio CRM: so segue se este
     login enxerga este aparelho na lista de avisos da empresa. */
  const cabecalhos = { "Content-Type": "application/json", "Authorization": autorizacao, "Origin": url.origin };
  const cookie = request.headers.get("Cookie");
  if (cookie) cabecalhos["Cookie"] = cookie;
  let estado = null;
  let status = 0;
  try {
    const r = await fetch(url.origin + "/api/estoque", {
      method: "POST", headers: cabecalhos, redirect: "manual",
      body: JSON.stringify({ empresa_id: empresa, acao: "avisos_estado", endpoint: endpoint })
    });
    status = r.status;
    estado = await r.json().catch(() => null);
  } catch (e) {
    estado = null;
  }
  if (!estado || estado.ok !== true) {
    const erro = estado && (estado.erro === "NAO_AUTORIZADO" || estado.erro === "SESSAO_INVALIDA") ? estado.erro
      : (status === 401 || status === 403) ? "NAO_AUTORIZADO" : "INDISPONIVEL";
    return avAvisosJson({ ok: false, erro: erro }, erro === "INDISPONIVEL" ? 502 : 401);
  }
  if (estado.este_aparelho !== true) return avAvisosJson({ ok: false, erro: "APARELHO_DESLIGADO" }, 409);

  try {
    const r = await env.CATALOGO.fetch(new Request("https://avisos.interno/teste", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: endpoint })
    }));
    const d = await r.json().catch(() => null);
    if (!d || typeof d.ok !== "boolean") return avAvisosJson({ ok: false, erro: "INDISPONIVEL" }, 502);
    if (d.ok) return avAvisosJson({ ok: true });
    return avAvisosJson({ ok: false, erro: String(d.erro || "INDISPONIVEL").replace(/[^A-Z_]/g, "").slice(0, 40) }, r.status >= 400 ? r.status : 200);
  } catch (e) {
    return avAvisosJson({ ok: false, erro: "INDISPONIVEL" }, 502);
  }
}

/* O celular guarda o arquivo da pagina de produtos por 7 dias. Sem trocar o
   endereco, quem abriu a pagina na semana nao veria o quadro do aviso (nem
   nenhum remendo novo). Por isso, so na pagina de produtos, o catalogo passa a
   vir por /av-cat-precos.js (o mesmo arquivo, com os mesmos remendos, servido
   por este worker) com uma versao tirada dos proprios remendos: mudou um
   remendo, muda o endereco, e o celular busca o novo sozinho. Se o arquivo
   base do crmvendas-av-fix mudar, aumentar VERSAO.ux aqui. */
let avAvisosVersaoGuardada = "";
function avAvisosVersaoCatalogo() {
  if (avAvisosVersaoGuardada) return avAvisosVersaoGuardada;
  let texto = "";
  try {
    texto = JSON.stringify([
      typeof AV_CAT_REMENDOS !== "undefined" ? AV_CAT_REMENDOS : 0,
      typeof AV_CAT_EXTRA !== "undefined" ? AV_CAT_EXTRA : 0
    ]);
  } catch (e) { texto = ""; }
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) { h ^= texto.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  const base = typeof VERSAO !== "undefined" && VERSAO && VERSAO.ux ? String(VERSAO.ux) : "1";
  avAvisosVersaoGuardada = base + "-r" + (h >>> 0).toString(36);
  return avAvisosVersaoGuardada;
}

function avAvisosCabeca(rw, url) {
  if (!AV_AVISOS_PAGINA.test(url.pathname)) return rw;
  return rw
    .on("head", { element(el) { el.append(AV_AVISOS_CABECA, { html: true }); } })
    .on('script[src^="catalogo.js"], script[src^="/catalogo.js"]', { element(el) {
      el.setAttribute("src", "/av-cat-precos.js?v=" + avAvisosVersaoCatalogo());
    } });
}
