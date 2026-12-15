-- =====================================================================
-- CRM Vendas 360 - Central de Atendimento (Fase 1: fundacao de dados)
-- Edital Camara Municipal de Capao Bonito/SP.
--
-- SO ADICIONA. Nao altera, nao apaga e nao renomeia nada que ja existe.
-- Rodar de novo nao estraga nada (tudo e IF NOT EXISTS / OR REPLACE).
--
-- Padrao copiado do que o sistema ja usa:
--   - isolamento por empresa com RLS, politica av360_runtime_tenant_token
--   - papel de leitura crm_vendas_runtime (so SELECT)
--   - escrita so por funcao SECURITY DEFINER (crm_atend_api, Fase 2)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. SETORES / FILAS DE ATENDIMENTO   (edital 2: ate 10 setores)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_setores (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id  uuid NOT NULL,
  nome        text NOT NULL,
  descricao   text,
  sigiloso    boolean NOT NULL DEFAULT false,   -- Ouvidoria: so quem for do setor ve
  ativo       boolean NOT NULL DEFAULT true,
  ordem       integer NOT NULL DEFAULT 0,
  criado_em   timestamptz NOT NULL DEFAULT now(),
  atualizado_em timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_atend_setores_nome_ux
  ON public.crm_atend_setores (empresa_id, lower(nome));
CREATE INDEX IF NOT EXISTS crm_atend_setores_empresa_ix
  ON public.crm_atend_setores (empresa_id, ativo, ordem);

-- ---------------------------------------------------------------------
-- 2. EQUIPE DE ATENDIMENTO E PAPEIS   (edital 2: 3 admin, 3 supervisor,
--    20 atendentes simultaneos, 25 usuarios)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_equipe (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id     uuid NOT NULL,
  usuario_id     uuid NOT NULL,                 -- crm_usuarios.auth_user_id
  nome           text,
  papel          text NOT NULL DEFAULT 'ATENDENTE',
  ativo          boolean NOT NULL DEFAULT true,
  bloqueado      boolean NOT NULL DEFAULT false,
  max_simultaneos integer NOT NULL DEFAULT 5,
  disponivel     boolean NOT NULL DEFAULT false, -- online para receber da fila
  visto_em       timestamptz,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT crm_atend_equipe_papel_ck
    CHECK (papel IN ('ADMIN','SUPERVISOR','ATENDENTE'))
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_atend_equipe_usuario_ux
  ON public.crm_atend_equipe (empresa_id, usuario_id);
CREATE INDEX IF NOT EXISTS crm_atend_equipe_disp_ix
  ON public.crm_atend_equipe (empresa_id, ativo, disponivel);

-- Restricao de acesso por setor (edital 2 e 5)
CREATE TABLE IF NOT EXISTS public.crm_atend_equipe_setores (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id  uuid NOT NULL,
  usuario_id  uuid NOT NULL,
  setor_id    uuid NOT NULL REFERENCES public.crm_atend_setores(id) ON DELETE CASCADE,
  criado_em   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_atend_equipe_setores_ux
  ON public.crm_atend_equipe_setores (empresa_id, usuario_id, setor_id);

-- ---------------------------------------------------------------------
-- 3. ATENDIMENTOS, COM PROTOCOLO INDIVIDUAL   (edital 3)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_contador (
  empresa_id uuid NOT NULL,
  ano        integer NOT NULL,
  ultimo     bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (empresa_id, ano)
);

CREATE TABLE IF NOT EXISTS public.crm_atend_tickets (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id          uuid NOT NULL,
  protocolo           text NOT NULL,
  canal_slot          smallint NOT NULL DEFAULT 1,   -- 1 ou 2: os dois numeros
  numero_cliente      text NOT NULL,
  nome_cliente        text,
  setor_id            uuid REFERENCES public.crm_atend_setores(id) ON DELETE SET NULL,
  atendente_id        uuid,                          -- crm_usuarios.auth_user_id
  status              text NOT NULL DEFAULT 'NA_FILA',
  classificacao       text,
  sigiloso            boolean NOT NULL DEFAULT false,
  ia_ativa            boolean NOT NULL DEFAULT true, -- pausa quando humano assume
  origem              text NOT NULL DEFAULT 'WHATSAPP',
  aberto_em           timestamptz NOT NULL DEFAULT now(),
  entrou_fila_em      timestamptz NOT NULL DEFAULT now(),
  assumido_em         timestamptz,
  primeira_resposta_em timestamptz,
  encerrado_em        timestamptz,
  encerrado_por       uuid,
  reaberto_de         uuid REFERENCES public.crm_atend_tickets(id) ON DELETE SET NULL,
  ultima_atividade_em timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT crm_atend_tickets_status_ck
    CHECK (status IN ('NA_FILA','EM_ATENDIMENTO','PENDENTE','ENCERRADO'))
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_atend_tickets_protocolo_ux
  ON public.crm_atend_tickets (empresa_id, protocolo);
CREATE INDEX IF NOT EXISTS crm_atend_tickets_fila_ix
  ON public.crm_atend_tickets (empresa_id, status, setor_id, entrou_fila_em);
CREATE INDEX IF NOT EXISTS crm_atend_tickets_atendente_ix
  ON public.crm_atend_tickets (empresa_id, atendente_id, status);
CREATE INDEX IF NOT EXISTS crm_atend_tickets_numero_ix
  ON public.crm_atend_tickets (empresa_id, numero_cliente, aberto_em DESC);
CREATE INDEX IF NOT EXISTS crm_atend_tickets_periodo_ix
  ON public.crm_atend_tickets (empresa_id, aberto_em DESC);

-- ---------------------------------------------------------------------
-- 4. MENSAGENS DO ATENDIMENTO   (edital 1 e 3)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_mensagens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id  uuid NOT NULL,
  ticket_id   uuid NOT NULL REFERENCES public.crm_atend_tickets(id) ON DELETE CASCADE,
  direcao     text NOT NULL,
  tipo        text NOT NULL DEFAULT 'TEXTO',
  texto       text,
  midia_url   text,
  midia_nome  text,
  midia_mime  text,
  midia_bytes bigint,
  modelo_nome text,                       -- template aprovado pela Meta
  wa_id       text,                       -- id da mensagem no WhatsApp
  entrega     text NOT NULL DEFAULT 'PENDENTE',
  entrega_em  timestamptz,
  erro        text,
  autor_id    uuid,                       -- nulo = veio do cliente
  por_ia      boolean NOT NULL DEFAULT false,
  criado_em   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT crm_atend_mensagens_direcao_ck CHECK (direcao IN ('ENTRADA','SAIDA')),
  CONSTRAINT crm_atend_mensagens_tipo_ck
    CHECK (tipo IN ('TEXTO','IMAGEM','VIDEO','AUDIO','DOCUMENTO','MODELO','SISTEMA')),
  CONSTRAINT crm_atend_mensagens_entrega_ck
    CHECK (entrega IN ('PENDENTE','ENVIADA','ENTREGUE','LIDA','FALHOU'))
);
CREATE INDEX IF NOT EXISTS crm_atend_mensagens_ticket_ix
  ON public.crm_atend_mensagens (ticket_id, criado_em);
CREATE INDEX IF NOT EXISTS crm_atend_mensagens_empresa_ix
  ON public.crm_atend_mensagens (empresa_id, criado_em DESC);
CREATE UNIQUE INDEX IF NOT EXISTS crm_atend_mensagens_wa_ux
  ON public.crm_atend_mensagens (empresa_id, wa_id) WHERE wa_id IS NOT NULL;

-- ---------------------------------------------------------------------
-- 5. TRANSFERENCIAS, COM HISTORICO   (edital 3)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_transferencias (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id      uuid NOT NULL,
  ticket_id       uuid NOT NULL REFERENCES public.crm_atend_tickets(id) ON DELETE CASCADE,
  de_setor_id     uuid,
  para_setor_id   uuid,
  de_usuario_id   uuid,
  para_usuario_id uuid,
  motivo          text,
  feito_por       uuid NOT NULL,
  criado_em       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crm_atend_transf_ticket_ix
  ON public.crm_atend_transferencias (ticket_id, criado_em);

-- ---------------------------------------------------------------------
-- 6. ETIQUETAS E CATEGORIAS   (edital 3)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_etiquetas (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL,
  nome       text NOT NULL,
  cor        text NOT NULL DEFAULT '#1f3a68',
  ativo      boolean NOT NULL DEFAULT true,
  criado_em  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_atend_etiquetas_ux
  ON public.crm_atend_etiquetas (empresa_id, lower(nome));

CREATE TABLE IF NOT EXISTS public.crm_atend_ticket_etiquetas (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id  uuid NOT NULL,
  ticket_id   uuid NOT NULL REFERENCES public.crm_atend_tickets(id) ON DELETE CASCADE,
  etiqueta_id uuid NOT NULL REFERENCES public.crm_atend_etiquetas(id) ON DELETE CASCADE,
  posto_por   uuid,
  criado_em   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_atend_ticket_etiquetas_ux
  ON public.crm_atend_ticket_etiquetas (ticket_id, etiqueta_id);

-- ---------------------------------------------------------------------
-- 7. OBSERVACOES INTERNAS   (edital 3: nao vao para o cidadao)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_notas (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL,
  ticket_id  uuid NOT NULL REFERENCES public.crm_atend_tickets(id) ON DELETE CASCADE,
  autor_id   uuid NOT NULL,
  texto      text NOT NULL,
  criado_em  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crm_atend_notas_ticket_ix
  ON public.crm_atend_notas (ticket_id, criado_em);

-- ---------------------------------------------------------------------
-- 8. RESPOSTAS RAPIDAS   (edital 3)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_respostas (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL,
  setor_id   uuid REFERENCES public.crm_atend_setores(id) ON DELETE CASCADE,
  atalho     text NOT NULL,
  titulo     text NOT NULL,
  texto      text NOT NULL,
  ativo      boolean NOT NULL DEFAULT true,
  criado_em  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_atend_respostas_ux
  ON public.crm_atend_respostas (empresa_id, lower(atalho));

-- ---------------------------------------------------------------------
-- 9. AUDITORIA DAS ACOES   (edital 7)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_auditoria (
  id         bigserial PRIMARY KEY,
  empresa_id uuid NOT NULL,
  usuario_id uuid,
  usuario_email text,
  acao       text NOT NULL,
  alvo_tipo  text,
  alvo_id    text,
  detalhe    jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip         text,
  criado_em  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crm_atend_auditoria_empresa_ix
  ON public.crm_atend_auditoria (empresa_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS crm_atend_auditoria_usuario_ix
  ON public.crm_atend_auditoria (empresa_id, usuario_id, criado_em DESC);

-- ---------------------------------------------------------------------
-- 10. AUTENTICACAO EM DOIS FATORES   (edital 7: obrigatoria para admin)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_2fa (
  empresa_id     uuid NOT NULL,
  usuario_id     uuid NOT NULL,
  segredo        text NOT NULL,              -- base32 do TOTP
  confirmado_em  timestamptz,
  codigos_reserva text[],
  ultimo_passo   bigint,                     -- impede reaproveitar o mesmo codigo
  criado_em      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, usuario_id)
);

-- ---------------------------------------------------------------------
-- 11. HORARIO DE ATENDIMENTO E FERIADOS   (edital 4)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_horarios (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL,
  setor_id   uuid REFERENCES public.crm_atend_setores(id) ON DELETE CASCADE,
  dia_semana smallint NOT NULL,              -- 0 domingo .. 6 sabado
  inicio     time NOT NULL,
  fim        time NOT NULL,
  ativo      boolean NOT NULL DEFAULT true,
  CONSTRAINT crm_atend_horarios_dia_ck CHECK (dia_semana BETWEEN 0 AND 6),
  CONSTRAINT crm_atend_horarios_ordem_ck CHECK (fim > inicio)
);
CREATE INDEX IF NOT EXISTS crm_atend_horarios_ix
  ON public.crm_atend_horarios (empresa_id, setor_id, dia_semana);

CREATE TABLE IF NOT EXISTS public.crm_atend_feriados (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL,
  data       date NOT NULL,
  descricao  text
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_atend_feriados_ux
  ON public.crm_atend_feriados (empresa_id, data);

-- ---------------------------------------------------------------------
-- 12. MENU DO CHATBOT   (edital 4)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_menu (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL,
  canal_slot smallint NOT NULL DEFAULT 1,
  opcao      text NOT NULL,                  -- o que o cidadao digita
  rotulo     text NOT NULL,                  -- o que aparece no menu
  setor_id   uuid REFERENCES public.crm_atend_setores(id) ON DELETE SET NULL,
  ordem      integer NOT NULL DEFAULT 0,
  ativo      boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_atend_menu_ux
  ON public.crm_atend_menu (empresa_id, canal_slot, lower(opcao));

-- ---------------------------------------------------------------------
-- 13. CONFIGURACAO DA CENTRAL   (edital 4)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_config (
  empresa_id          uuid PRIMARY KEY,
  msg_saudacao        text,
  msg_menu            text,
  msg_fora_horario    text,
  msg_espera          text,
  msg_encerramento    text,
  ia_primeiro_atendimento boolean NOT NULL DEFAULT true,
  ia_retoma_apos_encerrar boolean NOT NULL DEFAULT true,
  distribuicao        text NOT NULL DEFAULT 'MENOS_OCUPADO',
  max_simultaneos_padrao integer NOT NULL DEFAULT 5,
  retencao_meses      integer NOT NULL DEFAULT 60,   -- vigencia de 5 anos
  atualizado_em       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT crm_atend_config_distrib_ck
    CHECK (distribuicao IN ('MANUAL','RODIZIO','MENOS_OCUPADO'))
);

-- =====================================================================
-- PROTOCOLO: AAAA-NNNNNN por empresa, sem buraco e sem repetir
-- =====================================================================
CREATE OR REPLACE FUNCTION public.crm_atend_proximo_protocolo(p_empresa uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_ano integer := EXTRACT(year FROM now())::int;
  v_n   bigint;
BEGIN
  INSERT INTO public.crm_atend_contador (empresa_id, ano, ultimo)
  VALUES (p_empresa, v_ano, 1)
  ON CONFLICT (empresa_id, ano)
  DO UPDATE SET ultimo = public.crm_atend_contador.ultimo + 1
  RETURNING ultimo INTO v_n;
  RETURN v_ano::text || '-' || lpad(v_n::text, 6, '0');
END;
$fn$;

-- =====================================================================
-- ISOLAMENTO POR EMPRESA: mesma politica que o resto do sistema ja usa
-- =====================================================================
DO $rls$
DECLARE
  t text;
  alvos text[] := ARRAY[
    'crm_atend_setores','crm_atend_equipe','crm_atend_equipe_setores',
    'crm_atend_contador','crm_atend_tickets','crm_atend_mensagens',
    'crm_atend_transferencias','crm_atend_etiquetas','crm_atend_ticket_etiquetas',
    'crm_atend_notas','crm_atend_respostas','crm_atend_auditoria',
    'crm_atend_2fa','crm_atend_horarios','crm_atend_feriados',
    'crm_atend_menu','crm_atend_config'
  ];
BEGIN
  FOREACH t IN ARRAY alvos LOOP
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
  END LOOP;
END
$rls$;

-- A auditoria nao pode ser apagada nem alterada por quem usa o sistema:
-- o papel de runtime so le. Escrita, so pela funcao da Fase 2.
REVOKE INSERT, UPDATE, DELETE ON public.crm_atend_auditoria FROM crm_vendas_runtime;

-- A sequencia da auditoria precisa ser legivel pelo dono das funcoes.
GRANT USAGE, SELECT ON SEQUENCE public.crm_atend_auditoria_id_seq TO crm_vendas_runtime;
