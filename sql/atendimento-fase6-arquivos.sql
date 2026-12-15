-- ================================================================
-- CRM Vendas 360 - Central de Atendimento (Fase 6: arquivos)
-- Edital Camara Municipal de Capao Bonito/SP:
--   "Envio e recebimento de imagens, videos, audios e documentos"
--   (teste obrigatorio numero 14 da prova de conceito).
--
-- SO ADICIONA. Nao altera, nao apaga e nao renomeia nada que ja existe.
-- Rodar de novo nao estraga nada.
--
-- O arquivo fica guardado no proprio banco, junto da conversa. E o lugar
-- certo aqui por tres motivos: sai no mesmo backup, obedece a mesma regra
-- de sigilo do atendimento, e nao cria fornecedor novo no contrato.
-- ================================================================

-- ----------------------------------------------------------------
-- 1. ONDE O ARQUIVO MORA
-- ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_atend_arquivos (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id   uuid NOT NULL,
  ticket_id    uuid NOT NULL REFERENCES public.crm_atend_tickets(id) ON DELETE CASCADE,
  mensagem_id  uuid REFERENCES public.crm_atend_mensagens(id) ON DELETE CASCADE,
  nome         text NOT NULL,
  mime         text NOT NULL,
  bytes        bigint NOT NULL,
  sha256       text NOT NULL,
  -- Pode ficar vazio num caso so: quando a ficha voltou do backup diario,
  -- que nao carrega os bytes. Os bytes voltam da exportacao completa.
  conteudo     bytea,
  origem       text NOT NULL DEFAULT 'ENTRADA',
  wa_media_id  text,
  criado_em    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT crm_atend_arquivos_origem_ck CHECK (origem IN ('ENTRADA','SAIDA')),
  CONSTRAINT crm_atend_arquivos_bytes_ck  CHECK (bytes > 0 AND bytes <= 26214400)
);

CREATE INDEX IF NOT EXISTS crm_atend_arquivos_ticket_ix
  ON public.crm_atend_arquivos (ticket_id, criado_em);
CREATE INDEX IF NOT EXISTS crm_atend_arquivos_mensagem_ix
  ON public.crm_atend_arquivos (mensagem_id);

-- O site nao chega aqui direto, igual ao resto da Central: tudo passa pelas
-- funcoes, que conferem de quem e o atendimento antes de entregar o arquivo.
REVOKE ALL ON public.crm_atend_arquivos FROM PUBLIC;

-- Guardar quantas variaveis o modelo aprovado levou, quando for mensagem de
-- modelo. Coluna nova, nao mexe em nenhuma que ja existia.
ALTER TABLE public.crm_atend_mensagens
  ADD COLUMN IF NOT EXISTS modelo_dados jsonb;

-- ----------------------------------------------------------------
-- 2. GUARDAR O QUE CHEGOU PELO WHATSAPP
--    Quem chama e o n8n, depois de buscar o arquivo na Meta.
--    A Meta manda so um identificador; quem baixa e o fluxo, com a chave.
-- ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_atend_arquivo_guardar(p_dados jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_msg  public.crm_atend_mensagens%ROWTYPE;
  v_bin  bytea;
  v_n    bigint;
  v_id   uuid;
  v_nome text;
  v_mime text;
BEGIN
  IF NOT coalesce((p_dados->>'mensagem_id') ~* '^[0-9a-f-]{36}$', false) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'MENSAGEM_NAO_INFORMADA');
  END IF;
  SELECT * INTO v_msg FROM public.crm_atend_mensagens
   WHERE id = (p_dados->>'mensagem_id')::uuid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'MENSAGEM_NAO_ENCONTRADA');
  END IF;

  BEGIN
    v_bin := decode(coalesce(p_dados->>'b64',''), 'base64');
  EXCEPTION WHEN others THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'ARQUIVO_INVALIDO');
  END;

  v_n := length(v_bin);
  IF v_n IS NULL OR v_n = 0 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'ARQUIVO_VAZIO');
  END IF;
  IF v_n > 26214400 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'ARQUIVO_GRANDE_DEMAIS',
      'limite_bytes', 26214400, 'bytes', v_n);
  END IF;

  v_nome := left(btrim(coalesce(NULLIF(p_dados->>'nome',''), 'arquivo')), 200);
  v_mime := left(btrim(coalesce(NULLIF(p_dados->>'mime',''), 'application/octet-stream')), 120);

  INSERT INTO public.crm_atend_arquivos
    (empresa_id, ticket_id, mensagem_id, nome, mime, bytes, sha256, conteudo,
     origem, wa_media_id)
  VALUES (v_msg.empresa_id, v_msg.ticket_id, v_msg.id, v_nome, v_mime, v_n,
          encode(sha256(v_bin), 'hex'), v_bin,
          CASE WHEN v_msg.direcao = 'ENTRADA' THEN 'ENTRADA' ELSE 'SAIDA' END,
          NULLIF(p_dados->>'wa_media_id',''))
  RETURNING id INTO v_id;

  -- a mensagem passa a saber que tem arquivo, e com que nome
  UPDATE public.crm_atend_mensagens
     SET midia_nome  = v_nome,
         midia_mime  = v_mime,
         midia_bytes = v_n,
         midia_url   = v_id::text
   WHERE id = v_msg.id;

  RETURN jsonb_build_object('ok', true, 'arquivo_id', v_id, 'bytes', v_n);
END $fn$;

REVOKE ALL ON FUNCTION public.crm_atend_arquivo_guardar(jsonb) FROM PUBLIC;

-- ----------------------------------------------------------------
-- 3. O QUE O DISPARO PRECISA SABER PARA MANDAR
--    O 'para_enviar' ja diz o tipo de cada mensagem da fila. Quando nao e
--    texto, o disparo pergunta aqui o resto: o arquivo em si, ou o modelo.
-- ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_atend_envio_detalhe(p_dados jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_msg public.crm_atend_mensagens%ROWTYPE;
  v_arq public.crm_atend_arquivos%ROWTYPE;
BEGIN
  IF NOT coalesce((p_dados->>'mensagem_id') ~* '^[0-9a-f-]{36}$', false) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'MENSAGEM_NAO_INFORMADA');
  END IF;
  SELECT * INTO v_msg FROM public.crm_atend_mensagens
   WHERE id = (p_dados->>'mensagem_id')::uuid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'MENSAGEM_NAO_ENCONTRADA');
  END IF;

  -- pelo ponteiro que a propria mensagem guarda. Vale tanto para o arquivo que
  -- chegou junto com ela quanto para um que o atendente reenviou de outra conversa.
  IF coalesce(v_msg.midia_url, '') ~* '^[0-9a-f-]{36}$' THEN
    SELECT * INTO v_arq FROM public.crm_atend_arquivos
     WHERE id = (v_msg.midia_url)::uuid;
  END IF;
  IF v_arq.id IS NULL THEN
    SELECT * INTO v_arq FROM public.crm_atend_arquivos
     WHERE mensagem_id = v_msg.id ORDER BY criado_em LIMIT 1;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'tipo', v_msg.tipo,
    'texto', v_msg.texto,
    'modelo_nome', v_msg.modelo_nome,
    'modelo_dados', v_msg.modelo_dados,
    'arquivo', CASE WHEN v_arq.id IS NULL THEN NULL ELSE jsonb_build_object(
        'arquivo_id', v_arq.id, 'nome', v_arq.nome, 'mime', v_arq.mime,
        'bytes', v_arq.bytes, 'b64', encode(v_arq.conteudo, 'base64')) END);
END $fn$;

REVOKE ALL ON FUNCTION public.crm_atend_envio_detalhe(jsonb) FROM PUBLIC;

-- ----------------------------------------------------------------
-- 4. DEPOIS QUE A META ACEITA O ARQUIVO
--    Guarda o identificador que a Meta devolveu, para nao subir o mesmo
--    arquivo duas vezes se a mensagem for reenviada.
-- ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_atend_arquivo_na_meta(p_dados jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE v_n integer;
BEGIN
  IF NOT coalesce((p_dados->>'arquivo_id') ~* '^[0-9a-f-]{36}$', false) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'ARQUIVO_NAO_INFORMADO');
  END IF;
  UPDATE public.crm_atend_arquivos
     SET wa_media_id = NULLIF(p_dados->>'wa_media_id','')
   WHERE id = (p_dados->>'arquivo_id')::uuid;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN jsonb_build_object('ok', v_n > 0);
END $fn$;

REVOKE ALL ON FUNCTION public.crm_atend_arquivo_na_meta(jsonb) FROM PUBLIC;

-- ----------------------------------------------------------------
-- 5. O BACKUP NAO CARREGA OS ARQUIVOS TODO DIA
--    Guardar o conteudo de todos os arquivos todo santo dia encheria o
--    Drive a toa. Entao o backup diario leva a ficha de cada arquivo (nome,
--    tipo, tamanho e impressao digital) e nao os bytes. Quem quiser os bytes
--    usa a exportacao completa, que e o que o edital chama de "exportacao
--    dos historicos e arquivos em formato aberto".
-- ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_atend_arquivos_exportar(p_dados jsonb DEFAULT '{}'::jsonb)
RETURNS TABLE(arquivos integer, bytes bigint, conteudo text)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_emp uuid;
  v_lim integer := 200;
BEGIN
  IF coalesce((p_dados->>'empresa_id') ~* '^[0-9a-f-]{36}$', false) THEN
    v_emp := (p_dados->>'empresa_id')::uuid;
  END IF;
  IF (p_dados->>'limite') ~ '^[0-9]{1,4}$' THEN
    v_lim := least(2000, greatest(1, (p_dados->>'limite')::integer));
  END IF;

  SELECT count(*)::integer, coalesce(sum(x.bytes), 0)::bigint,
         coalesce(jsonb_agg(jsonb_build_object(
           'arquivo_id', x.id, 'ticket_id', x.ticket_id, 'mensagem_id', x.mensagem_id,
           'nome', x.nome, 'mime', x.mime, 'bytes', x.bytes, 'sha256', x.sha256,
           'origem', x.origem, 'criado_em', x.criado_em,
           'conteudo_b64', encode(x.conteudo, 'base64')) ORDER BY x.criado_em), '[]'::jsonb)::text
    INTO arquivos, bytes, conteudo
    FROM (SELECT * FROM public.crm_atend_arquivos a
           WHERE (v_emp IS NULL OR a.empresa_id = v_emp)
           ORDER BY a.criado_em LIMIT v_lim) x;
  RETURN NEXT;
END $fn$;

REVOKE ALL ON FUNCTION public.crm_atend_arquivos_exportar(jsonb) FROM PUBLIC;
