/* Conversa com o banco. O site só enxerga quatro funções, e nenhuma tabela.
   Quem decide preço, promoção e estoque é sempre o banco, nunca o navegador. */

import postgres from "postgres";

/* No Cloudflare, uma conexão aberta em um pedido não serve para o pedido
   seguinte. Por isso abre e fecha dentro do mesmo pedido, e a página fica
   guardada em cache para a próxima pessoa não pagar essa espera. */
export function abrir(env) {
  const endereco = (env.HIPERDRIVE && env.HIPERDRIVE.connectionString) || env.BANCO_URL;
  if (!endereco) return null;
  return postgres(endereco, {
    max: 1,
    idle_timeout: 10,
    connect_timeout: 10,
    prepare: false,
    fetch_types: false,
    ssl: false,
    onnotice: () => {}
  });
}

export async function vitrine(sql, slug, filtros) {
  const linhas = await sql`SELECT public.crm_catalogo_publico(${slug}, ${sql.json(filtros)}) AS r`;
  return linhas[0] && linhas[0].r;
}

export async function conferirSacola(sql, slug, itens) {
  const linhas = await sql`SELECT public.crm_catalogo_conferir(${slug}, ${sql.json(itens)}) AS r`;
  return linhas[0] && linhas[0].r;
}

export async function registrarIntencao(sql, slug, itens, cliente) {
  const linhas = await sql`SELECT public.crm_catalogo_intencao_criar(${slug}, ${sql.json(itens)}, ${sql.json(cliente)}) AS r`;
  return linhas[0] && linhas[0].r;
}

/* O pedido aberto pelo link que vai no WhatsApp. Sem o código certo, o banco
   não devolve nada. */
export async function lerPedido(sql, slug, codigo) {
  const linhas = await sql`SELECT public.crm_catalogo_pedido_publico(${slug}, ${codigo}) AS r`;
  return linhas[0] && linhas[0].r;
}
