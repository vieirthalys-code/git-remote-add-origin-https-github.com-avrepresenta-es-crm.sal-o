/* Aviso de pedido novo no celular da loja (notificacao do navegador).

   O CRM guarda, para cada aparelho que ligou o aviso, um endereco de entrega
   (do Google, da Apple, da Mozilla ou da Microsoft) e duas chaves daquele
   aparelho. Aqui a mensagem e cifrada para aquele aparelho (RFC 8291, so ele
   consegue abrir) e assinada com a chave da AV (RFC 8292, VAPID), para o
   servico de entrega saber de quem vem. A chave privada fica so no segredo
   AVISO_CHAVE do Cloudflare. */

import { dinheiro, chaveDaCor } from "./paginas.js";

const ENDERECO_OK = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\//;
const QUEM_MANDA = "https://catalogo.avtecnologias.com.br";
const texto = new TextEncoder();

export function enderecoOk(e) {
  return typeof e === "string" && e.length >= 30 && e.length <= 800 && !/\s/.test(e) && ENDERECO_OK.test(e);
}

function emB64u(bytes) {
  let s = "";
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function deB64u(t) {
  const limpo = String(t || "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  const s = atob(limpo + "===".slice((limpo.length + 3) % 4));
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}

function juntar(...partes) {
  const total = partes.reduce((n, p) => n + p.length, 0);
  const saida = new Uint8Array(total);
  let i = 0;
  for (const p of partes) { saida.set(p, i); i += p.length; }
  return saida;
}

async function hkdf(sal, segredo, info, bytes) {
  const chave = await crypto.subtle.importKey("raw", segredo, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sal, info }, chave, bytes * 8));
}

/* A chave da AV. Guardada como JWK (P-256) no segredo AVISO_CHAVE. */
let guardada = null;
async function chaveDaAv(env) {
  const bruto = String((env && env.AVISO_CHAVE) || "");
  if (!bruto) return null;
  if (guardada && guardada.bruto === bruto) return guardada;
  const jwk = JSON.parse(bruto);
  const privada = await crypto.subtle.importKey(
    "jwk", { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y, d: jwk.d, ext: true },
    { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]
  );
  const publica = emB64u(juntar(new Uint8Array([4]), deB64u(jwk.x), deB64u(jwk.y)));
  guardada = { bruto, privada, publica };
  return guardada;
}

export async function assinatura(env, endpoint, agora = Date.now()) {
  const k = await chaveDaAv(env);
  if (!k) return null;
  const cabeca = emB64u(texto.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const corpo = emB64u(texto.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(agora / 1000) + 12 * 3600,
    sub: QUEM_MANDA
  })));
  const assinado = new Uint8Array(await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" }, k.privada, texto.encode(cabeca + "." + corpo)
  ));
  return "vapid t=" + cabeca + "." + corpo + "." + emB64u(assinado) + ", k=" + k.publica;
}

/* RFC 8291 + RFC 8188 (aes128gcm), um registro so. */
export async function cifrar(conteudo, p256dh, auth) {
  const doAparelho = deB64u(p256dh);
  const segredoDoAparelho = deB64u(auth);
  if (doAparelho.length !== 65 || doAparelho[0] !== 4 || segredoDoAparelho.length !== 16) {
    throw new Error("CHAVES_DO_APARELHO_INVALIDAS");
  }
  const par = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const minhaPublica = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));
  const publicaDoAparelho = await crypto.subtle.importKey("raw", doAparelho, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const comum = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: publicaDoAparelho }, par.privateKey, 256));

  const ikm = await hkdf(segredoDoAparelho, comum,
    juntar(texto.encode("WebPush: info\0"), doAparelho, minhaPublica), 32);
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sal, ikm, texto.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(sal, ikm, texto.encode("Content-Encoding: nonce\0"), 12);

  const claro = juntar(conteudo, new Uint8Array([2]));
  const chave = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, chave, claro));

  const cabeca = new Uint8Array(21);
  cabeca.set(sal, 0);
  new DataView(cabeca.buffer).setUint32(16, 4096);
  cabeca[20] = minhaPublica.length;
  return juntar(cabeca, minhaPublica, cifrado);
}

/* Manda para um aparelho. Devolve o codigo do servico de entrega: 201 e
   entregue; 404 e 410 querem dizer que o aparelho nao existe mais. */
export async function mandar(env, aparelho, mensagem, opcoes = {}) {
  if (!aparelho || !enderecoOk(aparelho.endpoint)) return { status: 0, erro: "ENDERECO" };
  const autorizacao = await assinatura(env, aparelho.endpoint);
  if (!autorizacao) return { status: 0, erro: "SEM_CHAVE" };
  const corpo = await cifrar(texto.encode(JSON.stringify(mensagem)), aparelho.p256dh, aparelho.auth);
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), 8000);
  try {
    const r = await fetch(aparelho.endpoint, {
      method: "POST",
      headers: {
        authorization: autorizacao,
        "content-encoding": "aes128gcm",
        "content-type": "application/octet-stream",
        ttl: String(opcoes.ttl || 86400),
        urgency: "high"
      },
      body: corpo,
      redirect: "manual",
      signal: controle.signal
    });
    try { await r.arrayBuffer(); } catch (e) { /* so para fechar a conexao */ }
    return { status: r.status };
  } catch (e) {
    return { status: 0, erro: "SEM_RESPOSTA" };
  } finally {
    clearTimeout(relogio);
  }
}

export function sumiu(status) {
  return status === 404 || status === 410;
}

/* O texto da notificacao de um pedido. Curto, porque o celular corta: quem
   pediu no titulo, quantas pecas e o total na primeira linha, e as pecas
   embaixo. A foto da primeira peca vai junto (o Android mostra grande). */
export function avisoDoPedido(r, cliente, enderecos) {
  const itens = Array.isArray(r && r.itens) ? r.itens : [];
  const nome = String((cliente && cliente.nome) || "").trim().split(/\s+/).slice(0, 2).join(" ").slice(0, 40);
  let pecas = 0;
  itens.forEach((i) => { pecas += Math.max(0, Number(i.quantidade) || 0); });
  const comPreco = itens.some((i) => i.exibir_preco);
  const total = Number(r && r.total) || 0;
  const linhas = [
    (pecas === 1 ? "1 peça" : pecas + " peças") +
      (comPreco && total > 0 ? " · " + dinheiro(total) : "")
  ];
  itens.slice(0, 3).forEach((i) => {
    const q = Math.max(0, Math.round(Number(i.quantidade) || 0));
    const ficha = [String(i.cor || "").trim(), String(i.tamanho || "").trim()].filter(Boolean).join(" · ");
    linhas.push((q > 1 ? q + "x " : "") + String(i.nome || "").trim().slice(0, 50) + (ficha ? " · " + ficha : ""));
  });
  if (itens.length > 3) linhas.push(itens.length - 3 === 1 ? "e mais 1 item" : "e mais " + (itens.length - 3) + " itens");
  const comFoto = itens.find((i) => i.tem_foto && /^[0-9a-f-]{36}$/i.test(String(i.produto_id || "")));
  const aviso = {
    titulo: nome ? "Pedido novo de " + nome : "Pedido novo no site",
    texto: linhas.join("\n"),
    link: enderecos.pedido,
    marca: "pedido-" + String((r && r.codigo) || "").slice(0, 32)
  };
  if (comFoto) {
    /* a foto da cor que o cliente escolheu, quando a loja marcou uma */
    const cor = chaveDaCor(comFoto.cor);
    aviso.imagem = enderecos.loja + "/imagem/" + String(comFoto.produto_id).toLowerCase() +
      (cor ? "/cor/" + encodeURIComponent(cor) : "/0");
  }
  return aviso;
}

export const AVISO_DE_TESTE = {
  titulo: "Aviso de pedido ligado",
  texto: "Tudo certo. Cada pedido novo do site vai chegar assim neste aparelho.",
  marca: "teste"
};
