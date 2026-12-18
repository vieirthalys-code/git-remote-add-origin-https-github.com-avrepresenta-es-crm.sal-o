-- Os pedidos que chegam pelo site aparecem dentro do CRM de Vendas.
--
-- Na pagina Produtos e servicos, o botao "Pedidos do site" lista os pedidos
-- mais novos primeiro, com cada peca (foto, cor, tamanho, quantidade) e o
-- link do pedido com as fotos, o mesmo que foi no WhatsApp da loja.
--
-- Duas partes:
--   1) crm_catalogo_pedidos_api: so le. Qualquer pessoa logada na empresa
--      pode ver (quem separa a peca nem sempre e o administrador).
--   2) um desvio em crm_estoque_escalavel_api, a porta que o CRM ja usa, do
--      mesmo jeito do 07: acha uma ancora que casa EXATAMENTE UMA VEZ, poe a
--      linha nova antes dela, e so grava se tudo bater.
--
-- Para desfazer: 09-pedidos-no-crm-desfazer.sql.

BEGIN;

CREATE OR REPLACE FUNCTION public.crm_catalogo_pedidos_api(p_empresa uuid, p_token text, p_dados jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_acao   TEXT := COALESCE(p_dados->>'acao', '');
  v_login  BOOLEAN := FALSE;
  v_lista  JSONB;
  v_loja   RECORD;
BEGIN
  IF p_empresa IS NULL OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'DADOS_INVALIDOS');
  END IF;

  -- A mesma conferencia de sessao da tela da loja (06-loja-no-crm.sql).
  SELECT COUNT(*) > 0 INTO v_login
    FROM public.crm_sessoes s
    JOIN public.crm_usuarios u
      ON u.empresa_id = s.empresa_id AND u.auth_user_id = s.auth_user_id
    JOIN public.crm_empresas e ON e.id = s.empresa_id
   WHERE s.empresa_id = p_empresa
     AND s.token_hash = digest(COALESCE(p_token, ''), 'sha256')
     AND s.expira_em > now() AND s.revogada = FALSE
     AND u.ativo = TRUE AND e.ativo = TRUE;

  IF NOT v_login OR NOT public.crm_av_acesso_liberado(p_empresa) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'NAO_AUTORIZADO');
  END IF;

  IF v_acao = 'pedidos_listar' THEN
    SELECT l.slug, l.publicado INTO v_loja
      FROM public.crm_catalogo_lojas l WHERE l.empresa_id = p_empresa;

    SELECT COALESCE(jsonb_agg(q.pedido ORDER BY q.criado_em DESC), '[]'::jsonb) INTO v_lista
      FROM (
        SELECT i.criado_em,
               jsonb_build_object(
                 'codigo',    i.codigo_link,
                 'criado_em', i.criado_em,
                 'total',     i.total,
                 'pecas',     (SELECT COALESCE(SUM(t.quantidade), 0)
                                 FROM public.crm_catalogo_intencao_itens t WHERE t.intencao_id = i.id),
                 'itens',     (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                                        'produto_id', t.produto_id,
                                        'nome',       t.nome,
                                        'cor',        t.cor,
                                        'tamanho',    t.tamanho,
                                        'quantidade', t.quantidade,
                                        'subtotal',   t.subtotal) ORDER BY t.linha), '[]'::jsonb)
                                 FROM public.crm_catalogo_intencao_itens t WHERE t.intencao_id = i.id)
               ) AS pedido
          FROM public.crm_catalogo_intencoes i
         WHERE i.empresa_id = p_empresa
         ORDER BY i.criado_em DESC
         LIMIT 60
      ) q;

    RETURN jsonb_build_object(
      'ok', true,
      'tem_loja', v_loja.slug IS NOT NULL,
      'loja_publicada', COALESCE(v_loja.publicado, false),
      'pedidos', v_lista
    );
  END IF;

  RETURN jsonb_build_object('ok', false, 'erro', 'ACAO_DESCONHECIDA');
END;
$fn$;

REVOKE ALL ON FUNCTION public.crm_catalogo_pedidos_api(uuid, text, jsonb) FROM PUBLIC;

-- O desvio na porta do CRM.
DO $desvio$
DECLARE
  v_def  TEXT;
  v_novo TEXT;
  v_anc  TEXT := E' IF v_acao=''ajustar_saldo'' THEN\n';
  v_add  TEXT := E' IF v_acao = ''pedidos_listar'' THEN\n RETURN public.crm_catalogo_pedidos_api(p_empresa,p_token,p_dados);\n END IF;\n';
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'crm_estoque_escalavel_api';

  IF v_def IS NULL THEN
    RAISE EXCEPTION 'PAROU: nao achei crm_estoque_escalavel_api';
  END IF;

  IF position(v_add in v_def) > 0 THEN
    RAISE NOTICE 'o desvio ja estava la; nada a fazer';
    RETURN;
  END IF;

  IF (length(v_def) - length(replace(v_def, v_anc, ''))) / length(v_anc) <> 1 THEN
    RAISE EXCEPTION 'PAROU: a ancora casou % vez(es), nao gravei nada',
      (length(v_def) - length(replace(v_def, v_anc, ''))) / length(v_anc);
  END IF;

  v_novo := replace(v_def, v_anc, v_add || v_anc);

  IF position('crm_catalogo_pedidos_api' in v_novo) = 0 THEN
    RAISE EXCEPTION 'PAROU: a troca nao entrou';
  END IF;

  EXECUTE v_novo;
  RAISE NOTICE 'desvio ligado: % -> % caracteres', length(v_def), length(v_novo);
END
$desvio$;

COMMIT;
