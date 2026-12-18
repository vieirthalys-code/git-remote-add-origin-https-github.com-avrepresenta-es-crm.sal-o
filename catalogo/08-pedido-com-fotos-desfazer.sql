-- Desfaz o 08-pedido-com-fotos.sql.
--
-- Volta a funcao de registrar pedido exatamente como estava antes (texto
-- conferido pela impressao md5 8cffd0bdcfe371ac96aa38f3b57b8318 do
-- pg_get_functiondef), apaga a funcao de leitura pelo link e tira a coluna do
-- codigo. Os pedidos e os itens continuam todos la; so os links deixam de
-- abrir.
--
-- Rode SO depois de voltar o site para a versao sem a pagina /pedido, senao a
-- mensagem do WhatsApp continuaria levando um link que nao abre.

BEGIN;

CREATE OR REPLACE FUNCTION public.crm_catalogo_intencao_criar(p_slug text, p_itens jsonb, p_cliente jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_conf    JSONB;
  v_empresa UUID;
  v_chave   TEXT;
  v_id      UUID;
  v_numero  BIGINT;
  v_tenta   INTEGER := 0;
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
        SELECT v_id, (ordinalidade)::int, (item->>'produto_id')::uuid,
               LEFT(COALESCE(item->>'nome', ''), 200), LEFT(COALESCE(item->>'cor', ''), 60),
               LEFT(COALESCE(item->>'tamanho', ''), 30), (item->>'quantidade')::numeric,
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

  RETURN jsonb_build_object(
    'ok', TRUE,
    'loja', v_conf->'loja',
    'itens', v_conf->'itens',
    'total', (v_conf->>'total')::numeric,
    'aviso_geral', v_conf->'aviso_geral'
  );
END;
$function$
;

DROP FUNCTION IF EXISTS public.crm_catalogo_pedido_publico(text, text);
DROP INDEX IF EXISTS public.crm_catalogo_intencoes_codigo_link;
ALTER TABLE public.crm_catalogo_intencoes DROP COLUMN IF EXISTS codigo_link;

COMMIT;

-- Conferir:
--   SELECT md5(pg_get_functiondef('public.crm_catalogo_intencao_criar(text,jsonb,jsonb)'::regprocedure));
--   -- deve dar 8cffd0bdcfe371ac96aa38f3b57b8318
