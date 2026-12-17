-- AV Catalogo 360 - parte 1: a base no banco.
-- Nada aqui altera tabela, funcao ou dado que ja existia.
-- Tudo e novo e pode ser desfeito com o arquivo 99-desfazer.sql.

-- 1) A loja no catalogo. Mora separada de crm_loja_config de proposito:
--    assim o cadastro da empresa no CRM continua intacto.
CREATE TABLE IF NOT EXISTS public.crm_catalogo_lojas (
  empresa_id       UUID PRIMARY KEY,
  slug             VARCHAR(60)  NOT NULL,
  publicado        BOOLEAN      NOT NULL DEFAULT FALSE,
  titulo           VARCHAR(120) NOT NULL DEFAULT '',
  chamada          VARCHAR(200) NOT NULL DEFAULT '',
  descricao        TEXT         NOT NULL DEFAULT '',
  whatsapp         VARCHAR(20)  NOT NULL DEFAULT '',
  cor_tinta        VARCHAR(7)   NOT NULL DEFAULT '#20201e',
  cor_fundo        VARCHAR(7)   NOT NULL DEFAULT '#f6f5f2',
  cor_destaque     VARCHAR(7)   NOT NULL DEFAULT '#2b6e93',
  logo_url         TEXT         NOT NULL DEFAULT '',
  banner_url       TEXT         NOT NULL DEFAULT '',
  politica_trocas  TEXT         NOT NULL DEFAULT '',
  criado_em        TIMESTAMPTZ  NOT NULL DEFAULT now(),
  atualizado_em    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  CONSTRAINT crm_catalogo_lojas_slug_formato
    CHECK (slug ~ '^[a-z0-9]([a-z0-9-]{0,58}[a-z0-9])?$'),
  CONSTRAINT crm_catalogo_lojas_cores_formato
    CHECK (cor_tinta ~* '^#[0-9a-f]{6}$' AND cor_fundo ~* '^#[0-9a-f]{6}$' AND cor_destaque ~* '^#[0-9a-f]{6}$')
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_catalogo_lojas_slug_unico
  ON public.crm_catalogo_lojas (lower(slug));

-- 2) O que cada produto mostra no site. Fica fora de crm_estoque_produtos
--    para nao mexer em crm_estoque_api, que e o que o CRM usa hoje.
CREATE TABLE IF NOT EXISTS public.crm_catalogo_produtos (
  empresa_id             UUID    NOT NULL,
  produto_id             UUID    NOT NULL,
  publicar               BOOLEAN NOT NULL DEFAULT FALSE,
  destaque               BOOLEAN NOT NULL DEFAULT FALSE,
  novidade               BOOLEAN NOT NULL DEFAULT FALSE,
  ordem                  INTEGER NOT NULL DEFAULT 0,
  exibir_preco           BOOLEAN NOT NULL DEFAULT TRUE,
  exibir_disponibilidade BOOLEAN NOT NULL DEFAULT TRUE,
  exibir_quantidade      BOOLEAN NOT NULL DEFAULT FALSE,
  subcategoria           VARCHAR(80) NOT NULL DEFAULT '',
  marca                  VARCHAR(80) NOT NULL DEFAULT '',
  preco_promocional      NUMERIC(14,2),
  promo_inicio           TIMESTAMPTZ,
  promo_fim              TIMESTAMPTZ,
  atualizado_em          TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, produto_id),
  CONSTRAINT crm_catalogo_produtos_produto_fk
    FOREIGN KEY (produto_id) REFERENCES public.crm_estoque_produtos(id) ON DELETE CASCADE,
  CONSTRAINT crm_catalogo_produtos_promo_valor
    CHECK (preco_promocional IS NULL OR preco_promocional >= 0),
  CONSTRAINT crm_catalogo_produtos_promo_periodo
    CHECK (promo_inicio IS NULL OR promo_fim IS NULL OR promo_fim > promo_inicio)
);
CREATE INDEX IF NOT EXISTS crm_catalogo_produtos_vitrine
  ON public.crm_catalogo_produtos (empresa_id, publicar, ordem);

-- 3) O pedido que o cliente montou e mandou pelo WhatsApp.
--    E uma intencao, nunca uma venda confirmada.
CREATE TABLE IF NOT EXISTS public.crm_catalogo_intencoes (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id     UUID NOT NULL,
  numero         BIGINT NOT NULL,
  chave_cliente  VARCHAR(80) NOT NULL,
  total          NUMERIC(14,2) NOT NULL DEFAULT 0,
  origem         VARCHAR(40) NOT NULL DEFAULT 'Catalogo Digital',
  situacao       VARCHAR(40) NOT NULL DEFAULT 'Aguardando atendimento',
  criado_em      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT crm_catalogo_intencoes_total_ok CHECK (total >= 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_catalogo_intencoes_idempotente
  ON public.crm_catalogo_intencoes (empresa_id, chave_cliente);
CREATE UNIQUE INDEX IF NOT EXISTS crm_catalogo_intencoes_numero
  ON public.crm_catalogo_intencoes (empresa_id, numero);

CREATE TABLE IF NOT EXISTS public.crm_catalogo_intencao_itens (
  intencao_id    UUID NOT NULL REFERENCES public.crm_catalogo_intencoes(id) ON DELETE CASCADE,
  linha          INTEGER NOT NULL,
  produto_id     UUID NOT NULL,
  nome           VARCHAR(200) NOT NULL,
  cor            VARCHAR(60) NOT NULL DEFAULT '',
  tamanho        VARCHAR(30) NOT NULL DEFAULT '',
  quantidade     NUMERIC(14,4) NOT NULL,
  preco_unitario NUMERIC(14,2) NOT NULL,
  subtotal       NUMERIC(14,2) NOT NULL,
  PRIMARY KEY (intencao_id, linha),
  CONSTRAINT crm_catalogo_itens_quantidade_ok CHECK (quantidade > 0),
  CONSTRAINT crm_catalogo_itens_preco_ok CHECK (preco_unitario >= 0)
);
