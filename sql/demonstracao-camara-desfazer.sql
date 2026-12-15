-- =====================================================================
-- Desfaz a configuracao de demonstracao da Camara.
-- Tira exatamente o que sql/demonstracao-camara.sql poe, pelo nome.
-- Nao apaga atendimento nenhum: se houver conversa pendurada em algum
-- desses setores, o setor e so desativado, e o arquivo avisa.
--
-- Uma coisa fica de proposito: o administrador continua na equipe da
-- Central. Tirar alguem da equipe e mexer em quem tem acesso, e isso
-- quem faz e o proprio administrador, pela tela.
-- =====================================================================
DO $undo$
DECLARE
  EMP constant uuid := 'b4da100e-1344-47de-a137-10dc041bf3ea';  -- AV Representacoes
  SETORES constant text[] := ARRAY['Protocolo e Atendimento', 'Legislativo',
                                   'Administrativo e Financeiro', 'Ouvidoria Municipal'];
  ETIQUETAS constant text[] := ARRAY['Urgencia', 'Pedido de informacao', 'Reclamacao',
                                     'Elogio', 'Aguardando o setor', 'Resolvido'];
  ATALHOS constant text[] := ARRAY['bomdia','momento','protocolo','documento','sessao','sigilo','encerrar'];
  v_presos integer;
BEGIN
  DELETE FROM public.crm_atend_respostas
   WHERE empresa_id = EMP AND atalho = ANY (ATALHOS);

  DELETE FROM public.crm_atend_etiquetas e
   WHERE e.empresa_id = EMP AND e.nome = ANY (ETIQUETAS)
     AND NOT EXISTS (SELECT 1 FROM public.crm_atend_ticket_etiquetas t WHERE t.etiqueta_id = e.id);

  DELETE FROM public.crm_atend_menu
   WHERE empresa_id = EMP AND canal_slot = 1 AND opcao IN ('1','2','3','4');

  DELETE FROM public.crm_atend_horarios
   WHERE empresa_id = EMP AND setor_id IS NULL
     AND dia_semana BETWEEN 1 AND 5 AND inicio = '08:00' AND fim = '17:00';

  UPDATE public.crm_atend_config
     SET msg_saudacao = NULL, msg_menu = NULL, msg_fora_horario = NULL,
         msg_espera = NULL, msg_encerramento = NULL, ia_contexto = NULL,
         atualizado_em = now()
   WHERE empresa_id = EMP;

  DELETE FROM public.crm_atend_equipe_setores es
   WHERE es.empresa_id = EMP
     AND es.setor_id IN (SELECT id FROM public.crm_atend_setores
                          WHERE empresa_id = EMP AND nome = ANY (SETORES));

  -- setor com atendimento pendurado nao e apagado, so desativado
  SELECT count(*) INTO v_presos
    FROM public.crm_atend_setores s
   WHERE s.empresa_id = EMP AND s.nome = ANY (SETORES)
     AND EXISTS (SELECT 1 FROM public.crm_atend_tickets t WHERE t.setor_id = s.id);

  UPDATE public.crm_atend_setores s SET ativo = false, atualizado_em = now()
   WHERE s.empresa_id = EMP AND s.nome = ANY (SETORES)
     AND EXISTS (SELECT 1 FROM public.crm_atend_tickets t WHERE t.setor_id = s.id);

  DELETE FROM public.crm_atend_setores s
   WHERE s.empresa_id = EMP AND s.nome = ANY (SETORES)
     AND NOT EXISTS (SELECT 1 FROM public.crm_atend_tickets t WHERE t.setor_id = s.id);

  IF v_presos > 0 THEN
    RAISE NOTICE 'Desfeito. % setor(es) ficaram so desativados porque tem atendimento guardado.', v_presos;
  END IF;
END
$undo$;
