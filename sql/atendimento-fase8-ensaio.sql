-- ================================================================
-- Ensaio da fase 8: a ponte com a Meta.
--
-- Confere que o numero da conta da Meta e aprendido sozinho, que nao se
-- perde quando vem um pacote sem ele, e que a lista que o fluxo dos
-- modelos percorre traz so canal ativo que ja sabe a conta.
--
--   DO $x$ BEGIN RAISE EXCEPTION 'PROVA %', public.crm_atend_autoteste8(); END $x$;
--
-- Nao fica disponivel para o site; so o dono do banco roda.
-- ================================================================
CREATE OR REPLACE FUNCTION public.crm_atend_autoteste8()
RETURNS text
LANGUAGE plpgsql
VOLATILE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  res text := ''; n int := 0;
  EMP uuid; v_setor uuid; v_tk uuid; v_msg uuid;
  r jsonb;
  v_txt text; v_ok boolean; v_qtd int;
BEGIN
  PERFORM set_config('TimeZone', 'UTC', true);

  SELECT u.empresa_id INTO EMP
    FROM public.crm_usuarios u JOIN public.crm_empresas e ON e.id = u.empresa_id
   WHERE u.ativo IS TRUE AND upper(u.perfil) = 'ADMIN' AND u.auth_user_id IS NOT NULL
   ORDER BY u.id LIMIT 1;
  IF EMP IS NULL THEN RETURN 'FALHOU: sem empresa com administrador ativo.'; END IF;

  -- ---------------- semear ----------------
  INSERT INTO public.crm_atend_setores (empresa_id, nome, descricao, sigiloso, ativo, ordem)
  VALUES (EMP, 'Protocolo (ensaio 8)', 'apagar', false, true, 0) RETURNING id INTO v_setor;
  INSERT INTO public.crm_atend_canais (empresa_id, slot, phone_number_id, numero, nome, setor_padrao_id, ativo)
  VALUES (EMP, 1, '900000000008', '5515900000008', 'Ensaio 8', v_setor, true),
         (EMP, 2, '900000000009', '5515900000009', 'Ensaio 8 desligado', v_setor, false);
  INSERT INTO public.crm_atend_tickets (empresa_id, canal_slot, numero_cliente, nome_cliente,
                                        protocolo, status, setor_id, ia_ativa)
  VALUES (EMP, 1, '5515900008888', 'Cidadao do ensaio 8', '2026-900008', 'NA_FILA', v_setor, false)
  RETURNING id INTO v_tk;
  INSERT INTO public.crm_atend_mensagens (empresa_id, ticket_id, direcao, tipo, texto, entrega)
  VALUES (EMP, v_tk, 'ENTRADA', 'IMAGEM', NULL, 'ENTREGUE') RETURNING id INTO v_msg;

  -- ================= APRENDER A CONTA DA META =================
  n := n+1;
  r := public.crm_atend_canal_waba(jsonb_build_object(
         'phone_number_id', '900000000008', 'waba_id', '102030405060708'));
  SELECT c.waba_id INTO v_txt FROM public.crm_atend_canais c
   WHERE c.empresa_id = EMP AND c.slot = 1;
  res := res || lpad(n::text,2) || ' o numero da conta da Meta e aprendido sozinho: '
      || CASE WHEN coalesce((r->>'ok')::boolean,false) AND coalesce((r->>'mudou')::boolean,false)
                   AND v_txt = '102030405060708'
              THEN 'ok (' || v_txt || ')' ELSE 'FALHOU ' || r::text END || E'\n';

  n := n+1;
  r := public.crm_atend_canal_waba(jsonb_build_object(
         'phone_number_id', '900000000008', 'waba_id', '102030405060708'));
  res := res || lpad(n::text,2) || ' na segunda mensagem nao escreve de novo a toa: '
      || CASE WHEN coalesce((r->>'ok')::boolean,false) AND NOT coalesce((r->>'mudou')::boolean,true)
              THEN 'ok' ELSE 'FALHOU ' || r::text END || E'\n';

  n := n+1;
  r := public.crm_atend_canal_waba(jsonb_build_object('phone_number_id', '900000000008'));
  SELECT c.waba_id INTO v_txt FROM public.crm_atend_canais c
   WHERE c.empresa_id = EMP AND c.slot = 1;
  res := res || lpad(n::text,2) || ' pacote sem a conta nao apaga a que ja sabia: '
      || CASE WHEN coalesce((r->>'ok')::boolean,false) AND v_txt = '102030405060708'
              THEN 'ok' ELSE 'FALHOU ' || coalesce(v_txt,'(vazio)') END || E'\n';

  n := n+1;
  r := public.crm_atend_canal_waba(jsonb_build_object(
         'phone_number_id', '900000000008', 'waba_id', 'DROP TABLE crm_atend_canais'));
  SELECT c.waba_id INTO v_txt FROM public.crm_atend_canais c
   WHERE c.empresa_id = EMP AND c.slot = 1;
  res := res || lpad(n::text,2) || ' conta com coisa estranha no meio e ignorada: '
      || CASE WHEN coalesce((r->>'ok')::boolean,false) AND v_txt = '102030405060708'
              THEN 'ok' ELSE 'FALHOU ' || coalesce(v_txt,'(vazio)') END || E'\n';

  n := n+1;
  r := public.crm_atend_canal_waba(jsonb_build_object('waba_id', '102030405060708'));
  res := res || lpad(n::text,2) || ' sem dizer o telefone nao grava nada: '
      || CASE WHEN r->>'erro' = 'CANAL_NAO_INFORMADO' THEN 'ok' ELSE 'FALHOU ' || r::text END || E'\n';

  -- a conta tambem e aprendida num canal que estava desligado, mas ele nao
  -- entra na lista dos modelos enquanto nao for religado
  n := n+1;
  PERFORM public.crm_atend_canal_waba(jsonb_build_object(
         'phone_number_id', '900000000009', 'waba_id', '900900900900900'));
  r := public.crm_atend_canais_meta();
  SELECT count(*) INTO v_qtd FROM jsonb_array_elements(r) x
   WHERE x->>'phone_number_id' IN ('900000000008', '900000000009');
  SELECT bool_or(x->>'phone_number_id' = '900000000008') INTO v_ok
    FROM jsonb_array_elements(r) x;
  res := res || lpad(n::text,2) || ' a lista dos modelos so traz canal ligado: '
      || CASE WHEN v_qtd = 1 AND coalesce(v_ok,false)
              THEN 'ok (1 de 2 canais do ensaio)' ELSE 'FALHOU ' || v_qtd::text END || E'\n';

  n := n+1;
  SELECT (x->>'empresa_id' = EMP::text AND x->>'waba_id' = '102030405060708'
          AND (x->>'canal_slot')::int = 1) INTO v_ok
    FROM jsonb_array_elements(public.crm_atend_canais_meta()) x
   WHERE x->>'phone_number_id' = '900000000008';
  res := res || lpad(n::text,2) || ' a lista diz de qual empresa e cada numero: '
      || CASE WHEN coalesce(v_ok,false) THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ================= QUANDO O ARQUIVO NAO DESCE =================
  n := n+1;
  r := public.crm_atend_arquivo_falhou(jsonb_build_object(
         'mensagem_id', v_msg, 'erro', 'a Meta nao entregou o arquivo'));
  SELECT m.erro INTO v_txt FROM public.crm_atend_mensagens m WHERE m.id = v_msg;
  res := res || lpad(n::text,2) || ' anexo que nao desceu aparece na conversa: '
      || CASE WHEN coalesce((r->>'ok')::boolean,false) AND v_txt = 'a Meta nao entregou o arquivo'
              THEN 'ok' ELSE 'FALHOU ' || coalesce(v_txt,'(vazio)') END || E'\n';

  n := n+1;
  SELECT (m.entrega = 'ENTREGUE') INTO v_ok FROM public.crm_atend_mensagens m WHERE m.id = v_msg;
  res := res || lpad(n::text,2) || ' a mensagem continua entregue, so o anexo faltou: '
      || CASE WHEN coalesce(v_ok,false) THEN 'ok' ELSE 'FALHOU' END || E'\n';

  n := n+1;
  r := public.crm_atend_arquivo_falhou(jsonb_build_object('mensagem_id', 'nao-e-um-numero'));
  res := res || lpad(n::text,2) || ' sem dizer qual mensagem nao escreve nada: '
      || CASE WHEN r->>'erro' = 'MENSAGEM_NAO_INFORMADA' THEN 'ok' ELSE 'FALHOU ' || r::text END || E'\n';

  -- ---------------- limpar ----------------
  DELETE FROM public.crm_atend_mensagens WHERE ticket_id = v_tk;
  DELETE FROM public.crm_atend_tickets WHERE id = v_tk;
  DELETE FROM public.crm_atend_canais WHERE empresa_id = EMP AND slot IN (1,2)
     AND phone_number_id IN ('900000000008','900000000009');
  DELETE FROM public.crm_atend_setores WHERE id = v_setor;

  -- ---------------- resultado ----------------
  SELECT count(*) INTO v_qtd FROM regexp_matches(res, 'FALHOU', 'g');
  res := res || E'\n' || (n - v_qtd) || ' de ' || n || ' passaram';
  IF v_qtd > 0 THEN res := res || ' -- ' || v_qtd || ' FALHARAM'; END IF;
  RETURN E'\n' || res;
END
$fn$;

REVOKE ALL ON FUNCTION public.crm_atend_autoteste8() FROM PUBLIC;
