-- =====================================================================
-- Central de Atendimento - Fase 4: o lado do robo
--
-- Acrescenta:
--   . crm_atend_canais       - os dois numeros oficiais, cada um num slot
--   . crm_atend_robo_api     - a porta por onde o robo do WhatsApp entra
--   . estado 'ENVIANDO' na entrega da mensagem, para nao mandar duas vezes
--
-- Nada e apagado nem alterado. A funcao do robo NAO e liberada para o
-- site (crm_vendas_runtime): quem chama e o fluxo do n8n, que entra pela
-- credencial do Postgres. O site continua so com crm_atend_api e
-- crm_atend_cadastro_api.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Os dois numeros
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_canais (
  empresa_id      uuid NOT NULL,
  slot            smallint NOT NULL,            -- 1 ou 2: os dois numeros do edital
  phone_number_id text NOT NULL,                -- identificador do numero na Meta
  numero          text,                         -- numero que o cidadao ve
  nome            text,                         -- como esse numero e chamado
  setor_padrao_id uuid REFERENCES public.crm_atend_setores(id) ON DELETE SET NULL,
  ativo           boolean NOT NULL DEFAULT true,
  criado_em       timestamptz NOT NULL DEFAULT now(),
  atualizado_em   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, slot),
  CONSTRAINT crm_atend_canais_slot_ck CHECK (slot IN (1, 2))
);

CREATE UNIQUE INDEX IF NOT EXISTS crm_atend_canais_phone_uk
  ON public.crm_atend_canais (phone_number_id);

-- ---------------------------------------------------------------------
-- Mensagem pode ficar "saindo", para o envio nao sair em duplicata
-- ---------------------------------------------------------------------
ALTER TABLE public.crm_atend_mensagens
  DROP CONSTRAINT IF EXISTS crm_atend_mensagens_entrega_ck;
ALTER TABLE public.crm_atend_mensagens
  ADD CONSTRAINT crm_atend_mensagens_entrega_ck
  CHECK (entrega IN ('PENDENTE','ENVIANDO','ENVIADA','ENTREGUE','LIDA','FALHOU'));

CREATE INDEX IF NOT EXISTS crm_atend_mensagens_para_enviar_ix
  ON public.crm_atend_mensagens (entrega, criado_em)
  WHERE direcao = 'SAIDA';

CREATE INDEX IF NOT EXISTS crm_atend_mensagens_wa_ix
  ON public.crm_atend_mensagens (wa_id)
  WHERE wa_id IS NOT NULL;

-- ---------------------------------------------------------------------
-- O que o robo pode dizer: texto que o administrador escreve na tela e
-- que entra no pedido da IA. Sem isso a IA so sabe conversar, nao sabe
-- nada sobre a casa, e por regra nao pode inventar.
-- ---------------------------------------------------------------------
ALTER TABLE public.crm_atend_config
  ADD COLUMN IF NOT EXISTS ia_contexto text;

-- ---------------------------------------------------------------------
-- RLS igual ao resto: o site so enxerga a propria empresa, e so le
-- ---------------------------------------------------------------------
DO $rls$
BEGIN
  EXECUTE 'ALTER TABLE public.crm_atend_canais ENABLE ROW LEVEL SECURITY';
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'public' AND tablename = 'crm_atend_canais'
       AND policyname = 'av360_runtime_tenant_token'
  ) THEN
    EXECUTE $p$
      CREATE POLICY av360_runtime_tenant_token ON public.crm_atend_canais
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
    $p$;
  END IF;
  EXECUTE 'GRANT SELECT ON public.crm_atend_canais TO crm_vendas_runtime';
END
$rls$;

-- =====================================================================
-- A porta do robo
--
-- Nao recebe empresa nem sessao: descobre a empresa pelo numero que
-- recebeu a mensagem. Quem chama e o n8n, com a credencial do Postgres.
-- =====================================================================
CREATE OR REPLACE FUNCTION public.crm_atend_robo_api(
  p_acao text, p_dados jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_can public.crm_atend_canais%ROWTYPE;
  v_tk  public.crm_atend_tickets%ROWTYPE;
  v_cfg public.crm_atend_config%ROWTYPE;
  v_num text; v_txt text; v_prot text; v_id uuid; v_ant uuid;
  v_novo boolean := false; v_acao text; v_setor uuid; v_sig boolean;
  v_tem_menu boolean; v_casou boolean := false; v_quieto boolean;
  v_menu jsonb; v_hist jsonb; v_fala jsonb; v_lista jsonb;
  v_limite integer := 20; v_n integer;
  v_arq uuid; v_nome text; v_mime text;
  SAUDACAO constant text := 'Oi! Tudo bem? Ja vou te ajudar.';
  MENU     constant text := 'Me diz com qual assunto voce precisa de ajuda:';
  FECHADO  constant text := 'Agora estamos fora do horario de atendimento. '
                            || 'Pode deixar sua mensagem aqui que a gente responde assim que abrir.';
BEGIN
  IF jsonb_typeof(coalesce(p_dados, '{}'::jsonb)) IS DISTINCT FROM 'object' THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'DADOS_INVALIDOS');
  END IF;
  p_dados := coalesce(p_dados, '{}'::jsonb);
  IF (p_dados->>'limite') ~ '^[0-9]{1,3}$' THEN
    v_limite := least(200, greatest(1, (p_dados->>'limite')::integer));
  END IF;

  -- -------------------------------------------------------------- canais
  IF p_acao = 'canal_salvar' THEN
    IF NOT coalesce((p_dados->>'empresa_id') ~* '^[0-9a-f-]{36}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'EMPRESA_INVALIDA');
    END IF;
    IF NOT coalesce((p_dados->>'slot') ~ '^[12]$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SLOT_INVALIDO');
    END IF;
    IF btrim(coalesce(p_dados->>'phone_number_id','')) = '' THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_O_NUMERO');
    END IF;
    IF EXISTS (SELECT 1 FROM public.crm_atend_canais
                WHERE phone_number_id = btrim(p_dados->>'phone_number_id')
                  AND (empresa_id <> (p_dados->>'empresa_id')::uuid
                       OR slot <> (p_dados->>'slot')::smallint)) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'NUMERO_JA_ESTA_EM_OUTRO_LUGAR');
    END IF;
    INSERT INTO public.crm_atend_canais
      (empresa_id, slot, phone_number_id, numero, nome, setor_padrao_id, ativo)
    VALUES ((p_dados->>'empresa_id')::uuid, (p_dados->>'slot')::smallint,
            btrim(p_dados->>'phone_number_id'),
            NULLIF(btrim(coalesce(p_dados->>'numero','')), ''),
            NULLIF(btrim(coalesce(p_dados->>'nome','')), ''),
            CASE WHEN (p_dados->>'setor_padrao_id') ~* '^[0-9a-f-]{36}$'
                 THEN (p_dados->>'setor_padrao_id')::uuid END,
            coalesce((p_dados->>'ativo') <> 'false', true))
    ON CONFLICT (empresa_id, slot) DO UPDATE SET
      phone_number_id = EXCLUDED.phone_number_id,
      numero = coalesce(EXCLUDED.numero, public.crm_atend_canais.numero),
      nome = coalesce(EXCLUDED.nome, public.crm_atend_canais.nome),
      setor_padrao_id = EXCLUDED.setor_padrao_id,
      ativo = EXCLUDED.ativo,
      atualizado_em = now();
    RETURN jsonb_build_object('ok', true);

  ELSIF p_acao = 'canal_listar' THEN
    RETURN jsonb_build_object('ok', true, 'canais', coalesce((
      SELECT jsonb_agg(to_jsonb(c) ORDER BY c.empresa_id, c.slot)
        FROM public.crm_atend_canais c), '[]'::jsonb));

  ELSIF p_acao = 'canal_remover' THEN
    DELETE FROM public.crm_atend_canais
     WHERE phone_number_id = btrim(coalesce(p_dados->>'phone_number_id',''));
    RETURN jsonb_build_object('ok', true);

  ELSIF p_acao = 'canal' THEN
    SELECT * INTO v_can FROM public.crm_atend_canais
     WHERE phone_number_id = btrim(coalesce(p_dados->>'phone_number_id','')) AND ativo IS TRUE;
    IF v_can.empresa_id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'CANAL_NAO_ENCONTRADO');
    END IF;
    RETURN jsonb_build_object('ok', true, 'canal', to_jsonb(v_can));

  -- ------------------------------------------------------------- entrada
  ELSIF p_acao = 'entrada' THEN
    SELECT * INTO v_can FROM public.crm_atend_canais
     WHERE phone_number_id = btrim(coalesce(p_dados->>'phone_number_id','')) AND ativo IS TRUE;
    IF v_can.empresa_id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'CANAL_NAO_ENCONTRADO');
    END IF;

    v_num := regexp_replace(coalesce(p_dados->>'numero',''), '[^0-9]', '', 'g');
    IF NOT v_num ~ '^[0-9]{10,15}$' THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'NUMERO_INVALIDO');
    END IF;
    v_txt := btrim(coalesce(p_dados->>'texto', ''));

    -- Trava por cidadao. Duas mensagens do mesmo numero no mesmo instante
    -- (acontece quando a pessoa manda tudo de uma vez) passariam as duas pela
    -- conferencia de "ja tem atendimento aberto" e abririam dois. Com a trava,
    -- a segunda espera a primeira terminar e cai no atendimento que ja existe.
    -- E por transacao: cai sozinha no fim, nao precisa destravar.
    PERFORM pg_advisory_xact_lock(
      hashtextextended(v_can.empresa_id::text || ':' || v_num, 0));

    SELECT * INTO v_cfg FROM public.crm_atend_config WHERE empresa_id = v_can.empresa_id;

    SELECT * INTO v_tk FROM public.crm_atend_tickets
     WHERE empresa_id = v_can.empresa_id AND numero_cliente = v_num AND status <> 'ENCERRADO'
     ORDER BY aberto_em DESC LIMIT 1;

    IF v_tk.id IS NULL THEN
      SELECT id INTO v_ant FROM public.crm_atend_tickets
       WHERE empresa_id = v_can.empresa_id AND numero_cliente = v_num AND status = 'ENCERRADO'
       ORDER BY encerrado_em DESC NULLS LAST LIMIT 1;
      v_setor := v_can.setor_padrao_id;
      v_sig := coalesce((SELECT sigiloso FROM public.crm_atend_setores WHERE id = v_setor), false);
      v_prot := public.crm_atend_proximo_protocolo(v_can.empresa_id);
      INSERT INTO public.crm_atend_tickets
        (empresa_id, protocolo, canal_slot, numero_cliente, nome_cliente, setor_id,
         sigiloso, origem, ia_ativa, reaberto_de)
      VALUES (v_can.empresa_id, v_prot, v_can.slot, v_num,
              NULLIF(btrim(coalesce(p_dados->>'nome','')), ''), v_setor, v_sig, 'WHATSAPP',
              CASE WHEN v_ant IS NOT NULL
                   THEN coalesce(v_cfg.ia_retoma_apos_encerrar, true)
                   ELSE coalesce(v_cfg.ia_primeiro_atendimento, true) END,
              v_ant)
      RETURNING * INTO v_tk;
      v_novo := true;
      INSERT INTO public.crm_atend_auditoria
        (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id, detalhe)
      VALUES (v_can.empresa_id, NULL, 'robo', 'ATENDIMENTO_ABERTO', 'ticket', v_tk.id::text,
              jsonb_build_object('protocolo', v_tk.protocolo, 'numero', v_num,
                                 'canal_slot', v_can.slot, 'origem', 'WHATSAPP'));
    ELSIF v_tk.nome_cliente IS NULL AND btrim(coalesce(p_dados->>'nome','')) <> '' THEN
      UPDATE public.crm_atend_tickets SET nome_cliente = btrim(p_dados->>'nome')
       WHERE id = v_tk.id;
      v_tk.nome_cliente := btrim(p_dados->>'nome');
    END IF;

    INSERT INTO public.crm_atend_mensagens
      (empresa_id, ticket_id, direcao, tipo, texto, midia_url, midia_nome, midia_mime,
       midia_bytes, wa_id, entrega, entrega_em)
    VALUES (v_can.empresa_id, v_tk.id, 'ENTRADA',
       CASE WHEN upper(coalesce(p_dados->>'tipo','')) IN
                 ('TEXTO','IMAGEM','VIDEO','AUDIO','DOCUMENTO','MODELO','SISTEMA')
            THEN upper(p_dados->>'tipo') ELSE 'TEXTO' END,
       NULLIF(v_txt,''), NULLIF(p_dados->>'midia_url',''),
       NULLIF(p_dados->>'midia_nome',''), NULLIF(p_dados->>'midia_mime',''),
       CASE WHEN (p_dados->>'midia_bytes') ~ '^[0-9]{1,15}$'
            THEN (p_dados->>'midia_bytes')::bigint END,
       NULLIF(p_dados->>'wa_id',''), 'ENTREGUE', now())
    RETURNING id INTO v_id;
    UPDATE public.crm_atend_tickets SET ultima_atividade_em = now() WHERE id = v_tk.id;

    -- menu do canal
    SELECT count(*) INTO v_n FROM public.crm_atend_menu m
     WHERE m.empresa_id = v_can.empresa_id AND m.canal_slot = v_can.slot AND m.ativo IS TRUE;
    v_tem_menu := v_n > 0;

    IF v_tk.setor_id IS NULL AND v_tem_menu AND v_txt <> '' THEN
      SELECT m.setor_id INTO v_setor FROM public.crm_atend_menu m
       WHERE m.empresa_id = v_can.empresa_id AND m.canal_slot = v_can.slot
         AND m.ativo IS TRUE AND lower(m.opcao) = lower(v_txt)
       ORDER BY m.ordem LIMIT 1;
      IF FOUND AND v_setor IS NOT NULL THEN
        v_sig := coalesce((SELECT sigiloso FROM public.crm_atend_setores WHERE id = v_setor), false);
        UPDATE public.crm_atend_tickets
           SET setor_id = v_setor, sigiloso = v_sig, entrou_fila_em = now(),
               ultima_atividade_em = now()
         WHERE id = v_tk.id
        RETURNING * INTO v_tk;
        v_casou := true;
      END IF;
    END IF;

    -- o robo ja falou sozinho ha pouco? entao nao repete
    SELECT NOT EXISTS (
      SELECT 1 FROM public.crm_atend_mensagens x
       WHERE x.ticket_id = v_tk.id AND x.direcao = 'SAIDA' AND x.tipo = 'SISTEMA'
         AND x.criado_em > now() - interval '4 hours') INTO v_quieto;

    -- o que o robo deve fazer agora
    IF v_tk.status = 'EM_ATENDIMENTO' THEN
      v_acao := 'HUMANO';
    ELSIF v_casou THEN
      v_acao := 'SETOR_ESCOLHIDO';
    ELSIF NOT public.crm_atend_aberto(v_can.empresa_id, v_tk.setor_id) THEN
      v_acao := CASE WHEN v_quieto THEN 'FORA_DE_HORARIO' ELSE 'ESPERA' END;
    ELSIF v_tk.setor_id IS NULL AND v_tem_menu THEN
      v_acao := CASE WHEN v_quieto OR v_novo THEN 'MENU' ELSE 'ESPERA' END;
    ELSIF v_tk.ia_ativa IS TRUE AND coalesce(v_cfg.ia_primeiro_atendimento, true) THEN
      v_acao := 'IA';
    ELSE
      v_acao := 'ESPERA';
    END IF;

    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'opcao', m.opcao, 'rotulo', m.rotulo, 'setor_id', m.setor_id) ORDER BY m.ordem, m.opcao), '[]'::jsonb)
      INTO v_menu
      FROM public.crm_atend_menu m
     WHERE m.empresa_id = v_can.empresa_id AND m.canal_slot = v_can.slot AND m.ativo IS TRUE;

    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'direcao', h.direcao, 'texto', h.texto, 'por_ia', h.por_ia) ORDER BY h.criado_em), '[]'::jsonb)
      INTO v_hist
      FROM (SELECT * FROM public.crm_atend_mensagens
             WHERE ticket_id = v_tk.id AND tipo <> 'SISTEMA'
             ORDER BY criado_em DESC LIMIT 12) h;

    -- quando a resposta e automatica, o banco ja entrega pronta e separada
    v_fala := '[]'::jsonb;
    IF v_acao = 'MENU' THEN
      v_fala := jsonb_build_array(
        coalesce(NULLIF(btrim(coalesce(v_cfg.msg_saudacao,'')), ''), SAUDACAO),
        coalesce(NULLIF(btrim(coalesce(v_cfg.msg_menu,'')), ''), MENU)
        || E'\n\n' || coalesce((
            SELECT string_agg(m.opcao || ' - ' || m.rotulo, E'\n' ORDER BY m.ordem, m.opcao)
              FROM public.crm_atend_menu m
             WHERE m.empresa_id = v_can.empresa_id AND m.canal_slot = v_can.slot
               AND m.ativo IS TRUE), ''));
    ELSIF v_acao = 'FORA_DE_HORARIO' THEN
      v_fala := jsonb_build_array(
        coalesce(NULLIF(btrim(coalesce(v_cfg.msg_fora_horario,'')), ''), FECHADO));
    ELSIF v_acao = 'SETOR_ESCOLHIDO' THEN
      v_fala := jsonb_build_array(
        'Certo, ja estou passando para ' ||
        coalesce((SELECT nome FROM public.crm_atend_setores WHERE id = v_tk.setor_id), 'quem cuida disso')
        || '.');
      IF NOT public.crm_atend_aberto(v_can.empresa_id, v_tk.setor_id) THEN
        v_fala := v_fala || jsonb_build_array(
          coalesce(NULLIF(btrim(coalesce(v_cfg.msg_fora_horario,'')), ''), FECHADO));
      ELSIF btrim(coalesce(v_cfg.msg_espera,'')) <> '' THEN
        v_fala := v_fala || jsonb_build_array(btrim(v_cfg.msg_espera));
      END IF;
    END IF;

    RETURN jsonb_build_object(
      'ok', true,
      'empresa_id', v_can.empresa_id,
      'canal_slot', v_can.slot,
      'phone_number_id', v_can.phone_number_id,
      'ticket_id', v_tk.id,
      'protocolo', v_tk.protocolo,
      'novo', v_novo,
      'status', v_tk.status,
      'setor_id', v_tk.setor_id,
      'sigiloso', v_tk.sigiloso,
      'ia_ativa', v_tk.ia_ativa,
      'numero', v_num,
      'nome', v_tk.nome_cliente,
      'mensagem_id', v_id,
      'aberto', public.crm_atend_aberto(v_can.empresa_id, v_tk.setor_id),
      'acao', v_acao,
      'ia_contexto', NULLIF(btrim(coalesce(v_cfg.ia_contexto, '')), ''),
      'falas', v_fala,
      'menu', v_menu,
      'historico', v_hist);

  -- -------------------------------------------------------------- falar
  ELSIF p_acao = 'falar' THEN
    IF NOT coalesce((p_dados->>'ticket_id') ~* '^[0-9a-f-]{36}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ATENDIMENTO_NAO_INFORMADO');
    END IF;
    SELECT * INTO v_tk FROM public.crm_atend_tickets WHERE id = (p_dados->>'ticket_id')::uuid;
    IF v_tk.id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ATENDIMENTO_NAO_ENCONTRADO');
    END IF;
    IF v_tk.status = 'ENCERRADO' THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ATENDIMENTO_ENCERRADO');
    END IF;
    v_txt := btrim(coalesce(p_dados->>'texto', ''));

    -- pode ir junto um arquivo que ja esta guardado aqui (foto do catalogo,
    -- por exemplo). Nunca um arquivo de outra empresa.
    v_arq := NULL;
    IF coalesce(p_dados->>'arquivo_id','') <> '' THEN
      IF NOT coalesce((p_dados->>'arquivo_id') ~* '^[0-9a-f-]{36}$', false) THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'ARQUIVO_INVALIDO');
      END IF;
      SELECT a.id, a.nome, a.mime INTO v_arq, v_nome, v_mime
        FROM public.crm_atend_arquivos a
       WHERE a.id = (p_dados->>'arquivo_id')::uuid
         AND a.empresa_id = v_tk.empresa_id;
      IF v_arq IS NULL THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'ARQUIVO_NAO_ENCONTRADO');
      END IF;
    END IF;

    IF v_txt = '' AND v_arq IS NULL AND coalesce(p_dados->>'modelo_nome','') = '' THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'MENSAGEM_VAZIA');
    END IF;

    INSERT INTO public.crm_atend_mensagens
      (empresa_id, ticket_id, direcao, tipo, texto, midia_url, midia_nome,
       midia_mime, modelo_nome, modelo_dados, autor_id, por_ia)
    VALUES (v_tk.empresa_id, v_tk.id, 'SAIDA',
       CASE WHEN v_arq IS NOT NULL THEN
                 CASE WHEN v_mime LIKE 'image/%' THEN 'IMAGEM'
                      WHEN v_mime LIKE 'video/%' THEN 'VIDEO'
                      WHEN v_mime LIKE 'audio/%' THEN 'AUDIO'
                      ELSE 'DOCUMENTO' END
            WHEN coalesce(p_dados->>'modelo_nome','') <> '' THEN 'MODELO'
            WHEN upper(coalesce(p_dados->>'tipo','')) IN ('TEXTO','SISTEMA')
            THEN upper(p_dados->>'tipo') ELSE 'TEXTO' END,
       NULLIF(v_txt,''),
       CASE WHEN v_arq IS NOT NULL THEN v_arq::text END, v_nome, v_mime,
       NULLIF(p_dados->>'modelo_nome',''),
       CASE WHEN jsonb_typeof(p_dados->'modelo_dados') = 'object'
            THEN p_dados->'modelo_dados' END,
       NULL, coalesce((p_dados->>'por_ia') = 'true', false))
    RETURNING id INTO v_id;
    UPDATE public.crm_atend_tickets
       SET ultima_atividade_em = now(),
           primeira_resposta_em = coalesce(primeira_resposta_em, now())
     WHERE id = v_tk.id;
    RETURN jsonb_build_object('ok', true, 'mensagem_id', v_id, 'arquivo_id', v_arq);

  -- --------------------------------------------------------- fila de envio
  ELSIF p_acao = 'para_enviar' THEN
    -- O que ficou preso saindo volta para a fila. A conta e desde que a
    -- mensagem COMECOU a sair, nunca desde que foi escrita: contando desde que
    -- foi escrita, mensagem que esperou sua vez numa fila grande ja nascia
    -- vencida, e a passada seguinte a devolvia para a fila enquanto a primeira
    -- ainda estava mandando -- o cidadao recebia a mesma coisa duas vezes.
    -- A janela e folgada de proposito: tem que ser maior que o tempo maximo
    -- de uma passada do disparo, senao a duplicata volta.
    UPDATE public.crm_atend_mensagens
       SET entrega = 'PENDENTE'
     WHERE direcao = 'SAIDA' AND entrega = 'ENVIANDO'
       AND coalesce(entrega_em, criado_em) < now() - interval '15 minutes';

    -- pega um punhado, marca como saindo e devolve, tudo de uma vez so,
    -- para dois disparos ao mesmo tempo nunca levarem a mesma mensagem
    WITH alvo AS (
      SELECT m.id
        FROM public.crm_atend_mensagens m
        JOIN public.crm_atend_tickets t ON t.id = m.ticket_id
        JOIN public.crm_atend_canais c
          ON c.empresa_id = t.empresa_id AND c.slot = t.canal_slot AND c.ativo IS TRUE
       WHERE m.direcao = 'SAIDA' AND m.entrega = 'PENDENTE'
         AND m.criado_em > now() - interval '2 days'
       ORDER BY m.criado_em
       LIMIT v_limite
       FOR UPDATE OF m SKIP LOCKED
    ), marcadas AS (
      -- anota a hora de comecar a sair; quem confirma depois sobrescreve com a
      -- hora de verdade, entao nada se perde
      UPDATE public.crm_atend_mensagens m
         SET entrega = 'ENVIANDO', entrega_em = now()
        FROM alvo a WHERE m.id = a.id
      RETURNING m.*
    )
    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'mensagem_id', x.id,
             'ticket_id', x.ticket_id,
             'protocolo', t.protocolo,
             'para', t.numero_cliente,
             'phone_number_id', c.phone_number_id,
             'tipo', x.tipo,
             'texto', x.texto,
             'midia_url', x.midia_url,
             'midia_nome', x.midia_nome,
             'midia_mime', x.midia_mime,
             'modelo_nome', x.modelo_nome,
             'modelo_dados', x.modelo_dados,
             'arquivo_id', a.id,
             'arquivo_bytes', a.bytes,
             'wa_media_id', a.wa_media_id,
             'por_ia', x.por_ia) ORDER BY x.criado_em), '[]'::jsonb)
      INTO v_lista
      FROM marcadas x
      JOIN public.crm_atend_tickets t ON t.id = x.ticket_id
      JOIN public.crm_atend_canais c
        ON c.empresa_id = t.empresa_id AND c.slot = t.canal_slot
      -- o arquivo e achado pelo ponteiro que a mensagem guarda, nunca por quem
      -- o recebeu primeiro: quando o atendente reenvia um arquivo que ja estava
      -- aqui, a ficha do arquivo continua pendurada na mensagem de origem
      LEFT JOIN public.crm_atend_arquivos a
             ON coalesce(x.midia_url, '') ~* '^[0-9a-f-]{36}$'
            AND a.id = (x.midia_url)::uuid;
    RETURN jsonb_build_object('ok', true, 'itens', v_lista);

  ELSIF p_acao = 'marcar' THEN
    IF NOT coalesce((p_dados->>'mensagem_id') ~* '^[0-9a-f-]{36}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'MENSAGEM_NAO_INFORMADA');
    END IF;
    UPDATE public.crm_atend_mensagens
       SET entrega = CASE WHEN (p_dados->>'ok') = 'true' THEN 'ENVIADA' ELSE 'FALHOU' END,
           entrega_em = now(),
           wa_id = coalesce(NULLIF(p_dados->>'wa_id',''), wa_id),
           erro = NULLIF(left(coalesce(p_dados->>'erro',''), 400), '')
     WHERE id = (p_dados->>'mensagem_id')::uuid;
    RETURN jsonb_build_object('ok', true);

  ELSIF p_acao = 'status' THEN
    IF btrim(coalesce(p_dados->>'wa_id','')) = '' THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'MENSAGEM_NAO_INFORMADA');
    END IF;
    UPDATE public.crm_atend_mensagens
       SET entrega = CASE upper(coalesce(p_dados->>'entrega',''))
                       WHEN 'DELIVERED' THEN 'ENTREGUE'
                       WHEN 'READ'      THEN 'LIDA'
                       WHEN 'FAILED'    THEN 'FALHOU'
                       WHEN 'SENT'      THEN 'ENVIADA'
                       ELSE entrega END,
           entrega_em = now(),
           erro = coalesce(NULLIF(left(coalesce(p_dados->>'erro',''), 400), ''), erro)
     WHERE wa_id = btrim(p_dados->>'wa_id');
    RETURN jsonb_build_object('ok', true);

  END IF;

  RETURN jsonb_build_object('ok', false, 'erro', 'ACAO_DESCONHECIDA');
END;
$fn$;

REVOKE ALL ON FUNCTION public.crm_atend_robo_api(text, jsonb) FROM PUBLIC;
-- de proposito: o site NAO recebe permissao nessa funcao.
