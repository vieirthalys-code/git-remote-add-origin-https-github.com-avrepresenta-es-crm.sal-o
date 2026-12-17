-- Liga as duas acoes novas (loja_ler, loja_salvar) na porta que o CRM ja usa.
--
-- A pagina do CRM fala com /api/estoque, que cai no n8n, que chama
-- public.crm_estoque_escalavel_api. Essa funcao ja desvia acoes para funcoes
-- irmas; esta aqui so acrescenta mais um desvio, sem reescrever o resto.
--
-- O jeito de mexer e o mesmo dos remendos do site: acha uma ancora que
-- precisa casar EXATAMENTE UMA VEZ, troca, e so entao grava. Se a ancora nao
-- casar uma vez so, nada e gravado.
--
-- Para desfazer, rode 07-desvio-da-loja-desfazer.sql, que faz a troca inversa.

DO $desvio$
DECLARE
  v_def  TEXT;
  v_novo TEXT;
  v_anc  TEXT := E' IF v_acao=''ajustar_saldo'' THEN\n';
  v_add  TEXT := E' IF v_acao IN (''loja_ler'',''loja_salvar'') THEN\n RETURN public.crm_catalogo_loja_api(p_empresa,p_token,p_dados);\n END IF;\n';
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

  IF position('crm_catalogo_loja_api' in v_novo) = 0 THEN
    RAISE EXCEPTION 'PAROU: a troca nao entrou';
  END IF;

  EXECUTE v_novo;
  RAISE NOTICE 'desvio ligado: % -> % caracteres', length(v_def), length(v_novo);
END
$desvio$;
