-- =====================================================================
-- Configuracao de demonstracao da Camara Municipal de Capao Bonito.
--
-- Para que serve: a Central ja estava pronta e provada, mas nenhuma
-- empresa tinha setor cadastrado, entao a tela abria vazia. Isto deixa
-- a tela montada para a prova de conceito.
--
-- Onde entra: na empresa da propria AV, que e onde a demonstracao vai
-- acontecer (e a unica em que a AV entra; as outras sao de clientes).
--
-- Nomes: de proposito nenhum nome aqui e igual aos que os ensaios criam
-- ("Ouvidoria (ensaio)", "Protocolo Geral (ensaio)", "Urgente (ensaio)",
-- opcoes de menu "e1" e "e2"), para os ensaios nunca esbarrarem nisto.
--
-- Tudo reversivel: sql/demonstracao-camara-desfazer.sql tira exatamente
-- o que este arquivo poe, pelo nome, sem tocar em mais nada.
-- =====================================================================
DO $demo$
DECLARE
  EMP constant uuid := 'b4da100e-1344-47de-a137-10dc041bf3ea';  -- AV Representacoes
  v_adm  uuid;
  v_ouv  uuid; v_prot uuid; v_leg uuid; v_fin uuid;
  v_dia  smallint;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.crm_empresas WHERE id = EMP) THEN
    RAISE EXCEPTION 'A empresa da demonstracao nao existe. Nada foi mexido.';
  END IF;

  SELECT u.auth_user_id INTO v_adm
    FROM public.crm_usuarios u
   WHERE u.empresa_id = EMP AND u.ativo IS TRUE AND upper(u.perfil) = 'ADMIN'
   ORDER BY u.id LIMIT 1;
  IF v_adm IS NULL THEN
    RAISE EXCEPTION 'A empresa da demonstracao nao tem administrador. Nada foi mexido.';
  END IF;

  -- ---------------- setores ----------------
  INSERT INTO public.crm_atend_setores (empresa_id, nome, descricao, sigiloso, ordem)
  VALUES (EMP, 'Protocolo e Atendimento', 'Pedidos, requerimentos e informacoes gerais', false, 1),
         (EMP, 'Legislativo',             'Sessoes, projetos de lei e pauta',            false, 2),
         (EMP, 'Administrativo e Financeiro', 'Compras, contratos e pagamentos',         false, 3),
         (EMP, 'Ouvidoria Municipal',      'Sigiloso: so quem e do setor enxerga',       true,  4)
  ON CONFLICT (empresa_id, lower(nome)) DO UPDATE
     SET descricao = EXCLUDED.descricao,
         sigiloso  = EXCLUDED.sigiloso,
         ordem     = EXCLUDED.ordem,
         ativo     = true,
         atualizado_em = now();

  SELECT id INTO v_prot FROM public.crm_atend_setores WHERE empresa_id = EMP AND nome = 'Protocolo e Atendimento';
  SELECT id INTO v_leg  FROM public.crm_atend_setores WHERE empresa_id = EMP AND nome = 'Legislativo';
  SELECT id INTO v_fin  FROM public.crm_atend_setores WHERE empresa_id = EMP AND nome = 'Administrativo e Financeiro';
  SELECT id INTO v_ouv  FROM public.crm_atend_setores WHERE empresa_id = EMP AND nome = 'Ouvidoria Municipal';

  -- ---------------- menu do primeiro numero ----------------
  INSERT INTO public.crm_atend_menu (empresa_id, canal_slot, opcao, rotulo, setor_id, ordem, ativo)
  VALUES (EMP, 1, '1', 'Protocolo e informacoes',        v_prot, 1, true),
         (EMP, 1, '2', 'Sessoes e projetos de lei',      v_leg,  2, true),
         (EMP, 1, '3', 'Administrativo e financeiro',    v_fin,  3, true),
         (EMP, 1, '4', 'Ouvidoria',                      v_ouv,  4, true)
  ON CONFLICT (empresa_id, canal_slot, lower(opcao)) DO UPDATE
     SET rotulo = EXCLUDED.rotulo, setor_id = EXCLUDED.setor_id,
         ordem = EXCLUDED.ordem, ativo = true;

  -- ---------------- horario: segunda a sexta, 8h as 17h ----------------
  FOR v_dia IN 1..5 LOOP
    IF NOT EXISTS (SELECT 1 FROM public.crm_atend_horarios
                    WHERE empresa_id = EMP AND setor_id IS NULL
                      AND dia_semana = v_dia AND inicio = '08:00' AND fim = '17:00') THEN
      INSERT INTO public.crm_atend_horarios (empresa_id, setor_id, dia_semana, inicio, fim, ativo)
      VALUES (EMP, NULL, v_dia, '08:00', '17:00', true);
    END IF;
  END LOOP;

  -- ---------------- o que o robo fala ----------------
  -- Mensagens separadas, curtas, sem nada de sistema e sem jeito de folheto.
  INSERT INTO public.crm_atend_config
    (empresa_id, msg_saudacao, msg_menu, msg_fora_horario, msg_espera, msg_encerramento,
     ia_primeiro_atendimento, ia_retoma_apos_encerrar, distribuicao, retencao_meses)
  VALUES (EMP,
    'Oi! Aqui e o atendimento da Camara. Ja vou te ajudar.',
    'Me diz com qual assunto voce precisa de ajuda:',
    'Agora estamos fora do horario. Atendemos de segunda a sexta, das 8h as 17h. Pode deixar sua mensagem que eu respondo assim que abrir.',
    'Ja chamei alguem do atendimento. E so um instante.',
    'Por aqui esta encerrado. Se precisar de outra coisa, e so mandar mensagem.',
    true, true, 'MENOS_OCUPADO', 60)
  ON CONFLICT (empresa_id) DO UPDATE
     SET msg_saudacao     = EXCLUDED.msg_saudacao,
         msg_menu         = EXCLUDED.msg_menu,
         msg_fora_horario = EXCLUDED.msg_fora_horario,
         msg_espera       = EXCLUDED.msg_espera,
         msg_encerramento = EXCLUDED.msg_encerramento,
         ia_primeiro_atendimento = true,
         ia_retoma_apos_encerrar = true,
         distribuicao     = 'MENOS_OCUPADO',
         retencao_meses   = 60,
         atualizado_em    = now();
  -- exigir_2fa_admin fica como esta, de proposito: mexer nisso e mexer em
  -- seguranca, e quem liga e desliga isso e o administrador, pela tela.

  -- ---------------- o que a IA pode dizer ----------------
  -- So processo. Nenhum dado da Camara entra aqui sem a Camara confirmar,
  -- para a IA nunca inventar numero, prazo, nome ou decisao.
  UPDATE public.crm_atend_config SET ia_contexto =
    'Este e o atendimento da Camara Municipal de Capao Bonito pelo WhatsApp. '
 || 'Horario de atendimento: de segunda a sexta, das 8h as 17h. '
 || 'O atendimento tem quatro destinos: Protocolo e Atendimento (pedidos, requerimentos e informacoes gerais), '
 || 'Legislativo (sessoes, projetos de lei e pauta), Administrativo e Financeiro (compras, contratos e pagamentos) '
 || 'e Ouvidoria (reclamacao, denuncia, elogio e sugestao, com sigilo). '
 || 'Quem quiser pedir informacao pode mandar o pedido por aqui mesmo, que vira um atendimento e alguem responde. '
 || 'Na Ouvidoria, so quem e do setor enxerga a conversa. '
 || 'Voce nao sabe, e nao deve dizer, nada sobre: valor de salario, nome de vereador, data e pauta de sessao, '
 || 'andamento de processo, prazo de resposta, resultado de pedido, numero de lei ou qualquer decisao da Camara. '
 || 'Nesses casos, diz que vai passar para quem cuida do assunto e para por ai. '
 || 'Nunca inventa dado, nunca chuta, e nunca diz que vai verificar e volta depois.'
   WHERE empresa_id = EMP;

  -- ---------------- etiquetas ----------------
  INSERT INTO public.crm_atend_etiquetas (empresa_id, nome, cor, ativo)
  VALUES (EMP, 'Urgencia',             '#b42318', true),
         (EMP, 'Pedido de informacao', '#1f3a68', true),
         (EMP, 'Reclamacao',           '#b54708', true),
         (EMP, 'Elogio',               '#067647', true),
         (EMP, 'Aguardando o setor',   '#6941c6', true),
         (EMP, 'Resolvido',            '#344054', true)
  ON CONFLICT (empresa_id, lower(nome)) DO UPDATE
     SET cor = EXCLUDED.cor, ativo = true;

  -- ---------------- respostas rapidas ----------------
  INSERT INTO public.crm_atend_respostas (empresa_id, setor_id, atalho, titulo, texto, ativo)
  VALUES (EMP, NULL,   'bomdia',   'Abrir o atendimento',
          'Bom dia! Ja estou vendo aqui.', true),
         (EMP, NULL,   'momento',  'Pedir um instante',
          'Me da um minuto que eu confiro isso.', true),
         (EMP, v_prot, 'protocolo','Pedido recebido',
          'Seu pedido foi recebido e ja esta com o setor. Assim que tiver resposta eu te aviso por aqui.', true),
         (EMP, v_prot, 'documento','Pedir o documento',
          'Pode mandar o documento por aqui mesmo, em foto ou PDF.', true),
         (EMP, v_leg,  'sessao',   'Assunto de sessao',
          'Esse assunto e com o Legislativo. Ja estou passando para eles.', true),
         (EMP, v_ouv,  'sigilo',   'Garantir o sigilo',
          'Pode falar a vontade. Aqui na Ouvidoria so quem e do setor ve essa conversa.', true),
         (EMP, NULL,   'encerrar', 'Encerrar o atendimento',
          'Vou encerrar por aqui entao. Se precisar de outra coisa, e so mandar mensagem.', true)
  ON CONFLICT (empresa_id, lower(atalho)) DO UPDATE
     SET setor_id = EXCLUDED.setor_id, titulo = EXCLUDED.titulo,
         texto = EXCLUDED.texto, ativo = true;

  -- ---------------- o administrador entra na equipe ----------------
  -- Sem isto a tela abre dizendo que a pessoa nao e da equipe.
  INSERT INTO public.crm_atend_equipe
    (empresa_id, usuario_id, nome, papel, ativo, bloqueado, max_simultaneos, disponivel)
  VALUES (EMP, v_adm, 'Administracao', 'ADMIN', true, false, 10, false)
  ON CONFLICT (empresa_id, usuario_id) DO UPDATE
     SET papel = 'ADMIN', ativo = true, bloqueado = false, atualizado_em = now();

  -- o administrador precisa estar nos quatro setores, inclusive no sigiloso:
  -- a Ouvidoria nao se abre nem para administrador que nao seja do setor.
  INSERT INTO public.crm_atend_equipe_setores (empresa_id, usuario_id, setor_id)
  SELECT EMP, v_adm, s.id FROM public.crm_atend_setores s
   WHERE s.empresa_id = EMP AND s.nome IN ('Protocolo e Atendimento', 'Legislativo',
                                           'Administrativo e Financeiro', 'Ouvidoria Municipal')
  ON CONFLICT (empresa_id, usuario_id, setor_id) DO NOTHING;
END
$demo$;
