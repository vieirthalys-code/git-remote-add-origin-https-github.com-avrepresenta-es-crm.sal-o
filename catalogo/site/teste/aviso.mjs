/* Aviso de pedido no celular da loja, de ponta a ponta, sem navegador.

   Faz o papel do celular: cria as chaves de um aparelho, deixa o site mandar
   o aviso para um servico de entrega de mentira e abre a mensagem cifrada com
   a chave do aparelho (com o node:crypto, outro caminho que nao o do site).
   Confere tambem a assinatura da AV, o pedido repetido, o aparelho que sumiu e
   o teste pedido pelo CRM.

   Uso: node montar-teste.mjs && node teste/aviso.mjs */
import crypto from "node:crypto";

let total = 0, passou = 0;
function marcar(nome, ok, detalhe) {
  total++; if (ok) passou++;
  console.log((ok ? "OK   " : "FALHA") + " | " + nome + (!ok && detalhe ? " | " + detalhe : ""));
}

const b64u = (b) => Buffer.from(b).toString("base64url");

/* A chave da AV, so para o teste. */
const { privateKey: vapidPriv } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = vapidPriv.export({ format: "jwk" });
const publicaDaAv = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, "base64url"), Buffer.from(jwk.y, "base64url")]);

/* Dois aparelhos: um que recebe e um que ja nao existe mais. */
function aparelho(endpoint) {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return { endpoint, ecdh, authBytes: auth, p256dh: b64u(ecdh.getPublicKey()), auth: b64u(auth) };
}
const celular = aparelho("https://fcm.googleapis.com/fcm/send/celular-da-loja-123456789");
const velho = aparelho("https://web.push.apple.com/aparelho-que-sumiu-987654321");
globalThis.AVISOS_DE_TESTE = [celular, velho].map((a) => ({ endpoint: a.endpoint, p256dh: a.p256dh, auth: a.auth }));
globalThis.WHATSAPP_DE_TESTE = "5511999999999";

/* RFC 8291 do lado do aparelho. */
function abrir(corpo, quem) {
  const sal = corpo.subarray(0, 16);
  const rs = corpo.readUInt32BE(16);
  const idlen = corpo[20];
  const doServidor = corpo.subarray(21, 21 + idlen);
  const cifrado = corpo.subarray(21 + idlen);
  const comum = quem.ecdh.computeSecret(doServidor);
  const info = Buffer.concat([Buffer.from("WebPush: info\0"), quem.ecdh.getPublicKey(), doServidor]);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", comum, quem.authBytes, info, 32));
  const cek = Buffer.from(crypto.hkdfSync("sha256", ikm, sal, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(crypto.hkdfSync("sha256", ikm, sal, Buffer.from("Content-Encoding: nonce\0"), 12));
  const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(cifrado.subarray(cifrado.length - 16));
  const claro = Buffer.concat([d.update(cifrado.subarray(0, cifrado.length - 16)), d.final()]);
  if (claro[claro.length - 1] !== 2) throw new Error("sem o delimitador do ultimo registro");
  return { rs, idlen, texto: claro.subarray(0, claro.length - 1).toString("utf8") };
}

/* O servico de entrega de mentira. */
const entregas = [];
const fetchDeVerdade = globalThis.fetch;
globalThis.fetch = async (alvo, opcoes = {}) => {
  const u = typeof alvo === "string" ? alvo : alvo.url;
  if (/^https:\/\/(fcm\.googleapis\.com|web\.push\.apple\.com)\//.test(u)) {
    const cab = new Headers(opcoes.headers || {});
    entregas.push({ url: u, cab, corpo: Buffer.from(opcoes.body) });
    return new Response("", { status: u === velho.endpoint ? 410 : 201 });
  }
  if (/^https?:\/\//.test(u) && !/localhost/.test(u)) throw new Error("o teste nao deixa sair para " + u);
  return fetchDeVerdade(alvo, opcoes);
};

const { default: worker } = await import("../pronto/worker-de-teste.js");
const ambiente = { LOJA_PADRAO: "av-representacoes", BANCO_URL: "finge://local", AVISO_CHAVE: JSON.stringify(jwk) };

async function chamar(url, corpo, env = ambiente) {
  const espera = [];
  const r = await worker.fetch(new Request(url, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo)
  }), env, { waitUntil: (p) => espera.push(p) });
  const dado = await r.json().catch(() => null);
  await Promise.allSettled(espera);
  return { status: r.status, dado };
}

const BATOM = "933787d3-1359-4426-b06d-a7825eab8b7b";
const CAMISETA = "0c4e3f21-5d7a-4b88-9f10-2a6c8e4d1b33";
globalThis.PRODUTO_COM_VARIACOES = true;
const SITE = "https://catalogo.avtecnologias.com.br/av-representacoes";

/* ---------- 1. pedido novo avisa o celular ---------- */
const sacola = {
  itens: [
    { produto_id: CAMISETA, variacao: "azul|m", quantidade: 2 },
    { produto_id: BATOM, variacao: "", quantidade: 1 }
  ],
  nome: "Maria Aparecida Souza", observacao: "", chave: "abc123abc123abc123abc123"
};
const r1 = await chamar(SITE + "/api/finalizar", sacola);
marcar("o pedido continua indo para o WhatsApp", r1.dado && r1.dado.ok && /^https:\/\/wa\.me\//.test(r1.dado.url_whatsapp || ""), JSON.stringify(r1.dado));
marcar("mandou para os dois aparelhos", entregas.length === 2, entregas.map((e) => e.url).join(", "));
const paraCelular = entregas.find((e) => e.url === celular.endpoint);
let aviso = null;
try { aviso = JSON.parse(abrir(paraCelular.corpo, celular).texto); } catch (e) { marcar("o celular abre a mensagem", false, e.message); }
if (aviso) marcar("o celular abre a mensagem", true);
const pedidoLink = decodeURIComponent((r1.dado.url_whatsapp.split("?text=")[1] || "")).match(/https:\/\/\S+\/pedido\/[A-Za-z0-9_-]+/);
marcar("titulo com o nome de quem pediu", aviso && aviso.titulo === "Pedido novo de Maria Aparecida", aviso && aviso.titulo);
marcar("primeira linha: pecas e total", aviso && aviso.texto.split("\n")[0] === "3 peças · R$ 119,80", aviso && JSON.stringify(aviso.texto));
marcar("cada peca com cor e tamanho", aviso && aviso.texto.split("\n")[1] === "2x Camiseta Listrada · Azul · M" && aviso.texto.split("\n")[2] === "Batom", aviso && JSON.stringify(aviso.texto));
marcar("tocar abre o mesmo pedido com fotos do WhatsApp", aviso && pedidoLink && aviso.link === pedidoLink[0], aviso && aviso.link);
marcar("vai a foto da primeira peca com foto", aviso && /^https:\/\/catalogo\.avtecnologias\.com\.br\/av-representacoes\/imagem\/[0-9a-f-]{36}\/0$/.test(aviso.imagem || ""), aviso && aviso.imagem);
marcar("nada de codigo de sistema no texto", aviso && !/[0-9a-f]{8}-[0-9a-f]{4}|SKU|ID/.test(aviso.titulo + aviso.texto), aviso && aviso.texto);

/* ---------- 2. o que vai para o servico de entrega ---------- */
const cab = paraCelular.cab;
marcar("cifrado em aes128gcm", cab.get("content-encoding") === "aes128gcm" && cab.get("content-type") === "application/octet-stream");
marcar("guarda por um dia se o celular estiver desligado", cab.get("ttl") === "86400");
marcar("entrega com prioridade alta", cab.get("urgency") === "high");
const vapid = /^vapid t=([^,]+), k=([A-Za-z0-9_-]+)$/.exec(cab.get("authorization") || "");
marcar("assinatura VAPID no formato certo", !!vapid, cab.get("authorization"));
if (vapid) {
  const [h, c, s] = vapid[1].split(".");
  const cabeca = JSON.parse(Buffer.from(h, "base64url"));
  const claims = JSON.parse(Buffer.from(c, "base64url"));
  marcar("a chave publica e a da AV", vapid[2] === b64u(publicaDaAv), vapid[2]);
  marcar("JWT ES256", cabeca.alg === "ES256" && cabeca.typ === "JWT", JSON.stringify(cabeca));
  marcar("aud e o servico de entrega", claims.aud === "https://fcm.googleapis.com", claims.aud);
  marcar("sub e o site, nao um e-mail", claims.sub === "https://catalogo.avtecnologias.com.br", claims.sub);
  const agora = Math.floor(Date.now() / 1000);
  marcar("vale menos de 24 horas", claims.exp > agora && claims.exp <= agora + 24 * 3600, String(claims.exp - agora));
  const publicaObj = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y }, format: "jwk" });
  const confere = crypto.verify("sha256", Buffer.from(h + "." + c), { key: publicaObj, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url"));
  marcar("a assinatura confere com a chave da AV", confere);
}
const aberto = abrir(paraCelular.corpo, celular);
marcar("cabecalho do registro: rs 4096 e chave de 65 bytes", aberto.rs === 4096 && aberto.idlen === 65);
marcar("mensagem pequena (cabe folgado nos 4 KB)", paraCelular.corpo.length < 1500, String(paraCelular.corpo.length));
const outro = entregas.find((e) => e.url === velho.endpoint);
let celularAbreDoOutro = true;
try { abrir(outro.corpo, celular); } catch (e) { celularAbreDoOutro = false; }
marcar("um aparelho nao abre a mensagem do outro", !celularAbreDoOutro);

/* ---------- 3. aparelho que sumiu sai da lista ---------- */
marcar("aparelho que respondeu 410 sai da lista", globalThis.AVISOS_FALSOS.sumiram.includes(velho.endpoint) && !globalThis.AVISOS_FALSOS.sumiram.includes(celular.endpoint), JSON.stringify(globalThis.AVISOS_FALSOS.sumiram));

/* ---------- 4. o mesmo pedido de novo nao avisa outra vez ---------- */
const antes = entregas.length;
const r2 = await chamar(SITE + "/api/finalizar", sacola);
marcar("apertar Finalizar de novo continua funcionando", r2.dado && r2.dado.ok);
marcar("e nao avisa de novo", entregas.length === antes, String(entregas.length - antes));

/* ---------- 5. pedido de outra pessoa avisa, so para quem ficou ---------- */
const r3 = await chamar(SITE + "/api/finalizar", { itens: [{ produto_id: BATOM, variacao: "", quantidade: 1 }], nome: "", observacao: "", chave: "zzz999zzz999zzz999zzz999" });
const novas = entregas.slice(antes);
marcar("outro pedido avisa so o aparelho que ainda existe", r3.dado && r3.dado.ok && novas.length === 1 && novas[0].url === celular.endpoint, novas.map((e) => e.url).join(", "));
let a3 = null; try { a3 = JSON.parse(abrir(novas[0].corpo, celular).texto); } catch (e) {}
marcar("sem nome, o titulo fica generico", a3 && a3.titulo === "Pedido novo no site" && a3.texto === "1 peça · R$ 20,00\nBatom", a3 && JSON.stringify(a3));

/* ---------- 6. sem a chave da AV, nada de aviso e o pedido segue ---------- */
const semChave = Object.assign({}, ambiente); delete semChave.AVISO_CHAVE;
const antes2 = entregas.length;
const r4 = await chamar(SITE + "/api/finalizar", { itens: [{ produto_id: BATOM, variacao: "", quantidade: 2 }], nome: "", observacao: "", chave: "semchavesemchavesemchave" }, semChave);
marcar("sem a chave, o pedido segue normal", r4.dado && r4.dado.ok);
marcar("sem a chave, nenhum aviso sai", entregas.length === antes2);

/* ---------- 7. o teste pedido pelo CRM ---------- */
const antes3 = entregas.length;
const t1 = await chamar("https://avisos.interno/teste", { endpoint: celular.endpoint });
marcar("teste pelo CRM chega", t1.dado && t1.dado.ok === true && entregas.length === antes3 + 1, JSON.stringify(t1.dado));
let at = null; try { at = JSON.parse(abrir(entregas[entregas.length - 1].corpo, celular).texto); } catch (e) {}
marcar("texto do teste", at && at.titulo === "Aviso de pedido ligado" && /Cada pedido novo/.test(at.texto), at && JSON.stringify(at));
marcar("teste guarda so 10 minutos", entregas[entregas.length - 1].cab.get("ttl") === "600");
const t2 = await chamar("https://avisos.interno/teste", { endpoint: celular.endpoint });
marcar("dois testes seguidos: pede para esperar", t2.dado && t2.dado.erro === "ESPERE", JSON.stringify(t2.dado));
const t3 = await chamar("https://avisos.interno/teste", { endpoint: "https://evil.example.com/push/abcdefghijklmnopqrstuvwxyz" });
marcar("endereco estranho nao e chamado", t3.dado && t3.dado.erro === "APARELHO_DESLIGADO" && entregas.length === antes3 + 1, JSON.stringify(t3.dado));
const t4 = await chamar("https://catalogo.avtecnologias.com.br/teste", { endpoint: celular.endpoint });
marcar("pelo endereco publico o teste nao existe", t4.status === 404 && entregas.length === antes3 + 1, String(t4.status));

console.log("\n" + passou + " de " + total + " conferencias passaram");
process.exit(passou === total ? 0 : 1);
