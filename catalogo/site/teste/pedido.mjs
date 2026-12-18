/* O link que vai junto do pedido no WhatsApp: finaliza uma sacola de verdade,
   abre o link e confere se a loja consegue separar as pecas so olhando a
   pagina (foto, cor, tamanho, quantidade, valor), no computador e no celular,
   e se nada do sistema aparece para quem abre. */
import { createRequire } from "node:module";
const exigir = createRequire(import.meta.url);
const { chromium } = exigir("playwright");

const RAIZ = process.env.RAIZ || "http://localhost:8802";
const SITE = RAIZ + "/av-representacoes";
const RAIZ_PROPRIA = process.env.RAIZ_PROPRIA || "http://localhost:8812";
const PASTA = "/tmp/claude-0/s/156281188367/scratchpad/catalogo";
const BATOM = "933787d3-1359-4426-b06d-a7825eab8b7b";
const CAMISETA = "0c4e3f21-5d7a-4b88-9f10-2a6c8e4d1b33";

const resultados = [];
function marcar(nome, passou, detalhe) {
  resultados.push({ nome, passou, detalhe });
  console.log((passou ? "OK   " : "FALHA") + " | " + nome + (detalhe ? " | " + detalhe : ""));
}

async function finalizarPelaApi(raiz, corpo) {
  const r = await fetch(raiz + "/api/finalizar", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo)
  });
  const d = await r.json();
  const texto = d.url_whatsapp ? decodeURIComponent(d.url_whatsapp.split("?text=")[1] || "") : "";
  const link = (texto.match(/https?:\/\/\S+\/pedido\/[A-Za-z0-9_-]+/) || [""])[0];
  return { d, texto, link };
}

const navegador = await chromium.launch();
const erros = [];
const bloqueios = [];

/* ---------- 1. finalizar no navegador, como o cliente faz ---------- */
let ctx = await navegador.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
let p = await ctx.newPage();
p.on("pageerror", (e) => erros.push("computador: " + e.message));
p.on("console", (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) bloqueios.push(m.text()); });
await p.goto(SITE, { waitUntil: "networkidle" });
await p.evaluate(([batom, camiseta]) => {
  localStorage.setItem("av-sacola:av-representacoes", JSON.stringify([
    { produto_id: camiseta, variacao: "azul|m", quantidade: 2, nome: "Camiseta Listrada" },
    { produto_id: batom, variacao: "", quantidade: 1, nome: "Batom" }
  ]));
}, [BATOM, CAMISETA]);
await p.goto(SITE + "/sacola", { waitUntil: "networkidle" });
let paraOnde = "";
await p.route("https://wa.me/**", (rota) => { paraOnde = rota.request().url(); return rota.abort(); });
const pedidoFeito = p.waitForRequest((r) => r.url().endsWith("/api/finalizar"));
await p.click("[data-finalizar]");
const pedidoDoNavegador = await pedidoFeito;
await p.waitForTimeout(600);
await p.unroute("https://wa.me/**");
const corpoEnviado = JSON.parse(pedidoDoNavegador.postData() || "{}");
marcar("o navegador manda uma chave sorteada para esta sacola", /^[a-f0-9]{24}$/.test(corpoEnviado.chave || ""), corpoEnviado.chave);

const texto = decodeURIComponent(paraOnde.split("?text=")[1] || "");
const link = (texto.match(/https?:\/\/\S+\/pedido\/[A-Za-z0-9_-]+/) || [""])[0];
marcar("a mensagem termina so com o link, sem rotulo", !!link && texto.endsWith("\n\n" + link) && !/Fotos de cada/.test(texto), JSON.stringify(texto.slice(-120)));
marcar("o link e do endereco da loja, com codigo sorteado", new RegExp("^" + SITE + "/pedido/[A-Za-z0-9_-]{16,32}$").test(link), link);
marcar("a mensagem continua com as pecas e o total", /\*Total: R\$ 119,80\* \(3 peças\)/.test(texto), JSON.stringify(texto.split("\n").slice(0, 12)));
/* No celular da loja: cada peca num bloco, nome em negrito, cor e tamanho
   numa linha, quantidade e valor na outra, uma linha em branco entre pecas. */
const blocos = texto.split("\n\n");
marcar("abre dizendo o que e, como gente", blocos[0] === "Oi! Quero fazer este pedido pelo catálogo:", blocos[0]);
marcar("a camiseta num bloco so dela, com cor e tamanho rotulados",
  blocos[1] === "*1. Camiseta Listrada*\nCor: Azul · Tamanho: M\nQuantidade: 2 · R$ 99,80", JSON.stringify(blocos[1]));
marcar("peca sem cor nem tamanho nao deixa linha vazia",
  blocos[2] === "*2. Batom*\nQuantidade: 1 · R$ 20,00", JSON.stringify(blocos[2]));
marcar("o total em negrito, com o numero de pecas", blocos[3] === "*Total: R$ 119,80* (3 peças)", JSON.stringify(blocos[3]));
marcar("e logo depois o link, sozinho", blocos.length === 5 && blocos[4] === link, JSON.stringify(blocos.slice(4)));
marcar("a mensagem nao mostra nada do sistema", !texto.includes(BATOM) && !texto.includes(CAMISETA) && !/n[ºo°] ?\d|#\d|c[oó]digo|SKU/i.test(texto), "sem id, numero ou codigo escrito");
await p.goto(SITE, { waitUntil: "networkidle" });
const sacolaDepois = await p.evaluate(() => [localStorage.getItem("av-sacola:av-representacoes"), localStorage.getItem("av-sacola:av-representacoes:pedido")]);
marcar("depois de enviar, a sacola e a chave saem do aparelho", sacolaDepois[0] === null && sacolaDepois[1] === null, JSON.stringify(sacolaDepois));

/* ---------- 2. abrir o link, como a loja faz ---------- */
const resposta = await fetch(link);
const html = await resposta.text();
marcar("o link abre (200)", resposta.status === 200, String(resposta.status));
marcar("fora da busca do Google (cabecalho e meta)", /noindex/.test(resposta.headers.get("x-robots-tag") || "") &&
  /<head>[\s\S]*<meta name="robots" content="noindex, nofollow">[\s\S]*<\/head>/.test(html), resposta.headers.get("x-robots-tag"));
marcar("nao fica guardado em cache", /no-store/.test(resposta.headers.get("cache-control") || ""), resposta.headers.get("cache-control"));
const og = (prop) => ((html.match(new RegExp(`<meta property="${prop}" content="([^"]*)"`)) || [])[1] || "");
marcar("previa do WhatsApp: titulo com as pecas e a loja", og("og:title") === "Pedido com 3 peças — AV Representações", og("og:title"));
marcar("previa do WhatsApp: foto da primeira peca com foto, endereco completo", og("og:image") === SITE + "/imagem/" + BATOM + "/0", og("og:image"));
marcar("previa do WhatsApp: resumo com cor, tamanho e total", og("og:description") === "2x Camiseta Listrada (Azul, M) · 1x Batom. Total R$ 119,80", og("og:description"));

await p.goto(link, { waitUntil: "networkidle" });
const vista = await p.evaluate(() => {
  const itens = [...document.querySelectorAll(".pedido-item")].map((li) => ({
    nome: li.querySelector("h2").textContent.trim(),
    ficha: [...li.querySelectorAll(".pedido-ficha div")].map((d) => d.querySelector("dt").textContent.trim() + "=" + d.querySelector("dd").textContent.trim()).join(" | "),
    valor: (li.querySelector(".pedido-valor") || { textContent: "" }).textContent.replace(/\s+/g, " ").trim(),
    foto: (() => { const i = li.querySelector(".pedido-foto img"); return i ? { ok: i.complete && i.naturalWidth > 0, src: i.getAttribute("src"), alt: i.alt } : null; })(),
    semFoto: !!li.querySelector(".sem-foto"),
    linkPeca: (li.querySelector("a.pedido-foto") || { href: "" }).href
  }));
  return {
    titulo: document.querySelector(".pedido h1").textContent.trim(),
    quando: (document.querySelector(".pedido-quando") || { textContent: "" }).textContent.trim(),
    total: (document.querySelector(".pedido-total") || { textContent: "" }).textContent.replace(/\s+/g, " ").trim(),
    itens,
    temMenu: !!document.querySelector(".topo .menu, [data-busca], [data-ir-sacola]"),
    texto: document.body.innerText,
    rolaLado: document.documentElement.scrollWidth - document.documentElement.clientWidth
  };
});
marcar("titulo diz quantas pecas tem", vista.titulo === "Pedido com 3 peças", vista.titulo);
marcar("mostra quando o pedido foi feito, no horario da loja", /^Pedido feito em \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}$/.test(vista.quando), vista.quando);
marcar("as duas pecas aparecem, na ordem da sacola", vista.itens.map((i) => i.nome).join(",") === "Camiseta Listrada,Batom", vista.itens.map((i) => i.nome).join(","));
marcar("camiseta: cor, tamanho e quantidade", vista.itens[0] && vista.itens[0].ficha === "Cor=Azul | Tamanho=M | Quantidade=2", vista.itens[0] && vista.itens[0].ficha);
marcar("batom: so a quantidade, sem linha vazia de cor ou tamanho", vista.itens[1] && vista.itens[1].ficha === "Quantidade=1", vista.itens[1] && vista.itens[1].ficha);
marcar("valor de cada peca: unidade e subtotal", vista.itens[0] && vista.itens[0].valor === "2 × R$ 49,90 R$ 99,80" && vista.itens[1].valor === "R$ 20,00", vista.itens.map((i) => i.valor).join(" / "));
marcar("total do pedido", vista.total === "Total R$ 119,80", vista.total);
marcar("foto do batom carregou de verdade, com o nome no alt", !!(vista.itens[1] && vista.itens[1].foto && vista.itens[1].foto.ok && vista.itens[1].foto.alt === "Batom"), JSON.stringify(vista.itens[1] && vista.itens[1].foto));
marcar("peca sem foto mostra o quadro de sem foto, sem imagem quebrada", !!(vista.itens[0] && vista.itens[0].foto === null && vista.itens[0].semFoto), "");
marcar("tocar na foto abre a peca no catalogo", vista.itens[1] && vista.itens[1].linkPeca === SITE + "/produto/" + BATOM, vista.itens[1] && vista.itens[1].linkPeca);
marcar("topo so com a marca, sem menu, busca ou sacola", !vista.temMenu, "");
marcar("nada do sistema na pagina", !vista.texto.includes(BATOM) && !vista.texto.includes(CAMISETA) && !/c[oó]digo|SKU|n[ºo°] ?\d/i.test(vista.texto), "");
marcar("computador sem rolagem lateral", vista.rolaLado === 0, vista.rolaLado + "px");
await p.screenshot({ path: PASTA + "-pedido-pc.png", fullPage: true });

/* ---------- 3. celular ---------- */
const cel = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const pc = await cel.newPage();
pc.on("pageerror", (e) => erros.push("celular: " + e.message));
pc.on("console", (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) bloqueios.push(m.text()); });
await pc.goto(link, { waitUntil: "networkidle" });
const vc = await pc.evaluate(() => {
  const li = document.querySelector(".pedido-item");
  const foto = li.querySelector(".pedido-foto").getBoundingClientRect();
  const info = li.querySelector(".pedido-info").getBoundingClientRect();
  const dd = li.querySelector(".pedido-ficha dd");
  return {
    rolaLado: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    fotoLargura: Math.round(foto.width), lado: info.left >= foto.right - 1, ddFonte: parseFloat(getComputedStyle(dd).fontSize)
  };
});
marcar("celular sem rolagem lateral", vc.rolaLado === 0, vc.rolaLado + "px");
marcar("celular: foto ao lado da ficha, com bom tamanho", vc.lado && vc.fotoLargura >= 130, `foto ${vc.fotoLargura}px`);
marcar("celular: cor, tamanho e quantidade em letra grande", vc.ddFonte >= 16, vc.ddFonte + "px");
await pc.screenshot({ path: PASTA + "-pedido-celular.png", fullPage: true });

/* ---------- 4. pedido repetido, pedido de outra pessoa ---------- */
const sacola = [{ produto_id: BATOM, variacao: "", quantidade: 1 }];
const a1 = await finalizarPelaApi(SITE, { itens: sacola, chave: "aaaaaaaaaaaaaaaaaaaaaaaa" });
const a2 = await finalizarPelaApi(SITE, { itens: sacola, chave: "aaaaaaaaaaaaaaaaaaaaaaaa" });
const b1 = await finalizarPelaApi(SITE, { itens: sacola, chave: "bbbbbbbbbbbbbbbbbbbbbbbb" });
marcar("apertar de novo a mesma sacola nao duplica (mesmo link)", !!a1.link && a1.link === a2.link, a1.link.slice(-16) + " = " + a2.link.slice(-16));
marcar("outra pessoa com a mesma sacola ganha outro pedido", !!b1.link && b1.link !== a1.link, b1.link.slice(-16));
const v1 = await finalizarPelaApi(SITE, { itens: sacola });
const v2 = await finalizarPelaApi(SITE, { itens: sacola });
marcar("navegador antigo, sem chave, continua funcionando e sem duplicar", !!v1.link && v1.link === v2.link, v1.link.slice(-16));

/* ---------- 5. links errados ---------- */
const codigoBom = link.split("/pedido/")[1];
const testes = [
  ["codigo que nao existe", SITE + "/pedido/AAAAAAAAAAAAAAAA", 404],
  ["codigo curto demais", SITE + "/pedido/abc", 404],
  ["codigo com caractere estranho", SITE + "/pedido/" + encodeURIComponent("AAAAAAAAAAAAAAA'"), 404],
  ["pedaco a mais no caminho", SITE + "/pedido/" + codigoBom + "/x", 404],
  ["sem codigo", SITE + "/pedido", 404],
  ["codigo certo em outra loja", RAIZ + "/outra-loja/pedido/" + codigoBom, 404]
];
for (const [nome, endereco, esperado] of testes) {
  const r = await fetch(endereco);
  const corpo = await r.text();
  marcar("link errado: " + nome, r.status === esperado && !corpo.includes("pedido-item"), String(r.status));
}

/* ---------- 6. loja com dominio proprio (como a Fashion Kids) ---------- */
const proprio = await finalizarPelaApi(RAIZ_PROPRIA, { itens: sacola, chave: "cccccccccccccccccccccccc" });
marcar("dominio proprio: link sem o nome da loja no caminho", new RegExp("^" + RAIZ_PROPRIA + "/pedido/[A-Za-z0-9_-]{16,32}$").test(proprio.link), proprio.link);
const rp = await fetch(proprio.link);
const hp = await rp.text();
marcar("dominio proprio: o link abre com a foto certa", rp.status === 200 && hp.includes(`src="/imagem/${BATOM}/0"`) && hp.includes(`content="${RAIZ_PROPRIA}/imagem/${BATOM}/0"`), String(rp.status));

marcar("nenhum bloqueio de seguranca da pagina (CSP)", bloqueios.length === 0, bloqueios.slice(0, 2).join(" | ") || "nenhum");
marcar("nenhum erro de JavaScript", erros.length === 0, erros.join(" | ") || "nenhum");

await navegador.close();
const falhas = resultados.filter((r) => !r.passou).length;
console.log("\n" + (resultados.length - falhas) + " de " + resultados.length + " conferencias passaram");
process.exit(falhas ? 1 : 0);
