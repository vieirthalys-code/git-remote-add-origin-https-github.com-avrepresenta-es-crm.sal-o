-- =====================================================================
-- Ensaio da fase 4 (o lado do robo). Faz tudo e desfaz no fim.
-- Rodar assim:
--   DO $x$ BEGIN RAISE EXCEPTION 'AUTOTESTE %', public.crm_atend_autoteste4(); END $x$;
-- =====================================================================
CREATE OR REPLACE FUNCTION public.crm_atend_autoteste4()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_emp uuid; v_adm uuid;
  tk_adm text := encode(gen_random_bytes(32),'hex');
  FONE1 constant text := '999900001111';   -- numero 1 na Meta
  FONE2 constant text := '999900002222';   -- numero 2 na Meta
  CIDADAO constant text := '5515999994444';
  r jsonb; res text := ''; v_n integer; v_ok boolean;
  v_ouv uuid; v_prot uuid; v_tk uuid; v_tk2 uuid; v_msg uuid; v_p1 text; v_p2 text;
  v_itens jsonb; v_hoje smallint; v_amanha smallint;
BEGIN
  SELECT u.empresa_id, u.auth_user_id INTO v_emp, v_adm
    FROM public.crm_usuarios u
   WHERE u.ativo IS TRUE AND upper(u.perfil) = 'ADMIN' AND u.auth_user_id IS NOT NULL
   ORDER BY u.id LIMIT 1;
  IF v_emp IS NULL THEN RAISE EXCEPTION 'ENSAIO: sem empresa com admin'; END IF;
  INSERT INTO public.crm_sessoes (empresa_id, auth_user_id, token_hash, expira_em)
  VALUES (v_emp, v_adm, digest(tk_adm,'sha256'), now() + interval '1 hour');

  v_hoje   := EXTRACT(dow FROM now())::smallint;
  v_amanha := ((EXTRACT(dow FROM now())::integer + 1) % 7)::smallint;

  -- setores, menu e configuracao, direto na tabela
  -- (o cadastro pela tela ja foi provado no ensaio da fase 3)
  INSERT INTO public.crm_atend_setores (empresa_id, nome, sigiloso, ordem)
  VALUES (v_emp, 'Ouvidoria (ensaio)', true, 1) RETURNING id INTO v_ouv;
  INSERT INTO public.crm_atend_setores (empresa_id, nome, ordem)
  VALUES (v_emp, 'Protocolo Geral (ensaio)', 2) RETURNING id INTO v_prot;
  INSERT INTO public.crm_atend_menu (empresa_id, canal_slot, opcao, rotulo, setor_id, ordem)
  VALUES (v_emp, 1, 'e1', 'Falar com a Ouvidoria', v_ouv, 1),
         (v_emp, 1, 'e2', 'Protocolo Geral (ensaio)', v_prot, 2);
  INSERT INTO public.crm_atend_config
    (empresa_id, ia_primeiro_atendimento, ia_retoma_apos_encerrar,
     msg_saudacao, msg_menu, msg_fora_horario, msg_espera, exigir_2fa_admin, ia_contexto)
  VALUES (v_emp, true, true, NULL, NULL, NULL, NULL, false, NULL)
  ON CONFLICT (empresa_id) DO UPDATE SET
    ia_primeiro_atendimento = true, ia_retoma_apos_encerrar = true,
    msg_saudacao = NULL, msg_menu = NULL, msg_fora_horario = NULL, msg_espera = NULL,
    exigir_2fa_admin = false, ia_contexto = NULL;
  -- hoje aberto o dia inteiro
  INSERT INTO public.crm_atend_horarios (empresa_id, dia_semana, inicio, fim)
  VALUES (v_emp, v_hoje, '00:00:00', '23:59:59');

  -- ----------------------------------------------------------- canais
  r := public.crm_atend_robo_api('canal_salvar', jsonb_build_object(
       'empresa_id', v_emp, 'slot', 1, 'phone_number_id', FONE1,
       'numero', '+55 15 3000-0001', 'nome', 'Numero principal'));
  res := res || E'\n 1 primeiro numero oficial cadastrado: '
      || CASE WHEN r->>'ok' = 'true' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_robo_api('canal_salvar', jsonb_build_object(
       'empresa_id', v_emp, 'slot', 2, 'phone_number_id', FONE2,
       'numero', '+55 15 3000-0002', 'nome', 'Ouvidoria (ensaio)', 'setor_padrao_id', v_ouv));
  res := res || E'\n 2 segundo numero, independente, com setor proprio: '
      || CASE WHEN r->>'ok' = 'true' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_robo_api('canal_salvar', jsonb_build_object(
       'empresa_id', v_emp, 'slot', 1, 'phone_number_id', FONE2));
  res := res || E'\n 3 o mesmo numero em dois lugares e recusado: '
      || CASE WHEN r->>'erro' = 'NUMERO_JA_ESTA_EM_OUTRO_LUGAR' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_robo_api('entrada', jsonb_build_object(
       'phone_number_id', 'numero-que-nao-existe', 'numero', CIDADAO, 'texto', 'oi'));
  res := res || E'\n 4 mensagem de numero desconhecido recusada: '
      || CASE WHEN r->>'erro' = 'CANAL_NAO_ENCONTRADO' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_robo_api('entrada', jsonb_build_object(
       'phone_number_id', FONE1, 'numero', 'nao-e-numero', 'texto', 'oi'));
  res := res || E'\n 5 numero de celular invalido recusado: '
      || CASE WHEN r->>'erro' = 'NUMERO_INVALIDO' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  -- -------------------------------------------- primeira mensagem: menu
  r := public.crm_atend_robo_api('entrada', jsonb_build_object(
       'phone_number_id', FONE1, 'numero', CIDADAO, 'nome', 'Maria do ensaio',
       'texto', 'bom dia', 'wa_id', 'wamid.ENSAIO1'));
  v_tk := (r->>'ticket_id')::uuid; v_p1 := r->>'protocolo';
  res := res || E'\n 6 mensagem no WhatsApp abre atendimento na fila com protocolo: '
      || CASE WHEN r->>'ok' = 'true' AND (r->>'novo') = 'true'
                   AND v_p1 ~ '^[0-9]{4}-[0-9]{6}$' AND (r->>'status') = 'NA_FILA'
                   AND (r->>'canal_slot') = '1'
              THEN 'ok (protocolo ' || v_p1 || ')' ELSE 'FALHOU ' || r::text END;

  SELECT count(*) INTO v_n FROM public.crm_atend_mensagens
   WHERE ticket_id = v_tk AND direcao = 'ENTRADA' AND texto = 'bom dia'
     AND wa_id = 'wamid.ENSAIO1' AND entrega = 'ENTREGUE';
  res := res || E'\n 7 a mensagem do cidadao fica guardada na conversa: '
      || CASE WHEN v_n = 1 THEN 'ok' ELSE 'FALHOU (' || v_n || ')' END;

  res := res || E'\n 8 o robo manda saudacao e menu, em mensagens separadas: '
      || CASE WHEN r->>'acao' = 'MENU' AND jsonb_array_length(r->'falas') = 2
                   AND (r->'falas'->>1) LIKE '%e1 - Falar com a Ouvidoria%'
                   AND (r->'falas'->>1) LIKE '%2 - Protocolo Geral%'
              THEN 'ok' ELSE 'FALHOU ' || coalesce(r->'falas','null'::jsonb)::text END;

  -- o robo registra o que falou (como o n8n vai fazer)
  PERFORM public.crm_atend_robo_api('falar', jsonb_build_object(
    'ticket_id', v_tk, 'texto', r->'falas'->>0, 'tipo', 'SISTEMA'));
  PERFORM public.crm_atend_robo_api('falar', jsonb_build_object(
    'ticket_id', v_tk, 'texto', r->'falas'->>1, 'tipo', 'SISTEMA'));

  -- ------------------------------------------- segunda mensagem: escolhe
  r := public.crm_atend_robo_api('entrada', jsonb_build_object(
       'phone_number_id', FONE1, 'numero', CIDADAO, 'texto', 'e1', 'wa_id', 'wamid.ENSAIO2'));
  res := res || E'\n 9 segunda mensagem nao abre outro atendimento: '
      || CASE WHEN (r->>'ticket_id')::uuid = v_tk AND (r->>'novo') = 'false'
              THEN 'ok (mesmo protocolo)' ELSE 'FALHOU ' || r::text END;

  res := res || E'\n10 o cidadao escolhe a opcao 1 e cai na Ouvidoria: '
      || CASE WHEN r->>'acao' = 'SETOR_ESCOLHIDO' AND (r->>'setor_id')::uuid = v_ouv
              THEN 'ok' ELSE 'FALHOU ' || r::text END;

  res := res || E'\n11 atendimento da Ouvidoria nasce sigiloso: '
      || CASE WHEN (r->>'sigiloso') = 'true' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  -- ------------------------------------------------------------- IA
  r := public.crm_atend_robo_api('entrada', jsonb_build_object(
       'phone_number_id', FONE1, 'numero', CIDADAO,
       'texto', 'queria saber do meu pedido', 'wa_id', 'wamid.ENSAIO3'));
  res := res || E'\n12 com setor escolhido e ninguem atendendo, a IA responde: '
      || CASE WHEN r->>'acao' = 'IA' AND (r->>'ia_ativa') = 'true'
              THEN 'ok' ELSE 'FALHOU ' || r::text END;

  res := res || E'\n13 o historico vai para a IA sem as mensagens automaticas: '
      || CASE WHEN jsonb_array_length(r->'historico') = 3
                   AND NOT (r->'historico')::text LIKE '%Me diz com qual assunto%'
              THEN 'ok (3 mensagens de gente)'
              ELSE 'FALHOU ' || coalesce(r->'historico','null'::jsonb)::text END;

  -- ------------------------------------- sigilo da Ouvidoria de verdade
  INSERT INTO public.crm_atend_equipe (empresa_id, usuario_id, nome, papel, disponivel)
  VALUES (v_emp, v_adm, 'Chefe do ensaio', 'ADMIN', true)
  ON CONFLICT (empresa_id, usuario_id) DO UPDATE SET papel = 'ADMIN';

  r := public.crm_atend_api(v_emp, tk_adm, 'assumir', jsonb_build_object('ticket_id', v_tk));
  res := res || E'\n14 nem o administrador entra na Ouvidoria sem ser do setor: '
      || CASE WHEN r->>'erro' = 'SEM_ACESSO_AO_SETOR' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  INSERT INTO public.crm_atend_equipe_setores (empresa_id, usuario_id, setor_id)
  VALUES (v_emp, v_adm, v_ouv);
  r := public.crm_atend_api(v_emp, tk_adm, 'assumir', jsonb_build_object('ticket_id', v_tk));
  res := res || E'\n15 quem e do setor assume normalmente: '
      || CASE WHEN r->>'ok' = 'true' AND (r->>'ia_ativa') = 'false'
              THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_robo_api('entrada', jsonb_build_object(
       'phone_number_id', FONE1, 'numero', CIDADAO, 'texto', 'oi, tem alguem?'));
  res := res || E'\n16 quando a pessoa assume, o robo cala e a IA desliga: '
      || CASE WHEN r->>'acao' = 'HUMANO' AND (r->>'ia_ativa') = 'false'
                   AND jsonb_array_length(r->'falas') = 0
              THEN 'ok' ELSE 'FALHOU ' || r::text END;

  -- -------------------------------------------------------- fila de envio
  PERFORM public.crm_atend_api(v_emp, tk_adm, 'responder',
    jsonb_build_object('ticket_id', v_tk, 'texto', 'Oi Maria, ja estou vendo aqui.'));

  r := public.crm_atend_robo_api('para_enviar', jsonb_build_object('limite', 50));
  v_itens := r->'itens';
  SELECT (i->>'mensagem_id')::uuid INTO v_msg
    FROM jsonb_array_elements(v_itens) i
   WHERE i->>'texto' = 'Oi Maria, ja estou vendo aqui.';
  res := res || E'\n17 a resposta do atendente entra na fila de envio com o numero certo: '
      || CASE WHEN v_msg IS NOT NULL AND EXISTS (
                SELECT 1 FROM jsonb_array_elements(v_itens) i
                 WHERE (i->>'mensagem_id')::uuid = v_msg
                   AND i->>'phone_number_id' = FONE1
                   AND i->>'para' = CIDADAO
                   AND i->>'protocolo' = v_p1)
              THEN 'ok' ELSE 'FALHOU ' || coalesce(v_itens,'null'::jsonb)::text END;

  r := public.crm_atend_robo_api('para_enviar', jsonb_build_object('limite', 50));
  res := res || E'\n18 a mesma mensagem nao sai duas vezes: '
      || CASE WHEN NOT EXISTS (SELECT 1 FROM jsonb_array_elements(r->'itens') i
                                WHERE (i->>'mensagem_id')::uuid = v_msg)
              THEN 'ok' ELSE 'FALHOU ' || coalesce(r->'itens','null'::jsonb)::text END;

  PERFORM public.crm_atend_robo_api('marcar', jsonb_build_object(
    'mensagem_id', v_msg, 'ok', true, 'wa_id', 'wamid.SAIDA1'));
  SELECT entrega = 'ENVIADA' AND wa_id = 'wamid.SAIDA1' INTO v_ok
    FROM public.crm_atend_mensagens WHERE id = v_msg;
  res := res || E'\n19 depois de sair pela Meta, fica marcada como enviada: '
      || CASE WHEN v_ok THEN 'ok' ELSE 'FALHOU' END;

  PERFORM public.crm_atend_robo_api('status', jsonb_build_object(
    'wa_id', 'wamid.SAIDA1', 'entrega', 'read'));
  SELECT entrega = 'LIDA' INTO v_ok FROM public.crm_atend_mensagens WHERE id = v_msg;
  res := res || E'\n20 a Meta avisa que o cidadao leu e o sistema anota: '
      || CASE WHEN v_ok THEN 'ok' ELSE 'FALHOU' END;

  PERFORM public.crm_atend_api(v_emp, tk_adm, 'responder',
    jsonb_build_object('ticket_id', v_tk, 'texto', 'Essa aqui vai falhar de proposito.'));
  r := public.crm_atend_robo_api('para_enviar', jsonb_build_object('limite', 50));
  SELECT (i->>'mensagem_id')::uuid INTO v_msg
    FROM jsonb_array_elements(r->'itens') i
   WHERE i->>'texto' = 'Essa aqui vai falhar de proposito.';
  PERFORM public.crm_atend_robo_api('marcar', jsonb_build_object(
    'mensagem_id', v_msg, 'ok', false, 'erro', '(#141006) conta sem forma de pagamento'));
  SELECT entrega = 'FALHOU' AND erro LIKE '%141006%' INTO v_ok
    FROM public.crm_atend_mensagens WHERE id = v_msg;
  res := res || E'\n21 quando a Meta recusa, a mensagem fica marcada com o motivo: '
      || CASE WHEN v_ok THEN 'ok' ELSE 'FALHOU' END;

  -- O disparo pegou essa mensagem e morreu no meio ha 20 minutos. O que conta
  -- para destravar e a hora em que ela COMECOU a sair, nao a hora em que foi
  -- escrita, entao e essa hora que o ensaio envelhece.
  UPDATE public.crm_atend_mensagens SET entrega = 'ENVIANDO',
         criado_em = now() - interval '40 minutes',
         entrega_em = now() - interval '20 minutes' WHERE id = v_msg;
  r := public.crm_atend_robo_api('para_enviar', jsonb_build_object('limite', 50));
  res := res || E'\n22 mensagem presa saindo volta sozinha para a fila: '
      || CASE WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(r->'itens') i
                            WHERE (i->>'mensagem_id')::uuid = v_msg)
              THEN 'ok' ELSE 'FALHOU' END;

  -- O outro lado da mesma regra, que e o que evita mandar duas vezes: uma
  -- mensagem que ESTA saindo agora nao pode ser devolvida para a fila, senao
  -- a passada seguinte do disparo manda a mesma coisa de novo.
  UPDATE public.crm_atend_mensagens SET entrega = 'ENVIANDO',
         criado_em = now() - interval '40 minutes',
         entrega_em = now() - interval '2 minutes' WHERE id = v_msg;
  r := public.crm_atend_robo_api('para_enviar', jsonb_build_object('limite', 50));
  res := res || E'\n22b mensagem que esta saindo agora nao sai duas vezes: '
      || CASE WHEN NOT EXISTS (SELECT 1 FROM jsonb_array_elements(r->'itens') i
                                WHERE (i->>'mensagem_id')::uuid = v_msg)
              THEN 'ok' ELSE 'FALHOU' END;

  -- ------------------------------------------------- fora do horario
  DELETE FROM public.crm_atend_horarios WHERE empresa_id = v_emp;
  INSERT INTO public.crm_atend_horarios (empresa_id, dia_semana, inicio, fim)
  VALUES (v_emp, v_amanha, '08:00:00', '17:00:00');
  PERFORM public.crm_atend_api(v_emp, tk_adm, 'encerrar',
    jsonb_build_object('ticket_id', v_tk, 'classificacao', 'RESOLVIDO'));

  r := public.crm_atend_robo_api('entrada', jsonb_build_object(
       'phone_number_id', FONE2, 'numero', '5515999995555', 'texto', 'oi'));
  v_tk2 := (r->>'ticket_id')::uuid;
  res := res || E'\n23 fora do horario o robo avisa, numa mensagem so: '
      || CASE WHEN r->>'acao' = 'FORA_DE_HORARIO' AND jsonb_array_length(r->'falas') = 1
                   AND (r->'falas'->>0) LIKE '%fora do horario%'
              THEN 'ok' ELSE 'FALHOU ' || r::text END;

  res := res || E'\n24 o segundo numero cai direto no setor dele, sem menu: '
      || CASE WHEN (r->>'setor_id')::uuid = v_ouv AND (r->>'canal_slot') = '2'
                   AND (r->>'sigiloso') = 'true'
              THEN 'ok (Ouvidoria, sigiloso)' ELSE 'FALHOU ' || r::text END;

  PERFORM public.crm_atend_robo_api('falar', jsonb_build_object(
    'ticket_id', v_tk2, 'texto', r->'falas'->>0, 'tipo', 'SISTEMA'));
  r := public.crm_atend_robo_api('entrada', jsonb_build_object(
       'phone_number_id', FONE2, 'numero', '5515999995555', 'texto', 'alo?'));
  res := res || E'\n25 e nao fica repetindo o mesmo aviso: '
      || CASE WHEN r->>'acao' = 'ESPERA' AND jsonb_array_length(r->'falas') = 0
              THEN 'ok' ELSE 'FALHOU ' || r::text END;

  -- ---------------------------------------- volta depois de encerrado
  r := public.crm_atend_robo_api('entrada', jsonb_build_object(
       'phone_number_id', FONE1, 'numero', CIDADAO, 'texto', 'voltei'));
  v_p2 := r->>'protocolo';
  res := res || E'\n26 quem volta depois de encerrado ganha protocolo novo ligado ao antigo: '
      || CASE WHEN (r->>'novo') = 'true' AND v_p2 <> v_p1
                   AND (SELECT reaberto_de FROM public.crm_atend_tickets
                         WHERE id = (r->>'ticket_id')::uuid) = v_tk
              THEN 'ok (' || v_p1 || ' -> ' || v_p2 || ')' ELSE 'FALHOU ' || r::text END;

  res := res || E'\n27 e a IA volta a responder, como o edital pede: '
      || CASE WHEN (r->>'ia_ativa') = 'true' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  UPDATE public.crm_atend_config SET ia_primeiro_atendimento = false,
                                     ia_retoma_apos_encerrar = false
   WHERE empresa_id = v_emp;
  r := public.crm_atend_robo_api('entrada', jsonb_build_object(
       'phone_number_id', FONE1, 'numero', '5515999996666', 'texto', 'e2'));
  res := res || E'\n28 com a IA desligada na configuracao, ela nao entra: '
      || CASE WHEN (r->>'ia_ativa') = 'false' AND r->>'acao' <> 'IA'
              THEN 'ok' ELSE 'FALHOU ' || r::text END;

  -- --------------------------------- os numeros oficiais, pela tela
  UPDATE public.crm_atend_equipe SET papel = 'ATENDENTE'
   WHERE empresa_id = v_emp AND usuario_id = v_adm;
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'canal_salvar',
       jsonb_build_object('slot', 1, 'phone_number_id', '777700009999'));
  res := res || E'\n29 atendente comum nao mexe nos numeros oficiais: '
      || CASE WHEN r->>'erro' = 'SO_ADMINISTRADOR' THEN 'ok' ELSE 'FALHOU ' || r::text END;
  UPDATE public.crm_atend_equipe SET papel = 'ADMIN'
   WHERE empresa_id = v_emp AND usuario_id = v_adm;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'canal_salvar',
       jsonb_build_object('slot', 2, 'phone_number_id', FONE2,
                          'numero', '+55 15 3000-0002', 'nome', 'Ouvidoria (ensaio)',
                          'setor_padrao_id', v_ouv));
  res := res || E'\n30 o administrador cadastra o numero oficial pela tela: '
      || CASE WHEN r->>'ok' = 'true' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'canal_salvar',
       jsonb_build_object('slot', 1, 'phone_number_id', 'nao-e-numero'));
  res := res || E'\n31 identificador de numero sem pe nem cabeca e recusado: '
      || CASE WHEN r->>'erro' = 'IDENTIFICADOR_INVALIDO' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'canal_listar');
  res := res || E'\n32 a tela mostra os dois numeros, com o setor de cada um: '
      || CASE WHEN jsonb_array_length(coalesce(r->'canais','[]'::jsonb)) = 2
                   AND EXISTS (SELECT 1 FROM jsonb_array_elements(r->'canais') c
                                WHERE c->>'slot' = '2' AND c->>'setor_padrao' = 'Ouvidoria (ensaio)')
                   AND EXISTS (SELECT 1 FROM jsonb_array_elements(r->'canais') c
                                WHERE c->>'slot' = '1' AND c->>'phone_number_id' = FONE1)
              THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'canal_remover',
       jsonb_build_object('slot', 1));
  res := res || E'\n33 numero com atendimento aberto nao sai do ar sem querer: '
      || CASE WHEN r->>'erro' = 'CANAL_COM_ATENDIMENTO' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  -- ------------------------- o que o robo pode dizer, escrito pela tela
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'config_salvar',
       jsonb_build_object('ia_contexto',
         'Atendimento de segunda a sexta, das 8h as 17h. Pedido de copia de lei pelo balcao do protocolo.'));
  res := res || E'\n34 o administrador escreve o que o robo pode dizer: '
      || CASE WHEN r->>'ok' = 'true'
                   AND (SELECT ia_contexto FROM public.crm_atend_config WHERE empresa_id = v_emp)
                       LIKE '%balcao do protocolo%'
              THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_robo_api('entrada', jsonb_build_object(
       'phone_number_id', FONE1, 'numero', '5515999997777', 'texto', 'oi'));
  res := res || E'\n35 e isso chega ao robo junto com a mensagem: '
      || CASE WHEN (r->>'ia_contexto') LIKE '%8h as 17h%'
              THEN 'ok' ELSE 'FALHOU ' || coalesce(r->>'ia_contexto','(vazio)') END;

  -- ------------------------------------------------------- permissao
  res := res || E'\n36 o site nao tem permissao na porta do robo: '
      || CASE WHEN NOT has_function_privilege('crm_vendas_runtime',
                     'public.crm_atend_robo_api(text,jsonb)', 'EXECUTE')
              THEN 'ok' ELSE 'FALHOU' END;

  SELECT count(*) INTO v_n FROM public.crm_atend_auditoria
   WHERE empresa_id = v_emp AND usuario_email = 'robo' AND acao = 'ATENDIMENTO_ABERTO';
  res := res || E'\n37 o registro mostra os atendimentos que o robo abriu: '
      || CASE WHEN v_n >= 4 THEN 'ok (' || v_n || ')' ELSE 'FALHOU (' || v_n || ')' END;

  r := public.crm_atend_robo_api('nao_existe_essa', '{}'::jsonb);
  res := res || E'\n38 acao desconhecida recusada: '
      || CASE WHEN r->>'erro' = 'ACAO_DESCONHECIDA' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  RETURN res || E'\n' ||
    CASE WHEN position('FALHOU' IN res) = 0
         THEN '==> 38 de 38 passaram.'
         ELSE '==> TEM FALHA ACIMA.' END;
END;
$fn$;

REVOKE ALL ON FUNCTION public.crm_atend_autoteste4() FROM PUBLIC;
