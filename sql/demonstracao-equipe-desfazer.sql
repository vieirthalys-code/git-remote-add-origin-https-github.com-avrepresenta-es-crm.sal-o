-- =====================================================================
-- Tira da equipe da Central as tres pessoas da demonstracao.
-- Nao apaga login nenhum e nao apaga atendimento: quem tiver conversa
-- em aberto so e desativado, e o arquivo avisa.
-- Os mesmos e-mails de sql/demonstracao-equipe.sql: trocar nos dois.
-- =====================================================================
DO $undo$
DECLARE
  EMP constant uuid := 'b4da100e-1344-47de-a137-10dc041bf3ea';  -- AV Representacoes
  EMAILS constant text[] := ARRAY['supervisao@trocar-por-email-de-verdade.com.br',
                                  'protocolo@trocar-por-email-de-verdade.com.br',
                                  'ouvidoria@trocar-por-email-de-verdade.com.br'];
  v_users uuid[];
  v_presos integer := 0;
BEGIN
  SELECT coalesce(array_agg(u.auth_user_id), '{}') INTO v_users
    FROM public.crm_usuarios u
   WHERE u.empresa_id = EMP AND lower(u.email) = ANY (SELECT lower(x) FROM unnest(EMAILS) x);

  IF array_length(v_users, 1) IS NULL THEN
    RAISE NOTICE 'Nenhuma dessas pessoas e usuaria do CRM. Nada a desfazer.';
    RETURN;
  END IF;

  DELETE FROM public.crm_atend_equipe_setores
   WHERE empresa_id = EMP AND usuario_id = ANY (v_users);

  SELECT count(*) INTO v_presos FROM public.crm_atend_equipe q
   WHERE q.empresa_id = EMP AND q.usuario_id = ANY (v_users)
     AND EXISTS (SELECT 1 FROM public.crm_atend_tickets t
                  WHERE t.atendente_id = q.usuario_id AND t.status <> 'ENCERRADO');

  UPDATE public.crm_atend_equipe q SET ativo = false, atualizado_em = now()
   WHERE q.empresa_id = EMP AND q.usuario_id = ANY (v_users)
     AND EXISTS (SELECT 1 FROM public.crm_atend_tickets t
                  WHERE t.atendente_id = q.usuario_id AND t.status <> 'ENCERRADO');

  DELETE FROM public.crm_atend_equipe q
   WHERE q.empresa_id = EMP AND q.usuario_id = ANY (v_users)
     AND NOT EXISTS (SELECT 1 FROM public.crm_atend_tickets t
                      WHERE t.atendente_id = q.usuario_id AND t.status <> 'ENCERRADO');

  IF v_presos > 0 THEN
    RAISE NOTICE 'Desfeito. % pessoa(s) ficaram so desativadas porque tem atendimento em aberto.', v_presos;
  END IF;
END
$undo$;
