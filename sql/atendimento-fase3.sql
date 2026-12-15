-- =====================================================================
-- CRM Vendas 360 - Central de Atendimento (Fase 3: cadastros, limites
-- do edital e autenticacao em dois fatores)
-- Edital Camara Municipal de Capao Bonito/SP.
--
-- SO ADICIONA. Nao altera, nao apaga e nao renomeia nada que ja existe.
-- Rodar de novo nao estraga nada (tudo e IF NOT EXISTS / OR REPLACE).
--
-- Depende da Fase 1 (tabelas) e da Fase 2 (crm_atend_quem).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. COLUNA NOVA NA CONFIGURACAO: exigir 2FA de quem e administrador
-- ---------------------------------------------------------------------
ALTER TABLE public.crm_atend_config
  ADD COLUMN IF NOT EXISTS exigir_2fa_admin boolean NOT NULL DEFAULT true;

-- ---------------------------------------------------------------------
-- 2. SESSOES JA CONFERIDAS NO SEGUNDO FATOR
--    Guarda so o hash do token, igual crm_sessoes faz.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_2fa_sessoes (
  empresa_id  uuid NOT NULL,
  token_hash  bytea NOT NULL,
  usuario_id  uuid NOT NULL,
  validado_em timestamptz NOT NULL DEFAULT now(),
  expira_em   timestamptz NOT NULL,
  PRIMARY KEY (empresa_id, token_hash)
);
CREATE INDEX IF NOT EXISTS crm_atend_2fa_sessoes_ix
  ON public.crm_atend_2fa_sessoes (empresa_id, usuario_id, expira_em);

DO $rls$
DECLARE t text;
BEGIN
  t := 'crm_atend_2fa_sessoes';
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='public' AND tablename=t AND policyname='av360_runtime_tenant_token'
  ) THEN
    EXECUTE format($p$
      CREATE POLICY av360_runtime_tenant_token ON public.%I
      AS PERMISSIVE FOR ALL TO crm_vendas_runtime
      USING (
        empresa_id = (SELECT public.av360_rls_empresa())
        AND (SELECT public.crm_token_valido(
               public.av360_rls_empresa(),
               NULLIF(current_setting('av360.tenant_token', true), '')))
      )
      WITH CHECK (
        empresa_id = (SELECT public.av360_rls_empresa())
        AND (SELECT public.crm_token_valido(
               public.av360_rls_empresa(),
               NULLIF(current_setting('av360.tenant_token', true), '')))
      )
    $p$, t);
  END IF;
  EXECUTE format('GRANT SELECT ON public.%I TO crm_vendas_runtime', t);
END
$rls$;

-- ---------------------------------------------------------------------
-- 3. SEGUNDO FATOR: base32 e codigo de 6 digitos (padrao TOTP, RFC 6238)
--    Conferido contra os seis numeros oficiais do padrao.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_atend_base32_bytes(p_texto text)
RETURNS bytea LANGUAGE plpgsql IMMUTABLE AS $fn$
DECLARE
  alfabeto text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  limpo text; bits text := ''; hexa text := '';
  i integer; j integer; v integer; octeto text; valor integer;
BEGIN
  limpo := upper(regexp_replace(coalesce(p_texto,''), '[^A-Za-z2-7]', '', 'g'));
  FOR i IN 1..length(limpo) LOOP
    v := position(substr(limpo, i, 1) IN alfabeto) - 1;
    IF v < 0 THEN CONTINUE; END IF;
    bits := bits || (v::bit(5))::text;
  END LOOP;
  FOR i IN 0..(length(bits) / 8 - 1) LOOP
    octeto := substr(bits, i * 8 + 1, 8);
    valor := 0;
    FOR j IN 1..8 LOOP
      valor := valor * 2 + CASE WHEN substr(octeto, j, 1) = '1' THEN 1 ELSE 0 END;
    END LOOP;
    hexa := hexa || lpad(to_hex(valor), 2, '0');
  END LOOP;
  RETURN decode(hexa, 'hex');
END; $fn$;

CREATE OR REPLACE FUNCTION public.crm_atend_base32_texto(p_bytes bytea)
RETURNS text LANGUAGE plpgsql IMMUTABLE AS $fn$
DECLARE
  alfabeto text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  bits text := ''; saida text := ''; i integer; j integer;
  grupo text; valor integer;
BEGIN
  FOR i IN 0..(length(p_bytes) - 1) LOOP
    bits := bits || (get_byte(p_bytes, i)::bit(8))::text;
  END LOOP;
  WHILE length(bits) % 5 <> 0 LOOP bits := bits || '0'; END LOOP;
  FOR i IN 0..(length(bits) / 5 - 1) LOOP
    grupo := substr(bits, i * 5 + 1, 5);
    valor := 0;
    FOR j IN 1..5 LOOP
      valor := valor * 2 + CASE WHEN substr(grupo, j, 1) = '1' THEN 1 ELSE 0 END;
    END LOOP;
    saida := saida || substr(alfabeto, valor + 1, 1);
  END LOOP;
  RETURN saida;
END; $fn$;

CREATE OR REPLACE FUNCTION public.crm_atend_totp(p_segredo text, p_passo bigint)
RETURNS text LANGUAGE plpgsql IMMUTABLE AS $fn$
DECLARE h bytea; desloc integer; numero bigint;
BEGIN
  h := hmac(decode(lpad(to_hex(p_passo), 16, '0'), 'hex'),
            public.crm_atend_base32_bytes(p_segredo), 'sha1');
  desloc := get_byte(h, 19) & 15;
  numero := ((get_byte(h, desloc) & 127)::bigint << 24)
          | (get_byte(h, desloc + 1)::bigint << 16)
          | (get_byte(h, desloc + 2)::bigint << 8)
          |  get_byte(h, desloc + 3)::bigint;
  RETURN lpad((numero % 1000000)::text, 6, '0');
END; $fn$;

-- ---------------------------------------------------------------------
-- 4. ESTA SESSAO JA PASSOU PELO SEGUNDO FATOR?
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_atend_2fa_ok(p_empresa uuid, p_token text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
  SELECT EXISTS (
    SELECT 1 FROM public.crm_atend_2fa_sessoes z
     WHERE z.empresa_id = p_empresa
       AND z.token_hash = digest(coalesce(p_token,''), 'sha256')
       AND z.expira_em > now()
  );
$fn$;

-- ---------------------------------------------------------------------
-- 5. CADASTROS DA CENTRAL
--
--    Limites do edital, conferidos aqui dentro:
--      10 setores, 25 pessoas na equipe,
--      3 administradores, 3 supervisores, 20 atendentes.
--
--    Quem pode o que:
--      setores, equipe, configuracao e desligar o 2FA de outra pessoa
--        -> so administrador
--      etiquetas, respostas prontas, horario, feriado e menu
--        -> administrador ou supervisor
--      o proprio 2FA e as listagens -> qualquer pessoa da equipe
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_atend_cadastro_api(
  p_empresa uuid, p_token text, p_acao text, p_dados jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  LIM_SETORES     constant integer := 10;
  LIM_EQUIPE      constant integer := 25;
  LIM_ADMIN       constant integer := 3;
  LIM_SUPERVISOR  constant integer := 3;
  LIM_ATENDENTE   constant integer := 20;
  HORAS_2FA       constant integer := 12;

  v_q       jsonb;
  v_user    uuid;
  v_email   text;
  v_papel   text;
  v_admin   boolean;
  v_gestor  boolean;
  v_acao    text := lower(coalesce(p_acao, ''));
  v_escreve boolean;
  v_exige   boolean;
  v_tem2fa  boolean;
  v_conf2fa boolean;
  v_id      uuid;
  v_n       integer;
  v_out     jsonb;
  v_segredo text;
  v_passo   bigint;
  v_codigo  text;
  v_reserva text[];
  v_brutos  text[];
  v_alvo    uuid;
  v_nome    text;
  v_papel_novo text;
BEGIN
  -- ---------- quem esta falando ----------
  v_q := public.crm_atend_quem(p_empresa, p_token);
  IF NOT coalesce((v_q->>'ok')::boolean, false) THEN
    RETURN v_q;
  END IF;
  v_user  := (v_q->>'usuario')::uuid;
  v_email := v_q->>'email';
  v_papel := v_q->>'papel';
  v_admin  := (v_papel = 'ADMIN');
  v_gestor := (v_papel IN ('ADMIN','SUPERVISOR'));

  -- ---------- o segundo fator de quem e administrador ----------
  v_escreve := v_acao NOT IN (
    'limites','setor_listar','equipe_listar','etiqueta_listar','resposta_listar',
    'horario_listar','feriado_listar','menu_listar','config_ler','canal_listar',
    '2fa_estado','2fa_iniciar','2fa_confirmar','2fa_validar','2fa_reserva');

  IF v_admin AND v_escreve THEN
    SELECT coalesce(c.exigir_2fa_admin, true) INTO v_exige
      FROM public.crm_atend_config c WHERE c.empresa_id = p_empresa;
    v_exige := coalesce(v_exige, true);
    IF v_exige THEN
      SELECT true, (f.confirmado_em IS NOT NULL) INTO v_tem2fa, v_conf2fa
        FROM public.crm_atend_2fa f
       WHERE f.empresa_id = p_empresa AND f.usuario_id = v_user;
      IF NOT coalesce(v_conf2fa, false) THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'CONFIGURE_O_2FA',
          'mensagem', 'Administrador precisa ligar a conferencia em duas etapas antes de mexer nos cadastros.');
      END IF;
      IF NOT public.crm_atend_2fa_ok(p_empresa, p_token) THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'PRECISA_2FA',
          'mensagem', 'Confirme o codigo de seis digitos para continuar.');
      END IF;
    END IF;
  END IF;

  -- =====================================================================
  -- LIMITES DO EDITAL
  -- =====================================================================
  IF v_acao = 'limites' THEN
    RETURN jsonb_build_object('ok', true, 'limites', jsonb_build_object(
      'setores', jsonb_build_object('usados',
        (SELECT count(*) FROM public.crm_atend_setores s
          WHERE s.empresa_id = p_empresa AND s.ativo IS TRUE), 'teto', LIM_SETORES),
      'equipe', jsonb_build_object('usados',
        (SELECT count(*) FROM public.crm_atend_equipe q
          WHERE q.empresa_id = p_empresa AND q.ativo IS TRUE), 'teto', LIM_EQUIPE),
      'administradores', jsonb_build_object('usados',
        (SELECT count(*) FROM public.crm_atend_equipe q
          WHERE q.empresa_id = p_empresa AND q.ativo IS TRUE AND q.papel = 'ADMIN'),
        'teto', LIM_ADMIN),
      'supervisores', jsonb_build_object('usados',
        (SELECT count(*) FROM public.crm_atend_equipe q
          WHERE q.empresa_id = p_empresa AND q.ativo IS TRUE AND q.papel = 'SUPERVISOR'),
        'teto', LIM_SUPERVISOR),
      'atendentes', jsonb_build_object('usados',
        (SELECT count(*) FROM public.crm_atend_equipe q
          WHERE q.empresa_id = p_empresa AND q.ativo IS TRUE AND q.papel = 'ATENDENTE'),
        'teto', LIM_ATENDENTE)));
  END IF;

  -- =====================================================================
  -- SETORES
  -- =====================================================================
  IF v_acao = 'setor_listar' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'id', s.id, 'nome', s.nome, 'descricao', s.descricao,
             'sigiloso', s.sigiloso, 'ativo', s.ativo, 'ordem', s.ordem,
             'pessoas', (SELECT count(*) FROM public.crm_atend_equipe_setores es
                          WHERE es.empresa_id = p_empresa AND es.setor_id = s.id)
           ) ORDER BY s.ordem, s.nome), '[]'::jsonb) INTO v_out
      FROM public.crm_atend_setores s WHERE s.empresa_id = p_empresa;
    RETURN jsonb_build_object('ok', true, 'setores', v_out);
  END IF;

  IF v_acao = 'setor_salvar' THEN
    IF NOT v_admin THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SO_ADMINISTRADOR');
    END IF;
    v_nome := nullif(btrim(coalesce(p_dados->>'nome','')), '');
    IF v_nome IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_O_NOME');
    END IF;
    IF coalesce((p_dados->>'id') ~* '^[0-9a-f-]{36}$', false) THEN
      v_id := (p_dados->>'id')::uuid;
      UPDATE public.crm_atend_setores SET
        nome = v_nome,
        descricao = coalesce(p_dados->>'descricao', descricao),
        sigiloso = coalesce((p_dados->>'sigiloso')::boolean, sigiloso),
        ativo = coalesce((p_dados->>'ativo')::boolean, ativo),
        ordem = coalesce((p_dados->>'ordem')::integer, ordem),
        atualizado_em = now()
       WHERE empresa_id = p_empresa AND id = v_id;
      IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'SETOR_NAO_ENCONTRADO');
      END IF;
    ELSE
      SELECT count(*) INTO v_n FROM public.crm_atend_setores s
       WHERE s.empresa_id = p_empresa AND s.ativo IS TRUE;
      IF v_n >= LIM_SETORES THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'LIMITE_DE_SETORES',
          'mensagem', 'O contrato permite ' || LIM_SETORES || ' setores.',
          'teto', LIM_SETORES, 'usados', v_n);
      END IF;
      IF EXISTS (SELECT 1 FROM public.crm_atend_setores s
                  WHERE s.empresa_id = p_empresa AND lower(s.nome) = lower(v_nome)) THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'SETOR_REPETIDO');
      END IF;
      INSERT INTO public.crm_atend_setores
        (empresa_id, nome, descricao, sigiloso, ativo, ordem)
      VALUES (p_empresa, v_nome, p_dados->>'descricao',
              coalesce((p_dados->>'sigiloso')::boolean, false),
              coalesce((p_dados->>'ativo')::boolean, true),
              coalesce((p_dados->>'ordem')::integer, 0))
      RETURNING id INTO v_id;
    END IF;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id, detalhe)
    VALUES (p_empresa, v_user, v_email, 'SETOR_SALVAR', 'setor', v_id::text,
            jsonb_build_object('nome', v_nome));
    RETURN jsonb_build_object('ok', true, 'id', v_id);
  END IF;

  IF v_acao = 'setor_remover' THEN
    IF NOT v_admin THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SO_ADMINISTRADOR');
    END IF;
    IF NOT coalesce((p_dados->>'id') ~* '^[0-9a-f-]{36}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_O_SETOR');
    END IF;
    v_id := (p_dados->>'id')::uuid;
    SELECT count(*) INTO v_n FROM public.crm_atend_tickets t
     WHERE t.empresa_id = p_empresa AND t.setor_id = v_id
       AND t.status <> 'ENCERRADO';
    IF v_n > 0 THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SETOR_COM_ATENDIMENTO',
        'mensagem', 'Ainda ha ' || v_n || ' atendimento(s) em aberto nesse setor.',
        'abertos', v_n);
    END IF;
    UPDATE public.crm_atend_setores SET ativo = false, atualizado_em = now()
     WHERE empresa_id = p_empresa AND id = v_id;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SETOR_NAO_ENCONTRADO');
    END IF;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
    VALUES (p_empresa, v_user, v_email, 'SETOR_REMOVER', 'setor', v_id::text);
    RETURN jsonb_build_object('ok', true);
  END IF;

  -- =====================================================================
  -- EQUIPE
  -- =====================================================================
  IF v_acao = 'equipe_listar' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'usuario_id', q.usuario_id, 'nome', q.nome, 'papel', q.papel,
             'ativo', q.ativo, 'bloqueado', q.bloqueado,
             'max_simultaneos', q.max_simultaneos, 'disponivel', q.disponivel,
             'visto_em', q.visto_em,
             'dois_fatores', EXISTS (SELECT 1 FROM public.crm_atend_2fa f
                                      WHERE f.empresa_id = p_empresa
                                        AND f.usuario_id = q.usuario_id
                                        AND f.confirmado_em IS NOT NULL),
             'setores', (SELECT coalesce(jsonb_agg(es.setor_id), '[]'::jsonb)
                           FROM public.crm_atend_equipe_setores es
                          WHERE es.empresa_id = p_empresa AND es.usuario_id = q.usuario_id)
           ) ORDER BY q.papel, q.nome), '[]'::jsonb) INTO v_out
      FROM public.crm_atend_equipe q WHERE q.empresa_id = p_empresa;
    RETURN jsonb_build_object('ok', true, 'equipe', v_out);
  END IF;

  IF v_acao = 'equipe_salvar' THEN
    IF NOT v_admin THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SO_ADMINISTRADOR');
    END IF;
    IF NOT coalesce((p_dados->>'usuario_id') ~* '^[0-9a-f-]{36}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_A_PESSOA');
    END IF;
    v_alvo := (p_dados->>'usuario_id')::uuid;
    v_papel_novo := upper(coalesce(nullif(p_dados->>'papel',''), 'ATENDENTE'));
    IF v_papel_novo NOT IN ('ADMIN','SUPERVISOR','ATENDENTE') THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'PAPEL_INVALIDO');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.crm_usuarios u
                    WHERE u.empresa_id = p_empresa AND u.auth_user_id = v_alvo) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'PESSOA_NAO_E_DO_CRM');
    END IF;

    -- tetos: so conferir quando a pessoa entra ou muda de papel
    IF NOT EXISTS (SELECT 1 FROM public.crm_atend_equipe q
                    WHERE q.empresa_id = p_empresa AND q.usuario_id = v_alvo
                      AND q.ativo IS TRUE) THEN
      SELECT count(*) INTO v_n FROM public.crm_atend_equipe q
       WHERE q.empresa_id = p_empresa AND q.ativo IS TRUE;
      IF v_n >= LIM_EQUIPE THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'LIMITE_DE_USUARIOS',
          'mensagem', 'O contrato permite ' || LIM_EQUIPE || ' usuarios.',
          'teto', LIM_EQUIPE, 'usados', v_n);
      END IF;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.crm_atend_equipe q
                    WHERE q.empresa_id = p_empresa AND q.usuario_id = v_alvo
                      AND q.ativo IS TRUE AND q.papel = v_papel_novo) THEN
      SELECT count(*) INTO v_n FROM public.crm_atend_equipe q
       WHERE q.empresa_id = p_empresa AND q.ativo IS TRUE AND q.papel = v_papel_novo;
      IF (v_papel_novo = 'ADMIN'      AND v_n >= LIM_ADMIN)
      OR (v_papel_novo = 'SUPERVISOR' AND v_n >= LIM_SUPERVISOR)
      OR (v_papel_novo = 'ATENDENTE'  AND v_n >= LIM_ATENDENTE) THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'LIMITE_DO_PAPEL',
          'mensagem', 'Ja esta no limite de ' || v_papel_novo || '.',
          'papel', v_papel_novo, 'usados', v_n);
      END IF;
    END IF;

    INSERT INTO public.crm_atend_equipe
      (empresa_id, usuario_id, nome, papel, ativo, bloqueado, max_simultaneos)
    VALUES (p_empresa, v_alvo, p_dados->>'nome', v_papel_novo,
            coalesce((p_dados->>'ativo')::boolean, true),
            coalesce((p_dados->>'bloqueado')::boolean, false),
            coalesce((p_dados->>'max_simultaneos')::integer, 5))
    ON CONFLICT (empresa_id, usuario_id) DO UPDATE SET
      nome = coalesce(excluded.nome, public.crm_atend_equipe.nome),
      papel = excluded.papel,
      ativo = excluded.ativo,
      bloqueado = excluded.bloqueado,
      max_simultaneos = excluded.max_simultaneos,
      atualizado_em = now();

    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id, detalhe)
    VALUES (p_empresa, v_user, v_email, 'EQUIPE_SALVAR', 'usuario', v_alvo::text,
            jsonb_build_object('papel', v_papel_novo));
    RETURN jsonb_build_object('ok', true, 'usuario_id', v_alvo, 'papel', v_papel_novo);
  END IF;

  IF v_acao = 'equipe_remover' THEN
    IF NOT v_admin THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SO_ADMINISTRADOR');
    END IF;
    IF NOT coalesce((p_dados->>'usuario_id') ~* '^[0-9a-f-]{36}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_A_PESSOA');
    END IF;
    v_alvo := (p_dados->>'usuario_id')::uuid;
    IF v_alvo = v_user THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'NAO_PODE_SE_REMOVER');
    END IF;
    SELECT count(*) INTO v_n FROM public.crm_atend_tickets t
     WHERE t.empresa_id = p_empresa AND t.atendente_id = v_alvo
       AND t.status <> 'ENCERRADO';
    IF v_n > 0 THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'PESSOA_COM_ATENDIMENTO',
        'mensagem', 'Essa pessoa ainda tem ' || v_n || ' atendimento(s) em aberto.',
        'abertos', v_n);
    END IF;
    UPDATE public.crm_atend_equipe
       SET ativo = false, disponivel = false, atualizado_em = now()
     WHERE empresa_id = p_empresa AND usuario_id = v_alvo;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'PESSOA_NAO_ESTA_NA_EQUIPE');
    END IF;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
    VALUES (p_empresa, v_user, v_email, 'EQUIPE_REMOVER', 'usuario', v_alvo::text);
    RETURN jsonb_build_object('ok', true);
  END IF;

  IF v_acao = 'equipe_setores' THEN
    IF NOT v_admin THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SO_ADMINISTRADOR');
    END IF;
    IF NOT coalesce((p_dados->>'usuario_id') ~* '^[0-9a-f-]{36}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_A_PESSOA');
    END IF;
    v_alvo := (p_dados->>'usuario_id')::uuid;
    IF jsonb_typeof(p_dados->'setores') <> 'array' THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_A_LISTA_DE_SETORES');
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(p_dados->'setores') x(s)
       WHERE NOT EXISTS (SELECT 1 FROM public.crm_atend_setores st
                          WHERE st.empresa_id = p_empresa AND st.id = x.s::uuid)
    ) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SETOR_NAO_ENCONTRADO');
    END IF;
    DELETE FROM public.crm_atend_equipe_setores
     WHERE empresa_id = p_empresa AND usuario_id = v_alvo;
    INSERT INTO public.crm_atend_equipe_setores (empresa_id, usuario_id, setor_id)
    SELECT p_empresa, v_alvo, x.s::uuid
      FROM jsonb_array_elements_text(p_dados->'setores') x(s)
    ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id, detalhe)
    VALUES (p_empresa, v_user, v_email, 'EQUIPE_SETORES', 'usuario', v_alvo::text,
            jsonb_build_object('quantos', v_n));
    RETURN jsonb_build_object('ok', true, 'setores', v_n);
  END IF;

  -- =====================================================================
  -- ETIQUETAS
  -- =====================================================================
  IF v_acao = 'etiqueta_listar' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'id', e.id, 'nome', e.nome, 'cor', e.cor, 'ativo', e.ativo
           ) ORDER BY e.nome), '[]'::jsonb) INTO v_out
      FROM public.crm_atend_etiquetas e WHERE e.empresa_id = p_empresa;
    RETURN jsonb_build_object('ok', true, 'etiquetas', v_out);
  END IF;

  IF v_acao = 'etiqueta_salvar' THEN
    IF NOT v_gestor THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SEM_PERMISSAO');
    END IF;
    v_nome := nullif(btrim(coalesce(p_dados->>'nome','')), '');
    IF v_nome IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_O_NOME');
    END IF;
    IF coalesce((p_dados->>'id') ~* '^[0-9a-f-]{36}$', false) THEN
      v_id := (p_dados->>'id')::uuid;
      UPDATE public.crm_atend_etiquetas SET
        nome = v_nome,
        cor = coalesce(p_dados->>'cor', cor),
        ativo = coalesce((p_dados->>'ativo')::boolean, ativo)
       WHERE empresa_id = p_empresa AND id = v_id;
      IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'ETIQUETA_NAO_ENCONTRADA');
      END IF;
    ELSE
      INSERT INTO public.crm_atend_etiquetas (empresa_id, nome, cor, ativo)
      VALUES (p_empresa, v_nome, coalesce(p_dados->>'cor', '#1f3a68'),
              coalesce((p_dados->>'ativo')::boolean, true))
      RETURNING id INTO v_id;
    END IF;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id, detalhe)
    VALUES (p_empresa, v_user, v_email, 'ETIQUETA_SALVAR', 'etiqueta', v_id::text,
            jsonb_build_object('nome', v_nome));
    RETURN jsonb_build_object('ok', true, 'id', v_id);
  END IF;

  IF v_acao = 'etiqueta_remover' THEN
    IF NOT v_gestor THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SEM_PERMISSAO');
    END IF;
    IF NOT coalesce((p_dados->>'id') ~* '^[0-9a-f-]{36}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_A_ETIQUETA');
    END IF;
    v_id := (p_dados->>'id')::uuid;
    UPDATE public.crm_atend_etiquetas SET ativo = false
     WHERE empresa_id = p_empresa AND id = v_id;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ETIQUETA_NAO_ENCONTRADA');
    END IF;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
    VALUES (p_empresa, v_user, v_email, 'ETIQUETA_REMOVER', 'etiqueta', v_id::text);
    RETURN jsonb_build_object('ok', true);
  END IF;

  -- =====================================================================
  -- RESPOSTAS PRONTAS
  -- =====================================================================
  IF v_acao = 'resposta_listar' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'id', r.id, 'setor_id', r.setor_id, 'atalho', r.atalho,
             'titulo', r.titulo, 'texto', r.texto, 'ativo', r.ativo
           ) ORDER BY r.atalho), '[]'::jsonb) INTO v_out
      FROM public.crm_atend_respostas r WHERE r.empresa_id = p_empresa;
    RETURN jsonb_build_object('ok', true, 'respostas', v_out);
  END IF;

  IF v_acao = 'resposta_salvar' THEN
    IF NOT v_gestor THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SEM_PERMISSAO');
    END IF;
    IF nullif(btrim(coalesce(p_dados->>'atalho','')), '') IS NULL
    OR nullif(btrim(coalesce(p_dados->>'texto','')), '') IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_ATALHO_OU_TEXTO');
    END IF;
    IF coalesce((p_dados->>'id') ~* '^[0-9a-f-]{36}$', false) THEN
      v_id := (p_dados->>'id')::uuid;
      UPDATE public.crm_atend_respostas SET
        setor_id = CASE WHEN coalesce((p_dados->>'setor_id') ~* '^[0-9a-f-]{36}$', false)
                        THEN (p_dados->>'setor_id')::uuid ELSE setor_id END,
        atalho = btrim(p_dados->>'atalho'),
        titulo = coalesce(nullif(btrim(coalesce(p_dados->>'titulo','')), ''), titulo),
        texto = btrim(p_dados->>'texto'),
        ativo = coalesce((p_dados->>'ativo')::boolean, ativo)
       WHERE empresa_id = p_empresa AND id = v_id;
      IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'RESPOSTA_NAO_ENCONTRADA');
      END IF;
    ELSE
      INSERT INTO public.crm_atend_respostas
        (empresa_id, setor_id, atalho, titulo, texto, ativo)
      VALUES (p_empresa,
              CASE WHEN coalesce((p_dados->>'setor_id') ~* '^[0-9a-f-]{36}$', false)
                   THEN (p_dados->>'setor_id')::uuid ELSE NULL END,
              btrim(p_dados->>'atalho'),
              coalesce(nullif(btrim(coalesce(p_dados->>'titulo','')), ''),
                       btrim(p_dados->>'atalho')),
              btrim(p_dados->>'texto'),
              coalesce((p_dados->>'ativo')::boolean, true))
      RETURNING id INTO v_id;
    END IF;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
    VALUES (p_empresa, v_user, v_email, 'RESPOSTA_SALVAR', 'resposta', v_id::text);
    RETURN jsonb_build_object('ok', true, 'id', v_id);
  END IF;

  IF v_acao = 'resposta_remover' THEN
    IF NOT v_gestor THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SEM_PERMISSAO');
    END IF;
    IF NOT coalesce((p_dados->>'id') ~* '^[0-9a-f-]{36}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_A_RESPOSTA');
    END IF;
    v_id := (p_dados->>'id')::uuid;
    UPDATE public.crm_atend_respostas SET ativo = false
     WHERE empresa_id = p_empresa AND id = v_id;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'RESPOSTA_NAO_ENCONTRADA');
    END IF;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
    VALUES (p_empresa, v_user, v_email, 'RESPOSTA_REMOVER', 'resposta', v_id::text);
    RETURN jsonb_build_object('ok', true);
  END IF;

  -- =====================================================================
  -- HORARIO DE ATENDIMENTO E FERIADOS
  -- =====================================================================
  IF v_acao = 'horario_listar' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'id', h.id, 'setor_id', h.setor_id, 'dia_semana', h.dia_semana,
             'inicio', to_char(h.inicio, 'HH24:MI'), 'fim', to_char(h.fim, 'HH24:MI'),
             'ativo', h.ativo
           ) ORDER BY h.dia_semana, h.inicio), '[]'::jsonb) INTO v_out
      FROM public.crm_atend_horarios h WHERE h.empresa_id = p_empresa;
    RETURN jsonb_build_object('ok', true, 'horarios', v_out,
      'feriados', (SELECT coalesce(jsonb_agg(jsonb_build_object(
                            'id', f.id, 'data', f.data, 'descricao', f.descricao
                          ) ORDER BY f.data), '[]'::jsonb)
                     FROM public.crm_atend_feriados f WHERE f.empresa_id = p_empresa),
      'aberto_agora', public.crm_atend_aberto(p_empresa, NULL));
  END IF;

  IF v_acao = 'horario_salvar' THEN
    IF NOT v_gestor THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SEM_PERMISSAO');
    END IF;
    IF (p_dados->>'dia_semana') IS NULL
    OR (p_dados->>'inicio') IS NULL OR (p_dados->>'fim') IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_DIA_OU_HORA');
    END IF;
    IF (p_dados->>'fim')::time <= (p_dados->>'inicio')::time THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'HORA_FINAL_ANTES_DA_INICIAL');
    END IF;
    IF coalesce((p_dados->>'id') ~* '^[0-9a-f-]{36}$', false) THEN
      v_id := (p_dados->>'id')::uuid;
      UPDATE public.crm_atend_horarios SET
        setor_id = CASE WHEN coalesce((p_dados->>'setor_id') ~* '^[0-9a-f-]{36}$', false)
                        THEN (p_dados->>'setor_id')::uuid ELSE NULL END,
        dia_semana = (p_dados->>'dia_semana')::smallint,
        inicio = (p_dados->>'inicio')::time,
        fim = (p_dados->>'fim')::time,
        ativo = coalesce((p_dados->>'ativo')::boolean, ativo)
       WHERE empresa_id = p_empresa AND id = v_id;
      IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'HORARIO_NAO_ENCONTRADO');
      END IF;
    ELSE
      INSERT INTO public.crm_atend_horarios
        (empresa_id, setor_id, dia_semana, inicio, fim, ativo)
      VALUES (p_empresa,
              CASE WHEN coalesce((p_dados->>'setor_id') ~* '^[0-9a-f-]{36}$', false)
                   THEN (p_dados->>'setor_id')::uuid ELSE NULL END,
              (p_dados->>'dia_semana')::smallint,
              (p_dados->>'inicio')::time, (p_dados->>'fim')::time,
              coalesce((p_dados->>'ativo')::boolean, true))
      RETURNING id INTO v_id;
    END IF;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
    VALUES (p_empresa, v_user, v_email, 'HORARIO_SALVAR', 'horario', v_id::text);
    RETURN jsonb_build_object('ok', true, 'id', v_id);
  END IF;

  IF v_acao = 'horario_remover' THEN
    IF NOT v_gestor THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SEM_PERMISSAO');
    END IF;
    IF NOT coalesce((p_dados->>'id') ~* '^[0-9a-f-]{36}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_O_HORARIO');
    END IF;
    DELETE FROM public.crm_atend_horarios
     WHERE empresa_id = p_empresa AND id = (p_dados->>'id')::uuid;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'HORARIO_NAO_ENCONTRADO');
    END IF;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
    VALUES (p_empresa, v_user, v_email, 'HORARIO_REMOVER', 'horario', p_dados->>'id');
    RETURN jsonb_build_object('ok', true);
  END IF;

  IF v_acao = 'feriado_salvar' THEN
    IF NOT v_gestor THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SEM_PERMISSAO');
    END IF;
    IF (p_dados->>'data') IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_A_DATA');
    END IF;
    INSERT INTO public.crm_atend_feriados (empresa_id, data, descricao)
    VALUES (p_empresa, (p_dados->>'data')::date, p_dados->>'descricao')
    ON CONFLICT (empresa_id, data) DO UPDATE
      SET descricao = coalesce(excluded.descricao, public.crm_atend_feriados.descricao)
    RETURNING id INTO v_id;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
    VALUES (p_empresa, v_user, v_email, 'FERIADO_SALVAR', 'feriado', v_id::text);
    RETURN jsonb_build_object('ok', true, 'id', v_id);
  END IF;

  IF v_acao = 'feriado_remover' THEN
    IF NOT v_gestor THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SEM_PERMISSAO');
    END IF;
    IF NOT coalesce((p_dados->>'id') ~* '^[0-9a-f-]{36}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_O_FERIADO');
    END IF;
    DELETE FROM public.crm_atend_feriados
     WHERE empresa_id = p_empresa AND id = (p_dados->>'id')::uuid;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FERIADO_NAO_ENCONTRADO');
    END IF;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
    VALUES (p_empresa, v_user, v_email, 'FERIADO_REMOVER', 'feriado', p_dados->>'id');
    RETURN jsonb_build_object('ok', true);
  END IF;

  -- =====================================================================
  -- MENU DO CHATBOT
  -- =====================================================================
  IF v_acao = 'menu_listar' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'id', m.id, 'canal_slot', m.canal_slot, 'opcao', m.opcao,
             'rotulo', m.rotulo, 'setor_id', m.setor_id, 'ordem', m.ordem,
             'ativo', m.ativo
           ) ORDER BY m.canal_slot, m.ordem, m.opcao), '[]'::jsonb) INTO v_out
      FROM public.crm_atend_menu m WHERE m.empresa_id = p_empresa;
    RETURN jsonb_build_object('ok', true, 'menu', v_out);
  END IF;

  IF v_acao = 'menu_salvar' THEN
    IF NOT v_gestor THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SEM_PERMISSAO');
    END IF;
    IF nullif(btrim(coalesce(p_dados->>'opcao','')), '') IS NULL
    OR nullif(btrim(coalesce(p_dados->>'rotulo','')), '') IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_OPCAO_OU_ROTULO');
    END IF;
    IF coalesce((p_dados->>'id') ~* '^[0-9a-f-]{36}$', false) THEN
      v_id := (p_dados->>'id')::uuid;
      UPDATE public.crm_atend_menu SET
        canal_slot = coalesce((p_dados->>'canal_slot')::smallint, canal_slot),
        opcao = btrim(p_dados->>'opcao'),
        rotulo = btrim(p_dados->>'rotulo'),
        setor_id = CASE WHEN coalesce((p_dados->>'setor_id') ~* '^[0-9a-f-]{36}$', false)
                        THEN (p_dados->>'setor_id')::uuid ELSE NULL END,
        ordem = coalesce((p_dados->>'ordem')::integer, ordem),
        ativo = coalesce((p_dados->>'ativo')::boolean, ativo)
       WHERE empresa_id = p_empresa AND id = v_id;
      IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'OPCAO_NAO_ENCONTRADA');
      END IF;
    ELSE
      IF EXISTS (SELECT 1 FROM public.crm_atend_menu m
                  WHERE m.empresa_id = p_empresa
                    AND m.canal_slot = coalesce((p_dados->>'canal_slot')::smallint, 1::smallint)
                    AND lower(m.opcao) = lower(btrim(p_dados->>'opcao'))) THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'OPCAO_REPETIDA');
      END IF;
      INSERT INTO public.crm_atend_menu
        (empresa_id, canal_slot, opcao, rotulo, setor_id, ordem, ativo)
      VALUES (p_empresa,
              coalesce((p_dados->>'canal_slot')::smallint, 1::smallint),
              btrim(p_dados->>'opcao'), btrim(p_dados->>'rotulo'),
              CASE WHEN coalesce((p_dados->>'setor_id') ~* '^[0-9a-f-]{36}$', false)
                   THEN (p_dados->>'setor_id')::uuid ELSE NULL END,
              coalesce((p_dados->>'ordem')::integer, 0),
              coalesce((p_dados->>'ativo')::boolean, true))
      RETURNING id INTO v_id;
    END IF;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
    VALUES (p_empresa, v_user, v_email, 'MENU_SALVAR', 'menu', v_id::text);
    RETURN jsonb_build_object('ok', true, 'id', v_id);
  END IF;

  IF v_acao = 'menu_remover' THEN
    IF NOT v_gestor THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SEM_PERMISSAO');
    END IF;
    IF NOT coalesce((p_dados->>'id') ~* '^[0-9a-f-]{36}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_A_OPCAO');
    END IF;
    DELETE FROM public.crm_atend_menu
     WHERE empresa_id = p_empresa AND id = (p_dados->>'id')::uuid;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'OPCAO_NAO_ENCONTRADA');
    END IF;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
    VALUES (p_empresa, v_user, v_email, 'MENU_REMOVER', 'menu', p_dados->>'id');
    RETURN jsonb_build_object('ok', true);
  END IF;

  -- =====================================================================
  -- CONFIGURACAO DA CENTRAL
  -- =====================================================================
  IF v_acao = 'config_ler' THEN
    SELECT to_jsonb(c) INTO v_out FROM public.crm_atend_config c
     WHERE c.empresa_id = p_empresa;
    RETURN jsonb_build_object('ok', true,
      'config', coalesce(v_out, jsonb_build_object(
        'empresa_id', p_empresa,
        'ia_primeiro_atendimento', true, 'ia_retoma_apos_encerrar', true,
        'distribuicao', 'MENOS_OCUPADO', 'max_simultaneos_padrao', 5,
        'retencao_meses', 60, 'exigir_2fa_admin', true, 'ia_contexto', null)));
  END IF;

  IF v_acao = 'config_salvar' THEN
    IF NOT v_admin THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SO_ADMINISTRADOR');
    END IF;
    IF (p_dados->>'distribuicao') IS NOT NULL
       AND upper(p_dados->>'distribuicao') NOT IN ('MANUAL','RODIZIO','MENOS_OCUPADO') THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'DISTRIBUICAO_INVALIDA');
    END IF;
    INSERT INTO public.crm_atend_config (empresa_id) VALUES (p_empresa)
    ON CONFLICT (empresa_id) DO NOTHING;
    UPDATE public.crm_atend_config SET
      msg_saudacao = coalesce(p_dados->>'msg_saudacao', msg_saudacao),
      msg_menu = coalesce(p_dados->>'msg_menu', msg_menu),
      msg_fora_horario = coalesce(p_dados->>'msg_fora_horario', msg_fora_horario),
      msg_espera = coalesce(p_dados->>'msg_espera', msg_espera),
      msg_encerramento = coalesce(p_dados->>'msg_encerramento', msg_encerramento),
      ia_primeiro_atendimento =
        coalesce((p_dados->>'ia_primeiro_atendimento')::boolean, ia_primeiro_atendimento),
      ia_retoma_apos_encerrar =
        coalesce((p_dados->>'ia_retoma_apos_encerrar')::boolean, ia_retoma_apos_encerrar),
      distribuicao = coalesce(upper(nullif(p_dados->>'distribuicao','')), distribuicao),
      max_simultaneos_padrao =
        coalesce((p_dados->>'max_simultaneos_padrao')::integer, max_simultaneos_padrao),
      retencao_meses = coalesce((p_dados->>'retencao_meses')::integer, retencao_meses),
      exigir_2fa_admin = coalesce((p_dados->>'exigir_2fa_admin')::boolean, exigir_2fa_admin),
      ia_contexto = CASE WHEN p_dados ? 'ia_contexto'
                         THEN NULLIF(btrim(left(coalesce(p_dados->>'ia_contexto',''), 6000)), '')
                         ELSE ia_contexto END,
      atualizado_em = now()
     WHERE empresa_id = p_empresa;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id, detalhe)
    VALUES (p_empresa, v_user, v_email, 'CONFIG_SALVAR', 'config', p_empresa::text,
            p_dados - 'msg_saudacao' - 'msg_menu' - 'msg_fora_horario'
                    - 'msg_espera' - 'msg_encerramento' - 'ia_contexto');
    RETURN jsonb_build_object('ok', true);
  END IF;

  -- =====================================================================
  -- OS DOIS NUMEROS OFICIAIS DO WHATSAPP   (edital 1)
  -- =====================================================================
  IF v_acao = 'canal_listar' THEN
    RETURN jsonb_build_object('ok', true, 'canais', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'slot', c.slot,
               'phone_number_id', c.phone_number_id,
               'numero', c.numero,
               'nome', c.nome,
               'setor_padrao_id', c.setor_padrao_id,
               'setor_padrao', (SELECT s.nome FROM public.crm_atend_setores s
                                 WHERE s.id = c.setor_padrao_id),
               'ativo', c.ativo,
               'atualizado_em', c.atualizado_em) ORDER BY c.slot)
        FROM public.crm_atend_canais c
       WHERE c.empresa_id = p_empresa), '[]'::jsonb));
  END IF;

  IF v_acao = 'canal_salvar' THEN
    IF NOT v_admin THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SO_ADMINISTRADOR');
    END IF;
    IF NOT coalesce((p_dados->>'slot') ~ '^[12]$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SLOT_INVALIDO');
    END IF;
    IF NOT coalesce(btrim(coalesce(p_dados->>'phone_number_id','')) ~ '^[0-9]{5,30}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'IDENTIFICADOR_INVALIDO');
    END IF;
    v_alvo := CASE WHEN (p_dados->>'setor_padrao_id') ~* '^[0-9a-f-]{36}$'
                   THEN (p_dados->>'setor_padrao_id')::uuid END;
    IF v_alvo IS NOT NULL AND NOT EXISTS (
         SELECT 1 FROM public.crm_atend_setores s
          WHERE s.id = v_alvo AND s.empresa_id = p_empresa) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SETOR_NAO_ENCONTRADO');
    END IF;
    IF EXISTS (SELECT 1 FROM public.crm_atend_canais c
                WHERE c.phone_number_id = btrim(p_dados->>'phone_number_id')
                  AND (c.empresa_id <> p_empresa
                       OR c.slot <> (p_dados->>'slot')::smallint)) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'NUMERO_JA_ESTA_EM_OUTRO_LUGAR');
    END IF;
    INSERT INTO public.crm_atend_canais
      (empresa_id, slot, phone_number_id, numero, nome, setor_padrao_id, ativo)
    VALUES (p_empresa, (p_dados->>'slot')::smallint,
            btrim(p_dados->>'phone_number_id'),
            NULLIF(btrim(coalesce(p_dados->>'numero','')), ''),
            NULLIF(btrim(coalesce(p_dados->>'nome','')), ''),
            v_alvo,
            coalesce((p_dados->>'ativo') <> 'false', true))
    ON CONFLICT (empresa_id, slot) DO UPDATE SET
      phone_number_id = EXCLUDED.phone_number_id,
      numero = coalesce(EXCLUDED.numero, public.crm_atend_canais.numero),
      nome = coalesce(EXCLUDED.nome, public.crm_atend_canais.nome),
      setor_padrao_id = EXCLUDED.setor_padrao_id,
      ativo = EXCLUDED.ativo,
      atualizado_em = now();
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id, detalhe)
    VALUES (p_empresa, v_user, v_email, 'CANAL_SALVAR', 'canal',
            p_dados->>'slot', p_dados);
    RETURN jsonb_build_object('ok', true);
  END IF;

  IF v_acao = 'canal_remover' THEN
    IF NOT v_admin THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SO_ADMINISTRADOR');
    END IF;
    IF NOT coalesce((p_dados->>'slot') ~ '^[12]$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SLOT_INVALIDO');
    END IF;
    SELECT count(*) INTO v_n FROM public.crm_atend_tickets t
     WHERE t.empresa_id = p_empresa
       AND t.canal_slot = (p_dados->>'slot')::smallint
       AND t.status <> 'ENCERRADO';
    IF v_n > 0 THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'CANAL_COM_ATENDIMENTO',
        'mensagem', 'Esse numero ainda tem atendimento aberto.', 'abertos', v_n);
    END IF;
    DELETE FROM public.crm_atend_canais
     WHERE empresa_id = p_empresa AND slot = (p_dados->>'slot')::smallint;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'NUMERO_NAO_ENCONTRADO');
    END IF;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id, detalhe)
    VALUES (p_empresa, v_user, v_email, 'CANAL_REMOVER', 'canal',
            p_dados->>'slot', p_dados);
    RETURN jsonb_build_object('ok', true);
  END IF;

  -- =====================================================================
  -- SEGUNDO FATOR (conferencia em duas etapas)
  -- =====================================================================
  IF v_acao = '2fa_estado' THEN
    SELECT coalesce(c.exigir_2fa_admin, true) INTO v_exige
      FROM public.crm_atend_config c WHERE c.empresa_id = p_empresa;
    SELECT (f.confirmado_em IS NOT NULL),
           coalesce(array_length(f.codigos_reserva, 1), 0)
      INTO v_conf2fa, v_n
      FROM public.crm_atend_2fa f
     WHERE f.empresa_id = p_empresa AND f.usuario_id = v_user;
    RETURN jsonb_build_object('ok', true,
      'exigido', coalesce(v_exige, true) AND v_admin,
      'ligado', coalesce(v_conf2fa, false),
      'sessao_conferida', public.crm_atend_2fa_ok(p_empresa, p_token),
      'codigos_reserva', coalesce(v_n, 0));
  END IF;

  IF v_acao = '2fa_iniciar' THEN
    SELECT (f.confirmado_em IS NOT NULL) INTO v_conf2fa
      FROM public.crm_atend_2fa f
     WHERE f.empresa_id = p_empresa AND f.usuario_id = v_user;
    IF coalesce(v_conf2fa, false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'JA_ESTA_LIGADO',
        'mensagem', 'Desligue antes de gerar outro.');
    END IF;
    v_segredo := public.crm_atend_base32_texto(gen_random_bytes(20));
    INSERT INTO public.crm_atend_2fa (empresa_id, usuario_id, segredo)
    VALUES (p_empresa, v_user, v_segredo)
    ON CONFLICT (empresa_id, usuario_id) DO UPDATE
      SET segredo = excluded.segredo, confirmado_em = NULL,
          codigos_reserva = NULL, ultimo_passo = NULL;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
    VALUES (p_empresa, v_user, v_email, '2FA_INICIAR', 'usuario', v_user::text);
    RETURN jsonb_build_object('ok', true, 'segredo', v_segredo,
      'endereco', 'otpauth://totp/' ||
        replace(coalesce(v_email, 'atendimento'), '@', '%40') ||
        '?secret=' || v_segredo || '&issuer=Central%20de%20Atendimento&period=30&digits=6');
  END IF;

  IF v_acao IN ('2fa_confirmar','2fa_validar') THEN
    v_codigo := regexp_replace(coalesce(p_dados->>'codigo',''), '[^0-9]', '', 'g');
    IF length(v_codigo) <> 6 THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'CODIGO_INVALIDO');
    END IF;
    SELECT f.segredo, f.ultimo_passo, (f.confirmado_em IS NOT NULL)
      INTO v_segredo, v_passo, v_conf2fa
      FROM public.crm_atend_2fa f
     WHERE f.empresa_id = p_empresa AND f.usuario_id = v_user;
    IF v_segredo IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'NAO_GEROU_O_SEGREDO');
    END IF;
    IF v_acao = '2fa_validar' AND NOT coalesce(v_conf2fa, false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'AINDA_NAO_CONFIRMOU');
    END IF;

    -- aceita o passo de agora e o de 30 segundos atras
    v_n := NULL;
    IF public.crm_atend_totp(v_segredo, floor(extract(epoch FROM now()) / 30)::bigint) = v_codigo THEN
      v_n := 0;
    ELSIF public.crm_atend_totp(v_segredo, floor(extract(epoch FROM now()) / 30)::bigint - 1) = v_codigo THEN
      v_n := 1;
    END IF;
    IF v_n IS NULL THEN
      INSERT INTO public.crm_atend_auditoria
        (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
      VALUES (p_empresa, v_user, v_email, '2FA_CODIGO_ERRADO', 'usuario', v_user::text);
      RETURN jsonb_build_object('ok', false, 'erro', 'CODIGO_NAO_CONFERE');
    END IF;
    v_passo := coalesce(v_passo, -1);
    IF floor(extract(epoch FROM now()) / 30)::bigint - v_n <= v_passo THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'CODIGO_JA_USADO',
        'mensagem', 'Espere o proximo codigo aparecer no aplicativo.');
    END IF;

    IF v_acao = '2fa_confirmar' THEN
      v_brutos := ARRAY(SELECT lpad((floor(random() * 100000000))::bigint::text, 8, '0')
                          FROM generate_series(1, 8));
      v_reserva := ARRAY(SELECT encode(digest(x, 'sha256'), 'hex') FROM unnest(v_brutos) x);
      UPDATE public.crm_atend_2fa
         SET confirmado_em = now(), codigos_reserva = v_reserva,
             ultimo_passo = floor(extract(epoch FROM now()) / 30)::bigint - v_n
       WHERE empresa_id = p_empresa AND usuario_id = v_user;
      INSERT INTO public.crm_atend_auditoria
        (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
      VALUES (p_empresa, v_user, v_email, '2FA_LIGADO', 'usuario', v_user::text);
    ELSE
      UPDATE public.crm_atend_2fa
         SET ultimo_passo = floor(extract(epoch FROM now()) / 30)::bigint - v_n
       WHERE empresa_id = p_empresa AND usuario_id = v_user;
      INSERT INTO public.crm_atend_auditoria
        (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
      VALUES (p_empresa, v_user, v_email, '2FA_CONFERIDO', 'usuario', v_user::text);
    END IF;

    INSERT INTO public.crm_atend_2fa_sessoes
      (empresa_id, token_hash, usuario_id, expira_em)
    VALUES (p_empresa, digest(p_token, 'sha256'), v_user,
            now() + (HORAS_2FA || ' hours')::interval)
    ON CONFLICT (empresa_id, token_hash) DO UPDATE
      SET validado_em = now(), expira_em = excluded.expira_em;

    IF v_acao = '2fa_confirmar' THEN
      RETURN jsonb_build_object('ok', true, 'codigos_reserva', to_jsonb(v_brutos),
        'mensagem', 'Guarde esses codigos. Cada um serve uma vez e eles nao aparecem de novo.');
    END IF;
    RETURN jsonb_build_object('ok', true);
  END IF;

  IF v_acao = '2fa_reserva' THEN
    v_codigo := regexp_replace(coalesce(p_dados->>'codigo',''), '[^0-9]', '', 'g');
    IF length(v_codigo) <> 8 THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'CODIGO_INVALIDO');
    END IF;
    SELECT f.codigos_reserva INTO v_reserva FROM public.crm_atend_2fa f
     WHERE f.empresa_id = p_empresa AND f.usuario_id = v_user
       AND f.confirmado_em IS NOT NULL;
    IF v_reserva IS NULL
    OR NOT (encode(digest(v_codigo, 'sha256'), 'hex') = ANY (v_reserva)) THEN
      INSERT INTO public.crm_atend_auditoria
        (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
      VALUES (p_empresa, v_user, v_email, '2FA_RESERVA_ERRADA', 'usuario', v_user::text);
      RETURN jsonb_build_object('ok', false, 'erro', 'CODIGO_NAO_CONFERE');
    END IF;
    UPDATE public.crm_atend_2fa
       SET codigos_reserva = array_remove(codigos_reserva,
             encode(digest(v_codigo, 'sha256'), 'hex'))
     WHERE empresa_id = p_empresa AND usuario_id = v_user;
    INSERT INTO public.crm_atend_2fa_sessoes
      (empresa_id, token_hash, usuario_id, expira_em)
    VALUES (p_empresa, digest(p_token, 'sha256'), v_user,
            now() + (HORAS_2FA || ' hours')::interval)
    ON CONFLICT (empresa_id, token_hash) DO UPDATE
      SET validado_em = now(), expira_em = excluded.expira_em;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
    VALUES (p_empresa, v_user, v_email, '2FA_RESERVA_USADA', 'usuario', v_user::text);
    RETURN jsonb_build_object('ok', true,
      'restantes', (SELECT coalesce(array_length(f.codigos_reserva, 1), 0)
                      FROM public.crm_atend_2fa f
                     WHERE f.empresa_id = p_empresa AND f.usuario_id = v_user));
  END IF;

  IF v_acao = '2fa_desligar' THEN
    IF coalesce((p_dados->>'usuario_id') ~* '^[0-9a-f-]{36}$', false) THEN
      v_alvo := (p_dados->>'usuario_id')::uuid;
    ELSE
      v_alvo := v_user;
    END IF;
    IF v_alvo <> v_user AND NOT v_admin THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SO_ADMINISTRADOR');
    END IF;
    DELETE FROM public.crm_atend_2fa
     WHERE empresa_id = p_empresa AND usuario_id = v_alvo;
    DELETE FROM public.crm_atend_2fa_sessoes
     WHERE empresa_id = p_empresa AND usuario_id = v_alvo;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id)
    VALUES (p_empresa, v_user, v_email, '2FA_DESLIGADO', 'usuario', v_alvo::text);
    RETURN jsonb_build_object('ok', true);
  END IF;

  RETURN jsonb_build_object('ok', false, 'erro', 'ACAO_DESCONHECIDA', 'acao', v_acao);
END;
$fn$;

-- ---------------------------------------------------------------------
-- 6. QUEM PODE CHAMAR
-- ---------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.crm_atend_base32_bytes(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.crm_atend_base32_texto(bytea) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.crm_atend_totp(text, bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.crm_atend_2fa_ok(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.crm_atend_cadastro_api(uuid, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crm_atend_2fa_ok(uuid, text) TO crm_vendas_runtime;
GRANT EXECUTE ON FUNCTION public.crm_atend_cadastro_api(uuid, text, text, jsonb) TO crm_vendas_runtime;
