/* Retrato dos dados que o banco devolve hoje para a loja av-representacoes.
   Os valores sao os reais (nomes, precos, promocao, estoque, categorias).
   As duas fotos sao geradas aqui so para exercitar o caminho da imagem: as
   fotos de verdade ficam no banco e aparecem quando o site sobe no ar. */

import { FOTO_A, FOTO_B } from "./fotos.js";
import { FOTO_AZUL, FOTO_PRETA, FOTO_GERAL } from "./fotos-cor.js";

const fotoBatom = FOTO_A;
const fotoMaquiagem = FOTO_B;

export const LOJA = {
  get logo() { return globalThis.LOGO_DE_TESTE || ""; }, slug: "av-representacoes",
  get banner() { return globalThis.BANNER_DE_TESTE || ""; },
  cores: { fundo: "#f6f5f2", tinta: "#20201e", destaque: "#2b6e93" },
  titulo: "AV Representações",
  chamada: "Escolha, monte a sacola e finalize pelo WhatsApp.",
  get whatsapp() { return globalThis.WHATSAPP_DE_TESTE || ""; },
  descricao: "Catálogo de demonstração da AV Representações e Tecnologias.",
  politica_trocas: ""
};

export const PRODUTOS = [
  { id: "933787d3-1359-4426-b06d-a7825eab8b7b", nome: "Batom", marca: "", preco: 20.00,
    imagens: [fotoBatom], destaque: true, novidade: false, categoria: "Cosméticos", descricao: "",
    variacoes: [], disponivel: true, em_promocao: false, preco_atual: 20.00, exibir_preco: true,
    subcategoria: "", promo_termina_em: null, preco_promocional: null, desconto_percentual: null,
    quantidade_disponivel: null },
  { id: "b0b9d2b9-2841-46aa-b9d5-7c25f1e7e1a0", nome: "Perfume Floral 30 ml", marca: "", preco: 35.00,
    imagens: [], destaque: true, novidade: false, categoria: "", descricao: "",
    variacoes: [], disponivel: true, em_promocao: true, preco_atual: 26.25, exibir_preco: true,
    subcategoria: "", promo_termina_em: "2026-12-17T04:00:50.128468+00:00", preco_promocional: 26.25,
    desconto_percentual: 25, quantidade_disponivel: null },
  { id: "3af60b0f-e0b5-464a-b19a-180cf7ce8350", nome: "Delineador Preto", marca: "", preco: 14.90,
    imagens: [], destaque: false, novidade: false, categoria: "", descricao: "",
    variacoes: [], disponivel: true, em_promocao: false, preco_atual: 14.90, exibir_preco: true,
    subcategoria: "", promo_termina_em: "2026-12-17T01:59:50.128468+00:00", preco_promocional: null,
    desconto_percentual: null, quantidade_disponivel: null },
  { id: "971d1163-4c63-4d92-851b-9e38d6788199", nome: "Sabonete Liquido Lavanda", marca: "", preco: 9.90,
    imagens: [], destaque: false, novidade: true, categoria: "", descricao: "",
    variacoes: [], disponivel: true, em_promocao: false, preco_atual: 9.90, exibir_preco: true,
    subcategoria: "", promo_termina_em: null, preco_promocional: null, desconto_percentual: null,
    quantidade_disponivel: null },
  { id: "fd7f40ec-1ace-42ec-b7c8-74ad46f8622a", nome: "Batom Matte Cereja", marca: "", preco: 12.90,
    imagens: [], destaque: false, novidade: false, categoria: "", descricao: "",
    variacoes: [], disponivel: true, em_promocao: false, preco_atual: 12.90, exibir_preco: true,
    subcategoria: "", promo_termina_em: null, preco_promocional: null, desconto_percentual: null,
    quantidade_disponivel: null },
  { id: "98629501-6bda-4cd3-a4e1-191f8d789ba3", nome: "Maquiagem", marca: "", preco: 35.00,
    imagens: [fotoMaquiagem], destaque: false, novidade: false, categoria: "adada", descricao: "",
    variacoes: [{ chave: "unica|", cor: "Unica", tamanho: "", hex: "#22C55E", disponivel: false, quantidade_disponivel: null }],
    disponivel: false, em_promocao: false, preco_atual: 35.00, exibir_preco: true,
    subcategoria: "", promo_termina_em: null, preco_promocional: null, desconto_percentual: null,
    quantidade_disponivel: null }
];

/* Uma peca com cor e tamanho à venda. A loja de verdade não tem nenhuma
   assim, e sem ela o teste nunca passava pelo caminho de escolher a cor e o
   tamanho. Entra só quando o servidor de teste sobe com PRODUTO_COM_VARIACOES,
   para não mudar a contagem de produtos dos outros testes. */
export const PRODUTO_VARIADO = {
  id: "0c4e3f21-5d7a-4b88-9f10-2a6c8e4d1b33", nome: "Camiseta Listrada", marca: "", preco: 49.90,
  imagens: [], destaque: false, novidade: false, categoria: "Roupas", descricao: "Malha leve.",
  variacoes: [
    { chave: "azul|p", cor: "Azul", tamanho: "P", hex: "#60A5FA", disponivel: true, quantidade_disponivel: null, estoque: 4 },
    { chave: "azul|m", cor: "Azul", tamanho: "M", hex: "#60A5FA", disponivel: true, quantidade_disponivel: null, estoque: 2 },
    { chave: "verde|p", cor: "Verde", tamanho: "P", hex: "#22C55E", disponivel: false, quantidade_disponivel: null, estoque: 0 }
  ],
  disponivel: true, em_promocao: false, preco_atual: 49.90, exibir_preco: true,
  subcategoria: "", promo_termina_em: null, preco_promocional: null, desconto_percentual: null,
  quantidade_disponivel: null
};

/* Foto de cada cor. Duas sandalias que so entram quando o servidor de teste
   sobe com FOTOS_POR_COR=1:
   - a primeira tem a foto bege sem cor (vale para todas), a azul marcada
     como Azul e a preta marcada como Preto. Verde nao tem foto marcada;
   - a segunda tem duas fotos e nenhuma marcada, como todo produto antigo
     (sem o campo fotos_cor, como o banco devolvia antes). */
export const PRODUTOS_FOTO_POR_COR = [
  { id: "5a0d0000-0000-4000-8000-000000000001", nome: "Sandália Tira Fina", marca: "", preco: 59.90,
    imagens: [FOTO_GERAL, FOTO_AZUL, FOTO_PRETA], fotos_cor: ["", "Azul", " Preto "],
    destaque: false, novidade: false, categoria: "Calçados", descricao: "Tira fina e palmilha macia.",
    variacoes: [
      { chave: "azul|33", cor: "Azul", tamanho: "33", hex: "#1D4ED8", disponivel: true, quantidade_disponivel: null, estoque: 3 },
      { chave: "preto|33", cor: "Preto", tamanho: "33", hex: "#111111", disponivel: true, quantidade_disponivel: null, estoque: 4 },
      { chave: "verde|33", cor: "Verde", tamanho: "33", hex: "#16A34A", disponivel: true, quantidade_disponivel: null, estoque: 2 }
    ],
    disponivel: true, em_promocao: false, preco_atual: 59.90, exibir_preco: true,
    subcategoria: "", promo_termina_em: null, preco_promocional: null, desconto_percentual: null,
    quantidade_disponivel: null },
  { id: "5a0d0000-0000-4000-8000-000000000002", nome: "Sandália Sem Marcação", marca: "", preco: 49.90,
    imagens: [FOTO_AZUL, FOTO_PRETA],
    destaque: false, novidade: false, categoria: "Calçados", descricao: "",
    variacoes: [
      { chave: "azul|34", cor: "Azul", tamanho: "34", hex: "#1D4ED8", disponivel: true, quantidade_disponivel: null, estoque: 3 },
      { chave: "preto|34", cor: "Preto", tamanho: "34", hex: "#111111", disponivel: true, quantidade_disponivel: null, estoque: 3 }
    ],
    disponivel: true, em_promocao: false, preco_atual: 49.90, exibir_preco: true,
    subcategoria: "", promo_termina_em: null, preco_promocional: null, desconto_percentual: null,
    quantidade_disponivel: null }
];

export const CATEGORIAS = ["adada", "Cosméticos"];
