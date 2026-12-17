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

/* o resto do site continua igual */
const h = await fetch(SITE + "/av-representacoes");
marcar("a vitrine continua abrindo", h.status === 200, h.status);

const falhas = resultados.filter((x) => !x).length;
console.log("\n" + (resultados.length - falhas) + " de " + resultados.length + " conferencias passaram");
process.exit(falhas ? 1 : 0);
