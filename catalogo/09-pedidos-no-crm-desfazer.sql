-- Desfaz o 09-pedidos-no-crm.sql: tira o desvio da porta do CRM e apaga a
-- funcao que lista os pedidos. Nenhum pedido e apagado.
--
-- Rode depois de tirar o botao "Pedidos do site" da pagina do CRM, senao o
-- botao fica la respondendo "Nao foi possivel concluir".

BEGIN;

DO $desvio$
DECLARE
  v_def  TEXT;
  v_novo TEXT;
  v_add  TEXT := E' IF v_acao = ''pedidos_listar'' THEN\n RETURN public.crm_catalogo_pedidos_api(p_empresa,p_token,p_dados);\n END IF;\n';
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

DROP FUNCTION IF EXISTS public.crm_catalogo_pedidos_api(uuid, text, jsonb);

COMMIT;

-- Conferir:
--   SELECT md5(pg_get_functiondef('public.crm_estoque_escalavel_api(uuid,text,jsonb)'::regprocedure));
--   -- deve voltar a a248013abeb6fbb633c952cfabf44425 (o de 18/12/2026, antes do 09)
