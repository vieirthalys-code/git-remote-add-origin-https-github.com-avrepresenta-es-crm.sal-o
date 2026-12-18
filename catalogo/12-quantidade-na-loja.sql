-- 12) Quantidade de cada peca no site, ligada por loja.
--
-- Cada produto ja tinha "exibir_quantidade" (desligado, e sem caixa no CRM).
-- Agora a loja tambem tem: ligada, o site recebe quantas pecas tem de cada
-- cor e tamanho (descontado o que esta reservado em pedido aberto), em todos
-- os produtos da loja. Desligada, fica como era.
--
--   * crm_catalogo_lojas ganha exibir_quantidade (falso para todas).
--   * crm_catalogo_loja_api le e grava o campo; quem salva sem mandar o campo
--     (o CRM antigo) deixa como esta.
--   * crm_catalogo_publico manda a quantidade quando o produto OU a loja
--     pedem. Nada mais muda na vitrine.
--   * A Fashion Kids sai ligada (pedido da dona, 18/12/2026).
--
-- Desfazer: 12-quantidade-na-loja-desfazer.sql.

BEGIN;

ALTER TABLE public.crm_catalogo_lojas
  ADD COLUMN IF NOT EXISTS exibir_quantidade BOOLEAN NOT NULL DEFAULT FALSE;

CREATE OR REPLACE FUNCTION public.crm_catalogo_loja_api(p_empresa uuid, p_token text, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_acao   TEXT := COALESCE(p_dados->>'acao', '');
  v_login  BOOLEAN := FALSE;
  v_admin  BOOLEAN := FALSE;
  v_l      public.crm_catalogo_lojas%ROWTYPE;
  v_existe BOOLEAN := FALSE;
  v_slug   TEXT;
  v_titulo TEXT;
  v_chamada TEXT;
  v_descricao TEXT;
  v_trocas TEXT;
  v_logo   TEXT;
  v_banner TEXT;
  v_tinta  TEXT;
  v_fundo  TEXT;
  v_destaque TEXT;
  v_publicado BOOLEAN;
  v_qtd    BOOLEAN;
  v_reservados TEXT[] := ARRAY['api','assets','favicon','favicon.ico','robots.txt','sitemap.xml',
                               'imagem','produto','sacola','ir','_health','www','admin','loja'];
  v_re_img TEXT := '^(https://[^[:space:]]+|data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$';
BEGIN
  IF p_empresa IS NULL OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'DADOS_INVALIDOS');
  END IF;

  SELECT COUNT(*) > 0,
         COALESCE(BOOL_OR(UPPER(BTRIM(COALESCE(u.perfil, ''))) = 'ADMIN'), FALSE)
    INTO v_login, v_admin
    FROM public.crm_sessoes s
    JOIN public.crm_usuarios u
      ON u.empresa_id = s.empresa_id AND u.auth_user_id = s.auth_user_id
    JOIN public.crm_empresas e ON e.id = s.empresa_id
   WHERE s.empresa_id = p_empresa
     AND s.token_hash = digest(COALESCE(p_token, ''), 'sha256')
     AND s.expira_em > now() AND s.revogada = FALSE
     AND u.ativo = TRUE AND e.ativo = TRUE;

  IF NOT v_login OR NOT public.crm_av_acesso_liberado(p_empresa) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'NAO_AUTORIZADO');
  END IF;

  SELECT * INTO v_l FROM public.crm_catalogo_lojas WHERE empresa_id = p_empresa;
  v_existe := FOUND;

  IF v_acao = 'loja_ler' THEN
    RETURN jsonb_build_object(
      'ok', true,
      'existe', v_existe,
      'pode_editar', v_admin,
      'loja', jsonb_build_object(
        'slug',            COALESCE(v_l.slug, ''),
        'publicado',       COALESCE(v_l.publicado, false),
        'exibir_quantidade', COALESCE(v_l.exibir_quantidade, false),
        'titulo',          COALESCE(v_l.titulo, ''),
        'chamada',         COALESCE(v_l.chamada, ''),
        'descricao',       COALESCE(v_l.descricao, ''),
        'politica_trocas', COALESCE(v_l.politica_trocas, ''),
        'logo',            COALESCE(v_l.logo_url, ''),
        'banner',          COALESCE(v_l.banner_url, ''),
        'cores', jsonb_build_object(
          'tinta',    COALESCE(v_l.cor_tinta, '#20201e'),
          'fundo',    COALESCE(v_l.cor_fundo, '#f6f5f2'),
          'destaque', COALESCE(v_l.cor_destaque, '#2b6e93'))),
      'whatsapp', public.crm_catalogo_whatsapp(p_empresa, COALESCE(v_l.whatsapp, '')));
  END IF;

  IF v_acao <> 'loja_salvar' THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'ACAO_INVALIDA');
  END IF;

  IF NOT v_admin THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'NAO_AUTORIZADO',
      'mensagem', 'Somente o administrador pode mexer nos ajustes da loja.');
  END IF;

  v_titulo    := BTRIM(COALESCE(p_dados->>'titulo', ''));
  v_chamada   := BTRIM(COALESCE(p_dados->>'chamada', ''));
  v_descricao := BTRIM(COALESCE(p_dados->>'descricao', ''));
  v_trocas    := BTRIM(COALESCE(p_dados->>'politica_trocas', ''));
  v_logo      := BTRIM(COALESCE(p_dados->>'logo', ''));
  v_banner    := BTRIM(COALESCE(p_dados->>'banner', ''));
  v_tinta     := LOWER(BTRIM(COALESCE(p_dados#>>'{cores,tinta}',    '#20201e')));
  v_fundo     := LOWER(BTRIM(COALESCE(p_dados#>>'{cores,fundo}',    '#f6f5f2')));
  v_destaque  := LOWER(BTRIM(COALESCE(p_dados#>>'{cores,destaque}', '#2b6e93')));
  v_publicado := COALESCE((p_dados->>'publicado')::boolean, FALSE);
  -- Quem nao manda o campo (CRM antigo) deixa como esta.
  v_qtd := CASE WHEN p_dados ? 'exibir_quantidade'
                THEN public.crm_catalogo_bool(p_dados->>'exibir_quantidade', FALSE)
                ELSE COALESCE(v_l.exibir_quantidade, FALSE) END;

  IF v_titulo = '' OR LENGTH(v_titulo) > 80 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'TITULO_INVALIDO',
      'mensagem', 'O nome da loja precisa ter de 1 a 80 letras.');
  END IF;
  IF LENGTH(v_chamada) > 160 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'CHAMADA_LONGA',
      'mensagem', 'A frase de abertura passou de 160 letras.');
  END IF;
  IF LENGTH(v_descricao) > 2000 OR LENGTH(v_trocas) > 2000 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'TEXTO_LONGO',
      'mensagem', 'Cada texto da loja cabe em ate 2000 letras.');
  END IF;
  IF v_tinta !~ '^#[0-9a-f]{6}$' OR v_fundo !~ '^#[0-9a-f]{6}$' OR v_destaque !~ '^#[0-9a-f]{6}$' THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'COR_INVALIDA',
      'mensagem', 'Cor fora do formato #rrggbb.');
  END IF;
  IF v_logo <> '' AND v_logo !~ v_re_img THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'LOGO_INVALIDA',
      'mensagem', 'A logo precisa ser uma imagem ou um endereco https.');
  END IF;
  IF v_banner <> '' AND v_banner !~ v_re_img THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'BANNER_INVALIDO',
      'mensagem', 'O banner precisa ser uma imagem ou um endereco https.');
  END IF;
  IF LENGTH(v_logo) > 400000 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'LOGO_GRANDE',
      'mensagem', 'A logo ficou pesada demais. Escolha uma imagem menor.');
  END IF;
  IF LENGTH(v_banner) > 900000 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'BANNER_GRANDE',
      'mensagem', 'O banner ficou pesado demais. Escolha uma imagem menor.');
  END IF;

  IF v_existe THEN
    v_slug := v_l.slug;
  ELSE
    v_slug := LOWER(BTRIM(COALESCE(p_dados->>'slug', '')));
    IF v_slug !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' OR v_slug LIKE '%--%' THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ENDERECO_INVALIDO',
        'mensagem', 'O endereco da loja usa letras minusculas, numeros e hifen, de 3 a 40 caracteres.');
    END IF;
    IF v_slug = ANY (v_reservados) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ENDERECO_RESERVADO',
        'mensagem', 'Esse endereco e usado pelo proprio site. Escolha outro.');
    END IF;
    IF EXISTS (SELECT 1 FROM public.crm_catalogo_lojas WHERE slug = v_slug) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ENDERECO_OCUPADO',
        'mensagem', 'Ja existe uma loja com esse endereco. Escolha outro.');
    END IF;
  END IF;

  IF v_existe THEN
    UPDATE public.crm_catalogo_lojas
       SET publicado = v_publicado, titulo = v_titulo, chamada = v_chamada,
           descricao = v_descricao, politica_trocas = v_trocas,
           logo_url = v_logo, banner_url = v_banner,
           cor_tinta = v_tinta, cor_fundo = v_fundo, cor_destaque = v_destaque,
           exibir_quantidade = v_qtd,
           atualizado_em = now()
     WHERE empresa_id = p_empresa
    RETURNING * INTO v_l;
  ELSE
    INSERT INTO public.crm_catalogo_lojas
      (empresa_id, slug, publicado, titulo, chamada, descricao, whatsapp,
       cor_tinta, cor_fundo, cor_destaque, logo_url, banner_url, politica_trocas, exibir_quantidade)
    VALUES
      (p_empresa, v_slug, v_publicado, v_titulo, v_chamada, v_descricao, '',
       v_tinta, v_fundo, v_destaque, v_logo, v_banner, v_trocas, v_qtd)
    RETURNING * INTO v_l;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'existe', true,
    'pode_editar', true,
    'mensagem', CASE WHEN v_existe THEN 'Ajustes da loja salvos.' ELSE 'Loja criada no site.' END,
    'loja', jsonb_build_object(
      'slug', v_l.slug, 'publicado', v_l.publicado, 'titulo', v_l.titulo,
      'exibir_quantidade', v_l.exibir_quantidade,
      'chamada', v_l.chamada, 'descricao', v_l.descricao,
      'politica_trocas', v_l.politica_trocas,
      'logo', v_l.logo_url, 'banner', v_l.banner_url,
      'cores', jsonb_build_object('tinta', v_l.cor_tinta, 'fundo', v_l.cor_fundo,
                                  'destaque', v_l.cor_destaque)),
    'whatsapp', public.crm_catalogo_whatsapp(p_empresa, v_l.whatsapp));
END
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
             'quantidade_disponivel', CASE WHEN (f.exibir_quantidade OR COALESCE(v_loja.exibir_quantidade, FALSE))
                                           THEN GREATEST(0, f.quantidade - public.crm_catalogo_reservado(v_empresa, f.id, NULL)) END,
             'variacoes', COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                         'chave', v.chave, 'cor', v.cor, 'tamanho', v.tamanho, 'hex', BTRIM(v.hex),
                         'disponivel', GREATEST(0, v.quantidade - public.crm_catalogo_reservado(v_empresa, f.id, v.chave)) > 0,
                         'quantidade_disponivel', CASE WHEN (f.exibir_quantidade OR COALESCE(v_loja.exibir_quantidade, FALSE))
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

UPDATE public.crm_catalogo_lojas
   SET exibir_quantidade = TRUE
 WHERE empresa_id = '9eed3374-0b50-4c8d-899c-78dcd6f9fe8d';

COMMIT;
