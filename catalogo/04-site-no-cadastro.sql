-- AV Catálogo 360 — os controles do site passam a morar no próprio cadastro
-- do produto, em crm_estoque_produtos.catalogo -> 'site'.
--
-- Por quê: a página de produtos do CRM já salva esse campo inteiro pela ação
-- "catalogo_salvar" que ela sempre usou. Guardando ali, o lojista controla o
-- site pelo mesmo botão Salvar de sempre, sem endpoint novo, sem papel novo no
-- banco e sem encostar na API de estoque, que não é minha.
--
-- Depois disto a tabela crm_catalogo_produtos não é mais lida por nada. Ela
-- continua de pé de propósito, para não perder o que já estava lá; quem quiser
-- apagar, é o passo 4 do 99-desfazer.sql.
--
-- Nada aqui apaga dado. É tudo CREATE OR REPLACE.

-- ---------------------------------------------------------------------
-- 1. Leitura segura do JSON
--
--    O campo é texto livre: se alguém gravar "amanhã" onde devia ir uma data,
--    um cast comum derruba a consulta inteira e o catálogo da loja sai do ar.
--    pg_input_is_valid (PostgreSQL 16+) deixa devolver NULL em vez de estourar.
-- ---------------------------------------------------------------------
-- Em plpgsql de propósito, não em SQL: função SQL simples o PostgreSQL embute
-- na consulta, e aí o CASE para de proteger o cast — 'R$ 10' num campo de preço
-- derrubava a consulta inteira. Testado: estourava mesmo. Em plpgsql o IF
-- protege de verdade.
CREATE OR REPLACE FUNCTION public.crm_catalogo_bool(p_texto text, p_padrao boolean)
RETURNS boolean LANGUAGE plpgsql STABLE AS $$
DECLARE v text := BTRIM(COALESCE(p_texto, ''));
BEGIN
  IF v = '' THEN RETURN p_padrao; END IF;
  IF pg_input_is_valid(v, 'boolean') THEN RETURN v::boolean; END IF;
  RETURN p_padrao;
END
$$;

CREATE OR REPLACE FUNCTION public.crm_catalogo_num(p_texto text)
RETURNS numeric LANGUAGE plpgsql STABLE AS $$
DECLARE v text := BTRIM(COALESCE(p_texto, ''));
BEGIN
  IF v = '' THEN RETURN NULL; END IF;
  IF pg_input_is_valid(v, 'numeric') THEN RETURN v::numeric; END IF;
  RETURN NULL;
END
$$;

CREATE OR REPLACE FUNCTION public.crm_catalogo_ts(p_texto text)
RETURNS timestamptz LANGUAGE plpgsql STABLE AS $$
DECLARE v text := BTRIM(COALESCE(p_texto, ''));
BEGIN
  IF v = '' THEN RETURN NULL; END IF;
  IF pg_input_is_valid(v, 'timestamptz') THEN RETURN v::timestamptz; END IF;
  RETURN NULL;
END
$$;

-- ---------------------------------------------------------------------
-- 2. A visão que as funções do site leem
--
--    Mesmos nomes de coluna que a tabela antiga tinha, e os mesmos padrões,
--    para o comportamento não mudar em nada. Produto só vai para o site se
--    alguém marcar: sem a chave, publicar é FALSE.
-- ---------------------------------------------------------------------
-- Rede de segurança enquanto a página de produtos do CRM não entra: ela remonta
-- o campo catalogo do zero a cada Salvar, então apagaria a chave 'site' sem
-- querer e o produto sumiria do site. Enquanto a chave não existir, a visão cai
-- de volta na tabela antiga. Quando a página nova estiver no ar preservando a
-- chave, este CASE pode ser simplificado — mas deixar não atrapalha.
CREATE OR REPLACE VIEW public.crm_catalogo_itens AS
SELECT
  p.empresa_id,
  p.id AS produto_id,
  CASE WHEN tem THEN public.crm_catalogo_bool(s->>'publicar', FALSE)
       ELSE COALESCE(cp.publicar, FALSE) END                         AS publicar,
  CASE WHEN tem THEN public.crm_catalogo_bool(s->>'destaque', FALSE)
       ELSE COALESCE(cp.destaque, FALSE) END                         AS destaque,
  CASE WHEN tem THEN public.crm_catalogo_bool(s->>'novidade', FALSE)
       ELSE COALESCE(cp.novidade, FALSE) END                         AS novidade,
  CASE WHEN tem THEN COALESCE(public.crm_catalogo_num(s->>'ordem'), 0)::int
       ELSE COALESCE(cp.ordem, 0) END                                AS ordem,
  CASE WHEN tem THEN public.crm_catalogo_bool(s->>'exibir_preco', TRUE)
       ELSE COALESCE(cp.exibir_preco, TRUE) END                      AS exibir_preco,
  CASE WHEN tem THEN public.crm_catalogo_bool(s->>'exibir_disponibilidade', TRUE)
       ELSE COALESCE(cp.exibir_disponibilidade, TRUE) END            AS exibir_disponibilidade,
  CASE WHEN tem THEN public.crm_catalogo_bool(s->>'exibir_quantidade', FALSE)
       ELSE COALESCE(cp.exibir_quantidade, FALSE) END                AS exibir_quantidade,
  CASE WHEN tem THEN LEFT(COALESCE(s->>'subcategoria',''), 80)
       ELSE COALESCE(cp.subcategoria, '')::text END                        AS subcategoria,
  CASE WHEN tem THEN LEFT(COALESCE(s->>'marca',''), 80)
       ELSE COALESCE(cp.marca, '')::text END                               AS marca,
  CASE WHEN tem THEN (CASE WHEN public.crm_catalogo_num(s->>'preco_promocional') >= 0
                           THEN public.crm_catalogo_num(s->>'preco_promocional') END)
       ELSE cp.preco_promocional END                                 AS preco_promocional,
  CASE WHEN tem THEN public.crm_catalogo_ts(s->>'promo_inicio')
       ELSE cp.promo_inicio END                                      AS promo_inicio,
  CASE WHEN tem THEN public.crm_catalogo_ts(s->>'promo_fim')
       ELSE cp.promo_fim END                                         AS promo_fim
FROM public.crm_estoque_produtos p
LEFT JOIN public.crm_catalogo_produtos cp
       ON cp.empresa_id = p.empresa_id AND cp.produto_id = p.id
CROSS JOIN LATERAL (
  SELECT jsonb_typeof(p.catalogo->'site') = 'object',
         CASE WHEN jsonb_typeof(p.catalogo->'site') = 'object'
              THEN p.catalogo->'site' ELSE '{}'::jsonb END
) AS j(tem, s);

COMMENT ON VIEW public.crm_catalogo_itens IS
  'O que cada produto mostra no catálogo público. Vem de crm_estoque_produtos.catalogo->site, gravado pela própria página de produtos do CRM.';

-- A visão não é dada a ninguém: as funções do site são SECURITY DEFINER e leem
-- como dono. O papel crm_catalogo_site continua sem enxergar nada.
REVOKE ALL ON public.crm_catalogo_itens FROM PUBLIC;

-- ---------------------------------------------------------------------
-- 3. Trazer para o cadastro o que já estava na tabela antiga
--
--    Roda uma vez. É idempotente: só escreve onde ainda não existe a chave
--    'site', então rodar de novo não desfaz ajuste feito depois pelo CRM.
-- ---------------------------------------------------------------------
UPDATE public.crm_estoque_produtos p
   SET catalogo = COALESCE(p.catalogo, '{}'::jsonb) || jsonb_build_object('site',
         jsonb_strip_nulls(jsonb_build_object(
           'publicar',               cp.publicar,
           'destaque',               cp.destaque,
           'novidade',               cp.novidade,
           'ordem',                  cp.ordem,
           'exibir_preco',           cp.exibir_preco,
           'exibir_disponibilidade', cp.exibir_disponibilidade,
           'exibir_quantidade',      cp.exibir_quantidade,
           'subcategoria',           NULLIF(cp.subcategoria, ''),
           'marca',                  NULLIF(cp.marca, ''),
           'preco_promocional',      cp.preco_promocional,
           'promo_inicio',           cp.promo_inicio,
           'promo_fim',              cp.promo_fim
         )))
  FROM public.crm_catalogo_produtos cp
 WHERE cp.empresa_id = p.empresa_id
   AND cp.produto_id = p.id
   AND jsonb_typeof(COALESCE(p.catalogo, '{}'::jsonb)->'site') IS DISTINCT FROM 'object';

-- ---------------------------------------------------------------------
-- 4. Conferência
-- ---------------------------------------------------------------------
-- SELECT count(*) FILTER (WHERE publicar) AS no_site, count(*) AS total
--   FROM public.crm_catalogo_itens;
--
-- Datas e números tortos não derrubam mais nada:
-- SELECT public.crm_catalogo_ts('amanha')   IS NULL AS data_torta_virou_nulo,
--        public.crm_catalogo_num('R$ 10')   IS NULL AS preco_torto_virou_nulo,
--        public.crm_catalogo_bool('talvez', TRUE)   AS sem_sentido_usa_padrao;

-- Antes e depois tem que bater:
-- SELECT (SELECT count(*) FROM public.crm_catalogo_produtos WHERE publicar) AS na_tabela_antiga,
--        (SELECT count(*) FROM public.crm_catalogo_itens     WHERE publicar) AS no_cadastro;
