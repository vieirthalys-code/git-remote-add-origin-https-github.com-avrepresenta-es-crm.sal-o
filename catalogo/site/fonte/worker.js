/* AV Catálogo 360 — o site público.
   Um código só serve todas as lojas. Quem é a loja vem do endereço, nunca do
   navegador: /nome-da-loja, ou o domínio próprio quando a loja tiver um.
   Aqui não existe login de cliente, não existe pagamento e não existe n8n. */

import { abrir, vitrine, conferirSacola, registrarIntencao, lerPedido, avisosDoPedido, avisoTeste, avisosSumiram } from "./banco.js";
import { mandar, sumiu, avisoDoPedido, AVISO_DE_TESTE, enderecoOk } from "./avisos.js";
import { paginaLoja, paginaProduto, paginaSacola, paginaPedido, paginaAviso, blocoVitrine, escapar, dinheiro, VERSAO, chaveDaCor, indiceDaCor } from "./paginas.js";
import { ESTILO } from "./estilo.js";
import { NAVEGADOR } from "./navegador.js";

const SLUG_VALIDO = /^[a-z0-9]([a-z0-9-]{0,58}[a-z0-9])?$/;
const UUID_VALIDO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/* O codigo sorteado do link do pedido: letras, numeros, - e _. */
const CODIGO_VALIDO = /^[A-Za-z0-9_-]{16,32}$/;
const CORPO_MAXIMO = 16 * 1024;
const RESERVADOS = new Set(["api", "assets", "favicon.ico", "robots.txt", "sitemap.xml", "imagem", "marca", "produto", "sacola", "pedido", "ir", "_health"]);

function nonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode.apply(null, bytes)).replace(/[^A-Za-z0-9]/g, "");
}

function cabecalhos(extra, chave) {
  return Object.assign({
    "content-type": "text/html; charset=utf-8",
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "x-frame-options": "DENY",
    "permissions-policy": "geolocation=(), microphone=(), camera=(), payment=()",
    "content-security-policy": [
      "default-src 'none'",
      `script-src 'self' 'nonce-${chave}'`,
      `style-src 'self' 'nonce-${chave}' https://fonts.googleapis.com`,
      "font-src https://fonts.gstatic.com",
      "img-src 'self' data: https:",
      "connect-src 'self'",
      "form-action 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'"
    ].join("; ")
  }, extra || {});
}

function html(corpo, { status = 200, cache = "no-store", extra } = {}) {
  const chave = nonce();
  const comNonce = corpo
    .replace(/<script(?![^>]*\bnonce=)/g, `<script nonce="${chave}"`)
    .replace(/<style(?![^>]*\bnonce=)/g, `<style nonce="${chave}"`);
  return new Response(comNonce, {
    status,
    headers: cabecalhos(Object.assign({ "cache-control": cache }, extra), chave)
  });
}

function json(corpo, status) {
  return new Response(JSON.stringify(corpo), {
    status: status || 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}

/* A lista fixa de topicos do menu de cada loja, no painel da Cloudflare:
   MENU_DAS_LOJAS = {"fashion-kids": ["Homens", "Mulheres", "Sapatos", "Ofertas"]}.
   Loja sem lista usa as categorias dos produtos, como sempre. */
function menuFixo(env, slug) {
  const lista = lerMapa(env.MENU_DAS_LOJAS)[slug];
  return Array.isArray(lista) ? lista.filter((t) => typeof t === "string").slice(0, 12) : null;
}

function lerMapa(texto) {
  /* Um ajuste torto no painel nao pode derrubar o site. */
  try { const m = texto ? JSON.parse(texto) : {}; return (m && typeof m === "object") ? m : {}; }
  catch (e) { return {}; }
}

function semBanco() {
  return html(paginaAviso({
    titulo: "Catálogo fora do ar por um instante",
    texto: "Estamos reconectando o catálogo. Tente de novo daqui a pouco."
  }), { status: 503, cache: "no-store" });
}

function naoAchei(mensagem) {
  return html(paginaAviso({
    titulo: "Não encontramos esta página",
    texto: mensagem || "O endereço pode ter mudado ou a loja ainda não está publicada."
  }), { status: 404 });
}

async function lerCorpo(request) {
  const tamanho = Number(request.headers.get("content-length") || "0");
  if (tamanho > CORPO_MAXIMO) return null;
  const texto = await request.text();
  if (texto.length > CORPO_MAXIMO) return null;
  try {
    const dado = JSON.parse(texto);
    return dado && typeof dado === "object" && !Array.isArray(dado) ? dado : null;
  } catch (e) {
    return null;
  }
}

function limparItens(cru) {
  if (!Array.isArray(cru)) return [];
  const vistos = new Set();
  const limpos = [];
  for (const i of cru) {
    if (!i || typeof i !== "object") continue;
    const id = String(i.produto_id || "").trim();
    if (!UUID_VALIDO.test(id)) continue;
    const variacao = String(i.variacao || "").trim().slice(0, 80);
    const marca = id + "|" + variacao;
    if (vistos.has(marca)) continue;
    vistos.add(marca);
    const quantidade = Math.min(99, Math.max(1, Math.floor(Number(i.quantidade) || 1)));
    limpos.push({ produto_id: id, variacao, quantidade });
    if (limpos.length >= 30) break;
  }
  return limpos;
}

/* A mensagem que o cliente manda para a loja. Escrita como gente escreve:
   sem código, sem número de pedido, sem nada de sistema. No fim vai o link
   com a foto de cada peça, para a loja separar sem precisar procurar. */
/* A mensagem que o cliente manda para a loja pelo WhatsApp. Sai do telefone
   dele, entao a loja ja ve quem e pelo contato. Cada peca fica num bloco
   proprio, com o nome em negrito (o *texto* do WhatsApp), para a pessoa que
   separa bater o olho e achar cor, tamanho e quantidade sem ler uma linha
   corrida. No fim vai so o link do pedido, sem rotulo; o WhatsApp mostra a
   foto da primeira peca na previa. */
function mensagemDoPedido(resposta, cliente, linkDasFotos) {
  const negrito = (t) => String(t || "").replace(/[*]/g, "").trim();
  const linhas = [];
  linhas.push("Oi! Quero fazer este pedido pelo catálogo:");
  linhas.push("");
  let pecas = 0;
  resposta.itens.forEach((i, n) => {
    const quanto = Number(i.quantidade);
    pecas += quanto;
    linhas.push(`*${n + 1}. ${negrito(i.nome)}*`);
    const ficha = [];
    if (i.cor) ficha.push(`Cor: ${i.cor}`);
    if (i.tamanho) ficha.push(`Tamanho: ${i.tamanho}`);
    if (ficha.length) linhas.push(ficha.join(" · "));
    linhas.push(`Quantidade: ${quanto}` + (i.exibir_preco ? ` · ${dinheiro(i.subtotal)}` : ""));
    linhas.push("");
  });
  const qtas = pecas === 1 ? "1 peça" : `${pecas} peças`;
  const comPreco = resposta.itens.some((i) => i.exibir_preco);
  linhas.push(comPreco ? `*Total: ${dinheiro(resposta.total)}* (${qtas})` : qtas);
  if (cliente.nome) {
    linhas.push("");
    linhas.push(`Meu nome é ${cliente.nome}.`);
  }
  if (cliente.observacao) {
    linhas.push("");
    linhas.push(cliente.observacao);
  }
  if (linkDasFotos) {
    linhas.push("");
    linhas.push(linkDasFotos);
  }
  return linhas.join("\n");
}

function decodificarImagem(bruta) {
  if (!bruta || typeof bruta !== "string") return null;
  const casou = /^data:([a-z0-9.+/-]+);base64,(.+)$/i.exec(bruta.trim());
  if (!casou) {
    if (/^https:\/\//i.test(bruta)) return { redireciona: bruta };
    return null;
  }
  const tipo = casou[1].toLowerCase();
  if (!/^image\/(jpeg|jpg|png|webp|gif|avif)$/.test(tipo)) return null;
  const cru = atob(casou[2]);
  const bytes = new Uint8Array(cru.length);
  for (let i = 0; i < cru.length; i++) bytes[i] = cru.charCodeAt(i);
  return { tipo, bytes };
}

/* indice e o numero da foto (0, 1, 2...) ou, quando vem { cor }, a foto que a
   loja marcou para aquela cor no CRM. */
async function imagemDoProduto(sql, slug, produtoId, indice) {
  const r = await vitrine(sql, slug, { produto_id: produtoId, limite: 1 });
  if (!r || !r.ok || !r.produtos || !r.produtos.length) return null;
  const p = r.produtos[0];
  const fotos = p.imagens || [];
  const qual = typeof indice === "object" && indice ? indiceDaCor(p.fotos_cor, fotos.length, indice.cor) : indice;
  return decodificarImagem(fotos[qual]);
}

/* Logo e banner da loja. Pedir um produto que nao existe faz o banco devolver
   so os dados da loja, sem carregar foto de produto nenhuma. */
const PRODUTO_NENHUM = "00000000-0000-0000-0000-000000000000";
async function imagemDaLoja(sql, slug, qual) {
  const r = await vitrine(sql, slug, { produto_id: PRODUTO_NENHUM, limite: 1 });
  if (!r || !r.ok || !r.loja) return null;
  return decodificarImagem(qual === "banner" ? r.loja.banner : r.loja.logo);
}

/* Avisa os aparelhos da loja que um pedido novo chegou. Roda depois da
   resposta ao cliente, entao uma demora aqui nunca segura o WhatsApp dele. */
async function avisarLoja(sql, env, slug, resposta, cliente, enderecos) {
  const quem = await avisosDoPedido(sql, slug, resposta.codigo);
  if (!quem || !quem.ok || !quem.enviar || !Array.isArray(quem.aparelhos)) return;
  const aviso = avisoDoPedido(resposta, cliente, enderecos);
  const lista = quem.aparelhos.slice(0, 10);
  const deram = await Promise.all(lista.map((a) => mandar(env, a, aviso).catch(() => ({ status: 0 }))));
  const foram = lista.filter((a, i) => sumiu(deram[i].status)).map((a) => a.endpoint);
  if (foram.length) await avisosSumiram(sql, foram);
  console.log("aviso do pedido:", deram.map((d) => d.status).join(","));
}

/* O teste que a pessoa pede no CRM. So chega aqui pelo service binding do
   CRM: o endereco avisos.interno nao existe na internet. */
async function testeDeAviso(request, env, ctx) {
  const corpo = await lerCorpo(request);
  const endpoint = String((corpo && corpo.endpoint) || "");
  if (!enderecoOk(endpoint)) return json({ ok: false, erro: "APARELHO_DESLIGADO" });
  if (!env.AVISO_CHAVE) return json({ ok: false, erro: "AVISOS_DESLIGADOS" }, 503);
  const sql = abrir(env);
  if (!sql) return json({ ok: false, erro: "SEM_BANCO" }, 503);
  try {
    const t = await avisoTeste(sql, endpoint);
    if (!t || !t.ok) return json({ ok: false, erro: (t && t.erro) || "SEM_BANCO" });
    const r = await mandar(env, t, AVISO_DE_TESTE, { ttl: 600 });
    if (sumiu(r.status)) {
      await avisosSumiram(sql, [endpoint]);
      return json({ ok: false, erro: "APARELHO_SUMIU" });
    }
    if (r.status >= 200 && r.status < 300) return json({ ok: true });
    console.log("aviso de teste recusado:", r.status, r.erro || "");
    return json({ ok: false, erro: "ENTREGA_RECUSADA", status: r.status });
  } catch (e) {
    console.log("falha no aviso de teste:", String(e && e.message || e));
    return json({ ok: false, erro: "SEM_BANCO" }, 503);
  } finally {
    try { ctx.waitUntil(sql.end({ timeout: 5 }).catch(() => {})); } catch (e) {}
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const metodo = request.method.toUpperCase();

    if (metodo === "OPTIONS") return new Response(null, { status: 204, headers: { allow: "GET, HEAD, POST" } });
    if (metodo !== "GET" && metodo !== "HEAD" && metodo !== "POST") {
      return new Response("Método não aceito", { status: 405, headers: { allow: "GET, HEAD, POST" } });
    }

    if (url.pathname === "/robots.txt") {
      return new Response(
        `User-agent: *\nAllow: /\nDisallow: /*/sacola\nDisallow: /*/api/\n`,
        { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } }
      );
    }
    if (url.pathname === "/favicon.ico") return new Response(null, { status: 204 });

    /* O visual e o comportamento ficam em dois arquivos proprios: o navegador
       guarda os dois e so baixa de novo quando a versao muda. */
    if (url.pathname === "/assets/estilo.css" || url.pathname === "/assets/catalogo.js") {
      const ehCss = url.pathname.endsWith(".css");
      return new Response(ehCss ? ESTILO : NAVEGADOR, {
        headers: {
          "content-type": ehCss ? "text/css; charset=utf-8" : "application/javascript; charset=utf-8",
          /* so guarda por um ano quando a versao pedida e a desta copia; durante
             uma troca no ar, uma copia antiga respondendo pela versao nova
             deixaria o visual velho preso no navegador por um ano */
          "cache-control": url.searchParams.get("v") === VERSAO ? "public, max-age=31536000, immutable"
            : url.searchParams.get("v") ? "no-store" : "public, max-age=600",
          "x-content-type-options": "nosniff"
        }
      });
    }

    if (url.hostname === "avisos.interno") {
      if (url.pathname !== "/teste" || metodo !== "POST") return json({ ok: false }, 404);
      return testeDeAviso(request, env, ctx);
    }

    const dominios = lerMapa(env.DOMINIOS_DAS_LOJAS);

    /* Atalho vindo do CRM: /ir/<empresa>/<produto> abre a peça no site da loja
       daquela empresa. O CRM conhece a empresa, não o apelido da loja, então
       quem traduz é aqui. Vale de qualquer endereço, antes de resolver a loja.
       Também /ir/<empresa>/pedido/<codigo> (o pedido com as fotos) e
       /ir/<empresa>/imagem/<produto> (a foto da peça, para a lista de pedidos
       do CRM). */
    if (url.pathname === "/ir" || url.pathname.startsWith("/ir/")) {
      const partes = url.pathname.split("/").filter(Boolean).slice(1);
      const empresa = (partes[0] || "").toLowerCase();
      const produto = partes[1] || "";
      const apelido = UUID_VALIDO.test(empresa) ? String(lerMapa(env.EMPRESAS_DAS_LOJAS)[empresa] || "") : "";
      if (!apelido || !SLUG_VALIDO.test(apelido)) {
        return naoAchei("Esta loja ainda não tem catálogo no site.");
      }
      const proprio = Object.keys(dominios).find((d) => dominios[d] === apelido);
      const destino = proprio ? "https://" + proprio : url.origin + "/" + apelido;
      if (partes[1] === "pedido") {
        const codigo = partes[2] || "";
        return Response.redirect(destino + (CODIGO_VALIDO.test(codigo) ? "/pedido/" + codigo : ""), 302);
      }
      if (partes[1] === "imagem") {
        const foto = partes[2] || "";
        if (!UUID_VALIDO.test(foto)) return new Response(null, { status: 404 });
        /* /ir/<empresa>/imagem/<produto>/<cor>: a foto daquela cor */
        let cor = "";
        try { cor = chaveDaCor(decodeURIComponent(partes[3] || "")); } catch (e) { cor = ""; }
        const qual = cor ? "/cor/" + encodeURIComponent(cor) : "/0";
        return new Response(null, {
          status: 302,
          headers: { location: destino + "/imagem/" + foto.toLowerCase() + qual, "cache-control": "public, max-age=86400" }
        });
      }
      const peca = UUID_VALIDO.test(produto) ? "/produto/" + produto : "";
      return Response.redirect(destino + peca, 302);
    }

    /* Qual loja: domínio próprio primeiro, senão o primeiro pedaço do caminho. */
    const porDominio = dominios[url.hostname.toLowerCase()];
    const pedacos = url.pathname.split("/").filter(Boolean);
    let slug = porDominio || "";
    let resto = pedacos;
    if (!slug) {
      slug = (pedacos[0] || "").toLowerCase();
      resto = pedacos.slice(1);
    }

    if (!slug || RESERVADOS.has(slug)) {
      if (url.pathname === "/" && env.LOJA_PADRAO) {
        return Response.redirect(url.origin + "/" + env.LOJA_PADRAO, 302);
      }
      return naoAchei("Entre pelo endereço da loja que você recebeu.");
    }
    if (!SLUG_VALIDO.test(slug)) return naoAchei();

    const base = porDominio ? "" : "/" + slug;
    const sql = abrir(env);
    if (!sql) return semBanco();
    const fecha = () => { try { ctx.waitUntil(sql.end({ timeout: 5 })); } catch (e) {} };

    try {
      /* ---------- foto ---------- */
      if (resto[0] === "imagem" && metodo !== "POST") {
        const produtoId = String(resto[1] || "");
        /* /imagem/<produto>/<n> e a foto n; /imagem/<produto>/cor/<cor> e a
           foto que a loja marcou para a cor. Esta guarda por pouco tempo,
           porque a loja pode trocar a marcacao a qualquer hora. */
        const porCor = resto[2] === "cor";
        let cor = "";
        if (porCor) {
          try { cor = chaveDaCor(decodeURIComponent(String(resto[3] || ""))); } catch (e) { cor = ""; }
        }
        const indice = porCor ? { cor } : Math.max(0, Math.min(9, parseInt(resto[2], 10) || 0));
        if (!UUID_VALIDO.test(produtoId)) return naoAchei();
        const cache = caches.default;
        const chaveCache = new Request(url.origin + base + "/imagem/" + produtoId +
          (porCor ? "/cor/" + encodeURIComponent(cor) : "/" + indice), { method: "GET" });
        const guardada = await cache.match(chaveCache);
        if (guardada) { fecha(); return guardada; }
        const foto = await imagemDoProduto(sql, slug, produtoId, indice);
        fecha();
        if (!foto) return new Response(null, { status: 404 });
        if (foto.redireciona) return Response.redirect(foto.redireciona, 302);
        const resposta = new Response(foto.bytes, {
          headers: {
            "content-type": foto.tipo,
            "cache-control": porCor
              ? "public, max-age=600, stale-while-revalidate=86400"
              : "public, max-age=86400, stale-while-revalidate=604800",
            "x-content-type-options": "nosniff"
          }
        });
        ctx.waitUntil(cache.put(chaveCache, resposta.clone()));
        return resposta;
      }

      /* ---------- logo e banner da loja ---------- */
      if (resto[0] === "marca" && metodo !== "POST") {
        const qual = String(resto[1] || "");
        if (qual !== "logo" && qual !== "banner") { fecha(); return naoAchei(); }
        const versao = (url.searchParams.get("v") || "").slice(0, 32);
        const cache = caches.default;
        const chaveCache = new Request(url.origin + base + "/marca/" + qual + "?v=" + versao, { method: "GET" });
        const guardada = await cache.match(chaveCache);
        if (guardada) { fecha(); return guardada; }
        const img = await imagemDaLoja(sql, slug, qual);
        fecha();
        if (!img) return new Response(null, { status: 404 });
        if (img.redireciona) return Response.redirect(img.redireciona, 302);
        const resposta = new Response(img.bytes, {
          headers: {
            "content-type": img.tipo,
            "cache-control": versao ? "public, max-age=31536000, immutable" : "public, max-age=3600",
            "x-content-type-options": "nosniff"
          }
        });
        ctx.waitUntil(cache.put(chaveCache, resposta.clone()));
        return resposta;
      }

      /* ---------- pedidos do navegador ---------- */
      if (resto[0] === "api") {
        const qual = resto[1] || "";

        if (qual === "vitrine" && metodo !== "POST") {
          const filtros = {
            limite: 24,
            pagina: 1,
            busca: (url.searchParams.get("busca") || "").slice(0, 80),
            categoria: (url.searchParams.get("categoria") || "").slice(0, 80),
            promocao: url.searchParams.get("ofertas") === "1"
          };
          const r = await vitrine(sql, slug, filtros);
          fecha();
          if (!r || !r.ok) return json({ ok: false }, 404);
          return json({
            ok: true,
            total: r.total,
            html: blocoVitrine({ produtos: r.produtos, total: r.total, filtros, base })
          });
        }

        if (qual === "sacola" && metodo === "POST") {
          const corpo = await lerCorpo(request);
          if (!corpo) { fecha(); return json({ ok: false, mensagem: "Não consegui ler sua sacola." }, 400); }
          const itens = limparItens(corpo.itens);
          if (!itens.length) { fecha(); return json({ ok: true, itens: [], total: 0 }); }
          const r = await conferirSacola(sql, slug, itens);
          fecha();
          if (!r || !r.ok) return json({ ok: false, mensagem: "Não consegui conferir a sacola agora." }, 400);
          return json(r);
        }

        if (qual === "finalizar" && metodo === "POST") {
          const corpo = await lerCorpo(request);
          if (!corpo) { fecha(); return json({ ok: false, mensagem: "Não consegui ler seu pedido." }, 400); }
          const itens = limparItens(corpo.itens);
          if (!itens.length) { fecha(); return json({ ok: false, mensagem: "Sua sacola está vazia." }, 400); }
          const cliente = {
            nome: String(corpo.nome || "").trim().slice(0, 80),
            observacao: String(corpo.observacao || "").trim().slice(0, 400)
          };
          /* A chave que o navegador sorteia para esta sacola. Sem ela, duas
             pessoas que montassem a mesma sacola cairiam no mesmo pedido; com
             ela, apertar de novo a mesma sacola continua sem duplicar. */
          const daSacola = String(corpo.chave || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 40);
          const impressao = await crypto.subtle.digest(
            "SHA-256",
            new TextEncoder().encode(slug + "|" + JSON.stringify(itens) + "|" + cliente.nome + "|" + cliente.observacao +
              (daSacola ? "|" + daSacola : ""))
          );
          cliente.chave = Array.from(new Uint8Array(impressao)).slice(0, 20)
            .map((b) => b.toString(16).padStart(2, "0")).join("");
          const r = await registrarIntencao(sql, slug, itens, cliente);
          const numero = String((r && r.ok && r.loja && r.loja.whatsapp) || "").replace(/\D/g, "");
          const link = r && r.ok && CODIGO_VALIDO.test(String(r.codigo || "")) ? url.origin + base + "/pedido/" + r.codigo : "";
          /* Pedido novo de verdade: avisa o celular da loja, sem esperar. */
          if (numero && link && env.AVISO_CHAVE) {
            const enderecos = { loja: url.origin + base, pedido: link };
            ctx.waitUntil(avisarLoja(sql, env, slug, r, cliente, enderecos)
              .catch((e) => console.log("falha no aviso do pedido:", String(e && e.message || e)))
              .then(() => sql.end({ timeout: 5 }))
              .catch(() => {}));
          } else {
            fecha();
          }
          if (!r || !r.ok) {
            return json({ ok: false, mensagem: "Alguns itens mudaram. Dê uma conferida na sacola." }, 409);
          }
          if (!numero) return json({ ok: false, mensagem: "Esta loja ainda não está recebendo pedidos por aqui. Tente de novo mais tarde." }, 409);
          const texto = mensagemDoPedido(r, cliente, link);
          return json({ ok: true, url_whatsapp: `https://wa.me/${numero}?text=${encodeURIComponent(texto)}` });
        }

        fecha();
        return json({ ok: false }, 404);
      }

      /* ---------- o pedido com as fotos (o link que vai no WhatsApp) ---------- */
      if (resto[0] === "pedido" && metodo !== "POST") {
        const codigo = String(resto[1] || "");
        if (!CODIGO_VALIDO.test(codigo) || resto.length > 2) { fecha(); return naoAchei(); }
        const r = await lerPedido(sql, slug, codigo);
        const v = r && r.ok ? await vitrine(sql, slug, { produto_id: PRODUTO_NENHUM, limite: 1 }) : null;
        fecha();
        if (!r || !r.ok || !v || !v.ok) return naoAchei("Não achamos este pedido. Confira se o link chegou inteiro.");
        return html(paginaPedido({
          loja: v.loja, pedido: r.pedido, base,
          canonica: url.origin + base + "/pedido/" + codigo, origem: url.origin
        }), { extra: { "x-robots-tag": "noindex, nofollow" } });
      }

      /* ---------- sacola ---------- */
      if (resto[0] === "sacola" && metodo !== "POST") {
        const r = await vitrine(sql, slug, { limite: 1 });
        fecha();
        if (!r || !r.ok) return naoAchei();
        return html(paginaSacola({ loja: r.loja, categorias: r.categorias, menuFixo: menuFixo(env, slug), base, canonica: url.origin + base + "/sacola" }));
      }

      /* ---------- mapa do site ---------- */
      if (resto[0] === "sitemap.xml" && metodo !== "POST") {
        const r = await vitrine(sql, slug, { limite: 48 });
        fecha();
        if (!r || !r.ok) return new Response(null, { status: 404 });
        const itens = [`<url><loc>${escapar(url.origin + base)}</loc></url>`]
          .concat(r.produtos.map((p) => `<url><loc>${escapar(url.origin + base + "/produto/" + p.id)}</loc></url>`));
        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${itens.join("")}</urlset>`,
          { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } }
        );
      }

      /* ---------- produto ---------- */
      if (resto[0] === "produto" && metodo !== "POST") {
        const produtoId = String(resto[1] || "");
        if (!UUID_VALIDO.test(produtoId)) { fecha(); return naoAchei(); }
        const r = await vitrine(sql, slug, { produto_id: produtoId, limite: 1 });
        fecha();
        if (!r || !r.ok) return naoAchei();
        if (!r.produtos || !r.produtos.length) return naoAchei("Este produto saiu do catálogo.");
        return html(paginaProduto({
          loja: r.loja, produto: r.produtos[0], categorias: r.categorias, menuFixo: menuFixo(env, slug), base,
          canonica: url.origin + base + "/produto/" + produtoId, origem: url.origin
        }), { cache: "public, max-age=60, stale-while-revalidate=300" });
      }

      /* ---------- vitrine ---------- */
      if (resto.length === 0 && metodo !== "POST") {
        const filtros = {
          pagina: Math.max(1, parseInt(url.searchParams.get("pagina") || "1", 10) || 1),
          limite: 24,
          busca: (url.searchParams.get("busca") || "").slice(0, 80),
          categoria: (url.searchParams.get("categoria") || "").slice(0, 80),
          promocao: url.searchParams.get("ofertas") === "1"
        };
        const r = await vitrine(sql, slug, filtros);
        fecha();
        if (!r || !r.ok) return naoAchei();
        return html(paginaLoja({
          loja: r.loja, produtos: r.produtos, categorias: r.categorias, menuFixo: menuFixo(env, slug),
          total: r.total, pagina: r.pagina, limite: r.limite,
          filtros, base, canonica: url.origin + base, origem: url.origin
        }), { cache: "public, max-age=60, stale-while-revalidate=300" });
      }

      fecha();
      return naoAchei();
    } catch (erro) {
      fecha();
      console.log("falha no catalogo:", String(erro && erro.message || erro));
      return semBanco();
    }
  }
};
