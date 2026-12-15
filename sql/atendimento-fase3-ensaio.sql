-- =====================================================================
-- Autoteste dos cadastros, dos limites do edital e da conferencia em
-- duas etapas (Fase 3).
-- Edital Camara Municipal de Capao Bonito/SP.
--
-- Cria setor, equipe, etiqueta, resposta, horario, feriado e menu de
-- verdade, liga e desliga o segundo fator de verdade, e confere 34
-- pontos. NAO DEIXA NADA GRAVADO: quem chama e que desfaz tudo.
--
-- Como rodar (o erro no fim e de proposito, e o que desfaz tudo):
--   DO $x$ BEGIN RAISE EXCEPTION 'AUTOTESTE %', public.crm_atend_autoteste3(); END $x$;
-- =====================================================================
CREATE OR REPLACE FUNCTION public.crm_atend_autoteste3()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_emp uuid; v_adm uuid; v_atd uuid := gen_random_uuid();
  tk_adm text := encode(gen_random_bytes(32),'hex');
  tk_atd text := encode(gen_random_bytes(32),'hex');
  r jsonb; res text := ''; v_ok boolean; v_n integer; v_i integer;
  v_seg text; v_cod text; v_reserva jsonb; v_setor uuid; v_setor2 uuid;
  v_tk uuid; v_etq uuid; v_vazios integer;
  ESPERADO constant text[] := ARRAY['287082','081804','050471','005924','279037','353130'];
  SEGUNDOS constant bigint[] := ARRAY[59,1111111109,1111111111,1234567890,2000000000,20000000000];
BEGIN
  SELECT u.empresa_id, u.auth_user_id INTO v_emp, v_adm
    FROM public.crm_usuarios u JOIN public.crm_empresas e ON e.id = u.empresa_id
   WHERE u.ativo IS TRUE AND upper(u.perfil) = 'ADMIN' AND u.auth_user_id IS NOT NULL
   ORDER BY u.id LIMIT 1;
  IF v_emp IS NULL THEN RAISE EXCEPTION 'ENSAIO: sem empresa com admin'; END IF;

  INSERT INTO public.crm_usuarios (auth_user_id, empresa_id, email, perfil, ativo)
  VALUES (v_atd, v_emp, 'ensaio3.atendente@teste.local', 'atendente', true);
  INSERT INTO public.crm_sessoes (empresa_id, auth_user_id, token_hash, expira_em)
  VALUES (v_emp, v_adm, digest(tk_adm,'sha256'), now() + interval '1 hour'),
         (v_emp, v_atd, digest(tk_atd,'sha256'), now() + interval '1 hour');

  -- ---------- o codigo de seis digitos ----------
  v_ok := true;
  FOR v_i IN 1..6 LOOP
    IF public.crm_atend_totp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', SEGUNDOS[v_i] / 30)
       <> ESPERADO[v_i] THEN v_ok := false; END IF;
  END LOOP;
  res := res || E'\n 1 codigo de seis digitos bate com os seis numeros oficiais do padrao: '
      || CASE WHEN v_ok THEN 'ok' ELSE 'FALHOU' END;

  res := res || E'\n 2 segredo ida e volta: ' || CASE WHEN
    public.crm_atend_base32_bytes(public.crm_atend_base32_texto(
      '\x3132333435363738393031323334353637383930'::bytea))
      = '\x3132333435363738393031323334353637383930'::bytea
    THEN 'ok' ELSE 'FALHOU' END;

  -- ---------- 2FA obrigatorio para administrador ----------
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, '2fa_estado');
  res := res || E'\n 3 conferencia em duas etapas e exigida do admin: '
      || CASE WHEN r->>'exigido' = 'true' AND r->>'ligado' = 'false'
              THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'setor_salvar',
       jsonb_build_object('nome','Nao deveria entrar'));
  res := res || E'\n 4 admin sem as duas etapas nao mexe em cadastro: '
      || CASE WHEN r->>'erro' = 'CONFIGURE_O_2FA' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, '2fa_iniciar');
  v_seg := r->>'segredo';
  res := res || E'\n 5 gera o segredo e o endereco do aplicativo: '
      || CASE WHEN r->>'ok' = 'true' AND length(coalesce(v_seg,'')) = 32
                   AND (r->>'endereco') LIKE 'otpauth://totp/%secret=' || v_seg || '%'
              THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, '2fa_confirmar',
       jsonb_build_object('codigo','000000'));
  res := res || E'\n 6 codigo errado recusado: '
      || CASE WHEN r->>'erro' IN ('CODIGO_NAO_CONFERE','CODIGO_JA_USADO')
              THEN 'ok' ELSE 'FALHOU ' || r::text END;

  v_cod := public.crm_atend_totp(v_seg, floor(extract(epoch FROM now()) / 30)::bigint);
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, '2fa_confirmar',
       jsonb_build_object('codigo', v_cod));
  v_reserva := r->'codigos_reserva';
  res := res || E'\n 7 codigo certo liga as duas etapas e entrega 8 codigos de reserva: '
      || CASE WHEN r->>'ok' = 'true' AND jsonb_array_length(coalesce(v_reserva,'[]'::jsonb)) = 8
              THEN 'ok' ELSE 'FALHOU ' || r::text END;

  res := res || E'\n 8 a sessao fica conferida: '
      || CASE WHEN public.crm_atend_2fa_ok(v_emp, tk_adm) THEN 'ok' ELSE 'FALHOU' END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, '2fa_validar',
       jsonb_build_object('codigo', v_cod));
  res := res || E'\n 9 o mesmo codigo nao serve duas vezes: '
      || CASE WHEN r->>'erro' = 'CODIGO_JA_USADO' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  -- ---------- setores ----------
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'setor_salvar',
       jsonb_build_object('nome','Ouvidoria (ensaio)','sigiloso',true,'ordem',1));
  v_setor := (r->>'id')::uuid;
  res := res || E'\n10 agora o admin cria setor: '
      || CASE WHEN r->>'ok' = 'true' AND v_setor IS NOT NULL THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'setor_salvar',
       jsonb_build_object('nome','ouvidoria (ENSAIO)'));
  res := res || E'\n11 setor com nome repetido recusado: '
      || CASE WHEN r->>'erro' = 'SETOR_REPETIDO' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'setor_salvar',
       jsonb_build_object('id',v_setor,'nome','Ouvidoria (ensaio)','descricao','Isolada e sigilosa'));
  SELECT descricao = 'Isolada e sigilosa' AND sigiloso IS TRUE INTO v_ok
    FROM public.crm_atend_setores WHERE id = v_setor;
  res := res || E'\n12 editar setor sem perder o sigilo: '
      || CASE WHEN coalesce(v_ok,false) THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'setor_salvar',
       jsonb_build_object('nome','Protocolo Geral (ensaio)','ordem',2));
  v_setor2 := (r->>'id')::uuid;

  -- enche ate o teto do edital e confere que o proximo nao entra
  SELECT count(*) INTO v_n FROM public.crm_atend_setores s
   WHERE s.empresa_id = v_emp AND s.ativo IS TRUE;
  v_vazios := 10 - v_n;
  FOR v_i IN 1..v_vazios LOOP
    PERFORM public.crm_atend_cadastro_api(v_emp, tk_adm, 'setor_salvar',
      jsonb_build_object('nome','Setor de ensaio ' || v_i));
  END LOOP;
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'setor_salvar',
       jsonb_build_object('nome','Setor que passa do limite'));
  res := res || E'\n13 limite de 10 setores do edital respeitado: '
      || CASE WHEN r->>'erro' = 'LIMITE_DE_SETORES' AND (r->>'teto') = '10'
              THEN 'ok (10 dentro, o 11 recusado)' ELSE 'FALHOU ' || r::text END;

  -- ---------- equipe ----------
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'equipe_salvar',
       jsonb_build_object('usuario_id',v_atd,'nome','Atendente do ensaio',
                          'papel','ATENDENTE','max_simultaneos',2));
  res := res || E'\n14 poe uma pessoa na equipe: '
      || CASE WHEN r->>'ok' = 'true' AND r->>'papel' = 'ATENDENTE'
              THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'equipe_salvar',
       jsonb_build_object('usuario_id',v_atd,'papel','CHEFAO'));
  res := res || E'\n15 papel inventado recusado: '
      || CASE WHEN r->>'erro' = 'PAPEL_INVALIDO' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'equipe_salvar',
       jsonb_build_object('usuario_id',gen_random_uuid(),'papel','ATENDENTE'));
  res := res || E'\n16 pessoa de fora do CRM recusada: '
      || CASE WHEN r->>'erro' = 'PESSOA_NAO_E_DO_CRM' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'equipe_setores',
       jsonb_build_object('usuario_id',v_atd,'setores',jsonb_build_array(v_setor2)));
  SELECT count(*) INTO v_n FROM public.crm_atend_equipe_setores es
   WHERE es.empresa_id = v_emp AND es.usuario_id = v_atd;
  res := res || E'\n17 amarra a pessoa ao setor dela: '
      || CASE WHEN r->>'ok' = 'true' AND v_n = 1 THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'equipe_setores',
       jsonb_build_object('usuario_id',v_atd,'setores',jsonb_build_array(gen_random_uuid())));
  res := res || E'\n18 setor que nao existe recusado na amarracao: '
      || CASE WHEN r->>'erro' = 'SETOR_NAO_ENCONTRADO' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  -- teto de administradores
  INSERT INTO public.crm_atend_equipe (empresa_id, usuario_id, nome, papel)
  SELECT v_emp, gen_random_uuid(), 'Admin de ensaio ' || g, 'ADMIN'
    FROM generate_series(1,3) g;
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'equipe_salvar',
       jsonb_build_object('usuario_id',v_atd,'papel','ADMIN'));
  res := res || E'\n19 limite de 3 administradores do edital respeitado: '
      || CASE WHEN r->>'erro' = 'LIMITE_DO_PAPEL' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'equipe_remover',
       jsonb_build_object('usuario_id',v_adm));
  res := res || E'\n20 ninguem se remove da propria equipe: '
      || CASE WHEN r->>'erro' = 'NAO_PODE_SE_REMOVER' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  -- abre um atendimento de verdade e deixa com a atendente
  r := public.crm_atend_api(v_emp, tk_adm, 'abrir',
       jsonb_build_object('numero','5515999993001','nome','Cidadao do ensaio 3',
                          'setor_id',v_setor2));
  v_tk := (r->>'ticket_id')::uuid;
  PERFORM public.crm_atend_api(v_emp, tk_atd, 'assumir', jsonb_build_object('ticket_id',v_tk));

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'equipe_remover',
       jsonb_build_object('usuario_id',v_atd));
  res := res || E'\n21 pessoa com atendimento em aberto nao sai da equipe: '
      || CASE WHEN r->>'erro' = 'PESSOA_COM_ATENDIMENTO' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'setor_remover',
       jsonb_build_object('id',v_setor2));
  res := res || E'\n22 setor com atendimento em aberto nao sai: '
      || CASE WHEN r->>'erro' = 'SETOR_COM_ATENDIMENTO' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  -- ---------- etiquetas, respostas prontas ----------
  r := public.crm_atend_cadastro_api(v_emp, tk_atd, 'etiqueta_salvar',
       jsonb_build_object('nome','Nao deveria entrar'));
  res := res || E'\n23 atendente comum nao mexe em etiqueta: '
      || CASE WHEN r->>'erro' = 'SEM_PERMISSAO' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'etiqueta_salvar',
       jsonb_build_object('nome','Urgente (ensaio)','cor','#b42318'));
  v_etq := (r->>'id')::uuid;
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'etiqueta_listar');
  res := res || E'\n24 etiqueta salva e aparece na lista: '
      || CASE WHEN v_etq IS NOT NULL AND (r->'etiquetas') @> jsonb_build_array(
                jsonb_build_object('id',v_etq,'nome','Urgente (ensaio)','cor','#b42318','ativo',true))
              THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'resposta_salvar',
       jsonb_build_object('atalho','/prazo','titulo','Prazo de resposta',
         'texto','O protocolo foi aberto e a resposta sai em ate 5 dias uteis.',
         'setor_id',v_setor2));
  res := res || E'\n25 resposta pronta salva: '
      || CASE WHEN r->>'ok' = 'true' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'resposta_salvar',
       jsonb_build_object('atalho','','texto',''));
  res := res || E'\n26 resposta sem atalho ou sem texto recusada: '
      || CASE WHEN r->>'erro' = 'FALTA_ATALHO_OU_TEXTO' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  -- ---------- horario, feriado, menu ----------
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'horario_salvar',
       jsonb_build_object('dia_semana',1,'inicio','18:00','fim','08:00'));
  res := res || E'\n27 hora de fechar antes da de abrir recusada: '
      || CASE WHEN r->>'erro' = 'HORA_FINAL_ANTES_DA_INICIAL' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  FOR v_i IN 1..5 LOOP
    PERFORM public.crm_atend_cadastro_api(v_emp, tk_adm, 'horario_salvar',
      jsonb_build_object('dia_semana',v_i,'inicio','08:00','fim','17:00'));
  END LOOP;
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'horario_listar');
  res := res || E'\n28 horario de segunda a sexta gravado: '
      || CASE WHEN jsonb_array_length(r->'horarios') >= 5 THEN 'ok (5 dias)' ELSE 'FALHOU ' || r::text END;

  PERFORM public.crm_atend_cadastro_api(v_emp, tk_adm, 'feriado_salvar',
    jsonb_build_object('data', to_char(current_date, 'YYYY-MM-DD'), 'descricao','Feriado do ensaio'));
  PERFORM public.crm_atend_cadastro_api(v_emp, tk_adm, 'feriado_salvar',
    jsonb_build_object('data', to_char(current_date, 'YYYY-MM-DD'), 'descricao','Feriado do ensaio'));
  SELECT count(*) INTO v_n FROM public.crm_atend_feriados f
   WHERE f.empresa_id = v_emp AND f.data = current_date;
  res := res || E'\n29 feriado gravado uma vez so, mesmo mandando duas: '
      || CASE WHEN v_n = 1 THEN 'ok' ELSE 'FALHOU (' || v_n || ')' END;

  res := res || E'\n30 feriado fecha o atendimento do dia: '
      || CASE WHEN public.crm_atend_aberto(v_emp, NULL) IS FALSE
              THEN 'ok (hoje fechado)' ELSE 'FALHOU' END;

  PERFORM public.crm_atend_cadastro_api(v_emp, tk_adm, 'menu_salvar',
    jsonb_build_object('opcao','e1','rotulo','Falar com a Ouvidoria','setor_id',v_setor,'ordem',1));
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'menu_salvar',
       jsonb_build_object('opcao','e1','rotulo','Outra coisa'));
  res := res || E'\n31 opcao de menu repetida no mesmo numero recusada: '
      || CASE WHEN r->>'erro' = 'OPCAO_REPETIDA' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  -- ---------- configuracao ----------
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'config_salvar',
       jsonb_build_object('distribuicao','na_sorte'));
  res := res || E'\n32 forma de distribuir invalida recusada: '
      || CASE WHEN r->>'erro' = 'DISTRIBUICAO_INVALIDA' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  PERFORM public.crm_atend_cadastro_api(v_emp, tk_adm, 'config_salvar',
    jsonb_build_object('distribuicao','rodizio','msg_saudacao','Oi! Aqui e a Camara.',
                       'ia_primeiro_atendimento',true,'retencao_meses',60));
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'config_ler');
  res := res || E'\n33 configuracao salva e lida de volta: '
      || CASE WHEN r->'config'->>'distribuicao' = 'RODIZIO'
                   AND r->'config'->>'msg_saudacao' = 'Oi! Aqui e a Camara.'
                   AND r->'config'->>'retencao_meses' = '60'
              THEN 'ok' ELSE 'FALHOU ' || r::text END;

  -- ---------- codigo de reserva e desligar ----------
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, '2fa_reserva',
       jsonb_build_object('codigo', v_reserva->>0));
  res := res || E'\n34 codigo de reserva serve e some depois de usado: '
      || CASE WHEN r->>'ok' = 'true' AND (r->>'restantes') = '7'
              THEN 'ok (sobraram 7)' ELSE 'FALHOU ' || r::text END;

  r := public.crm_atend_cadastro_api(v_emp, tk_adm, '2fa_reserva',
       jsonb_build_object('codigo', v_reserva->>0));
  res := res || E'\n35 o mesmo codigo de reserva nao serve de novo: '
      || CASE WHEN r->>'erro' = 'CODIGO_NAO_CONFERE' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  PERFORM public.crm_atend_cadastro_api(v_emp, tk_adm, '2fa_desligar');
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'setor_salvar',
       jsonb_build_object('nome','Depois de desligar'));
  res := res || E'\n36 desligou as duas etapas e o cadastro trava de novo: '
      || CASE WHEN r->>'erro' = 'CONFIGURE_O_2FA' THEN 'ok' ELSE 'FALHOU ' || r::text END;

  -- ---------- limites e registro ----------
  r := public.crm_atend_cadastro_api(v_emp, tk_adm, 'limites');
  res := res || E'\n37 limites do edital no painel: '
      || CASE WHEN r->'limites'->'setores'->>'teto' = '10'
                   AND r->'limites'->'equipe'->>'teto' = '25'
                   AND r->'limites'->'administradores'->>'teto' = '3'
                   AND r->'limites'->'supervisores'->>'teto' = '3'
                   AND r->'limites'->'atendentes'->>'teto' = '20'
              THEN 'ok (10 setores, 25 usuarios, 3 admin, 3 supervisor, 20 atendentes)'
              ELSE 'FALHOU ' || r::text END;

  SELECT count(*) INTO v_n FROM public.crm_atend_auditoria a
   WHERE a.empresa_id = v_emp AND a.usuario_id = v_adm;
  res := res || E'\n38 registro de quem fez o que: '
      || CASE WHEN v_n >= 15 THEN 'ok (' || v_n || ' registros)'
              ELSE 'FALHOU (' || v_n || ')' END;

  SELECT count(*) INTO v_n FROM public.crm_atend_auditoria a
   WHERE a.empresa_id = v_emp AND a.detalhe::text LIKE '%' || v_seg || '%';
  res := res || E'\n39 o segredo nunca aparece no registro: '
      || CASE WHEN v_n = 0 THEN 'ok' ELSE 'FALHOU (' || v_n || ')' END;

  SELECT count(*) INTO v_n FROM public.crm_atend_2fa f
   WHERE f.empresa_id = v_emp AND f.codigos_reserva IS NOT NULL
     AND EXISTS (SELECT 1 FROM unnest(f.codigos_reserva) c
                  WHERE c !~ '^[0-9a-f]{64}$');
  res := res || E'\n40 codigo de reserva so guardado embaralhado: '
      || CASE WHEN v_n = 0 THEN 'ok' ELSE 'FALHOU (' || v_n || ')' END;

  RETURN res || E'\n' ||
    CASE WHEN position('FALHOU' IN res) = 0
         THEN '==> 40 de 40 passaram.'
         ELSE '==> TEM FALHA ACIMA.' END;
END;
$fn$;

REVOKE ALL ON FUNCTION public.crm_atend_autoteste3() FROM PUBLIC;
