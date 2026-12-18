-- Aviso de pedido novo no celular da loja, como notificacao de aplicativo.
--
-- Quem cuida da loja abre "Pedidos do site" no CRM e liga o aviso naquele
-- aparelho. O navegador entrega um endereco de entrega (do Google, da Apple,
-- da Mozilla ou da Microsoft) e duas chaves; isso fica guardado aqui. Quando
-- um cliente finaliza um pedido no site, o site pega esses enderecos e manda a
-- notificacao, cifrada de ponta a ponta: quem entrega nao consegue ler.
--
-- Partes:
--   1) crm_catalogo_avisos: um aparelho por linha, de cada empresa.
--   2) avisado_em em crm_catalogo_intencoes: cada pedido avisa uma vez so,
--      mesmo que o cliente aperte "Finalizar" de novo na mesma sacola.
--   3) crm_catalogo_avisos_api: ligar, desligar e conferir, pelo CRM, com a
--      mesma conferencia de sessao do 09; entra pelo mesmo desvio na porta
--      crm_estoque_escalavel_api.
--   4) tres funcoes para o site (papel crm_catalogo_site), que nao enxerga a
--      tabela: pegar os aparelhos de um pedido novo, mandar um teste e tirar
--      um aparelho que o servico de entrega disse que nao existe mais.
--
-- Para desfazer: 10-avisos-no-celular-desfazer.sql.

BEGIN;

CREATE TABLE IF NOT EXISTS public.crm_catalogo_avisos (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id    UUID NOT NULL,
  endpoint      TEXT NOT NULL,
  p256dh        TEXT NOT NULL,
  auth          TEXT NOT NULL,
  aparelho      VARCHAR(60) NOT NULL DEFAULT '',
  criado_em     TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  teste_em      TIMESTAMPTZ,
  CONSTRAINT crm_catalogo_avisos_chaves_ok
    CHECK (p256dh ~ '^[A-Za-z0-9_-]{87}$' AND auth ~ '^[A-Za-z0-9_-]{22}$')
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_catalogo_avisos_unico
  ON public.crm_catalogo_avisos (empresa_id, endpoint);
CREATE INDEX IF NOT EXISTS crm_catalogo_avisos_endpoint
  ON public.crm_catalogo_avisos (endpoint);
REVOKE ALL ON TABLE public.crm_catalogo_avisos FROM PUBLIC;
-- Sem politica nenhuma: so as funcoes abaixo (dono postgres) mexem nela.
ALTER TABLE public.crm_catalogo_avisos ENABLE ROW LEVEL SECURITY;

-- Os pedidos que ja existem contam como avisados: so os novos avisam.
ALTER TABLE public.crm_catalogo_intencoes ADD COLUMN IF NOT EXISTS avisado_em TIMESTAMPTZ;
UPDATE public.crm_catalogo_intencoes SET avisado_em = criado_em WHERE avisado_em IS NULL;

-- So endereco de servico de notificacao conhecido. O site confere de novo
-- antes de mandar, para nunca chamar outro endereco.
CREATE OR REPLACE FUNCTION public.crm_catalogo_aviso_endereco_ok(p text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $fn$
  SELECT p IS NOT NULL
     AND length(p) BETWEEN 30 AND 800
     AND p !~ '[[:space:]]'
     AND p ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'
$fn$;

CREATE OR REPLACE FUNCTION public.crm_catalogo_avisos_api(p_empresa uuid, p_token text, p_dados jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_acao     TEXT := COALESCE(p_dados->>'acao', '');
  v_login    BOOLEAN := FALSE;
  v_endpoint TEXT;
  v_p256     TEXT;
  v_auth     TEXT;
  v_aparelho TEXT;
  v_qtd      INTEGER;
  v_este     BOOLEAN;
BEGIN
  IF p_empresa IS NULL OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'DADOS_INVALIDOS');
  END IF;

  -- A mesma conferencia de sessao da tela da loja e dos pedidos (06 e 09).
  SELECT COUNT(*) > 0 INTO v_login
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

  v_endpoint := left(COALESCE(p_dados#>>'{inscricao,endpoint}', p_dados->>'endpoint', ''), 900);

  IF v_acao = 'avisos_ligar' THEN
    v_p256 := COALESCE(p_dados#>>'{inscricao,keys,p256dh}', '');
    v_auth := COALESCE(p_dados#>>'{inscricao,keys,auth}', '');
    IF NOT public.crm_catalogo_aviso_endereco_ok(v_endpoint)
       OR v_p256 !~ '^[A-Za-z0-9_-]{87}$' OR v_auth !~ '^[A-Za-z0-9_-]{22}$' THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'INSCRICAO_INVALIDA');
    END IF;
    v_aparelho := left(BTRIM(regexp_replace(COALESCE(p_dados->>'aparelho', ''), '[^[:alnum:] .,()·/-]', '', 'g')), 60);

    INSERT INTO public.crm_catalogo_avisos (empresa_id, endpoint, p256dh, auth, aparelho)
    VALUES (p_empresa, v_endpoint, v_p256, v_auth, v_aparelho)
    ON CONFLICT (empresa_id, endpoint) DO UPDATE
       SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
           aparelho = EXCLUDED.aparelho, atualizado_em = now();

    -- No maximo dez aparelhos por empresa; os parados ha mais tempo saem,
    -- nunca o que acabou de ligar.
    DELETE FROM public.crm_catalogo_avisos a
     WHERE a.empresa_id = p_empresa
       AND a.id IN (SELECT x.id FROM public.crm_catalogo_avisos x
                     WHERE x.empresa_id = p_empresa
                     ORDER BY (x.endpoint = v_endpoint) DESC, x.atualizado_em DESC, x.criado_em DESC
                    OFFSET 10);

  ELSIF v_acao = 'avisos_desligar' THEN
    DELETE FROM public.crm_catalogo_avisos a
     WHERE a.empresa_id = p_empresa AND a.endpoint = v_endpoint;

  ELSIF v_acao <> 'avisos_estado' THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'ACAO_DESCONHECIDA');
  END IF;

  SELECT COUNT(*), COALESCE(bool_or(a.endpoint = v_endpoint), false) INTO v_qtd, v_este
    FROM public.crm_catalogo_avisos a WHERE a.empresa_id = p_empresa;

  RETURN jsonb_build_object('ok', true, 'aparelhos', v_qtd, 'este_aparelho', v_este);
END;
$fn$;

REVOKE ALL ON FUNCTION public.crm_catalogo_avisos_api(uuid, text, jsonb) FROM PUBLIC;

-- Para o site. Marca o pedido como avisado na mesma hora em que le os
-- aparelhos, entao dois "Finalizar" ao mesmo tempo nao avisam duas vezes.
-- Pedido de mais de um dia nao avisa. Mais de 30 avisos numa hora, para de
-- avisar ate passar (os pedidos continuam chegando no WhatsApp e no CRM).
CREATE OR REPLACE FUNCTION public.crm_catalogo_avisos_do_pedido(p_slug text, p_codigo text)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_empresa  UUID;
  v_id       UUID;
  v_recentes INTEGER;
  v_lista    JSONB;
BEGIN
  IF COALESCE(p_codigo, '') !~ '^[A-Za-z0-9_-]{16,32}$' THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'PEDIDO_NAO_ENCONTRADO');
  END IF;

  SELECT l.empresa_id INTO v_empresa
    FROM public.crm_catalogo_lojas l
   WHERE lower(l.slug) = lower(BTRIM(COALESCE(p_slug, ''))) AND l.publicado = TRUE;
  IF v_empresa IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'LOJA_NAO_ENCONTRADA');
  END IF;

  UPDATE public.crm_catalogo_intencoes i
     SET avisado_em = now()
   WHERE i.empresa_id = v_empresa AND i.codigo_link = p_codigo
     AND i.avisado_em IS NULL AND i.criado_em > now() - interval '1 day'
  RETURNING i.id INTO v_id;
  IF v_id IS NULL THEN
    RETURN jsonb_build_object('ok', true, 'enviar', false);
  END IF;

  SELECT COUNT(*) INTO v_recentes
    FROM public.crm_catalogo_intencoes i
   WHERE i.empresa_id = v_empresa AND i.avisado_em > now() - interval '1 hour';
  IF v_recentes > 30 THEN
    RETURN jsonb_build_object('ok', true, 'enviar', false, 'motivo', 'MUITOS_PEDIDOS');
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('endpoint', a.endpoint, 'p256dh', a.p256dh, 'auth', a.auth)
                            ORDER BY a.atualizado_em DESC), '[]'::jsonb)
    INTO v_lista
    FROM public.crm_catalogo_avisos a
   WHERE a.empresa_id = v_empresa AND public.crm_catalogo_aviso_endereco_ok(a.endpoint);

  RETURN jsonb_build_object('ok', true, 'enviar', jsonb_array_length(v_lista) > 0, 'aparelhos', v_lista);
END;
$fn$;

-- O teste que a pessoa pede no CRM. Um a cada 20 segundos por aparelho.
CREATE OR REPLACE FUNCTION public.crm_catalogo_aviso_teste(p_endpoint text)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_p256 TEXT;
  v_auth TEXT;
BEGIN
  IF NOT public.crm_catalogo_aviso_endereco_ok(p_endpoint) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'APARELHO_DESLIGADO');
  END IF;

  WITH alvo AS (
    SELECT a.id FROM public.crm_catalogo_avisos a
     WHERE a.endpoint = p_endpoint
       AND (a.teste_em IS NULL OR a.teste_em < now() - interval '20 seconds')
     ORDER BY a.atualizado_em DESC LIMIT 1
  )
  UPDATE public.crm_catalogo_avisos a SET teste_em = now()
    FROM alvo WHERE a.id = alvo.id
  RETURNING a.p256dh, a.auth INTO v_p256, v_auth;

  IF v_p256 IS NULL THEN
    IF EXISTS (SELECT 1 FROM public.crm_catalogo_avisos a WHERE a.endpoint = p_endpoint) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ESPERE');
    END IF;
    RETURN jsonb_build_object('ok', false, 'erro', 'APARELHO_DESLIGADO');
  END IF;

  RETURN jsonb_build_object('ok', true, 'endpoint', p_endpoint, 'p256dh', v_p256, 'auth', v_auth);
END;
$fn$;

-- O servico de entrega respondeu que o aparelho nao existe mais (a pessoa
-- limpou o navegador, desinstalou, trocou de celular).
CREATE OR REPLACE FUNCTION public.crm_catalogo_avisos_sumiram(p_endpoints text[])
RETURNS integer
LANGUAGE plpgsql
VOLATILE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_qtd INTEGER;
BEGIN
  IF p_endpoints IS NULL OR cardinality(p_endpoints) = 0 OR cardinality(p_endpoints) > 20 THEN
    RETURN 0;
  END IF;
  DELETE FROM public.crm_catalogo_avisos a WHERE a.endpoint = ANY (p_endpoints);
  GET DIAGNOSTICS v_qtd = ROW_COUNT;
  RETURN v_qtd;
END;
$fn$;

REVOKE ALL ON FUNCTION public.crm_catalogo_avisos_do_pedido(text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.crm_catalogo_aviso_teste(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.crm_catalogo_avisos_sumiram(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crm_catalogo_avisos_do_pedido(text, text) TO crm_catalogo_site;
GRANT EXECUTE ON FUNCTION public.crm_catalogo_aviso_teste(text) TO crm_catalogo_site;
GRANT EXECUTE ON FUNCTION public.crm_catalogo_avisos_sumiram(text[]) TO crm_catalogo_site;

-- O desvio na porta do CRM, do mesmo jeito do 07 e do 09.
DO $desvio$
DECLARE
  v_def  TEXT;
  v_novo TEXT;
  v_anc  TEXT := E' IF v_acao=''ajustar_saldo'' THEN\n';
  v_add  TEXT := E' IF v_acao IN (''avisos_ligar'',''avisos_desligar'',''avisos_estado'') THEN\n RETURN public.crm_catalogo_avisos_api(p_empresa,p_token,p_dados);\n END IF;\n';
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'crm_estoque_escalavel_api';

  IF v_def IS NULL THEN
    RAISE EXCEPTION 'PAROU: nao achei crm_estoque_escalavel_api';
  END IF;

  IF position(v_add in v_def) > 0 THEN
    RAISE NOTICE 'o desvio ja estava la; nada a fazer';
    RETURN;
  END IF;

  IF (length(v_def) - length(replace(v_def, v_anc, ''))) / length(v_anc) <> 1 THEN
    RAISE EXCEPTION 'PAROU: a ancora casou % vez(es), nao gravei nada',
      (length(v_def) - length(replace(v_def, v_anc, ''))) / length(v_anc);
  END IF;

  v_novo := replace(v_def, v_anc, v_add || v_anc);

  IF position('crm_catalogo_avisos_api' in v_novo) = 0 THEN
    RAISE EXCEPTION 'PAROU: a troca nao entrou';
  END IF;

  EXECUTE v_novo;
  RAISE NOTICE 'desvio ligado: % -> % caracteres', length(v_def), length(v_novo);
END
$desvio$;

COMMIT;

-- Conferir:
--   SELECT count(*) AS pedidos, count(avisado_em) AS avisados FROM public.crm_catalogo_intencoes;
--   SELECT position('crm_catalogo_avisos_api' in pg_get_functiondef('public.crm_estoque_escalavel_api(uuid,text,jsonb)'::regprocedure)) > 0;
