-- ================================================================
-- CRM Vendas 360 - Central de Atendimento (Fase 5: backup diario)
-- Edital Camara Municipal de Capao Bonito/SP, item de seguranca:
-- "backup diario".
--
-- SO ADICIONA. Nao altera, nao apaga e nao renomeia nada que ja existe.
-- Rodar de novo nao estraga nada (tudo e IF NOT EXISTS / OR REPLACE).
--
-- Mesmo molde do backup do CRM Juridico, que ja roda em producao:
-- a funcao monta um arquivo com tudo, o n8n manda para o Google Drive,
-- confere que chegou e apaga os antigos depois do prazo.
-- ================================================================

-- ----------------------------------------------------------------
-- 1. O CADERNO DOS BACKUPS
--    Uma linha por backup gerado, com o md5 para conferir depois.
-- ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_backups (
  id            bigserial PRIMARY KEY,
  gerado_em     timestamptz NOT NULL DEFAULT now(),
  tabelas       integer     NOT NULL,
  linhas        bigint      NOT NULL,
  md5_geral     text        NOT NULL,
  arquivo_nome  text        NOT NULL,
  arquivo_id    text,
  bytes         bigint,
  status        text        NOT NULL DEFAULT 'GERADO'
);
CREATE INDEX IF NOT EXISTS crm_atend_backups_quando_ix
  ON public.crm_atend_backups (gerado_em DESC);
CREATE INDEX IF NOT EXISTS crm_atend_backups_status_ix
  ON public.crm_atend_backups (status, gerado_em);

-- O site nao tem nada que fazer aqui. Quem alcanca e o n8n, que tem a
-- senha do banco, do mesmo jeito que acontece com a porta do robo.
REVOKE ALL ON public.crm_atend_backups FROM PUBLIC;

-- ----------------------------------------------------------------
-- 2. GERAR O BACKUP
--    Varre todas as tabelas crm_atend_ (menos este proprio caderno),
--    guarda as colunas, as linhas e o md5 de cada uma, mais o texto
--    de todas as funcoes, e devolve tudo num arquivo so.
--    As linhas saem ordenadas pelo md5 da propria linha: assim dois
--    backups do mesmo conteudo dao exatamente o mesmo md5_geral.
-- ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_atend_backup_exportar()
RETURNS TABLE(backup_id bigint, arquivo_nome text, tabelas integer,
              linhas bigint, md5_geral text, conteudo text)
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  r      record;
  v_dados jsonb;
  v_n    bigint;
  v_cols jsonb;
  v_tabs jsonb := '[]'::jsonb;
  v_total bigint := 0;
  v_qt   int := 0;
  v_fn   jsonb;
  v_md5s text := '';
  v_agora timestamptz := now();
BEGIN
  PERFORM set_config('TimeZone', 'UTC', true);

  FOR r IN SELECT c.oid, c.relname FROM pg_class c
            WHERE c.relnamespace = 'public'::regnamespace
              AND c.relkind IN ('r','p')
              AND c.relname LIKE 'crm\_atend\_%'
              AND c.relname <> 'crm_atend_backups'
            ORDER BY c.relname LOOP

    SELECT jsonb_agg(jsonb_build_object('nome', a.attname,
             'tipo', CASE WHEN t.typtype = 'd' THEN format_type(t.typbasetype, t.typtypmod)
                          WHEN t.typtype IN ('e','c')
                            OR (tn.nspname <> 'pg_catalog' AND t.typcategory <> 'A') THEN 'text'
                          ELSE format_type(a.atttypid, a.atttypmod) END) ORDER BY a.attnum)
      INTO v_cols
      FROM pg_attribute a
      JOIN pg_type t ON t.oid = a.atttypid
      JOIN pg_namespace tn ON tn.oid = t.typnamespace
     WHERE a.attrelid = r.oid AND a.attnum > 0 AND NOT a.attisdropped;

    EXECUTE format('SELECT count(*), coalesce(jsonb_agg(to_jsonb(x) ORDER BY md5(to_jsonb(x)::text)), ''[]''::jsonb) FROM public.%I x', r.relname)
       INTO v_n, v_dados;

    v_tabs := v_tabs || jsonb_build_array(jsonb_build_object(
                'tabela', r.relname, 'linhas', v_n,
                'md5', md5(v_dados::text), 'colunas', v_cols, 'dados', v_dados));
    v_total := v_total + v_n;
    v_qt := v_qt + 1;
    v_md5s := v_md5s || md5(v_dados::text);
  END LOOP;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'nome', p.proname,
           'args', pg_get_function_identity_arguments(p.oid),
           'def', pg_get_functiondef(p.oid)) ORDER BY p.proname, p.oid), '[]'::jsonb)
    INTO v_fn
    FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace
     AND p.prokind IN ('f','p')
     AND p.proname LIKE 'crm\_atend\_%';

  backup_id := NULL;
  tabelas   := v_qt;
  linhas    := v_total;
  md5_geral := md5(v_md5s);
  arquivo_nome := 'crm-atendimento-backup-'
    || to_char(v_agora AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD"_"HH24MI') || '.json';

  INSERT INTO public.crm_atend_backups (gerado_em, tabelas, linhas, md5_geral, arquivo_nome)
  VALUES (v_agora, v_qt, v_total, md5_geral, arquivo_nome)
  RETURNING id INTO backup_id;

  conteudo := jsonb_build_object(
    'formato', 'crm-atendimento-backup-v1',
    'gerado_em', v_agora,
    'backup_id', backup_id,
    'tabelas_total', v_qt,
    'linhas_total', v_total,
    'md5_geral', md5_geral,
    'tabelas', v_tabs,
    'funcoes', v_fn)::text;

  RETURN NEXT;
END $fn$;

REVOKE ALL ON FUNCTION public.crm_atend_backup_exportar() FROM PUBLIC;

-- ----------------------------------------------------------------
-- 3. COMO ESTA O BACKUP
--    Para a tela e para quem for conferir: quando foi o ultimo que
--    chegou no Drive, quantos tem guardados e se esta atrasado.
-- ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_atend_backup_situacao()
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $fn$
  SELECT jsonb_build_object(
    'ok', true,
    'ultimo_salvo', (SELECT max(gerado_em) FROM public.crm_atend_backups
                      WHERE status = 'SALVO_NO_DRIVE'),
    'guardados', (SELECT count(*) FROM public.crm_atend_backups
                   WHERE status = 'SALVO_NO_DRIVE'),
    'em_dia', coalesce((SELECT max(gerado_em) FROM public.crm_atend_backups
                         WHERE status = 'SALVO_NO_DRIVE') > now() - interval '36 hours', false),
    'ultimo_tentado', (SELECT max(gerado_em) FROM public.crm_atend_backups));
$fn$;

REVOKE ALL ON FUNCTION public.crm_atend_backup_situacao() FROM PUBLIC;
