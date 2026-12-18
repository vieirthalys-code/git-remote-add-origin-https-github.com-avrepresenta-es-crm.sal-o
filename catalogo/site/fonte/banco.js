/* Conversa com o banco. O site só enxerga funções, nenhuma tabela.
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

/* Os aparelhos que recebem o aviso de um pedido novo. O banco marca o pedido
   como avisado na mesma hora, então só a primeira chamada devolve aparelhos. */
export async function avisosDoPedido(sql, slug, codigo) {
  const linhas = await sql`SELECT public.crm_catalogo_avisos_do_pedido(${slug}, ${codigo}) AS r`;
  return linhas[0] && linhas[0].r;
}

/* O aviso de teste pedido no CRM; o banco segura um a cada 20 segundos. */
export async function avisoTeste(sql, endpoint) {
  const linhas = await sql`SELECT public.crm_catalogo_aviso_teste(${endpoint}) AS r`;
  return linhas[0] && linhas[0].r;
}

/* Aparelhos que o serviço de entrega disse que não existem mais. */
export async function avisosSumiram(sql, enderecos) {
  const linhas = await sql`SELECT public.crm_catalogo_avisos_sumiram(ARRAY(SELECT jsonb_array_elements_text(${sql.json(enderecos)}))) AS r`;
  return linhas[0] && linhas[0].r;
}
