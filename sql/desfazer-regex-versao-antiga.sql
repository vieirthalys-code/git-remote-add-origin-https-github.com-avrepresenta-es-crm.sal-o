-- Versão exatamente como está hoje em produção (14/12/2026), guardada para
-- voltar atrás se precisar. ATENÇÃO: esta versão é a que está quebrada; só use
-- para reverter.
CREATE OR REPLACE FUNCTION public.crm_desfazer_api(p_empresa uuid, p_token text, p_acao text, p_dados jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_ok boolean; v_admin boolean; v_ids bigint[]; v_txt text := btrim(coalesce(p_dados->>'id',''));
BEGIN
 IF p_empresa IS NULL OR length(coalesce(p_token,''))<>64 OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object'
 THEN RETURN jsonb_build_object('ok',false,'erro','DADOS_INVALIDOS'); END IF;
 SELECT count(*)>0, coalesce(bool_or(upper(trim(coalesce(u.perfil,'')))='ADMIN'),false) INTO v_ok, v_admin
 FROM public.crm_sessoes s
 JOIN public.crm_usuarios u ON u.empresa_id=s.empresa_id AND u.auth_user_id=s.auth_user_id
 JOIN public.crm_empresas e ON e.id=s.empresa_id
 WHERE s.empresa_id=p_empresa AND s.token_hash=digest(p_token,'sha256')
   AND s.expira_em>now() AND NOT s.revogada AND u.ativo AND e.ativo;
 IF NOT v_ok THEN RETURN jsonb_build_object('ok',false,'erro','SESSAO_INVALIDA'); END IF;
 IF p_acao='integracao_historico' THEN
  IF random()<0.02 THEN
   DELETE FROM public.crm_desfazer_log WHERE empresa_id=p_empresa AND em < now()-interval '45 days';
   DELETE FROM public.crm_desfazer_ops WHERE empresa_id=p_empresa AND em < now()-interval '45 days';
  END IF;
  RETURN jsonb_build_object('ok',true,'pode_desfazer',v_admin,'acoes',public.crm_desfazer_listar(p_empresa,120));
 END IF;
 IF p_acao='integracao_desfazer' THEN
  IF NOT v_admin THEN RETURN jsonb_build_object('ok',false,'erro','SOMENTE_ADMIN','mensagem','Só um administrador da loja pode desfazer ações.'); END IF;
  IF v_txt !~ '^[0-9]{1,19}(,[0-9]{1,19}){0,599}$' THEN RETURN jsonb_build_object('ok',false,'erro','ID_INVALIDO'); END IF;
  v_ids := string_to_array(v_txt, ',')::bigint[];
  RETURN public.crm_desfazer_executar(p_empresa, v_ids);
 END IF;
 RETURN jsonb_build_object('ok',false,'erro','ACAO_DESCONHECIDA');
END $function$;
