-- ============================================================================
-- Central de Atendimento - fase 8: a ponte com a Meta
--
-- Duas coisas que faltavam para arquivo e modelo saírem de verdade pelo
-- WhatsApp oficial:
--
--   1. saber a qual conta da Meta cada numero pertence. A propria Meta diz
--      isso em todo aviso que manda (o "entry.id" do pacote), entao o numero
--      da conta e aprendido sozinho na primeira mensagem que chega, sem
--      ninguem precisar digitar nada;
--   2. uma lista curta desses numeros, para o fluxo que vai perguntar a Meta
--      quais modelos ja foram aprovados.
--
-- Roda quantas vezes quiser: nao apaga nada e nao derruba nada.
-- ============================================================================

ALTER TABLE public.crm_atend_canais
  ADD COLUMN IF NOT EXISTS waba_id text;

COMMENT ON COLUMN public.crm_atend_canais.waba_id IS
  'Numero da conta da Meta dona deste telefone. Aprendido sozinho na primeira mensagem que chega.';

-- ---------------------------------------------------------------------------
-- Aprender o numero da conta da Meta.
--
-- Chamado pelo fluxo de entrada a cada mensagem. So escreve quando mudou, para
-- nao ficar batendo na tabela a toa, e nunca apaga o que ja estava la: se a
-- Meta mandar um pacote sem o numero da conta, fica o de antes.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_atend_canal_waba(p_dados jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_fone text;
  v_waba text;
  v_n    integer;
BEGIN
  v_fone := btrim(coalesce(p_dados->>'phone_number_id', ''));
  v_waba := btrim(coalesce(p_dados->>'waba_id', ''));

  IF v_fone = '' THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'CANAL_NAO_INFORMADO');
  END IF;
  IF v_waba !~ '^[0-9]{5,30}$' THEN
    -- sem numero de conta nao ha o que aprender; nao e erro, so nao ha novidade
    RETURN jsonb_build_object('ok', true, 'mudou', false);
  END IF;

  UPDATE public.crm_atend_canais
     SET waba_id = v_waba, atualizado_em = now()
   WHERE phone_number_id = v_fone
     AND coalesce(waba_id, '') <> v_waba;
  GET DIAGNOSTICS v_n = ROW_COUNT;

  RETURN jsonb_build_object('ok', true, 'mudou', v_n > 0, 'waba_id', v_waba);
END
$fn$;

REVOKE ALL ON FUNCTION public.crm_atend_canal_waba(jsonb) FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- Os numeros que ja sabem a qual conta da Meta pertencem.
--
-- E a lista que o fluxo dos modelos percorre: para cada conta, ele pergunta a
-- Meta o que foi aprovado e guarda na empresa certa. Um numero que ainda nao
-- recebeu nenhuma mensagem nao aparece aqui, e tudo bem: aparece assim que a
-- primeira chegar.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_atend_canais_meta()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'empresa_id', c.empresa_id,
           'canal_slot', c.slot,
           'phone_number_id', c.phone_number_id,
           'waba_id', c.waba_id) ORDER BY c.empresa_id, c.slot), '[]'::jsonb)
    FROM public.crm_atend_canais c
   WHERE c.ativo IS TRUE
     AND coalesce(c.waba_id, '') <> '';
$fn$;

REVOKE ALL ON FUNCTION public.crm_atend_canais_meta() FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- Quando o arquivo nao veio.
--
-- Se a Meta aceitar a mensagem mas o download do anexo falhar, a conversa nao
-- pode ficar fingindo que nada aconteceu: o atendente precisa ver que veio um
-- arquivo e que ele nao desceu. Escreve o motivo na propria mensagem, que a
-- tela ja mostra em "nao saiu". Nao mexe na entrega: a mensagem chegou mesmo,
-- foi o anexo que faltou.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_atend_arquivo_falhou(p_dados jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE v_n integer;
BEGIN
  IF NOT coalesce((p_dados->>'mensagem_id') ~* '^[0-9a-f-]{36}$', false) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'MENSAGEM_NAO_INFORMADA');
  END IF;
  UPDATE public.crm_atend_mensagens
     SET erro = NULLIF(left(btrim(coalesce(p_dados->>'erro','')), 400), '')
   WHERE id = (p_dados->>'mensagem_id')::uuid
     AND direcao = 'ENTRADA';
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN jsonb_build_object('ok', v_n > 0);
END
$fn$;

REVOKE ALL ON FUNCTION public.crm_atend_arquivo_falhou(jsonb) FROM PUBLIC;
