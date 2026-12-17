-- Desfaz o 07-desvio-da-loja.sql: tira o desvio de volta, sem tocar no resto.
DO $desvio$
DECLARE
  v_def  TEXT;
  v_novo TEXT;
  v_add  TEXT := E' IF v_acao IN (''loja_ler'',''loja_salvar'') THEN\n RETURN public.crm_catalogo_loja_api(p_empresa,p_token,p_dados);\n END IF;\n';
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'crm_estoque_escalavel_api';

  IF v_def IS NULL THEN RAISE EXCEPTION 'PAROU: nao achei a funcao'; END IF;

  IF (length(v_def) - length(replace(v_def, v_add, ''))) / length(v_add) <> 1 THEN
    RAISE EXCEPTION 'PAROU: o desvio nao esta la uma vez so; nao mexi';
  END IF;

  v_novo := replace(v_def, v_add, '');
  EXECUTE v_novo;
  RAISE NOTICE 'desvio retirado: % -> % caracteres', length(v_def), length(v_novo);
END
$desvio$;
