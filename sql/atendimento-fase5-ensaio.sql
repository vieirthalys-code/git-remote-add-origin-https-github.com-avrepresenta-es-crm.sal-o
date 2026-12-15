-- ================================================================
-- Ensaio da fase 5: o backup diario da Central de Atendimento.
-- Cria dados de mentira, gera o backup, confere que tudo esta la
-- dentro e que da para voltar, e desfaz tudo no fim.
-- Nao deixa nenhum registro para tras.
-- ================================================================
CREATE OR REPLACE FUNCTION public.crm_atend_autoteste5()
RETURNS text
LANGUAGE plpgsql
VOLATILE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  res text := '';
  n   int := 0;
  EMP uuid;
  v_setor uuid;
  v_ticket uuid;
  v_bk record;
  v_bk2 record;
  j   jsonb;
  t   jsonb;
  v_n bigint;
  v_txt text;
BEGIN
  PERFORM set_config('TimeZone', 'UTC', true);

  SELECT u.empresa_id INTO EMP FROM public.crm_usuarios u
   WHERE u.ativo IS TRUE AND upper(u.perfil) = 'ADMIN' AND u.auth_user_id IS NOT NULL
   ORDER BY u.id LIMIT 1;
  IF EMP IS NULL THEN
    RETURN 'FALHOU: nao achei nenhuma empresa com administrador ativo para ensaiar.';
  END IF;

  -- ---------------- tirar rastro de um ensaio que tenha parado no meio ----------------
  DELETE FROM public.crm_atend_mensagens WHERE ticket_id IN
    (SELECT id FROM public.crm_atend_tickets WHERE numero_cliente = '5515900009999');
  DELETE FROM public.crm_atend_tickets WHERE numero_cliente = '5515900009999';
  DELETE FROM public.crm_atend_canais WHERE phone_number_id = '900000000001';
  DELETE FROM public.crm_atend_setores WHERE nome = 'Ouvidoria (ensaio 5)';
  DELETE FROM public.crm_atend_backups WHERE arquivo_nome LIKE 'crm-atendimento-backup-%';

  -- ---------------- semear ----------------
  INSERT INTO public.crm_atend_setores (empresa_id, nome, descricao, sigiloso, ativo, ordem)
  VALUES (EMP, 'Ouvidoria (ensaio 5)', 'apagar', true, true, 0)
  RETURNING id INTO v_setor;

  INSERT INTO public.crm_atend_canais (empresa_id, slot, phone_number_id, numero, nome, setor_padrao_id, ativo)
  VALUES (EMP, 1, '900000000001', '5515900000001', 'Ensaio 5', v_setor, true);

  INSERT INTO public.crm_atend_config (empresa_id, ia_primeiro_atendimento, ia_retoma_apos_encerrar,
                                       exigir_2fa_admin, ia_contexto)
  VALUES (EMP, true, true, false, 'Texto do ensaio 5 que precisa aparecer no backup.')
  ON CONFLICT (empresa_id) DO UPDATE SET ia_contexto = EXCLUDED.ia_contexto;

  INSERT INTO public.crm_atend_tickets (empresa_id, canal_slot, numero_cliente, nome_cliente,
                                        protocolo, status, setor_id, sigiloso, ia_ativa)
  VALUES (EMP, 1, '5515900009999', 'Cidadao do ensaio 5',
          '2026-900001', 'NA_FILA', v_setor, true, true)
  RETURNING id INTO v_ticket;

  INSERT INTO public.crm_atend_mensagens (empresa_id, ticket_id, direcao, tipo, texto, entrega, por_ia)
  VALUES (EMP, v_ticket, 'ENTRADA', 'TEXTO', 'mensagem sigilosa do ensaio 5', 'ENTREGUE', false);

  -- ---------------- 1 ----------------
  n := n + 1;
  SELECT * INTO v_bk FROM public.crm_atend_backup_exportar();
  res := res || lpad(n::text,2) || ' o backup e gerado e ganha um numero: '
      || CASE WHEN v_bk.backup_id IS NOT NULL THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 2 ----------------
  n := n + 1;
  res := res || lpad(n::text,2) || ' o nome do arquivo tem a data: '
      || CASE WHEN v_bk.arquivo_nome ~ '^crm-atendimento-backup-[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{4}\.json$'
              THEN 'ok (' || v_bk.arquivo_nome || ')' ELSE 'FALHOU (' || v_bk.arquivo_nome || ')' END || E'\n';

  -- ---------------- 3 ----------------
  n := n + 1;
  j := v_bk.conteudo::jsonb;
  res := res || lpad(n::text,2) || ' o arquivo abre e diz de que formato e: '
      || CASE WHEN j->>'formato' = 'crm-atendimento-backup-v1' THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 4 ----------------
  n := n + 1;
  res := res || lpad(n::text,2) || ' todas as tabelas da Central entraram: '
      || CASE WHEN v_bk.tabelas >= 19 THEN 'ok (' || v_bk.tabelas || ')'
              ELSE 'FALHOU (so ' || v_bk.tabelas || ')' END || E'\n';

  -- ---------------- 5 ----------------
  n := n + 1;
  res := res || lpad(n::text,2) || ' o caderno dos backups nao entra nele mesmo: '
      || CASE WHEN NOT EXISTS (SELECT 1 FROM jsonb_array_elements(j->'tabelas') x
                                WHERE x->>'tabela' = 'crm_atend_backups')
              THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 6 ----------------
  n := n + 1;
  SELECT x INTO t FROM jsonb_array_elements(j->'tabelas') x
   WHERE x->>'tabela' = 'crm_atend_mensagens';
  res := res || lpad(n::text,2) || ' a mensagem do cidadao esta guardada, com o texto: '
      || CASE WHEN t IS NOT NULL AND t::text LIKE '%mensagem sigilosa do ensaio 5%'
              THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 7 ----------------
  n := n + 1;
  SELECT x INTO t FROM jsonb_array_elements(j->'tabelas') x
   WHERE x->>'tabela' = 'crm_atend_tickets';
  res := res || lpad(n::text,2) || ' o atendimento sigiloso tambem e guardado: '
      || CASE WHEN t::text LIKE '%2026-900001%' THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 8 ----------------
  n := n + 1;
  SELECT x INTO t FROM jsonb_array_elements(j->'tabelas') x
   WHERE x->>'tabela' = 'crm_atend_canais';
  res := res || lpad(n::text,2) || ' os numeros oficiais entram no backup: '
      || CASE WHEN t::text LIKE '%900000000001%' THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 9 ----------------
  n := n + 1;
  SELECT x INTO t FROM jsonb_array_elements(j->'tabelas') x
   WHERE x->>'tabela' = 'crm_atend_config';
  res := res || lpad(n::text,2) || ' o que o robo pode dizer entra no backup: '
      || CASE WHEN t::text LIKE '%Texto do ensaio 5 que precisa aparecer no backup.%'
              THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 10 ----------------
  n := n + 1;
  SELECT x INTO t FROM jsonb_array_elements(j->'tabelas') x
   WHERE x->>'tabela' = 'crm_atend_mensagens';
  res := res || lpad(n::text,2) || ' o backup guarda o nome e o tipo de cada coluna, para dar para voltar: '
      || CASE WHEN jsonb_array_length(t->'colunas') > 5
               AND EXISTS (SELECT 1 FROM jsonb_array_elements(t->'colunas') c WHERE c->>'nome' = 'texto')
              THEN 'ok (' || jsonb_array_length(t->'colunas') || ' colunas)' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 11 ----------------
  n := n + 1;
  res := res || lpad(n::text,2) || ' o texto das funcoes tambem vai junto: '
      || CASE WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(j->'funcoes') f
                            WHERE f->>'nome' = 'crm_atend_robo_api'
                              AND f->>'def' LIKE '%CREATE OR REPLACE FUNCTION%')
              THEN 'ok (' || jsonb_array_length(j->'funcoes') || ' funcoes)' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 12 ----------------
  n := n + 1;
  SELECT sum((x->>'linhas')::bigint) INTO v_n FROM jsonb_array_elements(j->'tabelas') x;
  res := res || lpad(n::text,2) || ' a conta das linhas bate com a soma das tabelas: '
      || CASE WHEN v_n = v_bk.linhas THEN 'ok (' || v_n || ')'
              ELSE 'FALHOU (' || v_n || ' x ' || v_bk.linhas || ')' END || E'\n';

  -- ---------------- 13 ----------------
  n := n + 1;
  res := res || lpad(n::text,2) || ' ficou registrado no caderno dos backups: '
      || CASE WHEN EXISTS (SELECT 1 FROM public.crm_atend_backups b
                            WHERE b.id = v_bk.backup_id AND b.md5_geral = v_bk.md5_geral
                              AND b.status = 'GERADO')
              THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 14 ----------------
  n := n + 1;
  SELECT * INTO v_bk2 FROM public.crm_atend_backup_exportar();
  res := res || lpad(n::text,2) || ' dois backups do mesmo conteudo dao a mesma impressao digital: '
      || CASE WHEN v_bk2.md5_geral = v_bk.md5_geral THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 15 ----------------
  n := n + 1;
  res := res || lpad(n::text,2) || ' e sao dois registros diferentes no caderno: '
      || CASE WHEN v_bk2.backup_id <> v_bk.backup_id THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 16 ----------------
  n := n + 1;
  INSERT INTO public.crm_atend_mensagens (empresa_id, ticket_id, direcao, tipo, texto, entrega, por_ia)
  VALUES (EMP, v_ticket, 'SAIDA', 'TEXTO', 'mudou alguma coisa', 'PENDENTE', false);
  SELECT * INTO v_bk2 FROM public.crm_atend_backup_exportar();
  res := res || lpad(n::text,2) || ' mudou o conteudo, muda a impressao digital: '
      || CASE WHEN v_bk2.md5_geral <> v_bk.md5_geral THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 17 ----------------
  n := n + 1;
  res := res || lpad(n::text,2) || ' o site nao tem permissao de gerar backup: '
      || CASE WHEN NOT has_function_privilege('crm_vendas_runtime',
                     'public.crm_atend_backup_exportar()', 'EXECUTE')
              THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 18 ----------------
  n := n + 1;
  res := res || lpad(n::text,2) || ' o site nao enxerga o caderno dos backups: '
      || CASE WHEN NOT has_table_privilege('crm_vendas_runtime', 'public.crm_atend_backups', 'SELECT')
              THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 19 ----------------
  n := n + 1;
  j := public.crm_atend_backup_situacao();
  res := res || lpad(n::text,2) || ' da para perguntar como esta o backup: '
      || CASE WHEN (j->>'ok')::boolean AND (j->>'ultimo_tentado') IS NOT NULL
              THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 20 ----------------
  n := n + 1;
  res := res || lpad(n::text,2) || ' enquanto nada chegou no Drive, ele avisa que nao esta em dia: '
      || CASE WHEN (j->>'em_dia')::boolean IS FALSE THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 21 ----------------
  n := n + 1;
  UPDATE public.crm_atend_backups
     SET status = 'SALVO_NO_DRIVE', arquivo_id = 'id-de-mentira', bytes = 1234
   WHERE id = v_bk.backup_id;
  j := public.crm_atend_backup_situacao();
  res := res || lpad(n::text,2) || ' depois que o arquivo chega no Drive, ele fica em dia: '
      || CASE WHEN (j->>'em_dia')::boolean AND (j->>'guardados')::int = 1
              THEN 'ok' ELSE 'FALHOU' END || E'\n';

  -- ---------------- 22 ----------------
  n := n + 1;
  v_txt := v_bk.conteudo;
  res := res || lpad(n::text,2) || ' o arquivo inteiro e um texto so, pronto para compactar e subir: '
      || CASE WHEN length(v_txt) > 500 AND left(v_txt,1) = '{' AND right(v_txt,1) = '}'
              THEN 'ok (' || length(v_txt) || ' caracteres)' ELSE 'FALHOU' END || E'\n';

  -- ---------------- desfazer ----------------
  DELETE FROM public.crm_atend_mensagens WHERE ticket_id = v_ticket;
  DELETE FROM public.crm_atend_tickets WHERE id = v_ticket;
  DELETE FROM public.crm_atend_contador WHERE empresa_id = EMP;
  DELETE FROM public.crm_atend_canais WHERE phone_number_id = '900000000001';
  DELETE FROM public.crm_atend_config WHERE empresa_id = EMP;
  DELETE FROM public.crm_atend_setores WHERE id = v_setor;
  DELETE FROM public.crm_atend_backups WHERE id IN (v_bk.backup_id, v_bk2.backup_id);
  DELETE FROM public.crm_atend_backups WHERE arquivo_nome LIKE 'crm-atendimento-backup-%'
     AND gerado_em > now() - interval '5 minutes';

  res := res || CASE WHEN position('FALHOU' IN res) = 0
                     THEN '==> ' || n || ' de ' || n || ' passaram.'
                     ELSE '==> TEM COISA FALHANDO.' END;
  RETURN res;
END $fn$;

REVOKE ALL ON FUNCTION public.crm_atend_autoteste5() FROM PUBLIC;
