-- =====================================================================
-- CRM Vendas 360 - Central de Atendimento (Fase 2: operacoes)
-- Edital Camara Municipal de Capao Bonito/SP.
--
-- SO ADICIONA funcoes novas. Nao altera tabela, nao apaga, nao renomeia.
-- Rodar de novo nao estraga nada (tudo e CREATE OR REPLACE).
--
-- Quem pode o que:
--   ADMIN      ve e mexe em tudo, menos atendimento de setor sigiloso
--   SUPERVISOR ve a casa toda, distribui, transfere, acompanha
--   ATENDENTE  ve a fila dos setores dele e o que esta na mao dele
--   Setor sigiloso (Ouvidoria) so aparece para quem foi posto nele,
--   seja qual for o papel. E o isolamento que o edital pede.
-- =====================================================================

-- ---------------------------------------------------------------------
-- QUEM ESTA FALANDO: confere a sessao e devolve papel e setores
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_atend_quem(p_empresa uuid, p_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_user uuid; v_email text; v_perfil text;
  v_papel text; v_bloq boolean; v_max integer; v_setores jsonb;
BEGIN
  IF p_empresa IS NULL OR length(coalesce(p_token,'')) <> 64 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'SESSAO_INVALIDA');
  END IF;

  SELECT u.auth_user_id, u.email, upper(coalesce(u.perfil,''))
    INTO v_user, v_email, v_perfil
    FROM public.crm_sessoes s
    JOIN public.crm_usuarios u
      ON u.empresa_id = s.empresa_id AND u.auth_user_id = s.auth_user_id
    JOIN public.crm_empresas e ON e.id = s.empresa_id
   WHERE s.empresa_id = p_empresa
     AND e.ativo IS TRUE AND u.ativo IS TRUE
     AND s.revogada IS FALSE AND s.expira_em > now()
     AND s.token_hash = digest(p_token, 'sha256')
   LIMIT 1;

  IF v_user IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'SESSAO_INVALIDA');
  END IF;

  SELECT q.papel, q.bloqueado, q.max_simultaneos
    INTO v_papel, v_bloq, v_max
    FROM public.crm_atend_equipe q
   WHERE q.empresa_id = p_empresa AND q.usuario_id = v_user AND q.ativo IS TRUE;

  IF v_papel IS NULL THEN
    -- dono do sistema que ainda nao foi posto na equipe do atendimento
    IF v_perfil = 'ADMIN' THEN
      v_papel := 'ADMIN'; v_bloq := false; v_max := 999;
    ELSE
      RETURN jsonb_build_object('ok', false, 'erro', 'FORA_DA_EQUIPE');
    END IF;
  END IF;

  IF v_bloq IS TRUE THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'USUARIO_BLOQUEADO');
  END IF;

  SELECT coalesce(jsonb_agg(es.setor_id), '[]'::jsonb) INTO v_setores
    FROM public.crm_atend_equipe_setores es
   WHERE es.empresa_id = p_empresa AND es.usuario_id = v_user;

  RETURN jsonb_build_object(
    'ok', true, 'usuario', v_user, 'email', v_email, 'papel', v_papel,
    'max_simultaneos', coalesce(v_max, 5), 'setores', v_setores);
END;
$fn$;

-- ---------------------------------------------------------------------
-- ESTA NO HORARIO DE ATENDIMENTO? (edital 4)
-- Sem horario cadastrado = atende sempre. Feriado fecha o dia.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_atend_aberto(p_empresa uuid, p_setor uuid DEFAULT NULL)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE v_tem boolean; v_agora timestamptz := now();
BEGIN
  IF EXISTS (SELECT 1 FROM public.crm_atend_feriados f
              WHERE f.empresa_id = p_empresa AND f.data = v_agora::date) THEN
    RETURN false;
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.crm_atend_horarios h
                  WHERE h.empresa_id = p_empresa AND h.ativo IS TRUE
                    AND (h.setor_id = p_setor OR h.setor_id IS NULL))
    INTO v_tem;
  IF NOT v_tem THEN RETURN true; END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.crm_atend_horarios h
     WHERE h.empresa_id = p_empresa AND h.ativo IS TRUE
       AND (h.setor_id = p_setor OR h.setor_id IS NULL)
       AND h.dia_semana = EXTRACT(dow FROM v_agora)::smallint
       AND v_agora::time BETWEEN h.inicio AND h.fim);
END;
$fn$;

-- =====================================================================
-- OPERACAO DO DIA A DIA
-- =====================================================================
CREATE OR REPLACE FUNCTION public.crm_atend_api(
  p_empresa uuid, p_token text, p_acao text, p_dados jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_quem jsonb; v_user uuid; v_email text; v_papel text; v_max integer;
  v_manda boolean;                 -- ADMIN ou SUPERVISOR
  v_tk public.crm_atend_tickets%ROWTYPE;
  v_id uuid; v_setor uuid; v_alvo uuid; v_novo uuid;
  v_prot text; v_txt text; v_conta integer; v_dados jsonb; v_lista jsonb;
  v_pagina integer := 1; v_limite integer := 50; v_de date; v_ate date;
  v_busca text; v_cfg public.crm_atend_config%ROWTYPE;
  v_destino uuid; v_sig boolean;
  v_bin bytea; v_mime text; v_nome text; v_arq uuid;
BEGIN
  IF jsonb_typeof(coalesce(p_dados, '{}'::jsonb)) IS DISTINCT FROM 'object' THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'DADOS_INVALIDOS');
  END IF;
  p_dados := coalesce(p_dados, '{}'::jsonb);

  v_quem := public.crm_atend_quem(p_empresa, p_token);
  IF (v_quem->>'ok') IS DISTINCT FROM 'true' THEN RETURN v_quem; END IF;
  v_user  := (v_quem->>'usuario')::uuid;
  v_email := v_quem->>'email';
  v_papel := v_quem->>'papel';
  v_max   := (v_quem->>'max_simultaneos')::integer;
  v_manda := v_papel IN ('ADMIN','SUPERVISOR');

  SELECT * INTO v_cfg FROM public.crm_atend_config WHERE empresa_id = p_empresa;

  -- filtros comuns
  IF (p_dados->>'pagina') ~ '^[0-9]{1,4}$' THEN
    v_pagina := least(9999, greatest(1, (p_dados->>'pagina')::integer));
  END IF;
  IF (p_dados->>'limite') ~ '^[0-9]{1,3}$' THEN
    v_limite := least(200, greatest(1, (p_dados->>'limite')::integer));
  END IF;
  v_busca := NULLIF(left(btrim(coalesce(p_dados->>'busca','')), 80), '');
  IF (p_dados->>'de')  ~ '^\d{4}-\d{2}-\d{2}$' THEN v_de  := (p_dados->>'de')::date;  END IF;
  IF (p_dados->>'ate') ~ '^\d{4}-\d{2}-\d{2}$' THEN v_ate := (p_dados->>'ate')::date; END IF;

  -- quando a acao fala de um atendimento, carrega e confere o acesso
  IF p_acao IN ('ticket','assumir','transferir','encerrar','reabrir','pendente',
                'nota','etiquetar','desetiquetar','responder','receber','ia') THEN
    IF NOT coalesce((p_dados->>'ticket_id') ~* '^[0-9a-f-]{36}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ATENDIMENTO_NAO_INFORMADO');
    END IF;
    SELECT * INTO v_tk FROM public.crm_atend_tickets
     WHERE empresa_id = p_empresa AND id = (p_dados->>'ticket_id')::uuid;
    IF v_tk.id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ATENDIMENTO_NAO_ENCONTRADO');
    END IF;
    IF NOT coalesce(
         (v_tk.sigiloso IS NOT TRUE AND v_manda)
      OR (v_tk.atendente_id IS NOT NULL AND v_tk.atendente_id = v_user)
      OR EXISTS (SELECT 1 FROM public.crm_atend_equipe_setores es
                  WHERE es.empresa_id = p_empresa AND es.usuario_id = v_user
                    AND es.setor_id = v_tk.setor_id)
    , false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SEM_ACESSO_AO_SETOR');
    END IF;
  END IF;

  -- =================================================================
  -- LEITURA
  -- =================================================================
  IF p_acao = 'quem' THEN
    RETURN v_quem || jsonb_build_object('aberto', public.crm_atend_aberto(p_empresa));

  ELSIF p_acao = 'painel' THEN
    SELECT jsonb_build_object(
      'ok', true,
      'na_fila',        count(*) FILTER (WHERE t.status = 'NA_FILA'),
      'em_atendimento', count(*) FILTER (WHERE t.status = 'EM_ATENDIMENTO'),
      'pendentes',      count(*) FILTER (WHERE t.status = 'PENDENTE'),
      'encerrados_hoje',count(*) FILTER (WHERE t.status = 'ENCERRADO'
                                           AND t.encerrado_em >= date_trunc('day', now())),
      'meus',           count(*) FILTER (WHERE t.atendente_id = v_user
                                           AND t.status IN ('EM_ATENDIMENTO','PENDENTE')),
      'espera_media_seg', round(coalesce(avg(EXTRACT(epoch FROM (t.assumido_em - t.entrou_fila_em)))
                                 FILTER (WHERE t.assumido_em IS NOT NULL), 0))::bigint,
      'atendimento_medio_seg', round(coalesce(avg(EXTRACT(epoch FROM (t.encerrado_em - t.assumido_em)))
                                 FILTER (WHERE t.encerrado_em IS NOT NULL AND t.assumido_em IS NOT NULL), 0))::bigint,
      'primeira_resposta_media_seg', round(coalesce(avg(EXTRACT(epoch FROM (t.primeira_resposta_em - t.aberto_em)))
                                 FILTER (WHERE t.primeira_resposta_em IS NOT NULL), 0))::bigint,
      'atendentes_online', (SELECT count(*) FROM public.crm_atend_equipe q
                             WHERE q.empresa_id = p_empresa AND q.ativo IS TRUE
                               AND q.disponivel IS TRUE AND q.bloqueado IS FALSE),
      'aberto', public.crm_atend_aberto(p_empresa)
    ) INTO v_dados
    FROM public.crm_atend_tickets t
    WHERE t.empresa_id = p_empresa
      AND (v_de IS NULL OR t.aberto_em >= v_de)
      AND (v_ate IS NULL OR t.aberto_em < v_ate + 1)
      AND ((t.sigiloso IS NOT TRUE AND v_manda)
            OR t.atendente_id = v_user
            OR EXISTS (SELECT 1 FROM public.crm_atend_equipe_setores es
                        WHERE es.empresa_id = p_empresa AND es.usuario_id = v_user
                          AND es.setor_id = t.setor_id));
    RETURN v_dados;

  ELSIF p_acao IN ('fila','meus','tickets') THEN
    SELECT coalesce(jsonb_agg(x ORDER BY ord), '[]'::jsonb) INTO v_lista
    FROM (
      SELECT CASE WHEN p_acao = 'fila'
                  THEN EXTRACT(epoch FROM t.entrou_fila_em)
                  ELSE -EXTRACT(epoch FROM t.ultima_atividade_em) END AS ord,
             jsonb_build_object(
          'id', t.id, 'protocolo', t.protocolo, 'numero', t.numero_cliente,
          'nome', coalesce(NULLIF(t.nome_cliente,''), 'Cidadao ' || right(t.numero_cliente, 4)),
          'setor', s.nome, 'setor_id', t.setor_id, 'status', t.status,
          'sigiloso', t.sigiloso, 'canal_slot', t.canal_slot,
          'atendente_id', t.atendente_id, 'atendente', q.nome,
          'ia_ativa', t.ia_ativa, 'classificacao', t.classificacao,
          'aberto_em', t.aberto_em, 'entrou_fila_em', t.entrou_fila_em,
          'assumido_em', t.assumido_em, 'encerrado_em', t.encerrado_em,
          'ultima_atividade_em', t.ultima_atividade_em,
          'espera_seg', round(EXTRACT(epoch FROM (coalesce(t.assumido_em, now()) - t.entrou_fila_em)))::bigint,
          'mensagens', (SELECT count(*) FROM public.crm_atend_mensagens m WHERE m.ticket_id = t.id),
          'etiquetas', (SELECT coalesce(jsonb_agg(jsonb_build_object('nome', e.nome, 'cor', e.cor)), '[]'::jsonb)
                          FROM public.crm_atend_ticket_etiquetas te
                          JOIN public.crm_atend_etiquetas e ON e.id = te.etiqueta_id
                         WHERE te.ticket_id = t.id)
        ) AS x
      FROM public.crm_atend_tickets t
      LEFT JOIN public.crm_atend_setores s ON s.id = t.setor_id
      LEFT JOIN public.crm_atend_equipe  q ON q.empresa_id = t.empresa_id AND q.usuario_id = t.atendente_id
      WHERE t.empresa_id = p_empresa
        AND ((t.sigiloso IS NOT TRUE AND v_manda)
              OR t.atendente_id = v_user
              OR EXISTS (SELECT 1 FROM public.crm_atend_equipe_setores es
                          WHERE es.empresa_id = p_empresa AND es.usuario_id = v_user
                            AND es.setor_id = t.setor_id))
        AND (p_acao <> 'fila' OR t.status = 'NA_FILA')
        AND (p_acao <> 'meus' OR (t.atendente_id = v_user AND t.status IN ('EM_ATENDIMENTO','PENDENTE')))
        AND (p_dados->>'status' IS NULL OR t.status = p_dados->>'status')
        AND (NOT coalesce((p_dados->>'setor_id') ~* '^[0-9a-f-]{36}$', false)
             OR t.setor_id = (p_dados->>'setor_id')::uuid)
        AND (NOT coalesce((p_dados->>'atendente_id') ~* '^[0-9a-f-]{36}$', false)
             OR t.atendente_id = (p_dados->>'atendente_id')::uuid)
        AND (NOT coalesce((p_dados->>'etiqueta_id') ~* '^[0-9a-f-]{36}$', false)
             OR EXISTS (SELECT 1 FROM public.crm_atend_ticket_etiquetas te2
                         WHERE te2.ticket_id = t.id
                           AND te2.etiqueta_id = (p_dados->>'etiqueta_id')::uuid))
        AND (v_de IS NULL OR t.aberto_em >= v_de)
        AND (v_ate IS NULL OR t.aberto_em < v_ate + 1)
        AND (v_busca IS NULL
             OR t.protocolo ILIKE '%' || v_busca || '%'
             OR t.numero_cliente ILIKE '%' || v_busca || '%'
             OR coalesce(t.nome_cliente,'') ILIKE '%' || v_busca || '%'
             OR EXISTS (SELECT 1 FROM public.crm_atend_mensagens m
                         WHERE m.ticket_id = t.id AND m.texto ILIKE '%' || v_busca || '%'))
      ORDER BY CASE WHEN p_acao = 'fila' THEN t.entrou_fila_em END,
               t.ultima_atividade_em DESC
      LIMIT v_limite OFFSET (v_pagina - 1) * v_limite
    ) z;
    RETURN jsonb_build_object('ok', true, 'pagina', v_pagina, 'itens', v_lista);

  ELSIF p_acao = 'ticket' THEN
    RETURN jsonb_build_object('ok', true,
      'ticket', jsonb_build_object(
        'id', v_tk.id, 'protocolo', v_tk.protocolo, 'numero', v_tk.numero_cliente,
        'nome', v_tk.nome_cliente, 'setor_id', v_tk.setor_id,
        'setor', (SELECT nome FROM public.crm_atend_setores WHERE id = v_tk.setor_id),
        'status', v_tk.status, 'classificacao', v_tk.classificacao,
        'sigiloso', v_tk.sigiloso, 'ia_ativa', v_tk.ia_ativa,
        'canal_slot', v_tk.canal_slot, 'atendente_id', v_tk.atendente_id,
        'aberto_em', v_tk.aberto_em, 'assumido_em', v_tk.assumido_em,
        'primeira_resposta_em', v_tk.primeira_resposta_em,
        'encerrado_em', v_tk.encerrado_em, 'reaberto_de', v_tk.reaberto_de,
        'reabertura_de_protocolo', (SELECT protocolo FROM public.crm_atend_tickets
                                     WHERE id = v_tk.reaberto_de)),
      'mensagens', (SELECT coalesce(jsonb_agg(jsonb_build_object(
            'id', m.id, 'direcao', m.direcao, 'tipo', m.tipo, 'texto', m.texto,
            'midia_url', m.midia_url, 'midia_nome', m.midia_nome, 'midia_mime', m.midia_mime,
            'midia_bytes', m.midia_bytes, 'modelo_nome', m.modelo_nome,
            'arquivo_id', (SELECT a.id FROM public.crm_atend_arquivos a
                            WHERE a.mensagem_id = m.id ORDER BY a.criado_em LIMIT 1),
            'entrega', m.entrega, 'erro', m.erro, 'por_ia', m.por_ia, 'autor_id', m.autor_id,
            'criado_em', m.criado_em) ORDER BY m.criado_em), '[]'::jsonb)
          FROM public.crm_atend_mensagens m WHERE m.ticket_id = v_tk.id),
      'notas', (SELECT coalesce(jsonb_agg(jsonb_build_object(
            'texto', n.texto, 'autor_id', n.autor_id, 'criado_em', n.criado_em)
            ORDER BY n.criado_em), '[]'::jsonb)
          FROM public.crm_atend_notas n WHERE n.ticket_id = v_tk.id),
      'etiquetas', (SELECT coalesce(jsonb_agg(jsonb_build_object(
            'id', e.id, 'nome', e.nome, 'cor', e.cor)), '[]'::jsonb)
          FROM public.crm_atend_ticket_etiquetas te
          JOIN public.crm_atend_etiquetas e ON e.id = te.etiqueta_id
         WHERE te.ticket_id = v_tk.id),
      'transferencias', (SELECT coalesce(jsonb_agg(jsonb_build_object(
            'de', sd.nome, 'para', sp.nome, 'motivo', tr.motivo,
            'criado_em', tr.criado_em) ORDER BY tr.criado_em), '[]'::jsonb)
          FROM public.crm_atend_transferencias tr
          LEFT JOIN public.crm_atend_setores sd ON sd.id = tr.de_setor_id
          LEFT JOIN public.crm_atend_setores sp ON sp.id = tr.para_setor_id
         WHERE tr.ticket_id = v_tk.id));

  ELSIF p_acao = 'setores' THEN
    RETURN jsonb_build_object('ok', true, 'itens', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
          'id', s.id, 'nome', s.nome, 'descricao', s.descricao,
          'sigiloso', s.sigiloso, 'ativo', s.ativo, 'ordem', s.ordem,
          'na_fila', (SELECT count(*) FROM public.crm_atend_tickets t
                       WHERE t.setor_id = s.id AND t.status = 'NA_FILA'))
          ORDER BY s.ordem, s.nome), '[]'::jsonb)
      FROM public.crm_atend_setores s
      WHERE s.empresa_id = p_empresa
        AND (s.sigiloso IS NOT TRUE OR v_manda
             OR EXISTS (SELECT 1 FROM public.crm_atend_equipe_setores es
                         WHERE es.empresa_id = p_empresa AND es.usuario_id = v_user
                           AND es.setor_id = s.id))));

  ELSIF p_acao = 'respostas' THEN
    RETURN jsonb_build_object('ok', true, 'itens', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
          'id', r.id, 'atalho', r.atalho, 'titulo', r.titulo,
          'texto', r.texto, 'setor_id', r.setor_id) ORDER BY r.atalho), '[]'::jsonb)
      FROM public.crm_atend_respostas r
      WHERE r.empresa_id = p_empresa AND r.ativo IS TRUE));

  ELSIF p_acao = 'etiquetas' THEN
    RETURN jsonb_build_object('ok', true, 'itens', (
      SELECT coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'nome', e.nome, 'cor', e.cor)
          ORDER BY e.nome), '[]'::jsonb)
      FROM public.crm_atend_etiquetas e
      WHERE e.empresa_id = p_empresa AND e.ativo IS TRUE));

  -- --------------------------------------------------------------------
  -- Levar tudo embora, em formato aberto. O edital pede que a Camara possa
  -- sair com os dados dela quando quiser, sem depender da gente. Entao sai
  -- um arquivo JSON com a conversa inteira e, se pedir, os arquivos juntos.
  -- So administrador, e fica registrado no livro quem levou e quando.
  -- --------------------------------------------------------------------
  ELSIF p_acao = 'exportar' THEN
    IF v_papel <> 'ADMIN' THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SO_ADMINISTRADOR');
    END IF;

    SELECT coalesce(jsonb_agg(jsonb_build_object(
             'protocolo', t.protocolo,
             'numero_cliente', t.numero_cliente,
             'nome_cliente', t.nome_cliente,
             'setor', (SELECT nome FROM public.crm_atend_setores WHERE id = t.setor_id),
             'status', t.status,
             'classificacao', t.classificacao,
             'sigiloso', t.sigiloso,
             'canal_slot', t.canal_slot,
             'atendente', (SELECT q.nome FROM public.crm_atend_equipe q
                            WHERE q.empresa_id = t.empresa_id AND q.usuario_id = t.atendente_id),
             'aberto_em', t.aberto_em,
             'entrou_fila_em', t.entrou_fila_em,
             'assumido_em', t.assumido_em,
             'primeira_resposta_em', t.primeira_resposta_em,
             'encerrado_em', t.encerrado_em,
             'etiquetas', (SELECT coalesce(jsonb_agg(e.nome ORDER BY e.nome), '[]'::jsonb)
                             FROM public.crm_atend_ticket_etiquetas te
                             JOIN public.crm_atend_etiquetas e ON e.id = te.etiqueta_id
                            WHERE te.ticket_id = t.id),
             'mensagens', (SELECT coalesce(jsonb_agg(jsonb_build_object(
                     'quando', m.criado_em, 'de', m.direcao, 'tipo', m.tipo,
                     'texto', m.texto, 'modelo', m.modelo_nome, 'por_ia', m.por_ia,
                     'entrega', m.entrega, 'erro', m.erro,
                     'arquivo_nome', m.midia_nome, 'arquivo_tipo', m.midia_mime,
                     'arquivo_bytes', m.midia_bytes,
                     'arquivo_id', (SELECT a.id FROM public.crm_atend_arquivos a
                                     WHERE a.mensagem_id = m.id ORDER BY a.criado_em LIMIT 1))
                   ORDER BY m.criado_em), '[]'::jsonb)
                 FROM public.crm_atend_mensagens m WHERE m.ticket_id = t.id),
             'notas', (SELECT coalesce(jsonb_agg(jsonb_build_object(
                     'quando', nt.criado_em, 'texto', nt.texto) ORDER BY nt.criado_em), '[]'::jsonb)
                 FROM public.crm_atend_notas nt WHERE nt.ticket_id = t.id),
             'caminho', (SELECT coalesce(jsonb_agg(jsonb_build_object(
                     'quando', tr.criado_em, 'motivo', tr.motivo,
                     'de', sd.nome, 'para', sp.nome) ORDER BY tr.criado_em), '[]'::jsonb)
                 FROM public.crm_atend_transferencias tr
                 LEFT JOIN public.crm_atend_setores sd ON sd.id = tr.de_setor_id
                 LEFT JOIN public.crm_atend_setores sp ON sp.id = tr.para_setor_id
                WHERE tr.ticket_id = t.id))
           ORDER BY t.aberto_em), '[]'::jsonb)
      INTO v_lista
      FROM public.crm_atend_tickets t
     WHERE t.empresa_id = p_empresa
       AND (v_de IS NULL OR t.aberto_em >= v_de)
       AND (v_ate IS NULL OR t.aberto_em < v_ate + 1);

    SELECT count(*) INTO v_conta FROM public.crm_atend_arquivos a
     WHERE a.empresa_id = p_empresa;

    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, detalhe)
    VALUES (p_empresa, v_user, v_email, 'EXPORTACAO_COMPLETA', 'atendimento',
            jsonb_build_object('atendimentos', jsonb_array_length(v_lista),
                               'com_arquivos', coalesce(p_dados->>'com_arquivos','') = 'true',
                               'de', v_de, 'ate', v_ate));

    RETURN jsonb_build_object('ok', true,
      'formato', 'crm-atendimento-exportacao-v1',
      'gerado_em', now(),
      'atendimentos_total', jsonb_array_length(v_lista),
      'arquivos_total', v_conta,
      'atendimentos', v_lista,
      'arquivos', CASE WHEN coalesce(p_dados->>'com_arquivos','') = 'true'
        THEN (SELECT coalesce(jsonb_agg(jsonb_build_object(
                       'arquivo_id', a.id, 'protocolo', t.protocolo, 'nome', a.nome,
                       'tipo', a.mime, 'bytes', a.bytes, 'sha256', a.sha256,
                       'quando', a.criado_em, 'conteudo_b64', encode(a.conteudo, 'base64'))
                     ORDER BY a.criado_em), '[]'::jsonb)
                FROM public.crm_atend_arquivos a
                JOIN public.crm_atend_tickets t ON t.id = a.ticket_id
               WHERE a.empresa_id = p_empresa AND a.conteudo IS NOT NULL)
        ELSE '[]'::jsonb END);

  -- modelos de mensagem ja aprovados pela Meta
  ELSIF p_acao = 'modelos' THEN
    RETURN jsonb_build_object('ok', true, 'itens', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'nome', m.nome, 'idioma', m.idioma, 'categoria', m.categoria,
               'situacao', m.situacao, 'corpo', m.corpo,
               'cabecalho', m.cabecalho, 'rodape', m.rodape,
               'variaveis', m.variaveis, 'visto_em', m.visto_em)
             ORDER BY m.nome)
        FROM public.crm_atend_modelos m
       WHERE m.empresa_id = p_empresa
         AND (coalesce(p_dados->>'todos','') = 'true' OR m.situacao = 'APROVADO')
    ), '[]'::jsonb));

  -- baixar um arquivo que entrou ou saiu na conversa
  ELSIF p_acao = 'arquivo' THEN
    IF NOT coalesce((p_dados->>'arquivo_id') ~* '^[0-9a-f-]{36}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ARQUIVO_NAO_INFORMADO');
    END IF;
    SELECT t.* INTO v_tk
      FROM public.crm_atend_arquivos a
      JOIN public.crm_atend_tickets t ON t.id = a.ticket_id
     WHERE a.empresa_id = p_empresa AND a.id = (p_dados->>'arquivo_id')::uuid;
    IF v_tk.id IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ARQUIVO_NAO_ENCONTRADO');
    END IF;
    IF NOT coalesce(
         (v_tk.sigiloso IS NOT TRUE AND v_manda)
      OR (v_tk.atendente_id IS NOT NULL AND v_tk.atendente_id = v_user)
      OR EXISTS (SELECT 1 FROM public.crm_atend_equipe_setores es
                  WHERE es.empresa_id = p_empresa AND es.usuario_id = v_user
                    AND es.setor_id = v_tk.setor_id)
    , false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SEM_ACESSO_AO_SETOR');
    END IF;
    SELECT jsonb_build_object('ok', true, 'arquivo_id', a.id, 'nome', a.nome,
             'mime', a.mime, 'bytes', a.bytes, 'sha256', a.sha256,
             'criado_em', a.criado_em,
             'conteudo_b64', encode(a.conteudo, 'base64'))
      INTO v_dados
      FROM public.crm_atend_arquivos a
     WHERE a.empresa_id = p_empresa AND a.id = (p_dados->>'arquivo_id')::uuid;
    INSERT INTO public.crm_atend_auditoria
      (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id, detalhe)
    VALUES (p_empresa, v_user, v_email, 'ARQUIVO_BAIXADO', 'arquivo',
            p_dados->>'arquivo_id',
            jsonb_build_object('nome', v_dados->>'nome',
                               'bytes', v_dados->'bytes',
                               'protocolo', v_tk.protocolo));
    RETURN v_dados;

  ELSIF p_acao = 'relatorio' THEN
    RETURN jsonb_build_object('ok', true,
      'por_setor', (SELECT coalesce(jsonb_agg(jsonb_build_object(
            'setor', g.setor, 'atendimentos', g.atendimentos, 'encerrados', g.encerrados,
            'espera_media_seg', g.espera, 'atendimento_medio_seg', g.atendimento)
            ORDER BY g.atendimentos DESC), '[]'::jsonb)
          FROM (
            SELECT coalesce(s.nome, 'Sem setor') AS setor,
                   count(t.id) AS atendimentos,
                   count(t.id) FILTER (WHERE t.status = 'ENCERRADO') AS encerrados,
                   round(coalesce(avg(EXTRACT(epoch FROM (t.assumido_em - t.entrou_fila_em))), 0))::bigint AS espera,
                   round(coalesce(avg(EXTRACT(epoch FROM (t.encerrado_em - t.assumido_em))), 0))::bigint AS atendimento
              FROM public.crm_atend_tickets t
              LEFT JOIN public.crm_atend_setores s ON s.id = t.setor_id
             WHERE t.empresa_id = p_empresa
               AND (v_de IS NULL OR t.aberto_em >= v_de)
               AND (v_ate IS NULL OR t.aberto_em < v_ate + 1)
               AND ((t.sigiloso IS NOT TRUE AND v_manda)
                    OR EXISTS (SELECT 1 FROM public.crm_atend_equipe_setores es
                                WHERE es.empresa_id = p_empresa AND es.usuario_id = v_user
                                  AND es.setor_id = t.setor_id))
             GROUP BY 1) g),
      'por_atendente', (SELECT coalesce(jsonb_agg(jsonb_build_object(
            'atendente', g.atendente, 'atendimentos', g.atendimentos,
            'encerrados', g.encerrados, 'atendimento_medio_seg', g.atendimento)
            ORDER BY g.atendimentos DESC), '[]'::jsonb)
          FROM (
            SELECT coalesce(q.nome, 'Sem atendente') AS atendente,
                   count(t.id) AS atendimentos,
                   count(t.id) FILTER (WHERE t.status = 'ENCERRADO') AS encerrados,
                   round(coalesce(avg(EXTRACT(epoch FROM (t.encerrado_em - t.assumido_em))), 0))::bigint AS atendimento
              FROM public.crm_atend_tickets t
              LEFT JOIN public.crm_atend_equipe q
                ON q.empresa_id = t.empresa_id AND q.usuario_id = t.atendente_id
             WHERE t.empresa_id = p_empresa AND t.atendente_id IS NOT NULL
               AND (v_de IS NULL OR t.aberto_em >= v_de)
               AND (v_ate IS NULL OR t.aberto_em < v_ate + 1)
               AND ((t.sigiloso IS NOT TRUE AND v_manda)
                    OR EXISTS (SELECT 1 FROM public.crm_atend_equipe_setores es
                                WHERE es.empresa_id = p_empresa AND es.usuario_id = v_user
                                  AND es.setor_id = t.setor_id))
             GROUP BY 1) g));

  ELSIF p_acao = 'auditoria' THEN
    IF NOT v_manda THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SO_ADMIN_OU_SUPERVISOR');
    END IF;
    RETURN jsonb_build_object('ok', true, 'itens', (
      SELECT coalesce(jsonb_agg(jsonb_build_object(
          'quando', a.criado_em, 'quem', a.usuario_email, 'acao', a.acao,
          'alvo', a.alvo_tipo, 'alvo_id', a.alvo_id, 'detalhe', a.detalhe)
          ORDER BY a.criado_em DESC), '[]'::jsonb)
      FROM (SELECT * FROM public.crm_atend_auditoria
             WHERE empresa_id = p_empresa
               AND (v_de IS NULL OR criado_em >= v_de)
               AND (v_ate IS NULL OR criado_em < v_ate + 1)
             ORDER BY criado_em DESC
             LIMIT v_limite OFFSET (v_pagina - 1) * v_limite) a));

  -- =================================================================
  -- OPERACAO
  -- =================================================================
  ELSIF p_acao = 'abrir' THEN
    IF NOT coalesce((p_dados->>'numero') ~ '^[0-9]{10,15}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'NUMERO_INVALIDO');
    END IF;
    IF (p_dados->>'setor_id') ~* '^[0-9a-f-]{36}$' THEN
      v_setor := (p_dados->>'setor_id')::uuid;
      IF NOT EXISTS (SELECT 1 FROM public.crm_atend_setores
                      WHERE empresa_id = p_empresa AND id = v_setor AND ativo IS TRUE) THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'SETOR_NAO_ENCONTRADO');
      END IF;
    END IF;
    -- Trava por cidadao, a mesma chave da entrada de mensagem e do reabrir, para
    -- que duas aberturas no mesmo instante nao gerem dois atendimentos.
    PERFORM pg_advisory_xact_lock(
      hashtextextended(p_empresa::text || ':' || (p_dados->>'numero'), 0));
    -- ja tem atendimento aberto com esse numero? volta o mesmo, nao duplica
    SELECT * INTO v_tk FROM public.crm_atend_tickets
     WHERE empresa_id = p_empresa AND numero_cliente = p_dados->>'numero'
       AND status <> 'ENCERRADO'
     ORDER BY aberto_em DESC LIMIT 1;
    IF v_tk.id IS NOT NULL THEN
      RETURN jsonb_build_object('ok', true, 'ja_existia', true,
        'ticket_id', v_tk.id, 'protocolo', v_tk.protocolo);
    END IF;

    v_prot := public.crm_atend_proximo_protocolo(p_empresa);
    INSERT INTO public.crm_atend_tickets
      (empresa_id, protocolo, canal_slot, numero_cliente, nome_cliente, setor_id,
       sigiloso, origem, ia_ativa)
    VALUES (p_empresa, v_prot,
       CASE WHEN (p_dados->>'canal_slot') ~ '^[12]$'
            THEN (p_dados->>'canal_slot')::smallint ELSE 1::smallint END,
       p_dados->>'numero', NULLIF(btrim(coalesce(p_dados->>'nome','')), ''), v_setor,
       coalesce((SELECT sigiloso FROM public.crm_atend_setores WHERE id = v_setor), false),
       coalesce(NULLIF(p_dados->>'origem',''), 'WHATSAPP'),
       coalesce(v_cfg.ia_primeiro_atendimento, true))
    RETURNING id INTO v_id;

    INSERT INTO public.crm_atend_auditoria (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id, detalhe)
    VALUES (p_empresa, v_user, v_email, 'ATENDIMENTO_ABERTO', 'ticket', v_id::text,
            jsonb_build_object('protocolo', v_prot, 'numero', p_dados->>'numero'));
    RETURN jsonb_build_object('ok', true, 'ticket_id', v_id, 'protocolo', v_prot);

  ELSIF p_acao = 'receber' THEN
    INSERT INTO public.crm_atend_mensagens
      (empresa_id, ticket_id, direcao, tipo, texto, midia_url, midia_nome, midia_mime,
       midia_bytes, wa_id)
    VALUES (p_empresa, v_tk.id, 'ENTRADA',
       CASE WHEN upper(coalesce(p_dados->>'tipo','')) IN
                 ('TEXTO','IMAGEM','VIDEO','AUDIO','DOCUMENTO','MODELO','SISTEMA')
            THEN upper(p_dados->>'tipo') ELSE 'TEXTO' END,
       NULLIF(p_dados->>'texto',''), NULLIF(p_dados->>'midia_url',''),
       NULLIF(p_dados->>'midia_nome',''), NULLIF(p_dados->>'midia_mime',''),
       CASE WHEN (p_dados->>'midia_bytes') ~ '^[0-9]{1,15}$'
            THEN (p_dados->>'midia_bytes')::bigint END,
       NULLIF(p_dados->>'wa_id',''))
    RETURNING id INTO v_id;
    UPDATE public.crm_atend_tickets SET ultima_atividade_em = now() WHERE id = v_tk.id;
    RETURN jsonb_build_object('ok', true, 'mensagem_id', v_id);

  ELSIF p_acao = 'responder' THEN
    IF v_tk.status = 'ENCERRADO' THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ATENDIMENTO_ENCERRADO');
    END IF;
    v_txt := btrim(coalesce(p_dados->>'texto', ''));
    v_bin := NULL; v_arq := NULL;

    -- anexo vindo da tela, em base64
    IF coalesce(p_dados->>'arquivo_b64','') <> '' THEN
      IF (p_dados->>'arquivo_b64') !~ '^[A-Za-z0-9+/=[:space:]]+$' THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'ARQUIVO_INVALIDO');
      END IF;
      BEGIN
        v_bin := decode(regexp_replace(p_dados->>'arquivo_b64', '[[:space:]]', '', 'g'), 'base64');
      EXCEPTION WHEN others THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'ARQUIVO_INVALIDO');
      END;
      IF v_bin IS NULL OR length(v_bin) = 0 THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'ARQUIVO_VAZIO');
      END IF;
      IF length(v_bin) > 26214400 THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'ARQUIVO_GRANDE_DEMAIS');
      END IF;
      v_nome := left(btrim(coalesce(NULLIF(p_dados->>'arquivo_nome',''), 'arquivo')), 180);
      v_mime := left(btrim(coalesce(NULLIF(p_dados->>'arquivo_mime',''),
                                    'application/octet-stream')), 120);
    END IF;

    -- resposta por modelo aprovado: so passa se a Meta aprovou e se o
    -- atendente preencheu todas as lacunas
    IF coalesce(p_dados->>'modelo_nome','') <> '' THEN
      v_dados := public.crm_atend_modelo_montar(jsonb_build_object(
                   'empresa_id', p_empresa,
                   'nome', p_dados->>'modelo_nome',
                   'idioma', p_dados->>'modelo_idioma',
                   'valores', coalesce(p_dados->'modelo_valores', '[]'::jsonb)));
      IF coalesce((v_dados->>'ok')::boolean, false) IS NOT TRUE THEN
        RETURN v_dados;
      END IF;
      v_txt := v_dados->>'texto';
    END IF;

    IF v_txt = '' AND v_bin IS NULL AND coalesce(p_dados->>'midia_url','') = ''
       AND coalesce(p_dados->>'modelo_nome','') = '' THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'MENSAGEM_VAZIA');
    END IF;

    INSERT INTO public.crm_atend_mensagens
      (empresa_id, ticket_id, direcao, tipo, texto, midia_url, midia_nome, midia_mime,
       midia_bytes, modelo_nome, modelo_dados, autor_id, por_ia)
    VALUES (p_empresa, v_tk.id, 'SAIDA',
       CASE WHEN v_bin IS NOT NULL THEN
                 CASE WHEN v_mime LIKE 'image/%' THEN 'IMAGEM'
                      WHEN v_mime LIKE 'video/%' THEN 'VIDEO'
                      WHEN v_mime LIKE 'audio/%' THEN 'AUDIO'
                      ELSE 'DOCUMENTO' END
            WHEN coalesce(p_dados->>'modelo_nome','') <> '' THEN 'MODELO'
            WHEN upper(coalesce(p_dados->>'tipo','')) IN
                 ('TEXTO','IMAGEM','VIDEO','AUDIO','DOCUMENTO','MODELO','SISTEMA')
            THEN upper(p_dados->>'tipo') ELSE 'TEXTO' END,
       NULLIF(v_txt,''), NULLIF(p_dados->>'midia_url',''),
       coalesce(v_nome, NULLIF(p_dados->>'midia_nome','')),
       coalesce(v_mime, NULLIF(p_dados->>'midia_mime','')),
       CASE WHEN v_bin IS NOT NULL THEN length(v_bin)::bigint END,
       NULLIF(p_dados->>'modelo_nome',''),
       CASE WHEN coalesce(p_dados->>'modelo_nome','') <> ''
            THEN jsonb_build_object(
                   'idioma', v_dados->>'idioma',
                   'componentes', v_dados->'componentes') END,
       v_user, coalesce((p_dados->>'por_ia') = 'true', false))
    RETURNING id INTO v_id;

    IF v_bin IS NOT NULL THEN
      INSERT INTO public.crm_atend_arquivos
        (empresa_id, ticket_id, mensagem_id, nome, mime, bytes, sha256, conteudo, origem)
      VALUES (p_empresa, v_tk.id, v_id, v_nome, v_mime, length(v_bin),
              encode(sha256(v_bin), 'hex'), v_bin, 'SAIDA')
      RETURNING id INTO v_arq;
      UPDATE public.crm_atend_mensagens SET midia_url = v_arq::text WHERE id = v_id;
    END IF;

    UPDATE public.crm_atend_tickets
       SET ultima_atividade_em = now(),
           primeira_resposta_em = coalesce(primeira_resposta_em, now())
     WHERE id = v_tk.id;
    RETURN jsonb_build_object('ok', true, 'mensagem_id', v_id, 'arquivo_id', v_arq);

  ELSIF p_acao = 'assumir' THEN
    IF v_tk.status = 'ENCERRADO' THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ATENDIMENTO_ENCERRADO');
    END IF;
    IF v_tk.atendente_id IS NOT NULL AND v_tk.atendente_id <> v_user AND NOT v_manda THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'JA_ESTA_COM_OUTRO_ATENDENTE');
    END IF;
    -- Trava o proprio atendente antes de contar. Sem ela, se a pessoa clica em
    -- varios atendimentos da fila no mesmo instante, as chamadas contam todas o
    -- mesmo numero de "abertos" e passam todas pelo limite - medido: limite de
    -- 2 e a pessoa ficava com 3. A trava e so por atendente, entao dois
    -- atendentes diferentes nunca esperam um pelo outro. Cai no fim da
    -- transacao.
    PERFORM pg_advisory_xact_lock(
      hashtextextended(p_empresa::text || ':atendente:' || v_user::text, 0));

    SELECT count(*) INTO v_conta FROM public.crm_atend_tickets
     WHERE empresa_id = p_empresa AND atendente_id = v_user AND status = 'EM_ATENDIMENTO';
    IF v_conta >= v_max THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'LIMITE_SIMULTANEOS',
        'limite', v_max, 'abertos', v_conta);
    END IF;
    -- A conferencia de "ja esta com outro" acima foi feita em cima da leitura
    -- do comeco da funcao, que nao tranca a linha. Se dois atendentes clicam no
    -- mesmo atendimento no mesmo instante, os dois passam por ela. Por isso a
    -- condicao vai tambem aqui dentro do UPDATE: o banco faz o segundo esperar
    -- o primeiro e reavaliar a linha ja atualizada, e aquele que chegou depois
    -- nao leva o atendimento.
    UPDATE public.crm_atend_tickets
       SET atendente_id = v_user, status = 'EM_ATENDIMENTO',
           assumido_em = coalesce(assumido_em, now()),
           ia_ativa = false, ultima_atividade_em = now()
     WHERE id = v_tk.id
       AND status <> 'ENCERRADO'
       AND (atendente_id IS NULL OR atendente_id = v_user OR v_manda);
    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'JA_ESTA_COM_OUTRO_ATENDENTE');
    END IF;
    INSERT INTO public.crm_atend_auditoria (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id, detalhe)
    VALUES (p_empresa, v_user, v_email, 'ATENDIMENTO_ASSUMIDO', 'ticket', v_tk.id::text,
            jsonb_build_object('protocolo', v_tk.protocolo));
    RETURN jsonb_build_object('ok', true, 'protocolo', v_tk.protocolo, 'ia_ativa', false);

  ELSIF p_acao = 'transferir' THEN
    IF v_tk.status = 'ENCERRADO' THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ATENDIMENTO_ENCERRADO');
    END IF;
    IF (p_dados->>'setor_id') ~* '^[0-9a-f-]{36}$' THEN
      v_setor := (p_dados->>'setor_id')::uuid;
      IF NOT EXISTS (SELECT 1 FROM public.crm_atend_setores
                      WHERE empresa_id = p_empresa AND id = v_setor AND ativo IS TRUE) THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'SETOR_NAO_ENCONTRADO');
      END IF;
    END IF;
    IF (p_dados->>'para_usuario_id') ~* '^[0-9a-f-]{36}$' THEN
      v_alvo := (p_dados->>'para_usuario_id')::uuid;
      IF NOT EXISTS (SELECT 1 FROM public.crm_atend_equipe
                      WHERE empresa_id = p_empresa AND usuario_id = v_alvo
                        AND ativo IS TRUE AND bloqueado IS FALSE) THEN
        RETURN jsonb_build_object('ok', false, 'erro', 'ATENDENTE_NAO_DISPONIVEL');
      END IF;
      -- quem recebe precisa ter acesso ao setor de destino
      v_destino := coalesce(v_setor, v_tk.setor_id);
      IF v_destino IS NOT NULL THEN
        SELECT coalesce(sigiloso, false) INTO v_sig
          FROM public.crm_atend_setores WHERE id = v_destino;
        IF NOT EXISTS (SELECT 1 FROM public.crm_atend_equipe_setores es
                        WHERE es.empresa_id = p_empresa AND es.usuario_id = v_alvo
                          AND es.setor_id = v_destino)
           AND NOT (v_sig IS FALSE
                    AND EXISTS (SELECT 1 FROM public.crm_atend_equipe q
                                 WHERE q.empresa_id = p_empresa AND q.usuario_id = v_alvo
                                   AND q.papel IN ('ADMIN','SUPERVISOR')))
        THEN
          RETURN jsonb_build_object('ok', false, 'erro', 'DESTINO_SEM_ACESSO_AO_SETOR');
        END IF;
      END IF;
    END IF;
    IF v_setor IS NULL AND v_alvo IS NULL THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'DESTINO_NAO_INFORMADO');
    END IF;

    INSERT INTO public.crm_atend_transferencias
      (empresa_id, ticket_id, de_setor_id, para_setor_id, de_usuario_id, para_usuario_id, motivo, feito_por)
    VALUES (p_empresa, v_tk.id, v_tk.setor_id, coalesce(v_setor, v_tk.setor_id),
            v_tk.atendente_id, v_alvo,
            NULLIF(left(btrim(coalesce(p_dados->>'motivo','')), 500), ''), v_user);

    UPDATE public.crm_atend_tickets
       SET setor_id = coalesce(v_setor, setor_id),
           sigiloso = coalesce((SELECT sigiloso FROM public.crm_atend_setores
                                 WHERE id = coalesce(v_setor, v_tk.setor_id)), sigiloso),
           atendente_id = v_alvo,
           status = CASE WHEN v_alvo IS NULL THEN 'NA_FILA' ELSE 'EM_ATENDIMENTO' END,
           entrou_fila_em = CASE WHEN v_alvo IS NULL THEN now() ELSE entrou_fila_em END,
           assumido_em = CASE WHEN v_alvo IS NULL THEN NULL ELSE coalesce(assumido_em, now()) END,
           ultima_atividade_em = now()
     WHERE id = v_tk.id;

    INSERT INTO public.crm_atend_auditoria (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id, detalhe)
    VALUES (p_empresa, v_user, v_email, 'ATENDIMENTO_TRANSFERIDO', 'ticket', v_tk.id::text,
            jsonb_build_object('protocolo', v_tk.protocolo,
              'de_setor', (SELECT nome FROM public.crm_atend_setores WHERE id = v_tk.setor_id),
              'para_setor', (SELECT nome FROM public.crm_atend_setores WHERE id = coalesce(v_setor, v_tk.setor_id)),
              'motivo', p_dados->>'motivo'));
    RETURN jsonb_build_object('ok', true, 'protocolo', v_tk.protocolo);

  ELSIF p_acao = 'pendente' THEN
    UPDATE public.crm_atend_tickets
       SET status = 'PENDENTE', ultima_atividade_em = now() WHERE id = v_tk.id;
    RETURN jsonb_build_object('ok', true, 'protocolo', v_tk.protocolo);

  ELSIF p_acao = 'encerrar' THEN
    IF v_tk.status = 'ENCERRADO' THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'JA_ESTAVA_ENCERRADO');
    END IF;
    UPDATE public.crm_atend_tickets
       SET status = 'ENCERRADO', encerrado_em = now(), encerrado_por = v_user,
           classificacao = NULLIF(left(btrim(coalesce(p_dados->>'classificacao','')), 80), ''),
           ia_ativa = coalesce(v_cfg.ia_retoma_apos_encerrar, true),
           ultima_atividade_em = now()
     WHERE id = v_tk.id;
    INSERT INTO public.crm_atend_auditoria (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id, detalhe)
    VALUES (p_empresa, v_user, v_email, 'ATENDIMENTO_ENCERRADO', 'ticket', v_tk.id::text,
            jsonb_build_object('protocolo', v_tk.protocolo,
                               'classificacao', p_dados->>'classificacao'));
    RETURN jsonb_build_object('ok', true, 'protocolo', v_tk.protocolo,
      'ia_ativa', coalesce(v_cfg.ia_retoma_apos_encerrar, true));

  ELSIF p_acao = 'reabrir' THEN
    IF v_tk.status <> 'ENCERRADO' THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'AINDA_ESTA_ABERTO');
    END IF;

    -- Antes isso abria um atendimento novo sem olhar se o cidadao ja tinha um
    -- aberto. Dois cliques no botao davam dois atendimentos, cada um com seu
    -- protocolo, para a mesma pessoa - sem precisar de simultaneidade nenhuma.
    -- Agora: trava por cidadao (a mesma chave que a entrada de mensagem usa,
    -- para que as duas nunca se cruzem) e, se ja houver um aberto, devolve esse
    -- em vez de criar outro.
    PERFORM pg_advisory_xact_lock(
      hashtextextended(p_empresa::text || ':' || v_tk.numero_cliente, 0));
    SELECT t.id, t.protocolo INTO v_novo, v_prot
      FROM public.crm_atend_tickets t
     WHERE t.empresa_id = p_empresa AND t.numero_cliente = v_tk.numero_cliente
       AND t.status <> 'ENCERRADO'
     ORDER BY t.aberto_em DESC LIMIT 1;
    IF v_novo IS NOT NULL THEN
      RETURN jsonb_build_object('ok', true, 'ja_existia', true,
        'ticket_id', v_novo, 'protocolo', v_prot, 'veio_de', v_tk.protocolo);
    END IF;

    v_prot := public.crm_atend_proximo_protocolo(p_empresa);
    INSERT INTO public.crm_atend_tickets
      (empresa_id, protocolo, canal_slot, numero_cliente, nome_cliente, setor_id,
       sigiloso, origem, reaberto_de)
    VALUES (p_empresa, v_prot, v_tk.canal_slot, v_tk.numero_cliente, v_tk.nome_cliente,
            v_tk.setor_id, v_tk.sigiloso, v_tk.origem, v_tk.id)
    RETURNING id INTO v_novo;
    INSERT INTO public.crm_atend_auditoria (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id, detalhe)
    VALUES (p_empresa, v_user, v_email, 'ATENDIMENTO_REABERTO', 'ticket', v_novo::text,
            jsonb_build_object('protocolo', v_prot, 'veio_de', v_tk.protocolo));
    RETURN jsonb_build_object('ok', true, 'ticket_id', v_novo, 'protocolo', v_prot,
      'veio_de', v_tk.protocolo);

  ELSIF p_acao = 'nota' THEN
    v_txt := btrim(coalesce(p_dados->>'texto', ''));
    IF v_txt = '' THEN RETURN jsonb_build_object('ok', false, 'erro', 'NOTA_VAZIA'); END IF;
    INSERT INTO public.crm_atend_notas (empresa_id, ticket_id, autor_id, texto)
    VALUES (p_empresa, v_tk.id, v_user, left(v_txt, 4000)) RETURNING id INTO v_id;
    RETURN jsonb_build_object('ok', true, 'nota_id', v_id);

  ELSIF p_acao = 'etiquetar' THEN
    IF NOT coalesce((p_dados->>'etiqueta_id') ~* '^[0-9a-f-]{36}$', false) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ETIQUETA_NAO_INFORMADA');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.crm_atend_etiquetas
                    WHERE empresa_id = p_empresa AND ativo IS TRUE
                      AND id = (p_dados->>'etiqueta_id')::uuid) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ETIQUETA_NAO_ENCONTRADA');
    END IF;
    INSERT INTO public.crm_atend_ticket_etiquetas (empresa_id, ticket_id, etiqueta_id, posto_por)
    VALUES (p_empresa, v_tk.id, (p_dados->>'etiqueta_id')::uuid, v_user)
    ON CONFLICT (ticket_id, etiqueta_id) DO NOTHING;
    RETURN jsonb_build_object('ok', true, 'ja_tinha', NOT FOUND);

  ELSIF p_acao = 'desetiquetar' THEN
    DELETE FROM public.crm_atend_ticket_etiquetas
     WHERE empresa_id = p_empresa AND ticket_id = v_tk.id
       AND etiqueta_id = (p_dados->>'etiqueta_id')::uuid;
    RETURN jsonb_build_object('ok', true);

  ELSIF p_acao = 'ia' THEN
    UPDATE public.crm_atend_tickets
       SET ia_ativa = coalesce((p_dados->>'ativa') = 'true', false),
           ultima_atividade_em = now()
     WHERE id = v_tk.id;
    INSERT INTO public.crm_atend_auditoria (empresa_id, usuario_id, usuario_email, acao, alvo_tipo, alvo_id, detalhe)
    VALUES (p_empresa, v_user, v_email,
            CASE WHEN (p_dados->>'ativa') = 'true'
                 THEN 'IA_RETOMADA' ELSE 'IA_PAUSADA' END,
            'ticket', v_tk.id::text, jsonb_build_object('protocolo', v_tk.protocolo));
    RETURN jsonb_build_object('ok', true,
      'ia_ativa', coalesce((p_dados->>'ativa') = 'true', false));

  ELSIF p_acao = 'distribuir' THEN
    IF NOT v_manda THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'SO_ADMIN_OU_SUPERVISOR');
    END IF;
    v_conta := 0;
    FOR v_tk IN
      SELECT * FROM public.crm_atend_tickets
       WHERE empresa_id = p_empresa AND status = 'NA_FILA'
       ORDER BY entrou_fila_em
       LIMIT 100
    LOOP
      SELECT q.usuario_id INTO v_alvo
        FROM public.crm_atend_equipe q
       WHERE q.empresa_id = p_empresa AND q.ativo IS TRUE
         AND q.bloqueado IS FALSE AND q.disponivel IS TRUE
         AND (v_tk.setor_id IS NULL
              OR EXISTS (SELECT 1 FROM public.crm_atend_equipe_setores es
                          WHERE es.empresa_id = p_empresa AND es.usuario_id = q.usuario_id
                            AND es.setor_id = v_tk.setor_id))
         AND (SELECT count(*) FROM public.crm_atend_tickets t2
               WHERE t2.empresa_id = p_empresa AND t2.atendente_id = q.usuario_id
                 AND t2.status = 'EM_ATENDIMENTO') < q.max_simultaneos
       ORDER BY
         CASE WHEN coalesce(v_cfg.distribuicao, 'MENOS_OCUPADO') = 'MENOS_OCUPADO'
              THEN (SELECT count(*) FROM public.crm_atend_tickets t3
                     WHERE t3.empresa_id = p_empresa AND t3.atendente_id = q.usuario_id
                       AND t3.status = 'EM_ATENDIMENTO') END,
         q.visto_em NULLS FIRST
       LIMIT 1;
      IF v_alvo IS NULL THEN CONTINUE; END IF;
      UPDATE public.crm_atend_tickets
         SET atendente_id = v_alvo, status = 'EM_ATENDIMENTO',
             assumido_em = now(), ia_ativa = false, ultima_atividade_em = now()
       WHERE id = v_tk.id;
      UPDATE public.crm_atend_equipe SET visto_em = now()
       WHERE empresa_id = p_empresa AND usuario_id = v_alvo;
      v_conta := v_conta + 1;
      v_alvo := NULL;
    END LOOP;
    RETURN jsonb_build_object('ok', true, 'distribuidos', v_conta);

  ELSIF p_acao = 'disponivel' THEN
    UPDATE public.crm_atend_equipe
       SET disponivel = coalesce((p_dados->>'disponivel') = 'true', false),
           visto_em = now(), atualizado_em = now()
     WHERE empresa_id = p_empresa AND usuario_id = v_user;
    RETURN jsonb_build_object('ok', true,
      'disponivel', coalesce((p_dados->>'disponivel') = 'true', false));

  END IF;

  RETURN jsonb_build_object('ok', false, 'erro', 'ACAO_DESCONHECIDA', 'acao', p_acao);
END;
$fn$;

-- quem pode chamar
REVOKE ALL ON FUNCTION public.crm_atend_quem(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.crm_atend_aberto(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.crm_atend_api(uuid, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.crm_atend_quem(uuid, text) TO crm_vendas_runtime;
GRANT EXECUTE ON FUNCTION public.crm_atend_aberto(uuid, uuid) TO crm_vendas_runtime;
GRANT EXECUTE ON FUNCTION public.crm_atend_api(uuid, text, text, jsonb) TO crm_vendas_runtime;
