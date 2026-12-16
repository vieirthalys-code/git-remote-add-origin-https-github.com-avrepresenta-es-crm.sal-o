-- =====================================================================
-- Poe as tres pessoas da demonstracao na equipe da Central e amarra
-- cada uma aos setores dela.
--
-- Antes de rodar: as tres precisam existir como usuario do CRM (login
-- de verdade, criado pela area de usuarios do CRM). Este arquivo nao
-- cria login nenhum, de proposito: quem cria conta e o CRM, nao eu.
--
-- Se alguem ainda nao existir, o arquivo pula essa pessoa e avisa, em
-- vez de dar erro. Entao da para rodar antes, e rodar de novo depois.
--
-- >>> TROCAR os tres e-mails abaixo pelos de verdade. <<<
--
-- Por que cada uma tem os setores que tem, e o que isso prova para a
-- comissao:
--   - a supervisao enxerga tres setores e NAO enxerga a Ouvidoria, o que
--     mostra que nem quem manda entra no setor sigiloso (teste 3);
--   - o atendente do Protocolo so enxerga o Protocolo, o que mostra a
--     restricao entre setores (teste 6);
--   - o atendente da Ouvidoria so enxerga a Ouvidoria, e e o unico, fora
--     o administrador, que abre aquelas conversas.
--
-- Reversivel: sql/demonstracao-equipe-desfazer.sql.
-- =====================================================================
DO $equipe$
DECLARE
  EMP constant uuid := 'b4da100e-1344-47de-a137-10dc041bf3ea';  -- AV Representacoes
  LIM_EQUIPE     constant integer := 25;   -- os mesmos tetos do edital
  LIM_ADMIN      constant integer := 3;
  LIM_SUPERVISOR constant integer := 3;
  LIM_ATENDENTE  constant integer := 20;

  PESSOAS constant jsonb := jsonb_build_array(
    jsonb_build_object(
      'email', 'supervisao@trocar-por-email-de-verdade.com.br',
      'nome',  'Supervisao',
      'papel', 'SUPERVISOR',
      'setores', jsonb_build_array('Protocolo e Atendimento', 'Legislativo',
                                   'Administrativo e Financeiro')),
    jsonb_build_object(
      'email', 'protocolo@trocar-por-email-de-verdade.com.br',
      'nome',  'Atendimento do Protocolo',
      'papel', 'ATENDENTE',
      'setores', jsonb_build_array('Protocolo e Atendimento')),
    jsonb_build_object(
      'email', 'ouvidoria@trocar-por-email-de-verdade.com.br',
      'nome',  'Atendimento da Ouvidoria',
      'papel', 'ATENDENTE',
      'setores', jsonb_build_array('Ouvidoria Municipal')));

  p        jsonb;
  v_user   uuid;
  v_papel  text;
  v_n      integer;
  v_teto   integer;
  v_setor  uuid;
  s        text;
  v_postos integer := 0;
  v_faltam text[] := '{}';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.crm_atend_setores
                  WHERE empresa_id = EMP AND nome = 'Ouvidoria Municipal') THEN
    RAISE EXCEPTION 'Rode sql/demonstracao-camara.sql antes: os setores ainda nao existem.';
  END IF;

  FOR p IN SELECT * FROM jsonb_array_elements(PESSOAS)
  LOOP
    v_papel := upper(p->>'papel');

    SELECT u.auth_user_id INTO v_user
      FROM public.crm_usuarios u
     WHERE u.empresa_id = EMP
       AND lower(u.email) = lower(p->>'email')
       AND u.ativo IS TRUE
     ORDER BY u.id LIMIT 1;

    IF v_user IS NULL THEN
      v_faltam := v_faltam || (p->>'email');
      CONTINUE;
    END IF;

    -- teto de gente, so quando a pessoa ainda nao esta na equipe
    IF NOT EXISTS (SELECT 1 FROM public.crm_atend_equipe
                    WHERE empresa_id = EMP AND usuario_id = v_user AND ativo IS TRUE) THEN
      SELECT count(*) INTO v_n FROM public.crm_atend_equipe
       WHERE empresa_id = EMP AND ativo IS TRUE;
      IF v_n >= LIM_EQUIPE THEN
        RAISE EXCEPTION 'O contrato permite % usuarios, e ja ha %.', LIM_EQUIPE, v_n;
      END IF;
    END IF;

    -- teto do papel, so quando a pessoa entra nele agora
    IF NOT EXISTS (SELECT 1 FROM public.crm_atend_equipe
                    WHERE empresa_id = EMP AND usuario_id = v_user
                      AND ativo IS TRUE AND papel = v_papel) THEN
      SELECT count(*) INTO v_n FROM public.crm_atend_equipe
       WHERE empresa_id = EMP AND ativo IS TRUE AND papel = v_papel;
      v_teto := CASE v_papel WHEN 'ADMIN' THEN LIM_ADMIN
                             WHEN 'SUPERVISOR' THEN LIM_SUPERVISOR
                             ELSE LIM_ATENDENTE END;
      IF v_n >= v_teto THEN
        RAISE EXCEPTION 'Ja esta no limite de % (% de %).', v_papel, v_n, v_teto;
      END IF;
    END IF;

    INSERT INTO public.crm_atend_equipe
      (empresa_id, usuario_id, nome, papel, ativo, bloqueado, max_simultaneos, disponivel)
    VALUES (EMP, v_user, p->>'nome', v_papel, true, false, 5, false)
    ON CONFLICT (empresa_id, usuario_id) DO UPDATE
       SET nome = EXCLUDED.nome, papel = EXCLUDED.papel,
           ativo = true, bloqueado = false, atualizado_em = now();

    -- os setores da pessoa viram exatamente os da lista
    DELETE FROM public.crm_atend_equipe_setores
     WHERE empresa_id = EMP AND usuario_id = v_user;

    FOR s IN SELECT jsonb_array_elements_text(p->'setores')
    LOOP
      SELECT id INTO v_setor FROM public.crm_atend_setores
       WHERE empresa_id = EMP AND nome = s;
      IF v_setor IS NULL THEN
        RAISE EXCEPTION 'O setor "%" nao existe nesta empresa.', s;
      END IF;
      INSERT INTO public.crm_atend_equipe_setores (empresa_id, usuario_id, setor_id)
      VALUES (EMP, v_user, v_setor)
      ON CONFLICT (empresa_id, usuario_id, setor_id) DO NOTHING;
    END LOOP;

    v_postos := v_postos + 1;
  END LOOP;

  RAISE NOTICE 'Postas na equipe: %.', v_postos;
  IF array_length(v_faltam, 1) > 0 THEN
    RAISE NOTICE 'Ainda nao sao usuarios do CRM (crie o login e rode de novo): %',
      array_to_string(v_faltam, ', ');
  END IF;
END
$equipe$;
