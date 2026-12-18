/* Confere o atalho /ir/<empresa>/<produto>, que o CRM usa no botao "Ver no site".

   Como rodar:
     node montar-teste.mjs
     EMPRESAS_DAS_LOJAS='{"9eed3374-0b50-4c8d-899c-78dcd6f9fe8d":"fashion-kids","b4da100e-1344-47de-a137-10dc041bf3ea":"av-representacoes"}' \
     DOMINIOS_DAS_LOJAS='{"fashionkids.catalogo.avtecnologias.com.br":"fashion-kids"}' \
     PORTA=8797 node teste/servidor.mjs &
     node teste/atalho-do-crm.mjs
*/
const SITE = process.env.SITE || "http://localhost:8797";
const FK = "9eed3374-0b50-4c8d-899c-78dcd6f9fe8d";
const AV = "b4da100e-1344-47de-a137-10dc041bf3ea";
const PECA = "933787d3-1359-4426-b06d-a7825eab8b7b";

const resultados = [];
function marcar(nome, passou, detalhe) {
  resultados.push(passou);
  console.log((passou ? "OK   " : "FALHA") + " | " + nome + (detalhe ? " | " + detalhe : ""));
}
async function ir(caminho) {
  const r = await fetch(SITE + caminho, { redirect: "manual" });
  return { status: r.status, para: r.headers.get("location") || "", corpo: r.status >= 400 ? await r.text() : "" };
}

/* loja com dominio proprio: manda para o dominio dela */
const a = await ir(`/ir/${FK}/${PECA}`);
marcar("empresa com dominio proprio vai para o dominio dela",
  a.status === 302 && a.para === `https://fashionkids.catalogo.avtecnologias.com.br/produto/${PECA}`,
  a.status + " -> " + a.para);

/* loja sem dominio proprio: vai pelo caminho */
const b = await ir(`/ir/${AV}/${PECA}`);
marcar("empresa sem dominio proprio vai pelo caminho",
  b.status === 302 && b.para === `${SITE}/av-representacoes/produto/${PECA}`,
  b.status + " -> " + b.para);

/* sem produto: cai na vitrine da loja */
const c = await ir(`/ir/${AV}`);
marcar("sem produto, abre a vitrine da loja",
  c.status === 302 && c.para === `${SITE}/av-representacoes`, c.status + " -> " + c.para);

/* empresa que nao tem catalogo */
const d = await ir(`/ir/00000000-0000-4000-8000-000000000000/${PECA}`);
marcar("empresa sem catalogo recebe recado, nao erro",
  d.status === 404 && d.corpo.includes("ainda não tem catálogo"), d.status);

/* lixo no lugar da empresa */
const e = await ir("/ir/nao-e-uuid/x");
marcar("empresa invalida nao quebra nada", e.status === 404, e.status);

/* produto invalido: ignora o produto e abre a loja, em vez de levar a um 404 */
const f = await ir(`/ir/${AV}/nao-e-uuid`);
marcar("produto invalido abre a vitrine em vez de quebrar",
  f.status === 302 && f.para === `${SITE}/av-representacoes`, f.status + " -> " + f.para);

/* ninguem pode registrar uma loja chamada "ir" */
const g = await fetch(SITE + "/ir", { redirect: "manual" });
marcar("o caminho /ir nao e tratado como loja", g.status === 404 || g.status === 302, g.status);

/* o pedido com as fotos, aberto pela lista de pedidos do CRM */
const CODIGO = "h-u1J5-HZT_vB2Zj";
const i1 = await ir(`/ir/${FK}/pedido/${CODIGO}`);
marcar("pedido: empresa com dominio proprio abre o pedido no dominio dela",
  i1.status === 302 && i1.para === `https://fashionkids.catalogo.avtecnologias.com.br/pedido/${CODIGO}`, i1.status + " -> " + i1.para);
const i2 = await ir(`/ir/${AV}/pedido/${CODIGO}`);
marcar("pedido: empresa sem dominio proprio vai pelo caminho",
  i2.status === 302 && i2.para === `${SITE}/av-representacoes/pedido/${CODIGO}`, i2.status + " -> " + i2.para);
const i3 = await ir(`/ir/${AV}/pedido/x'%3Cscript`);
marcar("pedido: codigo torto abre a vitrine, sem repassar o lixo",
  i3.status === 302 && i3.para === `${SITE}/av-representacoes`, i3.status + " -> " + i3.para);

/* a foto da peca, para a miniatura na lista de pedidos do CRM */
const j1 = await ir(`/ir/${FK}/imagem/${PECA}`);
marcar("foto: vai para a foto da peca no dominio da loja",
  j1.status === 302 && j1.para === `https://fashionkids.catalogo.avtecnologias.com.br/imagem/${PECA}/0`, j1.status + " -> " + j1.para);
const j2 = await fetch(SITE + `/ir/${AV}/imagem/${PECA}`);
marcar("foto: seguindo o desvio, chega a imagem de verdade",
  j2.status === 200 && /^image\//.test(j2.headers.get("content-type") || ""), j2.status + " " + j2.headers.get("content-type"));
const j3 = await ir(`/ir/${AV}/imagem/nao-e-uuid`);
marcar("foto: produto invalido responde 404, sem desviar", j3.status === 404 && !j3.para, String(j3.status));

/* o resto do site continua igual */
const h = await fetch(SITE + "/av-representacoes");
marcar("a vitrine continua abrindo", h.status === 200, h.status);

const falhas = resultados.filter((x) => !x).length;
console.log("\n" + (resultados.length - falhas) + " de " + resultados.length + " conferencias passaram");
process.exit(falhas ? 1 : 0);
