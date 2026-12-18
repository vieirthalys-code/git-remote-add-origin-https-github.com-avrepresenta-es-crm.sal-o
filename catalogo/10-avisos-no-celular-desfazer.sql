-- Desfaz o 10-avisos-no-celular.sql: tira o desvio da porta do CRM, apaga as
-- funcoes, a lista de aparelhos e a coluna avisado_em. Nenhum pedido e apagado.
-- Quem tinha ligado o aviso precisa ligar de novo se o 10 voltar.
--
-- Rode depois de tirar o aviso do site e do CRM, senao o botao "Ligar o aviso"
-- fica la respondendo "Nao foi possivel concluir".

BEGIN;

DO $desvio$
DECLARE
  v_def  TEXT;
  v_novo TEXT;
  v_add  TEXT := E' IF v_acao IN (''avisos_ligar'',''avisos_desligar'',''avisos_estado'') THEN\n RETURN public.crm_catalogo_avisos_api(p_empresa,p_token,p_dados);\n END IF;\n';
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'crm_estoque_escalavel_api';

  IF v_def IS NULL THEN RAISE EXCEPTION 'PAROU: nao achei a funcao'; END IF;

  IF position(v_add in v_def) = 0 THEN
    RAISE NOTICE 'o desvio ja nao estava la; nada a fazer';
    RETURN;
  END IF;

  IF (length(v_def) - length(replace(v_def, v_add, ''))) / length(v_add) <> 1 THEN
    RAISE EXCEPTION 'PAROU: o desvio nao esta la uma vez so; nao mexi';
  END IF;

  v_novo := replace(v_def, v_add, '');
  EXECUTE v_novo;
  RAISE NOTICE 'desvio retirado: % -> % caracteres', length(v_def), length(v_novo);
END
$desvio$;

DROP FUNCTION IF EXISTS public.crm_catalogo_avisos_api(uuid, text, jsonb);
DROP FUNCTION IF EXISTS public.crm_catalogo_avisos_do_pedido(text, text);
DROP FUNCTION IF EXISTS public.crm_catalogo_aviso_teste(text);
DROP FUNCTION IF EXISTS public.crm_catalogo_avisos_sumiram(text[]);
DROP TABLE IF EXISTS public.crm_catalogo_avisos;
DROP FUNCTION IF EXISTS public.crm_catalogo_aviso_endereco_ok(text);
ALTER TABLE public.crm_catalogo_intencoes DROP COLUMN IF EXISTS avisado_em;

COMMIT;

-- Conferir:
--   SELECT md5(pg_get_functiondef('public.crm_estoque_escalavel_api(uuid,text,jsonb)'::regprocedure));
--   -- deve voltar a b64a610040d04fd795069658ecfc1916 (o de 18/12/2026, depois do 09)
