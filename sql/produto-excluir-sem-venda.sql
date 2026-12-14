-- Excluir produto de vez.
-- Regra: recusa so quando ja houve VENDA ou o produto esta em pedido.
-- Entrada e ajuste de estoque de produto nunca vendido vao junto: o DRE so
-- soma movimento tipo='VENDA', entao nenhum numero de receita, CMV ou lucro muda.
-- As tres tabelas tem o gatilho tr_crm_desfazer, entao da para voltar atras
-- pelo relogio do Historico de acoes.
CREATE OR REPLACE FUNCTION public.crm_produto_excluir(p_empresa uuid, p_token text, p_dados jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
 v_login boolean; v_admin boolean; v_id uuid; v_nome text;
 v_vendas int; v_outros int; v_ped int; v_vars int;
BEGIN
 IF p_empresa IS NULL OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' THEN
  RETURN jsonb_build_object('ok',false,'erro','DADOS_INVALIDOS');
 END IF;
 IF coalesce(p_dados->>'produto_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
  RETURN jsonb_build_object('ok',false,'erro','PRODUTO_INVALIDO','mensagem','Não consegui identificar o produto. Atualize a tela e tente de novo.');
 END IF;
 v_id := (p_dados->>'produto_id')::uuid;
 SELECT count(*)>0, coalesce(bool_or(upper(btrim(coalesce(u.perfil,'')))='ADMIN'),false)
   INTO v_login, v_admin
   FROM public.crm_sessoes s
   JOIN public.crm_usuarios u ON u.empresa_id=s.empresa_id AND u.auth_user_id=s.auth_user_id
   JOIN public.crm_empresas e ON e.id=s.empresa_id
  WHERE s.empresa_id=p_empresa AND s.token_hash=digest(coalesce(p_token,''),'sha256')
    AND s.expira_em>now() AND NOT s.revogada AND u.ativo AND e.ativo;
 IF NOT v_login OR NOT public.crm_av_acesso_liberado(p_empresa) THEN
  RETURN jsonb_build_object('ok',false,'erro','NAO_AUTORIZADO');
 END IF;
 IF NOT v_admin THEN
  RETURN jsonb_build_object('ok',false,'erro','SOMENTE_ADMIN','mensagem','Só um administrador da loja pode excluir um produto.');
 END IF;
 SELECT nome INTO v_nome FROM public.crm_estoque_produtos WHERE empresa_id=p_empresa AND id=v_id;
 IF v_nome IS NULL THEN
  RETURN jsonb_build_object('ok',false,'erro','NAO_ENCONTRADO','mensagem','Este produto já não está mais aqui. Atualize a tela.');
 END IF;
 SELECT count(*) FILTER (WHERE tipo='VENDA'), count(*) FILTER (WHERE tipo<>'VENDA')
   INTO v_vendas, v_outros
   FROM public.crm_estoque_movimentos WHERE empresa_id=p_empresa AND produto_id=v_id;
 SELECT count(*) INTO v_ped FROM public.crm_pedidos_pix_itens WHERE empresa_id=p_empresa AND produto_id=v_id;
 IF v_vendas > 0 OR v_ped > 0 THEN
  RETURN jsonb_build_object('ok',false,'erro','TEM_VENDA','pode_desativar',true,
   'mensagem', v_nome||' já foi vendido. Apagar ele levaria junto a venda e o lucro do mês. Dá para tirar do catálogo e deixar ele parado no estoque.');
 END IF;
 DELETE FROM public.crm_estoque_movimentos WHERE empresa_id=p_empresa AND produto_id=v_id;
 DELETE FROM public.crm_estoque_variantes WHERE empresa_id=p_empresa AND produto_id=v_id;
 GET DIAGNOSTICS v_vars = ROW_COUNT;
 DELETE FROM public.crm_estoque_produtos WHERE empresa_id=p_empresa AND id=v_id;
 RETURN jsonb_build_object('ok',true,'produto_id',v_id,'variantes',v_vars,'lancamentos',v_outros,
  'mensagem', v_nome||' saiu do sistema'||CASE WHEN v_outros>0 THEN ', junto com '||v_outros||' lançamento de entrada ou ajuste dele.' ELSE '.' END);
EXCEPTION
 WHEN foreign_key_violation THEN
  RETURN jsonb_build_object('ok',false,'erro','USADO_EM_OUTRO_LUGAR','pode_desativar',true,
   'mensagem', coalesce(v_nome,'Este produto')||' está preso em outro registro do sistema. Dá para tirar do catálogo e deixar ele parado no estoque.');
 WHEN OTHERS THEN
  RETURN jsonb_build_object('ok',false,'erro','FALHOU','mensagem','Não deu para excluir agora. Nada foi alterado.');
END
$function$;
