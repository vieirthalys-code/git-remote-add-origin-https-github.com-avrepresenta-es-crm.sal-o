/* Monta uma copia da pagina de produtos que roda sozinha, sem login e sem
   servidor: o fetch e dublado e os produtos sao de mentira. E nela que o
   verificar.mjs roda as conferencias. */
import { readFileSync, writeFileSync } from "node:fs";

const html = readFileSync("pagina-catalogo.html", "utf8")
  .replace(/<script[^>]*\bsrc=[^>]*>\s*<\/script>/g, "")
  .replace(/<link[^>]*rel="stylesheet"[^>]*>/g, "")
  .replace(/<script type="speculationrules">[\s\S]*?<\/script>/g, "")
  .replace(/<script>\(function\(\)\{function c\(\)[\s\S]*?<\/script>/g, "");

const duble = `<script>
window.CRMTenant = { empresaId: "empresa-de-teste", tenantToken: "token-de-teste" };
window.CRMCodigoProduto = { gtin: (v) => v, ensure: (v) => String(v || "SKU-NOVO"), generate: () => "SKU-NOVO" };
sessionStorage.clear();
sessionStorage.setItem("crm_perfil", new URLSearchParams(location.search).get("perfil") || "ADMIN");
window.__envios = [];
const LINHAS = [
  { id:"p1", nome:"Batom Vermelho", categoria:"Maquiagem", sku:"BAT01", unidade:"UN",
    preco_venda:"39.90", quantidade:12, quantidade_disponivel:12, variacoes:[],
    catalogo:{ tipo:"Produto", status:"Ativo", descricao:"Batom de longa duracao", imagens:[], variacoes:[],
      site:{ publicar:true, destaque:true, novidade:false, ordem:3, exibir_preco:true,
             exibir_disponibilidade:false, preco_promocional:"29.90",
             promo_inicio:"2026-12-20T03:00:00.000Z", promo_fim:"2026-12-25T02:59:00.000Z" } } },
  { id:"p2", nome:"Perfume Suave", categoria:"Perfumaria", sku:"PER01", unidade:"UN",
    preco_venda:"150.00", quantidade:4, quantidade_disponivel:4, variacoes:[],
    catalogo:{ tipo:"Produto", status:"Ativo", descricao:"", imagens:[], variacoes:[] } }
];
/* ?cores=1: uma sandalia com tres fotos (bege, azul e preta) e duas cores,
   com a foto azul ja marcada como Azul. E nela que o fotos-cor.mjs confere o
   "Esta foto e da cor:". */
window.__fotosCor = { GERAL: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAyCAIAAACh0Q7HAAAANElEQVR42u3NMQ0AAAgDsPmXgghuZCGDgyb9m+k6EbFYLBaLxWKxWCwWi8VisVgsFos/xwue1RgAxdToFgAAAABJRU5ErkJggg==", AZUL: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAyCAIAAACh0Q7HAAAAM0lEQVR42u3NMQ0AAAgDsBnBEvqRgwwOmvRvqudExGKxWCwWi8VisVgsFovFYrFYLP4cLyxX2/hFVT2MAAAAAElFTkSuQmCC", PRETA: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAyCAIAAACh0Q7HAAAAMElEQVR42u3NMQEAAAwCICvYv6wxdgwKkB6JWCwWi8VisVgsFovFYrFYLBaLxZ/jAUT9joDlvEsVAAAAAElFTkSuQmCC" };
window.__marca = (t) => t.length + ":" + t.slice(-32);
if (new URLSearchParams(location.search).get("cores") === "1") LINHAS.push(
  { id:"p3", nome:"Sandália Tira Fina", categoria:"Calçados", sku:"SAN01", unidade:"UN",
    preco_venda:"59.90", quantidade:9, quantidade_disponivel:9,
    variacoes:[ { cor:"Azul", tamanho:"33", hex:"#1D4ED8", quantidade:3, disponivel:3 },
                { cor:"Preto", tamanho:"33", hex:"#111111", quantidade:4, disponivel:4 },
                { cor:"Preto", tamanho:"34", hex:"#111111", quantidade:2, disponivel:2 } ],
    catalogo:{ tipo:"Produto", status:"Ativo", descricao:"Tira fina", variacoes:[],
      imagens:[ window.__fotosCor.GERAL, window.__fotosCor.AZUL, window.__fotosCor.PRETA ],
      fotos_cor:{ [window.__marca(window.__fotosCor.AZUL)]: "Azul" },
      site:{ publicar:true, destaque:false, novidade:false, ordem:0, exibir_preco:true,
             exibir_disponibilidade:true, preco_promocional:"", promo_inicio:"", promo_fim:"" } } });
const SEM_LOJA = new URLSearchParams(location.search).get("loja") === "nova";
let LOJA = SEM_LOJA ? null : {
  slug:"loja-de-teste", publicado:true, exibir_quantidade:false, titulo:"Loja de Teste",
  chamada:"Escolha e finalize pelo WhatsApp.", descricao:"Somos uma loja de bairro.",
  politica_trocas:"Troca em 7 dias.", logo:"", banner:"",
  cores:{ tinta:"#20201e", fundo:"#f6f5f2", destaque:"#2b6e93" }
};
const responder = (o) => new Response(JSON.stringify(o), { status:200, headers:{ "content-type":"application/json" } });
/* Pedidos do site: ?pedidos=vazio | sem-loja | escondida | erro muda a resposta. */
const PEDIDOS_MODO = new URLSearchParams(location.search).get("pedidos") || "";
const AGORA = Date.now();
window.__pedidos = [
  { codigo:"Abc123Def456Ghi7", criado_em:new Date(AGORA - 60000).toISOString(), total:"139.70", pecas:3,
    itens:[ { produto_id:"11111111-2222-4333-8444-555555555555", nome:"Vestido Floral", cor:"Rosa", tamanho:"4",
              quantidade:2, subtotal:"99.80" },
            { produto_id:"66666666-7777-4888-8999-000000000000", nome:"Sandália", cor:"Preto", tamanho:"36",
              quantidade:1, subtotal:"39.90" } ] },
  { codigo:"Zyx987Wvu654Tsr3", criado_em:new Date(AGORA - 86400000).toISOString(), total:"49.90", pecas:1,
    itens:[ { produto_id:"aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", nome:"Camiseta Listrada", cor:"Azul", tamanho:"M",
              quantidade:1, subtotal:"49.90" } ] },
  { codigo:"h-u1J5-HZT_vB2Zj", criado_em:"2026-12-10T19:22:00.000Z", total:"0", pecas:1,
    itens:[ { produto_id:null, nome:"Peça <b>apagada</b>", cor:"", tamanho:"", quantidade:1, subtotal:"0" } ] }
];
/* Aviso no celular: a lista de aparelhos fica aqui; window.__avisos.teste
   escolhe a resposta do teste ("ok", "ESPERE", "APARELHO_SUMIU"...), e
   window.__avisos.outros soma aparelhos de outras pessoas. */
window.__avisos = { lista: [], teste: "ok", outros: 0, erro: "" };
window.__testesDeAviso = [];
window.fetch = async (url, opt) => {
  if (String(url).indexOf("/av-avisos-teste") >= 0) {
    window.__testesDeAviso.push({ url: String(url), corpo: JSON.parse(opt.body), headers: opt.headers || {} });
    const t = window.__avisos.teste;
    return responder(t === "ok" ? { ok:true } : { ok:false, erro:t });
  }
  const corpo = JSON.parse(opt.body);
  window.__envios.push(corpo);
  if (corpo.acao === "catalogo_publico" || corpo.acao === "listar")
    return responder({ ok:true, produtos:LINHAS, total_paginas:1, total_produtos:LINHAS.length });
  if (corpo.acao === "loja_ler")
    return responder({ ok:true, existe:Boolean(LOJA), pode_editar:window.__podeEditar !== false,
      loja: LOJA || { slug:"", publicado:false, titulo:"", chamada:"", descricao:"",
                      politica_trocas:"", logo:"", banner:"",
                      cores:{ tinta:"#20201e", fundo:"#f6f5f2", destaque:"#2b6e93" } },
      whatsapp: "5511999999999" });
  if (corpo.acao === "loja_salvar") {
    const antes = Boolean(LOJA);
    /* como o banco: quem nao manda exibir_quantidade deixa como estava */
    const qtd = ("exibir_quantidade" in corpo) ? corpo.exibir_quantidade === true : Boolean(antes && LOJA.exibir_quantidade);
    LOJA = { slug: antes ? LOJA.slug : (corpo.slug || ""), publicado:corpo.publicado, exibir_quantidade:qtd,
             titulo:corpo.titulo, chamada:corpo.chamada, descricao:corpo.descricao,
             politica_trocas:corpo.politica_trocas, logo:corpo.logo, banner:corpo.banner,
             cores:corpo.cores };
    return responder({ ok:true, existe:true, pode_editar:true,
      mensagem: antes ? "Ajustes da loja salvos." : "Loja criada no site.",
      loja: LOJA, whatsapp: "5511999999999" });
  }
  if (corpo.acao === "avisos_estado" || corpo.acao === "avisos_ligar" || corpo.acao === "avisos_desligar") {
    if (window.__avisos.erro) return responder({ ok:false, erro:window.__avisos.erro });
    const ponto = corpo.acao === "avisos_ligar" ? corpo.inscricao.endpoint : corpo.endpoint;
    if (corpo.acao !== "avisos_estado") window.__avisos.lista = window.__avisos.lista.filter((e) => e !== ponto);
    if (corpo.acao === "avisos_ligar") window.__avisos.lista.push(ponto);
    return responder({ ok:true, aparelhos: window.__avisos.lista.length + window.__avisos.outros,
      este_aparelho: Boolean(ponto) && window.__avisos.lista.includes(ponto) });
  }
  if (corpo.acao === "pedidos_listar") {
    if (PEDIDOS_MODO === "erro")
      return new Response(JSON.stringify({ ok:false, erro:"NAO_AUTORIZADO" }), { status:200, headers:{ "content-type":"application/json" } });
    return responder({ ok:true, tem_loja: PEDIDOS_MODO !== "sem-loja",
      loja_publicada: PEDIDOS_MODO !== "sem-loja" && PEDIDOS_MODO !== "escondida",
      pedidos: PEDIDOS_MODO ? [] : window.__pedidos });
  }
  return responder({ ok:true });
};
</script>`;

writeFileSync("teste.html",
  html.replace("</head>", duble + '\n<script src="/av-fix-catalogo-remendado.js"></script>\n</head>'));
console.log("teste.html pronto");
