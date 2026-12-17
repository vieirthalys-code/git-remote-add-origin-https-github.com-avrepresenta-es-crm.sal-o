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
window.fetch = async (url, opt) => {
  const corpo = JSON.parse(opt.body);
  window.__envios.push(corpo);
  if (corpo.acao === "catalogo_publico" || corpo.acao === "listar")
    return new Response(JSON.stringify({ ok:true, produtos:LINHAS, total_paginas:1, total_produtos:LINHAS.length }),
      { status:200, headers:{ "content-type":"application/json" } });
  return new Response(JSON.stringify({ ok:true }), { status:200, headers:{ "content-type":"application/json" } });
};
</script>`;

writeFileSync("teste.html",
  html.replace("</head>", duble + '\n<script src="/av-fix-catalogo-remendado.js"></script>\n</head>'));
console.log("teste.html pronto");
