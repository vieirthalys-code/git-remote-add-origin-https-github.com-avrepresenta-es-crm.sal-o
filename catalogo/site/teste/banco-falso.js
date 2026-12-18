/* Banco de mentira para o teste: responde igual ao de verdade, com os mesmos
   dados, para conferir o site inteiro sem precisar de conexao. */

import { LOJA, PRODUTOS, CATEGORIAS, PRODUTO_VARIADO, PRODUTOS_FOTO_POR_COR } from "./dados-reais.js";

/* A peca com cor e tamanho, e as sandalias da foto de cada cor, so entram
   quando o servidor de teste pede. */
function catalogo() {
  let lista = globalThis.PRODUTO_COM_VARIACOES ? PRODUTOS.concat([PRODUTO_VARIADO]) : PRODUTOS;
  if (globalThis.FOTOS_POR_COR) lista = lista.concat(PRODUTOS_FOTO_POR_COR);
  if (globalThis.QUANTIDADE_NA_LOJA) lista = lista.map(comQuantidade);
  return lista;
}

/* Loja com "Mostrar quantas peças tem" ligado no CRM: o banco de verdade
   manda quantas pecas tem do produto e de cada cor e tamanho. Aqui o numero
   sai do mesmo estoque que a sacola confere. */
function comQuantidade(p) {
  const variacoes = (p.variacoes || []).map((v) => ({ ...v, quantidade_disponivel: v.estoque == null ? 0 : v.estoque }));
  const total = variacoes.length
    ? variacoes.reduce((s, v) => s + v.quantidade_disponivel, 0)
    : (ESTOQUE[p.id] == null ? 0 : ESTOQUE[p.id]);
  return { ...p, variacoes, quantidade_disponivel: total };
}

export function abrir() { return { fingido: true, end: async () => {} }; }

function semAcento(t) {
  return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export async function vitrine(_sql, slug, filtros) {
  if (slug !== LOJA.slug) return { ok: false, erro: "LOJA_NAO_ENCONTRADA" };
  const f = filtros || {};
  let lista = catalogo().slice();
  if (f.produto_id) lista = lista.filter((p) => p.id === f.produto_id);
  if (f.categoria) lista = lista.filter((p) => semAcento(p.categoria) === semAcento(f.categoria));
  if (f.busca) lista = lista.filter((p) => semAcento(p.nome).includes(semAcento(f.busca)));
  if (f.promocao) lista = lista.filter((p) => p.em_promocao);
  const limite = Math.min(48, Math.max(1, Number(f.limite) || 24));
  const pagina = Math.max(1, Number(f.pagina) || 1);
  const total = lista.length;
  const pedaco = lista.slice((pagina - 1) * limite, pagina * limite);
  return { ok: true, loja: LOJA, categorias: CATEGORIAS, total, pagina, limite, produtos: pedaco };
}

const ESTOQUE = {
  "933787d3-1359-4426-b06d-a7825eab8b7b": 3,
  "b0b9d2b9-2841-46aa-b9d5-7c25f1e7e1a0": 10,
  "3af60b0f-e0b5-464a-b19a-180cf7ce8350": 14,
  "971d1163-4c63-4d92-851b-9e38d6788199": 15,
  "fd7f40ec-1ace-42ec-b7c8-74ad46f8622a": 12,
  "98629501-6bda-4cd3-a4e1-191f8d789ba3": 0
};

export async function conferirSacola(_sql, slug, itens) {
  if (slug !== LOJA.slug) return { ok: false, erro: "LOJA_NAO_ENCONTRADA" };
  const saida = [];
  let total = 0, fora = 0, cortado = 0;
  for (const i of itens.slice(0, 30)) {
    const p = catalogo().find((x) => x.id === i.produto_id);
    if (!p) { fora++; continue; }
    let disp = ESTOQUE[p.id] == null ? 0 : ESTOQUE[p.id];
    let cor = "", tamanho = "";
    if (i.variacao) {
      const v = (p.variacoes || []).find((x) => x.chave === i.variacao);
      if (!v) { fora++; continue; }
      cor = v.cor; tamanho = v.tamanho;
      disp = v.estoque == null ? 0 : v.estoque;
    }
    if (disp <= 0) { fora++; continue; }
    let quantidade = i.quantidade;
    let aviso = null;
    if (quantidade > disp) {
      quantidade = disp; cortado++;
      aviso = "Temos " + disp + " por enquanto, ajustei a quantidade.";
    }
    const unitario = p.preco_atual;
    const subtotal = Math.round(unitario * quantidade * 100) / 100;
    total += subtotal;
    saida.push({
      produto_id: p.id, variacao: i.variacao || "", cor, tamanho, nome: p.nome,
      exibir_preco: p.exibir_preco, preco_unitario: unitario, em_promocao: p.em_promocao,
      quantidade, quantidade_pedida: i.quantidade, subtotal,
      tem_foto: (p.imagens || []).length > 0, aviso
    });
  }
  return {
    ok: true,
    loja: { slug: LOJA.slug, titulo: LOJA.titulo, whatsapp: LOJA.whatsapp },
    itens: saida,
    total: Math.round(total * 100) / 100,
    aviso_geral: fora && cortado ? "Tirei da lista o que saiu do ar e acertei a quantidade do resto. Dê uma conferida antes de enviar."
      : fora ? "Tirei da lista o que saiu do ar. Dê uma conferida antes de enviar."
      : cortado ? "Acertei a quantidade ao que temos agora." : null
  };
}

export const intencoes = [];

/* Igual ao banco: cada pedido ganha um codigo sorteado para o link, e a mesma
   chave devolve o mesmo pedido em vez de criar outro. */
function sortearCodigo() {
  const letras = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => letras[b % 64]).join("");
}

export async function registrarIntencao(sql, slug, itens, cliente) {
  const r = await conferirSacola(sql, slug, itens);
  if (!r.ok) return r;
  if (!r.itens.length) return { ok: false, erro: "SACOLA_VAZIA" };
  let pedido = intencoes.find((i) => i.chave === cliente.chave);
  if (!pedido) {
    pedido = {
      chave: cliente.chave, codigo: sortearCodigo(), criado_em: new Date().toISOString(),
      total: r.total, itens: r.itens.length,
      linhas: r.itens.map((i) => ({
        produto_id: i.produto_id, nome: i.nome, cor: i.cor || "", tamanho: i.tamanho || "",
        quantidade: i.quantidade, preco_unitario: i.exibir_preco ? i.preco_unitario : 0,
        subtotal: i.exibir_preco ? i.subtotal : 0
      }))
    };
    intencoes.push(pedido);
  }
  return { ok: true, loja: r.loja, itens: r.itens, total: r.total, aviso_geral: r.aviso_geral,
    codigo: pedido.codigo, criado_em: pedido.criado_em };
}

export async function lerPedido(_sql, slug, codigo) {
  if (!/^[A-Za-z0-9_-]{16,32}$/.test(String(codigo || ""))) return { ok: false, erro: "PEDIDO_NAO_ENCONTRADO" };
  if (slug !== LOJA.slug) return { ok: false, erro: "LOJA_NAO_ENCONTRADA" };
  const pedido = intencoes.find((i) => i.codigo === codigo);
  if (!pedido) return { ok: false, erro: "PEDIDO_NAO_ENCONTRADO" };
  return {
    ok: true,
    pedido: {
      criado_em: pedido.criado_em,
      total: pedido.total,
      itens: pedido.linhas.map((l) => {
        const p = catalogo().find((x) => x.id === l.produto_id);
        return Object.assign({}, l, { no_catalogo: !!p, tem_foto: !!(p && p.imagens && p.imagens.length) });
      })
    }
  };
}

/* Aviso no celular: os aparelhos vem do teste (globalThis.AVISOS_DE_TESTE), e
   cada pedido avisa uma vez so, como no banco. */
/* Fica em globalThis porque o worker de teste leva uma copia propria deste
   arquivo; assim o teste enxerga o mesmo estado. */
export const avisos = globalThis.AVISOS_FALSOS ||
  (globalThis.AVISOS_FALSOS = { avisados: new Set(), sumiram: [], testes: new Map() });

export async function avisosDoPedido(_sql, slug, codigo) {
  if (slug !== LOJA.slug) return { ok: false, erro: "LOJA_NAO_ENCONTRADA" };
  if (avisos.avisados.has(codigo)) return { ok: true, enviar: false };
  avisos.avisados.add(codigo);
  const lista = (globalThis.AVISOS_DE_TESTE || []).filter((a) => !avisos.sumiram.includes(a.endpoint));
  return { ok: true, enviar: lista.length > 0, aparelhos: lista };
}

export async function avisoTeste(_sql, endpoint) {
  const a = (globalThis.AVISOS_DE_TESTE || []).find((x) => x.endpoint === endpoint && !avisos.sumiram.includes(x.endpoint));
  if (!a) return { ok: false, erro: "APARELHO_DESLIGADO" };
  const antes = avisos.testes.get(endpoint) || 0;
  if (Date.now() - antes < 20000) return { ok: false, erro: "ESPERE" };
  avisos.testes.set(endpoint, Date.now());
  return { ok: true, endpoint, p256dh: a.p256dh, auth: a.auth };
}

export async function avisosSumiram(_sql, enderecos) {
  avisos.sumiram.push(...enderecos);
  return enderecos.length;
}
