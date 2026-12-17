/* Confere o logo da loja no cabecalho e no rodape, e o botao da sacola que
   acompanha a rolagem.

   Como rodar:
     node montar-teste.mjs
     WHATSAPP_DE_TESTE=5511999999999 LOGO_DE_TESTE="$(cat caminho/do/logo-uri.txt)" \
       PORTA=8801 node teste/servidor.mjs &
     PORTA=8798 node teste/servidor.mjs &                 # a mesma loja, sem logo
     node teste/marca-e-carrinho.mjs
*/
import { createRequire } from "node:module";
const exigir = createRequire(import.meta.url);
const { chromium } = exigir("playwright");

const COM = process.env.COM || "http://localhost:8801/av-representacoes";
const SEM = process.env.SEM || "http://localhost:8798/av-representacoes";
const PECA = "933787d3-1359-4426-b06d-a7825eab8b7b";
const CHAVE = "av-sacola:av-representacoes";

const resultados = [];
function marcar(nome, passou, detalhe) {
  resultados.push(passou);
  console.log((passou ? "OK   " : "FALHA") + " | " + nome + (detalhe ? " | " + detalhe : ""));
}

const navegador = await chromium.launch();
const erros = [];

/* ---------- a imagem vem por endereco proprio, nao dentro da pagina ---------- */
const html = await (await fetch(COM)).text();
const achou = /\/marca\/logo\?v=([a-z0-9]+)/.exec(html);
marcar("a pagina aponta para o endereco do logo", !!achou, achou ? achou[0] : "nao achei");
marcar("a pagina nao carrega o logo inteiro dentro dela", !/data:image\/png;base64/.test(html),
  "tamanho da pagina: " + html.length + " caracteres");

const foto = await fetch(COM + "/marca/logo?v=" + (achou ? achou[1] : ""));
const bytes = new Uint8Array(await foto.arrayBuffer());
marcar("o endereco do logo devolve a imagem", foto.status === 200 && foto.headers.get("content-type") === "image/png" && bytes.length > 2000,
  foto.status + " " + foto.headers.get("content-type") + " " + bytes.length + " bytes");
marcar("o navegador pode guardar a imagem por muito tempo", /max-age=31536000/.test(foto.headers.get("cache-control") || ""),
  foto.headers.get("cache-control"));
marcar("pedir um banner que a loja nao tem da 404", (await fetch(COM + "/marca/banner")).status === 404);
marcar("pedir outra coisa em /marca nao abre nada", (await fetch(COM + "/marca/qualquer-coisa")).status === 404);

/* ---------- loja sem logo ---------- */
const semLogo = await (await fetch(SEM)).text();
marcar("loja sem logo nao mostra imagem nenhuma", !/logo-topo|rodape-marca/.test(semLogo));
marcar("loja sem logo continua com o nome no topo", /class="marca-nome">AV Representa/.test(semLogo));

/* ---------- no navegador ---------- */
async function abrir(largura) {
  const ctx = await navegador.newContext({ viewport: { width: largura, height: 820 }, deviceScaleFactor: 1 });
  const pag = await ctx.newPage();
  pag.on("pageerror", (e) => erros.push(largura + "px: " + e.message));
  return { ctx, pag };
}

const { ctx, pag } = await abrir(1280);
await pag.goto(COM, { waitUntil: "networkidle" });

const imagens = await pag.evaluate(() => {
  const t = document.querySelector(".logo-topo");
  const r = document.querySelector(".rodape-marca img");
  const medir = (el) => el ? { largura: Math.round(el.getBoundingClientRect().width), altura: Math.round(el.getBoundingClientRect().height), carregou: el.naturalWidth > 0 } : null;
  return { topo: medir(t), rodape: medir(r) };
});
marcar("o logo aparece no cabecalho", !!imagens.topo && imagens.topo.carregou && imagens.topo.altura >= 40,
  JSON.stringify(imagens.topo));
marcar("o logo aparece no rodape, maior", !!imagens.rodape && imagens.rodape.carregou && imagens.rodape.altura > imagens.topo.altura,
  JSON.stringify(imagens.rodape));

const vazia = await pag.evaluate(() => ({
  carrinho: document.querySelector("[data-carrinho]").hasAttribute("hidden"),
  conta: document.querySelector(".botao-sacola .conta-sacola").hasAttribute("hidden"),
  classe: document.body.className
}));
marcar("com a sacola vazia o botao nao aparece", vazia.carrinho === true && vazia.conta === true && vazia.classe === "",
  JSON.stringify(vazia));

/* guarda uma peca pelo caminho de verdade: pagina do produto, botao Adicionar */
await pag.goto(COM + "/produto/" + PECA, { waitUntil: "networkidle" });
await pag.click("[data-guardar]");
await pag.waitForTimeout(500);
const cheia = await pag.evaluate(() => {
  const c = document.querySelector("[data-carrinho]");
  return {
    aparece: !c.hasAttribute("hidden"),
    texto: c.innerText.replace(/\s+/g, " ").trim(),
    endereco: c.getAttribute("href"),
    noTopo: document.querySelector(".botao-sacola").innerText.replace(/\s+/g, " ").trim(),
    folgaNoRodape: getComputedStyle(document.querySelector(".creditos")).paddingBottom
  };
});
marcar("guardou e o botao apareceu com a conta", cheia.aparece && /Ver a sacola 1/.test(cheia.texto), JSON.stringify(cheia.texto));
marcar("o topo tambem contou", /Sacola 1/.test(cheia.noTopo), cheia.noTopo);
marcar("o rodape abriu folga para o botao nao tapar", parseFloat(cheia.folgaNoRodape) > 60, cheia.folgaNoRodape);

await pag.click("[data-carrinho]");
await pag.waitForTimeout(800);
const naSacola = await pag.evaluate(() => ({
  endereco: location.pathname,
  itens: document.querySelectorAll(".item").length,
  finalizar: !!document.querySelector("[data-finalizar]"),
  travado: (document.querySelector("[data-finalizar]") || {}).disabled,
  temCarrinho: !!document.querySelector("[data-carrinho]")
}));
marcar("clicar no botao leva para a sacola", /\/sacola$/.test(naSacola.endereco) && naSacola.itens === 1, JSON.stringify(naSacola));
marcar("na sacola da para finalizar e o botao flutuante sai de cena", naSacola.finalizar && naSacola.travado === false && naSacola.temCarrinho === false,
  JSON.stringify(naSacola));
await ctx.close();

/* ---------- celular ---------- */
const cel = await abrir(400);
await cel.pag.goto(COM, { waitUntil: "networkidle" });
await cel.pag.evaluate((c) => localStorage.setItem(c, JSON.stringify([{ produto_id: "933787d3-1359-4426-b06d-a7825eab8b7b", variacao: "", quantidade: 2 }])), CHAVE);
await cel.pag.goto(COM, { waitUntil: "networkidle" });
await cel.pag.waitForTimeout(400);
const medida = await cel.pag.evaluate(() => {
  const d = document.documentElement;
  const c = document.querySelector("[data-carrinho]").getBoundingClientRect();
  return {
    rolaLado: Math.max(0, d.scrollWidth - d.clientWidth),
    estoura: [...document.querySelectorAll("body *")].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && (r.left < -1 || r.right > d.clientWidth + 1);
    }).length,
    dentroDaTela: c.left >= 0 && c.right <= d.clientWidth + 1 && c.bottom <= window.innerHeight + 1,
    alturaDoBotao: Math.round(c.height)
  };
});
marcar("no celular nada escapa para o lado", medida.rolaLado === 0 && medida.estoura === 0,
  `rola ${medida.rolaLado}px, estouram ${medida.estoura}`);
marcar("o botao fica dentro da tela e da para apertar", medida.dentroDaTela && medida.alturaDoBotao >= 44,
  JSON.stringify(medida));
await cel.ctx.close();

/* ---------- a faixa de cima e o rodape no mesmo tom ---------- */
/* Desde o cabecalho novo: o recado de como se compra fica na faixa bege, a
   mesma do rodape; a barra com a marca, o menu e a sacola e branca, como no
   modelo. Tudo de ponta a ponta. */

{
  const ctxCor = await navegador.newContext();
  const q = await ctxCor.newPage();
  await q.goto(COM, { waitUntil: "load" });
  const cor = await q.evaluate(() => {
    const fundo = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).backgroundColor : null; };
    const larg = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().width) : null; };
    return {
      aviso: fundo(".aviso-topo"), topo: fundo(".topo"), rodape: fundo(".rodape"),
      busca: fundo(".busca"), corpo: fundo("body"),
      largAviso: larg(".aviso-topo"), largTopo: larg(".topo"), largRodape: larg(".rodape"),
      tela: document.documentElement.clientWidth
    };
  });
  marcar("a faixa do recado tem o mesmo tom do rodape", !!cor.aviso && cor.aviso === cor.rodape, JSON.stringify(cor));
  marcar("a faixa do recado nao e a mesma cor do miolo", cor.aviso !== cor.corpo, cor.aviso + " x " + cor.corpo);
  marcar("a barra do cabecalho e branca, como no modelo", cor.topo === "rgb(255, 255, 255)", cor.topo);
  marcar("o campo de busca continua branco, para parecer campo", cor.busca === "rgb(255, 255, 255)", cor.busca);
  marcar("as faixas vao de ponta a ponta",
    cor.largAviso === cor.tela && cor.largTopo === cor.tela && cor.largRodape === cor.tela, JSON.stringify(cor));

  /* na pagina do produto o cabecalho e o mesmo */
  const id = await q.evaluate(() => {
    const a = document.querySelector('.cartao a[href*="/produto/"]');
    return a ? a.getAttribute("href") : null;
  });
  if (id) {
    await q.goto(new URL(id, COM).href, { waitUntil: "load" });
    const noProduto = await q.evaluate(() => ({
      aviso: getComputedStyle(document.querySelector(".aviso-topo")).backgroundColor,
      topo: getComputedStyle(document.querySelector(".topo")).backgroundColor
    }));
    marcar("na pagina do produto o cabecalho e o mesmo", noProduto.aviso === cor.rodape && noProduto.topo === cor.topo, JSON.stringify(noProduto));
  } else {
    marcar("na pagina do produto o cabecalho e o mesmo", false, "nao achei link de produto");
  }
  /* todo link tem de dar para apertar com o dedo */
  await q.goto(COM, { waitUntil: "load" });
  const pequenos = await q.evaluate(() => Array.prototype.filter.call(
    document.querySelectorAll("a[href], button"),
    (e) => {
      const r = e.getBoundingClientRect();
      /* o nome do produto fica logo abaixo da foto, que e um link enorme
         para a mesma peca, entao ele nao precisa ser alvo sozinho */
      if (e.closest(".cartao") || e.closest(".creditos")) return false;
      return r.width > 0 && r.height > 0 && r.height < 40;
    }).map((e) => ({ t: (e.textContent || "").replace(/\s+/g, " ").trim().slice(0, 24),
                     alt: Math.round(e.getBoundingClientRect().height) })));
  marcar("todo link da para apertar com o dedo", pequenos.length === 0, JSON.stringify(pequenos));

  await ctxCor.close();
}

marcar("nenhum erro de JavaScript", erros.length === 0, erros.join(" | ") || "nenhum");

await navegador.close();
const bons = resultados.filter(Boolean).length;
console.log(`\n${bons} de ${resultados.length} conferencias passaram`);
process.exit(bons === resultados.length ? 0 : 1);
