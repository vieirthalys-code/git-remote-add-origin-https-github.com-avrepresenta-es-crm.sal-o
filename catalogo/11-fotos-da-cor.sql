-- Foto de cada cor.
--
-- No CRM, cada foto do produto pode dizer de qual cor ela e ("Esta foto e da
-- cor: Preto"). Isso fica em catalogo.fotos_cor, que o CRM ja grava junto com
-- o resto do cadastro: um objeto { marca da foto: cor }. Nenhuma tabela muda.
--
-- A marca da foto e o tamanho do texto da foto mais os 32 ultimos caracteres.
-- Assim a marcacao continua certa se a foto mudar de lugar ou outra for
-- apagada, sem precisar calcular nada pesado a cada visita.
--
-- Aqui:
--   1) crm_catalogo_marca_da_foto: a mesma conta que o CRM faz.
--   2) crm_catalogo_cores_das_fotos: para cada foto, na ordem, a cor dela ou
--      "" (vale para todas as cores).
--   3) a vitrine (crm_catalogo_publico) passa a devolver "fotos_cor" ao lado
--      de "imagens". O resto da vitrine fica igual ao 03.
--
-- Para desfazer: 11-fotos-da-cor-desfazer.sql.

BEGIN;

CREATE OR REPLACE FUNCTION public.crm_catalogo_marca_da_foto(p_foto text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
AS $function$
  SELECT length(COALESCE(p_foto, ''))::text || ':' || right(COALESCE(p_foto, ''), 32)
$function$;

CREATE OR REPLACE FUNCTION public.crm_catalogo_cores_das_fotos(p_catalogo jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
AS $function$
  SELECT COALESCE(jsonb_agg(
           CASE WHEN jsonb_typeof(p_catalogo->'fotos_cor') = 'object' AND jsonb_typeof(x.e) = 'string'
                THEN COALESCE(left(btrim(p_catalogo->'fotos_cor'->>public.crm_catalogo_marca_da_foto(x.e #>> '{}')), 50), '')
                ELSE '' END
           ORDER BY x.o), '[]'::jsonb)
    FROM jsonb_array_elements(
           CASE WHEN jsonb_typeof(p_catalogo->'imagens') = 'array' THEN p_catalogo->'imagens' ELSE '[]'::jsonb END
         ) WITH ORDINALITY AS x(e, o)
$function$;

CREATE OR REPLACE FUNCTION public.crm_catalogo_publico(p_slug text, p_dados jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_loja     RECORD;
  v_empresa  UUID;
  v_acao     TEXT    := COALESCE(p_dados->>'acao','vitrine');
  v_pagina   INTEGER := GREATEST(1, COALESCE(NULLIF(p_dados->>'pagina','')::int, 1));
  v_limite   INTEGER := LEAST(48, GREATEST(1, COALESCE(NULLIF(p_dados->>'limite','')::int, 24)));
  v_busca    TEXT    := NULLIF(BTRIM(COALESCE(p_dados->>'busca','')),'');
  v_categoria TEXT   := NULLIF(BTRIM(COALESCE(p_dados->>'categoria','')),'');
  v_so_promo BOOLEAN := COALESCE(NULLIF(p_dados->>'promocao','')::boolean, FALSE);
  v_so_novo  BOOLEAN := COALESCE(NULLIF(p_dados->>'novidade','')::boolean, FALSE);
  v_produto  UUID    := NULLIF(BTRIM(COALESCE(p_dados->>'produto_id','')),'')::uuid;
  v_total    INTEGER := 0;
  v_itens    JSONB;
  v_cats     JSONB;
BEGIN
  IF jsonb_typeof(COALESCE(p_dados,'{}'::jsonb)) IS DISTINCT FROM 'object' THEN
    RETURN jsonb_build_object('ok',FALSE,'erro','DADOS_INVALIDOS');
  END IF;

  SELECT l.* INTO v_loja FROM public.crm_catalogo_lojas l
   WHERE lower(l.slug) = lower(BTRIM(COALESCE(p_slug,''))) AND l.publicado = TRUE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok',FALSE,'erro','LOJA_NAO_ENCONTRADA');
  END IF;
  v_empresa := v_loja.empresa_id;


  WITH base AS (
    SELECT p.id, p.sku, p.nome, p.categoria, p.unidade, p.preco_venda, p.quantidade, p.catalogo,
           cp.destaque, cp.novidade, cp.ordem, cp.exibir_preco, cp.exibir_disponibilidade,
           cp.exibir_quantidade, cp.subcategoria, cp.marca, cp.preco_promocional, cp.promo_fim,
           (cp.preco_promocional IS NOT NULL
            AND cp.preco_promocional < p.preco_venda
            AND (cp.promo_inicio IS NULL OR cp.promo_inicio <= now())
            AND (cp.promo_fim    IS NULL OR cp.promo_fim    >  now())) AS em_promocao
      FROM public.crm_catalogo_itens cp
      JOIN public.crm_estoque_produtos p
        ON p.id = cp.produto_id AND p.empresa_id = cp.empresa_id
     WHERE cp.empresa_id = v_empresa
       AND cp.publicar = TRUE
       AND UPPER(COALESCE(p.catalogo->>'status','ATIVO')) <> 'INATIVO'
  ), filtrado AS (
    SELECT * FROM base b
     WHERE (v_produto IS NULL OR b.id = v_produto)
       AND (v_categoria IS NULL OR lower(b.categoria) = lower(v_categoria))
       AND (v_busca IS NULL OR b.nome ILIKE '%'||v_busca||'%' OR b.catalogo->>'descricao' ILIKE '%'||v_busca||'%')
       AND (NOT v_so_promo OR b.em_promocao)
       AND (NOT v_so_novo  OR b.novidade)
  )
  SELECT COUNT(*)::int,
         COALESCE(jsonb_agg(linha ORDER BY ordem, destaque DESC, nome) FILTER (WHERE rn > (v_pagina-1)*v_limite AND rn <= v_pagina*v_limite), '[]'::jsonb)
    INTO v_total, v_itens
  FROM (
    SELECT f.ordem, f.destaque, f.nome,
           row_number() OVER (ORDER BY f.ordem, f.destaque DESC, f.nome) AS rn,
           jsonb_build_object(
             'id', f.id,
             'nome', f.nome,
             'categoria', f.categoria,
             'subcategoria', f.subcategoria,
             'marca', f.marca,
             'descricao', COALESCE(f.catalogo->>'descricao',''),
             'imagens', COALESCE(f.catalogo->'imagens','[]'::jsonb),
             'fotos_cor', public.crm_catalogo_cores_das_fotos(f.catalogo),
             'destaque', f.destaque,
             'novidade', f.novidade,
             'em_promocao', f.em_promocao,
             'promo_termina_em', f.promo_fim,
             'exibir_preco', f.exibir_preco,
             'preco', CASE WHEN f.exibir_preco THEN f.preco_venda END,
             'preco_promocional', CASE WHEN f.exibir_preco AND f.em_promocao THEN f.preco_promocional END,
             'preco_atual', CASE WHEN f.exibir_preco THEN (CASE WHEN f.em_promocao THEN f.preco_promocional ELSE f.preco_venda END) END,
             'desconto_percentual', CASE WHEN f.exibir_preco AND f.em_promocao AND f.preco_venda > 0
                                         THEN ROUND((1 - f.preco_promocional / f.preco_venda) * 100) END,
             'disponivel', CASE WHEN f.exibir_disponibilidade THEN (f.quantidade - public.crm_catalogo_reservado(v_empresa, f.id, NULL)) > 0 END,
             'quantidade_disponivel', CASE WHEN f.exibir_quantidade
                                           THEN GREATEST(0, f.quantidade - public.crm_catalogo_reservado(v_empresa, f.id, NULL)) END,
             'variacoes', COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                         'chave', v.chave, 'cor', v.cor, 'tamanho', v.tamanho, 'hex', BTRIM(v.hex),
                         'disponivel', GREATEST(0, v.quantidade - public.crm_catalogo_reservado(v_empresa, f.id, v.chave)) > 0,
                         'quantidade_disponivel', CASE WHEN f.exibir_quantidade
                                                       THEN GREATEST(0, v.quantidade - public.crm_catalogo_reservado(v_empresa, f.id, v.chave)) END)
                       ORDER BY v.cor, v.tamanho)
                  FROM public.crm_estoque_variantes v
                 WHERE v.empresa_id = v_empresa AND v.produto_id = f.id), '[]'::jsonb)
           ) AS linha
      FROM filtrado f
  ) z;

  SELECT COALESCE(jsonb_agg(DISTINCT c ORDER BY c), '[]'::jsonb) INTO v_cats
    FROM (SELECT p.categoria AS c
            FROM public.crm_catalogo_itens cp
            JOIN public.crm_estoque_produtos p ON p.id = cp.produto_id AND p.empresa_id = cp.empresa_id
           WHERE cp.empresa_id = v_empresa AND cp.publicar = TRUE AND BTRIM(COALESCE(p.categoria,'')) <> '') q;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'loja', jsonb_build_object(
      'slug', v_loja.slug,
      'titulo', v_loja.titulo,
      'chamada', v_loja.chamada,
      'descricao', v_loja.descricao,
      'whatsapp', public.crm_catalogo_whatsapp(v_loja.empresa_id, v_loja.whatsapp),
      'cores', jsonb_build_object('tinta', v_loja.cor_tinta, 'fundo', v_loja.cor_fundo, 'destaque', v_loja.cor_destaque),
      'logo', v_loja.logo_url,
      'banner', v_loja.banner_url,
      'politica_trocas', v_loja.politica_trocas),
    'categorias', v_cats,
    'pagina', v_pagina,
    'limite', v_limite,
    'total', v_total,
    'produtos', v_itens,
    'servidor_em', now());
END
$function$;

COMMIT;
