-- Copia enxuta do banco de producao, so com o que o catalogo toca.
-- Serve para testar o site de ponta a ponta aqui dentro, sem tocar no que esta no ar.

CREATE TABLE IF NOT EXISTS public.crm_estoque_produtos (
  id            UUID PRIMARY KEY,
  empresa_id    UUID NOT NULL,
  sku           TEXT,
  nome          TEXT NOT NULL,
  categoria     TEXT,
  unidade       TEXT,
  custo_medio   NUMERIC(14,2) DEFAULT 0,
  preco_venda   NUMERIC(14,2) DEFAULT 0,
  quantidade    NUMERIC(14,4) DEFAULT 0,
  catalogo      JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE IF NOT EXISTS public.crm_estoque_variantes (
  empresa_id UUID NOT NULL, produto_id UUID NOT NULL, chave TEXT NOT NULL,
  cor TEXT DEFAULT '', tamanho TEXT DEFAULT '', hex TEXT DEFAULT '',
  quantidade NUMERIC(14,4) DEFAULT 0,
  PRIMARY KEY (empresa_id, produto_id, chave)
);
CREATE TABLE IF NOT EXISTS public.crm_pedidos_pix (
  id UUID PRIMARY KEY, empresa_id UUID NOT NULL, status TEXT, reservado_ate TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS public.crm_pedidos_pix_itens (
  empresa_id UUID NOT NULL, pedido_id UUID NOT NULL, produto_id UUID NOT NULL,
  variacao_chave TEXT, quantidade NUMERIC(14,4) NOT NULL
);

-- Os mesmos produtos, precos, estoques e promocoes que estao no ar hoje.
INSERT INTO public.crm_estoque_produtos (id, empresa_id, nome, categoria, preco_venda, quantidade, custo_medio, catalogo) VALUES
 ('933787d3-1359-4426-b06d-a7825eab8b7b','b4da100e-1344-47de-a137-10dc041bf3ea','Batom','Cosméticos',20.00,3,9.00,'{"status":"ATIVO","descricao":"","imagens":["FOTO_A"]}'),
 ('b0b9d2b9-2841-46aa-b9d5-7c25f1e7e1a0','b4da100e-1344-47de-a137-10dc041bf3ea','Perfume Floral 30 ml','',35.00,10,14.00,'{"status":"ATIVO","descricao":"","imagens":[]}'),
 ('3af60b0f-e0b5-464a-b19a-180cf7ce8350','b4da100e-1344-47de-a137-10dc041bf3ea','Delineador Preto','',14.90,14,5.00,'{"status":"ATIVO","descricao":"","imagens":[]}'),
 ('971d1163-4c63-4d92-851b-9e38d6788199','b4da100e-1344-47de-a137-10dc041bf3ea','Sabonete Liquido Lavanda','',9.90,15,3.00,'{"status":"ATIVO","descricao":"","imagens":[]}'),
 ('fd7f40ec-1ace-42ec-b7c8-74ad46f8622a','b4da100e-1344-47de-a137-10dc041bf3ea','Batom Matte Cereja','',12.90,12,4.00,'{"status":"ATIVO","descricao":"","imagens":[]}'),
 ('98629501-6bda-4cd3-a4e1-191f8d789ba3','b4da100e-1344-47de-a137-10dc041bf3ea','Maquiagem','adada',35.00,0,15.00,'{"status":"ATIVO","descricao":"","imagens":["FOTO_B"]}')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.crm_estoque_variantes (empresa_id, produto_id, chave, cor, tamanho, hex, quantidade) VALUES
 ('b4da100e-1344-47de-a137-10dc041bf3ea','98629501-6bda-4cd3-a4e1-191f8d789ba3','unica|','Unica','','#22C55E',0)
ON CONFLICT DO NOTHING;
