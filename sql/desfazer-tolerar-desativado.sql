-- CRM Vendas 360 | Desfazer importação: não travar por produto só desativado
--
-- Depois de corrigir a expressão regular, o desfazer do lote ainda parava em
-- MUDOU_DEPOIS. O motivo: o botão antigo "Desfazer importação" chamava
-- catalogo_desativar, que muda catalogo.status de Ativo para Inativo. A função
-- compara a linha de hoje com a linha gravada na importação e, vendo essa
-- diferença, se recusa a apagar.
--
-- Desativar não é uma edição que valha a pena preservar quando o produto todo
-- vai embora: ele só existe por causa daquela importação. Então a comparação
-- passa a ignorar catalogo.status. Tudo o mais continua igual: se mudaram nome,
-- preço, SKU ou qualquer outro campo, ainda trava; e a conferência de
-- quantidade continua valendo, então produto que recebeu estoque não é apagado.
--
-- O patch para se o trecho não aparecer exatamente uma vez, sem alterar nada.
-- Para reverter: rodar o mesmo DO trocando alvo e novo de lugar.

DO $p$
DECLARE
  d text;
  alvo text := $a$(cur - 'atualizado_em' - 'quantidade' - 'custo_medio') = (r.depois - 'atualizado_em' - 'quantidade' - 'custo_medio')$a$;
  novo text := $b$((cur - 'atualizado_em' - 'quantidade' - 'custo_medio' - 'catalogo') || jsonb_build_object('cat', coalesce(cur->'catalogo','{}'::jsonb) - 'status')) = ((r.depois - 'atualizado_em' - 'quantidade' - 'custo_medio' - 'catalogo') || jsonb_build_object('cat', coalesce(r.depois->'catalogo','{}'::jsonb) - 'status'))$b$;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO d
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname='crm_desfazer_executar';
  IF d IS NULL THEN RAISE EXCEPTION 'crm_desfazer_executar nao encontrada'; END IF;
  IF position(novo in d) > 0 THEN RAISE NOTICE 'ja aplicado'; RETURN; END IF;
  IF (length(d) - length(replace(d, alvo, ''))) / length(alvo) <> 1 THEN
    RAISE EXCEPTION 'trecho nao aparece exatamente uma vez; nada foi alterado';
  END IF;
  d := replace(d, alvo, novo);
  EXECUTE d;
  RAISE NOTICE 'aplicado';
END $p$;
