-- =====================================================================
-- Autoteste da Central de Atendimento
-- Edital Camara Municipal de Capao Bonito/SP.
--
-- Abre, atende, transfere, encerra e reabre atendimentos de verdade e
-- confere 28 pontos que o edital cobra. NAO DEIXA NADA GRAVADO: quem
-- chama e que desfaz tudo (veja no fim como rodar).
--
-- Nao fica disponivel para o site; so o dono do banco roda.
-- =====================================================================
CREATE OR REPLACE FUNCTION public.crm_atend_autoteste()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_emp uuid; v_adm uuid; v_atd uuid := gen_random_uuid();
  tk_adm text := encode(gen_random_bytes(32),'hex');
  tk_atd text := encode(gen_random_bytes(32),'hex');
  v_ouv uuid; v_ger uuid; v_etq uuid;
  r jsonb; t1 uuid; t2 uuid; t3 uuid; t4 uuid;
  res text := ''; v_ok boolean; v_ts timestamptz; v_st text; v_ia boolean; v_sig boolean;
BEGIN
  SELECT u.empresa_id, u.auth_user_id INTO v_emp, v_adm
    FROM public.crm_usuarios u JOIN public.crm_empresas e ON e.id = u.empresa_id
   WHERE u.ativo IS TRUE AND upper(u.perfil) = 'ADMIN' AND u.auth_user_id IS NOT NULL
   ORDER BY u.id LIMIT 1;
  IF v_emp IS NULL THEN RAISE EXCEPTION 'ENSAIO: sem empresa com admin'; END IF;

  INSERT INTO public.crm_usuarios (auth_user_id, empresa_id, email, perfil, ativo)
  VALUES (v_atd, v_emp, 'ensaio.atendente@teste.local', 'admin', true);
  INSERT INTO public.crm_sessoes (empresa_id, auth_user_id, token_hash, expira_em)
  VALUES (v_emp, v_adm, digest(tk_adm,'sha256'), now() + interval '1 hour'),
         (v_emp, v_atd, digest(tk_atd,'sha256'), now() + interval '1 hour');

  r := public.crm_atend_api(v_emp, tk_adm, 'quem');
  res := res || E'\n 1 quem sou eu (admin): ' || CASE WHEN r->>'papel' = 'ADMIN' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, 'token-curto', 'quem');
  res := res || E'\n 2 token torto recusado: ' || CASE WHEN r->>'erro' = 'SESSAO_INVALIDA' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_adm, 'nao_existe_essa_acao');
  res := res || E'\n 3 acao desconhecida recusada: ' || CASE WHEN r->>'erro' = 'ACAO_DESCONHECIDA' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  INSERT INTO public.crm_atend_setores (empresa_id, nome, descricao, sigiloso, ordem)
    VALUES (v_emp, 'Ouvidoria (ensaio)', 'Isolada e sigilosa', true, 1) RETURNING id INTO v_ouv;
  INSERT INTO public.crm_atend_setores (empresa_id, nome, ordem)
    VALUES (v_emp, 'Protocolo Geral (ensaio)', 2) RETURNING id INTO v_ger;
  INSERT INTO public.crm_atend_etiquetas (empresa_id, nome, cor)
    VALUES (v_emp, 'Urgente (ensaio)', '#b42318') RETURNING id INTO v_etq;
  INSERT INTO public.crm_atend_equipe (empresa_id, usuario_id, nome, papel, max_simultaneos, disponivel)
    VALUES (v_emp, v_atd, 'Atendente do ensaio', 'ATENDENTE', 1, true);
  INSERT INTO public.crm_atend_equipe_setores (empresa_id, usuario_id, setor_id)
    VALUES (v_emp, v_atd, v_ger);

  r := public.crm_atend_api(v_emp, tk_adm, 'abrir',
       jsonb_build_object('numero','5515999990001','nome','Cidadao A','setor_id',v_ouv,'canal_slot','2'));
  t1 := (r->>'ticket_id')::uuid;
  res := res || E'\n 4 abrir na Ouvidoria com protocolo: ' ||
    CASE WHEN r->>'ok' = 'true' AND (r->>'protocolo') ~ '^[0-9]{4}-[0-9]{6}$'
         THEN 'ok ' || (r->>'protocolo') ELSE 'FALHOU ' || r::text END;

  SELECT canal_slot = 2 INTO v_ok FROM public.crm_atend_tickets WHERE id = t1;
  res := res || E'\n 5 entrou pelo segundo numero: ' || CASE WHEN v_ok THEN 'ok (canal 2)' ELSE 'FALHOU' END;

  r := public.crm_atend_api(v_emp, tk_adm, 'abrir', jsonb_build_object('numero','5515999990001'));
  res := res || E'\n 6 nao abre dois para o mesmo numero: ' || CASE WHEN r->>'ja_existia' = 'true' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_adm, 'abrir', jsonb_build_object('numero','nao-e-numero'));
  res := res || E'\n 7 numero invalido recusado: ' || CASE WHEN r->>'erro' = 'NUMERO_INVALIDO' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_atd, 'ticket', jsonb_build_object('ticket_id',t1));
  res := res || E'\n 8 SIGILO: quem nao e da Ouvidoria nao ve: ' || CASE WHEN r->>'erro' = 'SEM_ACESSO_AO_SETOR' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_adm, 'abrir',
       jsonb_build_object('numero','5515999990002','nome','Cidadao B','setor_id',v_ger));
  t2 := (r->>'ticket_id')::uuid;
  r := public.crm_atend_api(v_emp, tk_atd, 'assumir', jsonb_build_object('ticket_id',t2));
  res := res || E'\n 9 atendente assume e a IA para: ' ||
    CASE WHEN r->>'ok' = 'true' AND r->>'ia_ativa' = 'false' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_adm, 'abrir', jsonb_build_object('numero','5515999990003','setor_id',v_ger));
  t3 := (r->>'ticket_id')::uuid;
  r := public.crm_atend_api(v_emp, tk_atd, 'assumir', jsonb_build_object('ticket_id',t3));
  res := res || E'\n10 limite de atendimentos ao mesmo tempo: ' ||
    CASE WHEN r->>'erro' = 'LIMITE_SIMULTANEOS' THEN 'ok (limite ' || (r->>'limite') || ')' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_atd, 'responder',
       jsonb_build_object('ticket_id',t2,'texto','Bom dia. Ja estou olhando o seu caso.'));
  SELECT primeira_resposta_em INTO v_ts FROM public.crm_atend_tickets WHERE id = t2;
  res := res || E'\n11 responder marca a primeira resposta: ' ||
    CASE WHEN r->>'ok' = 'true' AND v_ts IS NOT NULL THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_atd, 'receber',
       jsonb_build_object('ticket_id',t2,'tipo','documento','midia_nome','oficio.pdf',
                          'midia_mime','application/pdf','midia_bytes','84211','wa_id','wamid.ENSAIO1'));
  res := res || E'\n12 recebe documento do cidadao: ' ||
    CASE WHEN r->>'ok' = 'true' AND EXISTS (SELECT 1 FROM public.crm_atend_mensagens
          WHERE ticket_id = t2 AND tipo = 'DOCUMENTO' AND midia_nome = 'oficio.pdf')
         THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_atd, 'nota',
       jsonb_build_object('ticket_id',t2,'texto','Observacao interna, nao vai para o cidadao.'));
  res := res || E'\n13 observacao interna: ' ||
    CASE WHEN r->>'ok' = 'true' AND NOT EXISTS (SELECT 1 FROM public.crm_atend_mensagens
          WHERE ticket_id = t2 AND texto LIKE 'Observacao interna%')
         THEN 'ok (ficou so na nota)' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_atd, 'etiquetar', jsonb_build_object('ticket_id',t2,'etiqueta_id',v_etq));
  res := res || E'\n14 etiquetar: ' || CASE WHEN r->>'ok' = 'true' AND r->>'ja_tinha' = 'false' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_adm, 'transferir',
       jsonb_build_object('ticket_id',t3,'setor_id',v_ouv,'para_usuario_id',v_atd,'motivo','teste'));
  res := res || E'\n15 nao transfere para quem nao tem o setor: ' ||
    CASE WHEN r->>'erro' = 'DESTINO_SEM_ACESSO_AO_SETOR' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_adm, 'transferir',
       jsonb_build_object('ticket_id',t3,'setor_id',v_ouv,'motivo','Assunto de ouvidoria'));
  SELECT status, sigiloso INTO v_st, v_sig FROM public.crm_atend_tickets WHERE id = t3;
  res := res || E'\n16 transferir de setor volta para a fila: ' ||
    CASE WHEN r->>'ok' = 'true' AND v_st = 'NA_FILA' AND v_sig IS TRUE
         THEN 'ok (virou sigiloso)' ELSE 'FALHOU ' || coalesce(v_st,'?') || ' ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_atd, 'ticket', jsonb_build_object('ticket_id',t3));
  res := res || E'\n17 depois da transferencia perde o acesso: ' ||
    CASE WHEN r->>'erro' = 'SEM_ACESSO_AO_SETOR' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_adm, 'encerrar',
       jsonb_build_object('ticket_id',t2,'classificacao','Pedido de informacao'));
  SELECT status, ia_ativa INTO v_st, v_ia FROM public.crm_atend_tickets WHERE id = t2;
  res := res || E'\n18 encerrar e a IA voltar: ' ||
    CASE WHEN v_st = 'ENCERRADO' AND v_ia IS TRUE THEN 'ok' ELSE 'FALHOU ' || coalesce(v_st,'?') || ' ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_adm, 'responder', jsonb_build_object('ticket_id',t2,'texto','oi'));
  res := res || E'\n19 nao responde atendimento encerrado: ' ||
    CASE WHEN r->>'erro' = 'ATENDIMENTO_ENCERRADO' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_adm, 'reabrir', jsonb_build_object('ticket_id',t2));
  t4 := (r->>'ticket_id')::uuid;
  res := res || E'\n20 reabrir gera protocolo novo ligado ao antigo: ' ||
    CASE WHEN r->>'ok' = 'true' AND (SELECT reaberto_de FROM public.crm_atend_tickets WHERE id = t4) = t2
         THEN 'ok ' || (r->>'veio_de') || ' -> ' || (r->>'protocolo') ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_atd, 'auditoria');
  res := res || E'\n21 atendente nao ve a auditoria: ' ||
    CASE WHEN r->>'erro' = 'SO_ADMIN_OU_SUPERVISOR' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_adm, 'auditoria');
  res := res || E'\n22 auditoria registrou as acoes: ' ||
    CASE WHEN jsonb_array_length(r->'itens') >= 6 THEN 'ok (' || jsonb_array_length(r->'itens') || ' registros)'
         ELSE 'FALHOU ' || coalesce(jsonb_array_length(r->'itens')::text,'nulo') END;

  r := public.crm_atend_api(v_emp, tk_adm, 'painel');
  res := res || E'\n23 painel em tempo real: ' ||
    CASE WHEN r->>'ok' = 'true' AND (r->>'na_fila')::int >= 0 AND r ? 'espera_media_seg'
         THEN 'ok (fila ' || (r->>'na_fila') || ', em atendimento ' || (r->>'em_atendimento') ||
              ', espera media ' || (r->>'espera_media_seg') || 's)' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_adm, 'fila');
  res := res || E'\n24 fila listada: ' ||
    CASE WHEN r->>'ok' = 'true' AND jsonb_array_length(r->'itens') >= 1
         THEN 'ok (' || jsonb_array_length(r->'itens') || ' na fila)' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_adm, 'tickets', jsonb_build_object('busca','5515999990002'));
  res := res || E'\n25 busca por numero do cidadao: ' ||
    CASE WHEN r->>'ok' = 'true' AND jsonb_array_length(r->'itens') >= 1 THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_adm, 'relatorio');
  res := res || E'\n26 relatorio com tempos medios: ' ||
    CASE WHEN r->>'ok' = 'true' AND jsonb_array_length(r->'por_setor') >= 1 THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_atd, 'setores');
  res := res || E'\n27 atendente nao enxerga o setor sigiloso na lista: ' ||
    CASE WHEN r->>'ok' = 'true' AND NOT (r->'itens')::text LIKE '%Ouvidoria%' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_api(v_emp, tk_atd, 'disponivel', jsonb_build_object('disponivel','false'));
  res := res || E'\n28 atendente se marca indisponivel: ' ||
    CASE WHEN r->>'disponivel' = 'false' AND NOT (SELECT disponivel FROM public.crm_atend_equipe
            WHERE empresa_id = v_emp AND usuario_id = v_atd) THEN 'ok' ELSE 'FALHOU ' || r::text END;

  RETURN res;
END
$fn$;

REVOKE ALL ON FUNCTION public.crm_atend_autoteste() FROM PUBLIC;

-- Como rodar sem deixar nada gravado. Termina sempre com o erro
-- 'AUTOTESTE' de proposito: e o erro que desfaz tudo.
--
--   DO $x$ BEGIN RAISE EXCEPTION 'AUTOTESTE %', public.crm_atend_autoteste(); END $x$;
