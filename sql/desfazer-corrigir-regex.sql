-- CRM Vendas 360 | Conserta o "Desfazer" do Histórico de ações
--
-- O QUE ESTAVA ERRADO
-- A função conferia a lista de ações com esta expressão:
--     '^[0-9]{1,19}(,[0-9]{1,19}){0,599}$'
-- O Postgres não aceita repetição acima de 255, então a própria expressão é
-- inválida e o banco devolve o erro 2201B (invalid repetition count) ANTES de
-- olhar o conteúdo. Resultado: todo clique em Desfazer falhava, um item só ou
-- lote, e a tela mostrava a mensagem genérica "Não deu para desfazer esta ação."
-- Prova: a tabela crm_desfazer_ops está vazia, ou seja, nunca houve um desfazer
-- bem-sucedido; e as 90 linhas da última importação continuam idênticas ao que
-- foi gravado, então nada impedia o desfazer a não ser este erro.
--
-- O QUE MUDA
-- Só a conferência da lista. O limite de 600 ações continua valendo, agora numa
-- checagem separada, e os dois erros passam a ter mensagem em português.
-- Nada mais da função é alterado. Para voltar atrás, basta rodar de novo a
-- versão antiga (está em sql/desfazer-regex-versao-antiga.sql).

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
  -- era (,[0-9]{1,19}){0,599}: o Postgres não aceita repetição acima de 255
  IF v_txt !~ '^[0-9]{1,19}(,[0-9]{1,19})*$' THEN
   RETURN jsonb_build_object('ok',false,'erro','ID_INVALIDO','mensagem','Não entendi quais ações desfazer. Atualize a tela e tente de novo.'); END IF;
  IF coalesce(array_length(string_to_array(v_txt,','),1),0) > 600 THEN
   RETURN jsonb_build_object('ok',false,'erro','MUITAS_ACOES','mensagem','São ações demais de uma vez. Desfaça em partes menores.'); END IF;
  v_ids := string_to_array(v_txt, ',')::bigint[];
  RETURN public.crm_desfazer_executar(p_empresa, v_ids);
 END IF;
 RETURN jsonb_build_object('ok',false,'erro','ACAO_DESCONHECIDA');
END $function$;
