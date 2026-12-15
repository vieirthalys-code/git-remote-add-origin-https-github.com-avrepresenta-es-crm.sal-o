-- ================================================================
-- Ensaio das fases 6 e 7 e da volta do backup.
--
-- Manda e recebe arquivo, usa modelo aprovado pela Meta, confere quem
-- pode baixar o que, e no fim esvazia a Central e traz tudo de volta do
-- backup para ver se bate. Quem chama e que desfaz tudo:
--
--   DO $x$ BEGIN RAISE EXCEPTION 'PROVA %', public.crm_atend_autoteste6(); END $x$;
--
-- Nao fica disponivel para o site; so o dono do banco roda.
-- ================================================================
CREATE OR REPLACE FUNCTION public.crm_atend_autoteste6()
RETURNS text
LANGUAGE plpgsql
VOLATILE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  res text := ''; n int := 0;
  EMP uuid; v_adm uuid;
  v_atd uuid := gen_random_uuid();
  v_fora uuid := gen_random_uuid();
  tk_adm  text := encode(gen_random_bytes(32),'hex');
  tk_fora text := encode(gen_random_bytes(32),'hex');
  v_setor uuid; v_tk uuid; v_msg uuid; v_etq uuid;
  v_arq uuid; v_arq2 uuid;
  r jsonb; j jsonb;
  BIN   constant bytea := '\x89504e470d0a1a0a0000000d49484452'::bytea;  -- comecinho de um PNG
  B64   text;
  v_sha text; v_n bigint; v_txt text; v_bk record;
  v_antes jsonb; v_depois jsonb; v_iguais int := 0; v_difs text := '';
  v_tabelas int; v_ok boolean;
BEGIN
  PERFORM set_config('TimeZone', 'UTC', true);
  B64 := encode(BIN, 'base64');

  SELECT u.empresa_id, u.auth_user_id INTO EMP, v_adm
    FROM public.crm_usuarios u JOIN public.crm_empresas e ON e.id = u.empresa_id
   WHERE u.ativo IS TRUE AND upper(u.perfil) = 'ADMIN' AND u.auth_user_id IS NOT NULL
   ORDER BY u.id LIMIT 1;
  IF EMP IS NULL THEN RETURN 'FALHOU: sem empresa com administrador ativo.'; END IF;

  -- ---------------- semear ----------------
  INSERT INTO public.crm_usuarios (auth_user_id, empresa_id, email, perfil, ativo)
  VALUES (v_fora, EMP, 'ensaio6.defora@teste.local', 'operador', true);
  INSERT INTO public.crm_sessoes (empresa_id, auth_user_id, token_hash, expira_em)
  VALUES (EMP, v_adm,  digest(tk_adm,'sha256'),  now() + interval '1 hour'),
         (EMP, v_fora, digest(tk_fora,'sha256'), now() + interval '1 hour');
  INSERT INTO public.crm_atend_equipe (empresa_id, usuario_id, nome, papel, ativo, disponivel)
  VALUES (EMP, v_fora, 'Gente de outro setor', 'ATENDENTE', true, true);

  INSERT INTO public.crm_atend_setores (empresa_id, nome, descricao, sigiloso, ativo, ordem)
  VALUES (EMP, 'Protocolo (ensaio 6)', 'apagar', false, true, 0) RETURNING id INTO v_setor;
  INSERT INTO public.crm_atend_canais (empresa_id, slot, phone_number_id, numero, nome, setor_padrao_id, ativo)
  VALUES (EMP, 1, '900000000006', '5515900000006', 'Ensaio 6', v_setor, true);
  INSERT INTO public.crm_atend_tickets (empresa_id, canal_slot, numero_cliente, nome_cliente,
                                        protocolo, status, setor_id, ia_ativa)
  VALUES (EMP, 1, '5515900006666', 'Cidadao do ensaio 6', '2026-900006', 'NA_FILA', v_setor, false)
  RETURNING id INTO v_tk;
  INSERT INTO public.crm_atend_mensagens (empresa_id, ticket_id, direcao, tipo, texto, entrega)
  VALUES (EMP, v_tk, 'ENTRADA', 'IMAGEM', NULL, 'ENTREGUE') RETURNING id INTO v_msg;
  INSERT INTO public.crm_atend_etiquetas (empresa_id, nome, cor, ativo)
  VALUES (EMP, 'Ensaio 6', '#112233', true) RETURNING id INTO v_etq;

  -- ================= ARQUIVOS QUE CHEGAM =================
  n := n+1;
  r := public.crm_atend_arquivo_guardar(jsonb_build_object(
         'mensagem_id', v_msg, 'b64', B64, 'nome', 'foto-do-buraco.png',
         'mime', 'image/png', 'wa_media_id', 'wamid.MEDIA.1'));
  v_arq := NULLIF(r->>'arquivo_id','')::uuid;
  res := res || lpad(n::text,2) || ' arquivo que chega e guardado: '
      || CASE WHEN coalesce((r->>'ok')::boolean,false) AND v_arq IS NOT NULL
              THEN 'ok' ELSE 'FALHOU ' || r::text END || E'\n';

  n := n+1;
  SELECT a.sha256 INTO v_sha FROM public.crm_atend_arquivos a WHERE a.id = v_arq;
  res := res || lpad(n::text,2) || ' a impressao digital confere: '
      || CASE WHEN v_sha = encode(sha256(BIN),'hex') THEN 'ok (' || left(v_sha,12) || '...)'
              ELSE 'FALHOU' END || E'\n';

  n := n+1;
  SELECT (m.midia_nome = 'foto-do-buraco.png' AND m.midia_mime = 'image/png'
          AND m.midia_bytes = length(BIN) AND m.midia_url = v_arq::text)
    INTO v_ok FROM public.crm_atend_mensagens m WHERE m.id = v_msg;
  res := res || lpad(n::text,2) || ' a conversa passa a mostrar nome, tipo e tamanho: '
      || CASE WHEN v_ok THEN 'ok' ELSE 'FALHOU' END || E'\n';

  n := n+1;
  r := public.crm_atend_arquivo_guardar(jsonb_build_object('mensagem_id', v_msg, 'b64', ''));
  res := res || lpad(n::text,2) || ' arquivo vazio e recusado: '
      || CASE WHEN (r->>'erro') IN ('ARQUIVO_VAZIO','ARQUIVO_INVALIDO') THEN 'ok (' || (r->>'erro') || ')'
              ELSE 'FALHOU ' || r::text END || E'\n';

  n := n+1;
  r := public.crm_atend_arquivo_guardar(jsonb_build_object(
         'mensagem_id', v_msg, 'b64', encode(repeat('a', 26214401)::bytea, 'base64'),
         'nome', 'grande.bin'));
  res := res || lpad(n::text,2) || ' arquivo acima de 25 MB e recusado: '
      || CASE WHEN (r->>'erro') = 'ARQUIVO_GRANDE_DEMAIS' THEN 'ok'
              ELSE 'FALHOU ' || left(r::text,80) END || E'\n';

  n := n+1;
  r := public.crm_atend_arquivo_guardar(jsonb_build_object(
         'mensagem_id', v_msg, 'b64', 'isto nao e base64 !!!! %%%%', 'nome', 'torto.bin'));
  res := res || lpad(n::text,2) || ' base64 estragado e recusado: '
      || CASE WHEN (r->>'erro') = 'ARQUIVO_INVALIDO' THEN 'ok'
              ELSE 'FALHOU ' || left(r::text,80) END || E'\n';

  -- ================= ARQUIVOS QUE SAEM =================
  n := n+1;
  r := public.crm_atend_envio_detalhe(jsonb_build_object('mensagem_id', v_msg));
  res := res || lpad(n::text,2) || ' o disparo recebe o arquivo em base64, igualzinho: '
      || CASE WHEN decode(r->'arquivo'->>'b64','base64') = BIN THEN 'ok'
              ELSE 'FALHOU ' || left(r::text,120) END || E'\n';

  n := n+1;
  r := public.crm_atend_arquivo_na_meta(jsonb_build_object(
         'arquivo_id', v_arq, 'wa_media_id', '1234567890'));
  SELECT a.wa_media_id INTO v_txt FROM public.crm_atend_arquivos a WHERE a.id = v_arq;
  res := res || lpad(n::text,2) || ' o numero que a Meta devolveu fica guardado: '
      || CASE WHEN v_txt = '1234567890' THEN 'ok' ELSE 'FALHOU ' || coalesce(v_txt,'nulo') END || E'\n';

  -- responder com anexo, pela tela
  n := n+1;
  r := public.crm_atend_api(EMP, tk_adm, 'responder', jsonb_build_object(
         'ticket_id', v_tk, 'texto', 'Segue o documento.',
         'arquivo_b64', B64, 'arquivo_nome', 'parecer.pdf',
         'arquivo_mime', 'application/pdf'));
  v_arq2 := NULLIF(r->>'arquivo_id','')::uuid;
  SELECT m.tipo INTO v_txt FROM public.crm_atend_mensagens m WHERE m.id = (r->>'mensagem_id')::uuid;
  res := res || lpad(n::text,2) || ' a tela responde com anexo e o tipo sai do mime: '
      || CASE WHEN v_arq2 IS NOT NULL AND v_txt = 'DOCUMENTO' THEN 'ok (DOCUMENTO)'
              ELSE 'FALHOU ' || coalesce(v_txt,'?') || ' ' || left(r::text,80) END || E'\n';

  n := n+1;
  r := public.crm_atend_robo_api('para_enviar', jsonb_build_object('limite', 20));
  res := res || lpad(n::text,2) || ' a fila de envio leva a ficha do arquivo: '
      || CASE WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(r->'itens') x
                            WHERE x->>'arquivo_id' = v_arq2::text
                              AND x->>'midia_nome' = 'parecer.pdf'
                              AND (x->>'arquivo_bytes')::int = length(BIN))
              THEN 'ok' ELSE 'FALHOU ' || left(r::text,200) END || E'\n';

  -- ================= QUEM PODE BAIXAR =================
  n := n+1;
  r := public.crm_atend_api(EMP, tk_adm, 'arquivo', jsonb_build_object('arquivo_id', v_arq));
  res := res || lpad(n::text,2) || ' a tela baixa o arquivo inteiro: '
      || CASE WHEN decode(r->>'conteudo_b64','base64') = BIN AND (r->>'nome') = 'foto-do-buraco.png'
              THEN 'ok' ELSE 'FALHOU ' || left(r::text,120) END || E'\n';

  n := n+1;
  r := public.crm_atend_api(EMP, tk_fora, 'arquivo', jsonb_build_object('arquivo_id', v_arq));
  res := res || lpad(n::text,2) || ' quem nao e do setor nao baixa: '
      || CASE WHEN (r->>'erro') = 'SEM_ACESSO_AO_SETOR' THEN 'ok'
              ELSE 'FALHOU ' || left(r::text,120) END || E'\n';

  n := n+1;
  SELECT count(*) INTO v_n FROM public.crm_atend_auditoria
   WHERE empresa_id = EMP AND acao = 'ARQUIVO_BAIXADO' AND alvo_id = v_arq::text;
  res := res || lpad(n::text,2) || ' a baixa fica registrada no livro: '
      || CASE WHEN v_n = 1 THEN 'ok' ELSE 'FALHOU (' || v_n || ')' END || E'\n';

  n := n+1;
  r := public.crm_atend_api(EMP, tk_adm, 'arquivo', jsonb_build_object('arquivo_id', gen_random_uuid()));
  res := res || lpad(n::text,2) || ' arquivo que nao existe da recado claro: '
      || CASE WHEN (r->>'erro') = 'ARQUIVO_NAO_ENCONTRADO' THEN 'ok'
              ELSE 'FALHOU ' || left(r::text,80) END || E'\n';

  n := n+1;
  SELECT * INTO r FROM (SELECT to_jsonb(x) FROM public.crm_atend_arquivos_exportar(
         jsonb_build_object('empresa_id', EMP)) x) y;
  res := res || lpad(n::text,2) || ' a exportacao completa leva os bytes: '
      || CASE WHEN (r->>'arquivos')::int >= 2
                   AND position(encode(BIN,'base64') in coalesce(r->>'conteudo','')) > 0
              THEN 'ok (' || (r->>'arquivos') || ' arquivos, ' || (r->>'bytes') || ' bytes)'
              ELSE 'FALHOU ' || left(r::text,120) END || E'\n';

  n := n+1;
  SELECT count(*) INTO v_n FROM information_schema.role_table_grants
   WHERE table_schema = 'public' AND table_name = 'crm_atend_arquivos'
     AND grantee = 'crm_vendas_runtime';
  res := res || lpad(n::text,2) || ' o site nao tem permissao direta na tabela de arquivos: '
      || CASE WHEN v_n = 0 THEN 'ok' ELSE 'FALHOU (' || v_n || ' permissoes)' END || E'\n';

  -- ================= MODELOS DA META =================
  n := n+1;
  r := public.crm_atend_modelos_guardar(jsonb_build_object(
    'empresa_id', EMP,
    'modelos', jsonb_build_array(
      jsonb_build_object('name','aviso_protocolo','language','pt_BR','status','APPROVED',
        'category','UTILITY','id','111',
        'components', jsonb_build_array(
          jsonb_build_object('type','HEADER','text','Camara Municipal'),
          jsonb_build_object('type','BODY','text','Ola {{1}}, seu protocolo {{2}} foi respondido.'),
          jsonb_build_object('type','FOOTER','text','Nao responda esta mensagem.'))),
      jsonb_build_object('name','promo_qualquer','language','pt_BR','status','REJECTED',
        'category','MARKETING',
        'components', jsonb_build_array(
          jsonb_build_object('type','BODY','text','Texto que a Meta recusou.'))))));
  res := res || lpad(n::text,2) || ' os modelos da Meta sao guardados: '
      || CASE WHEN (r->>'guardados')::int = 2 AND (r->>'aprovados')::int = 1
              THEN 'ok (2 vieram, 1 aprovado)' ELSE 'FALHOU ' || r::text END || E'\n';

  n := n+1;
  SELECT m.variaveis, m.cabecalho, m.rodape, m.situacao INTO v_n, v_txt, v_sha, v_difs
    FROM public.crm_atend_modelos m
   WHERE m.empresa_id = EMP AND m.nome = 'aviso_protocolo';
  res := res || lpad(n::text,2) || ' conta as lacunas e separa cabecalho e rodape: '
      || CASE WHEN v_n = 2 AND v_txt = 'Camara Municipal'
                   AND v_sha = 'Nao responda esta mensagem.' AND v_difs = 'APROVADO'
              THEN 'ok (2 lacunas)' ELSE 'FALHOU (' || v_n || ', ' || coalesce(v_difs,'?') || ')' END || E'\n';
  v_difs := '';

  n := n+1;
  r := public.crm_atend_api(EMP, tk_adm, 'modelos');
  res := res || lpad(n::text,2) || ' a tela so ve modelo aprovado: '
      || CASE WHEN jsonb_array_length(r->'itens') = 1
                   AND (r->'itens'->0->>'nome') = 'aviso_protocolo'
              THEN 'ok' ELSE 'FALHOU ' || left(r::text,150) END || E'\n';

  n := n+1;
  r := public.crm_atend_modelo_montar(jsonb_build_object(
         'empresa_id', EMP, 'nome', 'aviso_protocolo',
         'valores', jsonb_build_array('Maria', '2026-900006')));
  res := res || lpad(n::text,2) || ' o modelo e preenchido com os dados certos: '
      || CASE WHEN (r->>'texto') = 'Ola Maria, seu protocolo 2026-900006 foi respondido.'
              THEN 'ok' ELSE 'FALHOU ' || left(r::text,150) END || E'\n';

  n := n+1;
  res := res || lpad(n::text,2) || ' os componentes vao no formato que a Meta espera: '
      || CASE WHEN (r->'componentes'->0->>'type') = 'body'
                   AND (r->'componentes'->0->'parameters'->1->>'text') = '2026-900006'
              THEN 'ok' ELSE 'FALHOU ' || left((r->'componentes')::text,150) END || E'\n';

  n := n+1;
  r := public.crm_atend_modelo_montar(jsonb_build_object(
         'empresa_id', EMP, 'nome', 'promo_qualquer', 'valores', '[]'::jsonb));
  res := res || lpad(n::text,2) || ' modelo que a Meta recusou nao sai: '
      || CASE WHEN (r->>'erro') = 'MODELO_NAO_APROVADO' THEN 'ok' ELSE 'FALHOU ' || r::text END || E'\n';

  n := n+1;
  r := public.crm_atend_modelo_montar(jsonb_build_object(
         'empresa_id', EMP, 'nome', 'aviso_protocolo', 'valores', jsonb_build_array('Maria')));
  res := res || lpad(n::text,2) || ' modelo com lacuna faltando nao sai: '
      || CASE WHEN (r->>'erro') = 'FALTA_PREENCHER' AND (r->>'pede')::int = 2
              THEN 'ok' ELSE 'FALHOU ' || r::text END || E'\n';

  n := n+1;
  r := public.crm_atend_api(EMP, tk_adm, 'responder', jsonb_build_object(
         'ticket_id', v_tk, 'modelo_nome', 'aviso_protocolo',
         'modelo_valores', jsonb_build_array('Joao', '2026-900006')));
  SELECT m.tipo, m.texto, m.modelo_nome, m.modelo_dados INTO v_txt, v_sha, v_difs, j
    FROM public.crm_atend_mensagens m WHERE m.id = (r->>'mensagem_id')::uuid;
  res := res || lpad(n::text,2) || ' responder por modelo grava o texto pronto: '
      || CASE WHEN v_txt = 'MODELO' AND v_sha = 'Ola Joao, seu protocolo 2026-900006 foi respondido.'
                   AND v_difs = 'aviso_protocolo'
                   AND (j->'componentes'->0->'parameters'->0->>'text') = 'Joao'
              THEN 'ok' ELSE 'FALHOU ' || coalesce(v_txt,'?') || ' / ' || coalesce(v_sha,'?') END || E'\n';
  v_difs := '';

  n := n+1;
  r := public.crm_atend_api(EMP, tk_adm, 'responder', jsonb_build_object(
         'ticket_id', v_tk, 'modelo_nome', 'nao_existe_esse_modelo',
         'modelo_valores', '[]'::jsonb));
  res := res || lpad(n::text,2) || ' modelo inventado nao vira mensagem: '
      || CASE WHEN (r->>'erro') = 'MODELO_NAO_ENCONTRADO' THEN 'ok' ELSE 'FALHOU ' || r::text END || E'\n';

  n := n+1;
  r := public.crm_atend_modelos_guardar(jsonb_build_object('empresa_id', EMP,
    'modelos', jsonb_build_array(jsonb_build_object('name','outro_qualquer','language','pt_BR',
      'status','APPROVED','components', jsonb_build_array(
        jsonb_build_object('type','BODY','text','sem lacuna nenhuma'))))));
  SELECT m.situacao INTO v_txt FROM public.crm_atend_modelos m
   WHERE m.empresa_id = EMP AND m.nome = 'aviso_protocolo';
  res := res || lpad(n::text,2) || ' modelo que sumiu da Meta fica pausado, nao some: '
      || CASE WHEN v_txt = 'PAUSADO' THEN 'ok' ELSE 'FALHOU (' || coalesce(v_txt,'sumiu') || ')' END || E'\n';

  -- ================= O ROBO MANDANDO ARQUIVO =================
  n := n+1;
  r := public.crm_atend_robo_api('falar', jsonb_build_object(
         'ticket_id', v_tk, 'texto', 'Olha a foto do produto.',
         'arquivo_id', v_arq, 'por_ia', 'true'));
  SELECT m.tipo, m.midia_url, m.midia_nome INTO v_txt, v_sha, v_difs
    FROM public.crm_atend_mensagens m WHERE m.id = (r->>'mensagem_id')::uuid;
  res := res || lpad(n::text,2) || ' o robo manda arquivo que ja esta guardado: '
      || CASE WHEN v_txt = 'IMAGEM' AND v_sha = v_arq::text AND v_difs = 'foto-do-buraco.png'
              THEN 'ok' ELSE 'FALHOU ' || coalesce(v_txt,'?') || ' ' || left(r::text,80) END || E'\n';
  v_difs := '';

  n := n+1;
  r := public.crm_atend_robo_api('falar', jsonb_build_object(
         'ticket_id', v_tk, 'texto', 'oi', 'arquivo_id', gen_random_uuid()));
  res := res || lpad(n::text,2) || ' o robo nao manda arquivo de outra empresa: '
      || CASE WHEN (r->>'erro') = 'ARQUIVO_NAO_ENCONTRADO' THEN 'ok' ELSE 'FALHOU ' || r::text END || E'\n';

  -- ================= FILTRO POR ETIQUETA =================
  INSERT INTO public.crm_atend_ticket_etiquetas (empresa_id, ticket_id, etiqueta_id, posto_por)
  VALUES (EMP, v_tk, v_etq, v_adm) ON CONFLICT DO NOTHING;

  n := n+1;
  r := public.crm_atend_api(EMP, tk_adm, 'tickets', jsonb_build_object('etiqueta_id', v_etq));
  res := res || lpad(n::text,2) || ' a busca filtra por etiqueta: '
      || CASE WHEN jsonb_array_length(r->'itens') = 1 AND (r->'itens'->0->>'id') = v_tk::text
              THEN 'ok' ELSE 'FALHOU ' || left(r::text,150) END || E'\n';

  n := n+1;
  r := public.crm_atend_api(EMP, tk_adm, 'tickets', jsonb_build_object('etiqueta_id', gen_random_uuid()));
  res := res || lpad(n::text,2) || ' etiqueta sem ninguem nao traz atendimento: '
      || CASE WHEN jsonb_array_length(r->'itens') = 0 THEN 'ok'
              ELSE 'FALHOU ' || left(r::text,150) END || E'\n';

  -- ================= LEVAR TUDO EMBORA =================
  n := n+1;
  r := public.crm_atend_api(EMP, tk_adm, 'exportar', jsonb_build_object('com_arquivos','true'));
  res := res || lpad(n::text,2) || ' a exportacao completa sai em formato aberto: '
      || CASE WHEN coalesce((r->>'ok')::boolean,false)
                   AND (r->>'atendimentos_total')::int = 1
                   AND (r->'atendimentos'->0->>'protocolo') = '2026-900006'
                   AND jsonb_array_length(r->'atendimentos'->0->'mensagens') >= 4
              THEN 'ok (1 atendimento, ' || jsonb_array_length(r->'atendimentos'->0->'mensagens') || ' mensagens)'
              ELSE 'FALHOU ' || left(r::text,200) END || E'\n';

  n := n+1;
  res := res || lpad(n::text,2) || ' a exportacao leva os arquivos junto: '
      || CASE WHEN jsonb_array_length(r->'arquivos') = 2
                   AND decode(r->'arquivos'->0->>'conteudo_b64','base64') = BIN
              THEN 'ok (2 arquivos com conteudo)'
              ELSE 'FALHOU ' || left((r->'arquivos')::text,150) END || E'\n';

  n := n+1;
  r := public.crm_atend_api(EMP, tk_adm, 'exportar', '{}'::jsonb);
  res := res || lpad(n::text,2) || ' sem pedir arquivo, a exportacao nao carrega byte a toa: '
      || CASE WHEN jsonb_array_length(r->'arquivos') = 0 AND (r->>'arquivos_total')::int = 2
              THEN 'ok' ELSE 'FALHOU ' || left(r::text,150) END || E'\n';

  n := n+1;
  r := public.crm_atend_api(EMP, tk_fora, 'exportar', '{}'::jsonb);
  res := res || lpad(n::text,2) || ' quem nao e administrador nao leva os dados: '
      || CASE WHEN (r->>'erro') = 'SO_ADMINISTRADOR' THEN 'ok'
              ELSE 'FALHOU ' || left(r::text,120) END || E'\n';

  n := n+1;
  SELECT count(*) INTO v_n FROM public.crm_atend_auditoria
   WHERE empresa_id = EMP AND acao = 'EXPORTACAO_COMPLETA';
  res := res || lpad(n::text,2) || ' quem levou os dados fica no livro: '
      || CASE WHEN v_n = 2 THEN 'ok (2 exportacoes)' ELSE 'FALHOU (' || v_n || ')' END || E'\n';

  -- ================= O BACKUP E A VOLTA DELE =================
  n := n+1;
  SELECT * INTO v_bk FROM public.crm_atend_backup_exportar();
  j := v_bk.conteudo::jsonb;
  res := res || lpad(n::text,2) || ' o backup diario leva a ficha do arquivo, sem os bytes: '
      || CASE WHEN EXISTS (SELECT 1 FROM jsonb_array_elements(j->'tabelas') x
                            WHERE x->>'tabela' = 'crm_atend_arquivos'
                              AND (x->>'linhas')::int = 2
                              AND NOT (x->'dados'->0 ? 'conteudo')
                              AND (x->'dados'->0 ? 'sha256'))
              THEN 'ok' ELSE 'FALHOU' END || E'\n';

  n := n+1;
  res := res || lpad(n::text,2) || ' o tamanho do backup nao estourou com os arquivos: '
      || CASE WHEN length(v_bk.conteudo) < 2000000
              THEN 'ok (' || length(v_bk.conteudo) || ' caracteres)'
              ELSE 'FALHOU (' || length(v_bk.conteudo) || ')' END || E'\n';

  n := n+1;
  r := public.crm_atend_backup_restaurar(j || jsonb_build_object('confirmo','frase errada'));
  SELECT count(*) INTO v_n FROM public.crm_atend_tickets WHERE empresa_id = EMP;
  res := res || lpad(n::text,2) || ' sem a frase exata a volta nao apaga nada: '
      || CASE WHEN (r->>'erro') = 'FALTA_CONFIRMAR' AND v_n > 0 THEN 'ok'
              ELSE 'FALHOU ' || left(r::text,100) END || E'\n';

  -- retrato de como esta tudo, antes de esvaziar
  SELECT jsonb_object_agg(x->>'tabela', jsonb_build_object('linhas', x->>'linhas', 'md5', x->>'md5'))
    INTO v_antes FROM jsonb_array_elements(j->'tabelas') x;
  v_tabelas := jsonb_array_length(j->'tabelas');

  n := n+1;
  TRUNCATE public.crm_atend_mensagens, public.crm_atend_tickets, public.crm_atend_canais,
           public.crm_atend_setores, public.crm_atend_config, public.crm_atend_menu,
           public.crm_atend_equipe, public.crm_atend_etiquetas, public.crm_atend_arquivos,
           public.crm_atend_modelos CASCADE;
  SELECT count(*) INTO v_n FROM public.crm_atend_tickets;
  res := res || lpad(n::text,2) || ' a Central fica mesmo vazia antes da volta: '
      || CASE WHEN v_n = 0 THEN 'ok' ELSE 'FALHOU (' || v_n || ' atendimentos)' END || E'\n';

  n := n+1;
  r := public.crm_atend_backup_restaurar(j || jsonb_build_object('confirmo','APAGAR E VOLTAR O BACKUP'));
  res := res || lpad(n::text,2) || ' o backup volta num banco vazio: '
      || CASE WHEN coalesce((r->>'ok')::boolean,false)
                   AND (r->>'tabelas')::int = v_tabelas
              THEN 'ok (' || (r->>'tabelas') || ' tabelas, ' || (r->>'linhas')
                   || ' linhas, ' || (r->>'voltas') || ' voltas)'
              ELSE 'FALHOU ' || left(r::text,200) END || E'\n';

  -- confere linha por linha, tabela por tabela, comparando a impressao digital
  n := n+1;
  SELECT * INTO v_bk FROM public.crm_atend_backup_exportar();
  SELECT jsonb_object_agg(x->>'tabela', jsonb_build_object('linhas', x->>'linhas', 'md5', x->>'md5'))
    INTO v_depois FROM jsonb_array_elements(v_bk.conteudo::jsonb->'tabelas') x;
  FOR v_txt IN SELECT jsonb_object_keys(v_antes) LOOP
    IF v_antes->v_txt = v_depois->v_txt THEN
      v_iguais := v_iguais + 1;
    ELSE
      v_difs := v_difs || v_txt || ' (antes ' || coalesce((v_antes->v_txt->>'linhas'),'?')
             || ', depois ' || coalesce((v_depois->v_txt->>'linhas'),'?') || ') ';
    END IF;
  END LOOP;
  res := res || lpad(n::text,2) || ' depois da volta cada tabela esta identica: '
      || CASE WHEN v_difs = '' THEN 'ok (' || v_iguais || ' de ' || v_tabelas || ' tabelas conferidas)'
              ELSE 'FALHOU: ' || v_difs END || E'\n';

  n := n+1;
  SELECT count(*) INTO v_n FROM public.crm_atend_arquivos WHERE conteudo IS NULL;
  res := res || lpad(n::text,2) || ' a volta avisa que os bytes vem da exportacao completa: '
      || CASE WHEN v_n = 2 AND (r->>'arquivos_sem_conteudo')::int = 2
                   AND coalesce(r->>'aviso','') <> ''
              THEN 'ok' ELSE 'FALHOU (' || v_n || ' / ' || coalesce(r->>'arquivos_sem_conteudo','?') || ')' END || E'\n';

  n := n+1;
  SELECT count(*) INTO v_n FROM public.crm_atend_modelos
   WHERE empresa_id = EMP AND nome = 'aviso_protocolo';
  res := res || lpad(n::text,2) || ' os modelos tambem voltaram: '
      || CASE WHEN v_n = 1 THEN 'ok' ELSE 'FALHOU (' || v_n || ')' END || E'\n';

  -- ---------------- resultado ----------------
  SELECT count(*) INTO v_n FROM regexp_matches(res, 'FALHOU', 'g');
  res := res || E'\n' || (n - v_n) || ' de ' || n || ' passaram';
  IF v_n > 0 THEN res := res || ' -- ' || v_n || ' FALHARAM'; END IF;
  RETURN E'\n' || res;
END
$fn$;

REVOKE ALL ON FUNCTION public.crm_atend_autoteste6() FROM PUBLIC;
