-- O pedido do catalogo ganha um endereco proprio, com as fotos das pecas.
--
-- Quando o cliente finaliza, a mensagem que vai para o WhatsApp da loja leva
-- um link /pedido/<codigo>. Quem abre ve cada peca com foto, cor, tamanho,
-- quantidade e valor, para separar e entregar sem ter de procurar produto.
--
-- O codigo e sorteado (96 bits) e nao tem nada do sistema: nao e o numero do
-- pedido nem o id. Sem o link, ninguem chega no pedido.
--
-- Nada some aqui: so acrescenta uma coluna, troca o retorno de uma funcao
-- (que passa a devolver tambem o codigo e a hora) e cria uma funcao nova de
-- leitura. Para desfazer, rode 08-pedido-com-fotos-desfazer.sql.

BEGIN;

-- 1) O codigo do link. Os pedidos que ja existem ganham o seu agora.
ALTER TABLE public.crm_catalogo_intencoes
  ADD COLUMN IF NOT EXISTS codigo_link VARCHAR(32);

UPDATE public.crm_catalogo_intencoes
   SET codigo_link = translate(encode(public.gen_random_bytes(12), 'base64'), '+/', '-_')
 WHERE codigo_link IS NULL;

ALTER TABLE public.crm_catalogo_intencoes
  ALTER COLUMN codigo_link SET DEFAULT translate(encode(public.gen_random_bytes(12), 'base64'), '+/', '-_');
ALTER TABLE public.crm_catalogo_intencoes
  ALTER COLUMN codigo_link SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS crm_catalogo_intencoes_codigo_link
  ON public.crm_catalogo_intencoes (codigo_link);

-- 2) Registrar o pedido: igual ao de antes, mas devolve tambem o codigo do
--    link e a hora. CREATE OR REPLACE mantem dono e permissoes.
CREATE OR REPLACE FUNCTION public.crm_catalogo_intencao_criar(p_slug text, p_itens jsonb, p_cliente jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $funcao$
DECLARE
  v_conf    JSONB;
  v_empresa UUID;
  v_chave   TEXT;
  v_id      UUID;
  v_numero  BIGINT;
  v_tenta   INTEGER := 0;
  v_codigo  TEXT;
  v_quando  TIMESTAMPTZ;
BEGIN
  v_conf := public.crm_catalogo_conferir(p_slug, p_itens);
  IF COALESCE((v_conf->>'ok')::boolean, FALSE) IS NOT TRUE THEN
    RETURN v_conf;
  END IF;
  IF jsonb_array_length(COALESCE(v_conf->'itens', '[]'::jsonb)) = 0 THEN
    RETURN jsonb_build_object('ok', FALSE, 'erro', 'SACOLA_VAZIA', 'conferencia', v_conf);
  END IF;

  SELECT l.empresa_id INTO v_empresa
    FROM public.crm_catalogo_lojas l
   WHERE lower(l.slug) = lower(BTRIM(COALESCE(p_slug, ''))) AND l.publicado = TRUE;

  v_chave := LEFT(NULLIF(BTRIM(COALESCE(p_cliente->>'chave', '')), ''), 80);
  IF v_chave IS NULL THEN v_chave := gen_random_uuid()::text; END IF;

  -- Mesma chave, mesmo pedido: nao duplica se o cliente apertar duas vezes.
  SELECT i.id INTO v_id
    FROM public.crm_catalogo_intencoes i
   WHERE i.empresa_id = v_empresa AND i.chave_cliente = v_chave;

  IF v_id IS NULL THEN
    LOOP
      v_tenta := v_tenta + 1;
      BEGIN
        SELECT COALESCE(MAX(i.numero), 0) + 1 INTO v_numero
          FROM public.crm_catalogo_intencoes i WHERE i.empresa_id = v_empresa;

        INSERT INTO public.crm_catalogo_intencoes (empresa_id, numero, chave_cliente, total, origem, situacao)
        VALUES (v_empresa, v_numero, v_chave, (v_conf->>'total')::numeric, 'Catalogo Digital', 'Aguardando atendimento')
        RETURNING id INTO v_id;

        INSERT INTO public.crm_catalogo_intencao_itens
          (intencao_id, linha, produto_id, nome, cor, tamanho, quantidade, preco_unitario, subtotal)
        SELECT v_id,
               (ordinalidade)::int,
               (item->>'produto_id')::uuid,
               LEFT(COALESCE(item->>'nome', ''), 200),
               LEFT(COALESCE(item->>'cor', ''), 60),
               LEFT(COALESCE(item->>'tamanho', ''), 30),
               (item->>'quantidade')::numeric,
               COALESCE(NULLIF(item->>'preco_unitario', '')::numeric, 0),
               COALESCE(NULLIF(item->>'subtotal', '')::numeric, 0)
          FROM jsonb_array_elements(v_conf->'itens') WITH ORDINALITY AS t(item, ordinalidade);

        EXIT;
      EXCEPTION WHEN unique_violation THEN
        IF v_tenta >= 4 THEN RAISE; END IF;
        SELECT i.id INTO v_id
          FROM public.crm_catalogo_intencoes i
         WHERE i.empresa_id = v_empresa AND i.chave_cliente = v_chave;
        IF v_id IS NOT NULL THEN EXIT; END IF;
      END;
    END LOOP;
  END IF;

  SELECT i.codigo_link, i.criado_em INTO v_codigo, v_quando
    FROM public.crm_catalogo_intencoes i WHERE i.id = v_id;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'loja', v_conf->'loja',
    'itens', v_conf->'itens',
    'total', (v_conf->>'total')::numeric,
    'aviso_geral', v_conf->'aviso_geral',
    'codigo', v_codigo,
    'criado_em', v_quando
  );
END;
$funcao$;

-- 3) Ler o pedido pelo link. So le; devolve o que foi pedido do jeito que
--    foi gravado na hora (nome, cor, tamanho, quantidade, valor), e diz se a
--    peca ainda esta no catalogo para o site mostrar a foto.
CREATE OR REPLACE FUNCTION public.crm_catalogo_pedido_publico(p_slug text, p_codigo text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $funcao$
DECLARE
  v_empresa UUID;
  v_id      UUID;
  v_total   NUMERIC;
  v_quando  TIMESTAMPTZ;
  v_itens   JSONB;
BEGIN
  IF COALESCE(p_codigo, '') !~ '^[A-Za-z0-9_-]{16,32}$' THEN
    RETURN jsonb_build_object('ok', FALSE, 'erro', 'PEDIDO_NAO_ENCONTRADO');
  END IF;

  SELECT l.empresa_id INTO v_empresa
    FROM public.crm_catalogo_lojas l
   WHERE lower(l.slug) = lower(BTRIM(COALESCE(p_slug, ''))) AND l.publicado = TRUE;
  IF v_empresa IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'erro', 'LOJA_NAO_ENCONTRADA');
  END IF;

  SELECT i.id, i.total, i.criado_em INTO v_id, v_total, v_quando
    FROM public.crm_catalogo_intencoes i
   WHERE i.empresa_id = v_empresa AND i.codigo_link = p_codigo;
  IF v_id IS NULL THEN
    RETURN jsonb_build_object('ok', FALSE, 'erro', 'PEDIDO_NAO_ENCONTRADO');
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'produto_id',     t.produto_id,
           'nome',           t.nome,
           'cor',            t.cor,
           'tamanho',        t.tamanho,
           'quantidade',     t.quantidade,
           'preco_unitario', t.preco_unitario,
           'subtotal',       t.subtotal,
           'no_catalogo',    EXISTS (
              SELECT 1
                FROM public.crm_catalogo_itens cp
                JOIN public.crm_estoque_produtos p ON p.id = cp.produto_id AND p.empresa_id = cp.empresa_id
               WHERE cp.empresa_id = v_empresa AND cp.produto_id = t.produto_id AND cp.publicar = TRUE
                 AND UPPER(COALESCE(p.catalogo->>'status', 'ATIVO')) <> 'INATIVO'),
           'tem_foto',       EXISTS (
              SELECT 1
                FROM public.crm_catalogo_itens cp
                JOIN public.crm_estoque_produtos p ON p.id = cp.produto_id AND p.empresa_id = cp.empresa_id
               WHERE cp.empresa_id = v_empresa AND cp.produto_id = t.produto_id AND cp.publicar = TRUE
                 AND UPPER(COALESCE(p.catalogo->>'status', 'ATIVO')) <> 'INATIVO'
                 AND jsonb_typeof(p.catalogo->'imagens') = 'array'
                 AND jsonb_array_length(p.catalogo->'imagens') > 0)
         ) ORDER BY t.linha), '[]'::jsonb)
    INTO v_itens
    FROM public.crm_catalogo_intencao_itens t
   WHERE t.intencao_id = v_id;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'pedido', jsonb_build_object('criado_em', v_quando, 'total', v_total, 'itens', v_itens)
  );
END;
$funcao$;

-- Quem pode ler pelo link: o site, e so isso.
REVOKE ALL ON FUNCTION public.crm_catalogo_pedido_publico(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crm_catalogo_pedido_publico(text, text) TO crm_catalogo_site;

COMMIT;

-- Conferir depois de rodar:
--   SELECT count(*) AS pedidos, count(codigo_link) AS com_link FROM public.crm_catalogo_intencoes;
--   SELECT has_function_privilege('crm_catalogo_site', 'public.crm_catalogo_pedido_publico(text,text)', 'EXECUTE');
