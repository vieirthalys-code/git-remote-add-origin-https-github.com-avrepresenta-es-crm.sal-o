-- CRM Vendas 360 | Botão "Excluir" em Estoque e DRE > Produtos e em Produtos e serviços
--
-- Hoje só existe "Desativar no catálogo" (crm_estoque_api, ação catalogo_desativar),
-- que tira o item da vitrine mas deixa ele no estoque. Não existe nenhuma ação que
-- apague o produto. Esta é essa ação.
--
-- Regras, seguindo "não perder dados":
--  * só ADMIN da loja;
--  * recusa, com explicação, se o produto já tem movimento de estoque ou já entrou
--    em pedido (nesses casos apagar levaria junto o histórico e o DRE; e o próprio
--    banco barraria, porque essas duas tabelas apontam para o produto);
--  * apaga as variantes e o produto. O gatilho tr_crm_desfazer registra a exclusão,
--    então ela aparece no Histórico de ações e dá para voltar atrás por lá.
--
-- Para desfazer esta instalação: DROP FUNCTION public.crm_produto_excluir(uuid,text,jsonb);
-- e rodar de novo a versão do roteador guardada antes da alteração.

CREATE OR REPLACE FUNCTION public.crm_produto_excluir(p_empresa uuid, p_token text, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_login boolean; v_admin boolean; v_id uuid; v_nome text; v_mov int; v_ped int; v_vars int;
BEGIN
 IF p_empresa IS NULL OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' THEN
  RETURN jsonb_build_object('ok',false,'erro','DADOS_INVALIDOS'); END IF;
 IF coalesce(p_dados->>'produto_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
  RETURN jsonb_build_object('ok',false,'erro','PRODUTO_INVALIDO','mensagem','Não consegui identificar o produto. Atualize a tela e tente de novo.'); END IF;
 v_id := (p_dados->>'produto_id')::uuid;

 SELECT count(*)>0, coalesce(bool_or(upper(btrim(coalesce(u.perfil,'')))='ADMIN'),false) INTO v_login, v_admin
 FROM public.crm_sessoes s
 JOIN public.crm_usuarios u ON u.empresa_id=s.empresa_id AND u.auth_user_id=s.auth_user_id
 JOIN public.crm_empresas e ON e.id=s.empresa_id
 WHERE s.empresa_id=p_empresa AND s.token_hash=digest(coalesce(p_token,''),'sha256')
   AND s.expira_em>now() AND NOT s.revogada AND u.ativo AND e.ativo;
 IF NOT v_login OR NOT public.crm_av_acesso_liberado(p_empresa) THEN
  RETURN jsonb_build_object('ok',false,'erro','NAO_AUTORIZADO'); END IF;
 IF NOT v_admin THEN
  RETURN jsonb_build_object('ok',false,'erro','SOMENTE_ADMIN','mensagem','Só um administrador da loja pode excluir um produto.'); END IF;

 SELECT nome INTO v_nome FROM public.crm_estoque_produtos WHERE empresa_id=p_empresa AND id=v_id;
 IF v_nome IS NULL THEN
  RETURN jsonb_build_object('ok',false,'erro','NAO_ENCONTRADO','mensagem','Este produto já não está mais aqui. Atualize a tela.'); END IF;

 SELECT count(*) INTO v_mov FROM public.crm_estoque_movimentos WHERE empresa_id=p_empresa AND produto_id=v_id;
 SELECT count(*) INTO v_ped FROM public.crm_pedidos_pix_itens WHERE empresa_id=p_empresa AND produto_id=v_id;
 IF v_mov > 0 OR v_ped > 0 THEN
  RETURN jsonb_build_object('ok',false,'erro','TEM_HISTORICO','pode_desativar',true,
   'mensagem', v_nome||' já tem entrada, venda ou pedido registrado. Apagar levaria junto esse histórico e o lucro do mês. Dá para tirar do catálogo e deixar ele parado no estoque.');
 END IF;

 DELETE FROM public.crm_estoque_variantes WHERE empresa_id=p_empresa AND produto_id=v_id;
 GET DIAGNOSTICS v_vars = ROW_COUNT;
 DELETE FROM public.crm_estoque_produtos WHERE empresa_id=p_empresa AND id=v_id;
 RETURN jsonb_build_object('ok',true,'nome',v_nome,'variantes',v_vars,
  'mensagem', v_nome||' foi excluído. Se foi sem querer, dá para voltar pelo Histórico de ações.');
END $function$;

-- Liga a ação nova no roteador do estoque, sem reescrever o resto dele.
-- Para e avisa se o ponto de encaixe mudar, e não faz nada se já estiver aplicado.
DO $patch$
DECLARE d text; alvo text := 'IF v_acao NOT IN (''listar'',''catalogo_publico'')';
BEGIN
 SELECT pg_get_functiondef(p.oid) INTO d
   FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='crm_estoque_escalavel_api';
 IF d IS NULL THEN RAISE EXCEPTION 'crm_estoque_escalavel_api nao encontrada'; END IF;
 IF position('produto_excluir' in d) > 0 THEN RAISE NOTICE 'roteador ja tem produto_excluir'; RETURN; END IF;
 IF (length(d) - length(replace(d, alvo, ''))) / length(alvo) <> 1 THEN
  RAISE EXCEPTION 'ponto de encaixe nao aparece exatamente uma vez no roteador; nada foi alterado';
 END IF;
 d := replace(d, alvo,
   ' IF v_acao=''produto_excluir'' THEN' || chr(10) ||
   '  RETURN public.crm_produto_excluir(p_empresa,p_token,p_dados);' || chr(10) ||
   ' END IF;' || chr(10) || ' ' || alvo);
 EXECUTE d;
 RAISE NOTICE 'roteador atualizado';
END $patch$;
