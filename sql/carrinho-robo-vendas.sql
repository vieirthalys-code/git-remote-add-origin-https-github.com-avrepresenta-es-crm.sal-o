-- =====================================================================
-- SISTEMA DE REGISTROS DO ROBO DE VENDAS  (pedido acumulado por conversa)
-- Banco: Cloudfy / infra possessivebull / schema public
--
-- O QUE RESOLVE
-- Hoje o robo guarda as mensagens (crm_vendas_wa_eventos e
-- crm_monitor_mensagens) mas NAO guarda o pedido em construcao:
--   . crm_vendas_wa_checkout  guarda UM produto por telefone
--   . crm_vendas_wa_pedidos_rascunho  existe mas ninguem escreve nela
--   . crm_vendas_wa_reservar_no_crm  cria UM pedido por item e esta orfa
-- Resultado: se o cliente escolhe 3 sapatos, 4 blusas e 5 perfumes,
-- nada soma e nada e confirmado no final.
--
-- Este script cria o carrinho por conversa: uma linha por produto e
-- variacao, quantidade acumulada, e um resumo pronto para o robo ler
-- em voz alta no fechamento.
--
-- SEGURANCA
-- . so cria coisas novas, nao altera nem apaga nada existente
-- . mesma tranca das outras funcoes: empresa ativa, instancia ativa,
--   plano liberado e IA ligada. Sem isso a funcao recusa
-- . nao envia mensagem, nao reserva estoque, nao confirma pagamento
-- . reversivel: ver o bloco COMO DESFAZER no fim do arquivo
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TABELA
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_vendas_wa_carrinho_itens (
  id             bigserial PRIMARY KEY,
  empresa_id     uuid        NOT NULL,
  instancia      text        NOT NULL,
  telefone       text        NOT NULL,
  produto_id     uuid        NOT NULL,
  variacao_chave text        NOT NULL DEFAULT '',
  produto_nome   text        NOT NULL DEFAULT '',
  sku            text        NOT NULL DEFAULT '',
  quantidade     integer     NOT NULL CHECK (quantidade BETWEEN 1 AND 1000),
  preco_unitario numeric(14,2) NOT NULL DEFAULT 0,
  message_id     text        NOT NULL DEFAULT '',
  adicionado_em  timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS crm_vendas_wa_carrinho_itens_uq
  ON public.crm_vendas_wa_carrinho_itens
     (empresa_id, instancia, telefone, produto_id, variacao_chave);

CREATE INDEX IF NOT EXISTS crm_vendas_wa_carrinho_itens_conv
  ON public.crm_vendas_wa_carrinho_itens
     (empresa_id, instancia, telefone, atualizado_em DESC);

COMMENT ON TABLE public.crm_vendas_wa_carrinho_itens IS
  'Pedido em construcao por conversa de WhatsApp. Uma linha por produto e variacao. Nao e venda: a venda continua sendo fechada por humano.';

-- ---------------------------------------------------------------------
-- 2. FUNCAO
--    acoes: ADICIONAR  soma a quantidade ao que ja existe
--           DEFINIR    troca a quantidade pelo valor informado
--           REMOVER    tira o item
--           LIMPAR     zera o carrinho da conversa
--           RESUMIR    so le, nao muda nada
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_vendas_wa_carrinho(
  p_empresa    uuid,
  p_instancia  text,
  p_message_id text,
  p_telefone   text,
  p_acao       text,
  p_produto_id text,
  p_quantidade integer,
  p_cor        text,
  p_tamanho    text
) RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_fone          text;
  v_acao          text;
  v_prod          public.crm_estoque_produtos%ROWTYPE;
  v_chave         text := '';
  v_num_variantes integer := 0;
  v_itens         jsonb := '[]'::jsonb;
  v_total_itens   integer := 0;
  v_total_valor   numeric(14,2) := 0;
  v_resumo        text := '';
BEGIN
  v_fone := regexp_replace(
              split_part(split_part(coalesce(p_telefone,''),'@',1),':',1),
              '[^0-9]','','g');
  v_acao := upper(btrim(coalesce(p_acao,'RESUMIR')));

  IF p_empresa IS NULL
     OR coalesce(length(p_instancia),0) NOT BETWEEN 1 AND 160
     OR length(v_fone) NOT BETWEEN 10 AND 20 THEN
    RETURN jsonb_build_object('ok',false,'erro','IDENTIDADE_INVALIDA');
  END IF;

  -- Mesma tranca das outras funcoes do robo.
  IF NOT EXISTS (
    SELECT 1
    FROM public.crm_vendas_wa_instancias i
    JOIN public.crm_empresas e
      ON e.id = i.empresa_id AND e.ativo = TRUE
    WHERE i.empresa_id = p_empresa
      AND i.instancia  = p_instancia
      AND i.ativo
      AND i.plano_liberado
      AND i.ia_ativa
  ) THEN
    RETURN jsonb_build_object('ok',false,'erro','INSTANCIA_NAO_AUTORIZADA');
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(p_empresa::text||'|carrinho|'||p_instancia||'|'||v_fone, 0));

  IF v_acao = 'LIMPAR' THEN
    DELETE FROM public.crm_vendas_wa_carrinho_itens
     WHERE empresa_id = p_empresa
       AND instancia  = p_instancia
       AND telefone   = v_fone;

  ELSIF v_acao IN ('ADICIONAR','DEFINIR','REMOVER') THEN

    IF coalesce(p_produto_id,'') !~
       '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
      RETURN jsonb_build_object('ok',false,'erro','PRODUTO_INVALIDO');
    END IF;

    SELECT * INTO v_prod
      FROM public.crm_estoque_produtos
     WHERE empresa_id = p_empresa
       AND id = p_produto_id::uuid
       AND upper(coalesce(catalogo->>'status','Ativo')) <> 'INATIVO';

    IF NOT FOUND THEN
      RETURN jsonb_build_object('ok',false,'erro','PRODUTO_NAO_ENCONTRADO');
    END IF;

    SELECT count(*) INTO v_num_variantes
      FROM public.crm_estoque_variantes
     WHERE empresa_id = p_empresa AND produto_id = v_prod.id;

    IF v_num_variantes > 0 AND nullif(btrim(coalesce(p_cor,'')),'') IS NOT NULL THEN
      v_chave := lower(btrim(p_cor))||'|'||lower(btrim(coalesce(p_tamanho,'')));
    END IF;

    IF v_acao = 'REMOVER' THEN
      DELETE FROM public.crm_vendas_wa_carrinho_itens
       WHERE empresa_id = p_empresa
         AND instancia  = p_instancia
         AND telefone   = v_fone
         AND produto_id = v_prod.id
         AND variacao_chave = v_chave;
    ELSE
      IF coalesce(p_quantidade,0) NOT BETWEEN 1 AND 1000 THEN
        RETURN jsonb_build_object('ok',false,'erro','QUANTIDADE_INVALIDA');
      END IF;

      INSERT INTO public.crm_vendas_wa_carrinho_itens AS c (
        empresa_id, instancia, telefone, produto_id, variacao_chave,
        produto_nome, sku, quantidade, preco_unitario, message_id
      ) VALUES (
        p_empresa, p_instancia, v_fone, v_prod.id, v_chave,
        left(coalesce(v_prod.nome,''),200), left(coalesce(v_prod.sku,''),80),
        p_quantidade, coalesce(v_prod.preco_venda,0),
        left(coalesce(p_message_id,''),240)
      )
      ON CONFLICT (empresa_id, instancia, telefone, produto_id, variacao_chave)
      DO UPDATE SET
        quantidade     = CASE WHEN v_acao = 'DEFINIR' THEN excluded.quantidade
                              ELSE least(1000, c.quantidade + excluded.quantidade) END,
        preco_unitario = excluded.preco_unitario,
        produto_nome   = excluded.produto_nome,
        message_id     = excluded.message_id,
        atualizado_em  = now();
    END IF;
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
             'produto_id', t.produto_id,
             'nome',       t.produto_nome,
             'variacao',   t.variacao_chave,
             'quantidade', t.quantidade,
             'preco_unitario', t.preco_unitario,
             'subtotal',   round(t.preco_unitario * t.quantidade, 2))
           ORDER BY t.adicionado_em), '[]'::jsonb),
         coalesce(sum(t.quantidade), 0),
         coalesce(round(sum(t.preco_unitario * t.quantidade), 2), 0)
    INTO v_itens, v_total_itens, v_total_valor
    FROM public.crm_vendas_wa_carrinho_itens t
   WHERE t.empresa_id = p_empresa
     AND t.instancia  = p_instancia
     AND t.telefone   = v_fone;

  SELECT coalesce(string_agg(
           t.quantidade::text||' '||t.produto_nome
           || CASE WHEN t.variacao_chave = '' THEN ''
                   ELSE ' '||replace(t.variacao_chave,'|',' ') END,
           ', ' ORDER BY t.adicionado_em), '')
    INTO v_resumo
    FROM public.crm_vendas_wa_carrinho_itens t
   WHERE t.empresa_id = p_empresa
     AND t.instancia  = p_instancia
     AND t.telefone   = v_fone;

  RETURN jsonb_build_object(
    'ok',           true,
    'acao',         v_acao,
    'telefone',     v_fone,
    'itens',        v_itens,
    'total_itens',  v_total_itens,
    'total_valor',  v_total_valor,
    'resumo',       v_resumo
  );
END;
$function$;

COMMENT ON FUNCTION public.crm_vendas_wa_carrinho(uuid,text,text,text,text,text,integer,text,text) IS
  'Monta o pedido acumulado de uma conversa de WhatsApp e devolve o resumo somado para o robo confirmar. Nao vende, nao reserva, nao envia.';

-- ---------------------------------------------------------------------
-- 3. TESTE QUE NAO DEIXA RASTRO
--    liga a instancia, soma tres itens, le o resumo e desfaz tudo.
--    Troque os uuid de produto por produtos reais da empresa.
-- ---------------------------------------------------------------------
-- BEGIN;
--   UPDATE public.crm_vendas_wa_instancias
--      SET ativo = true, plano_liberado = true, ia_ativa = true
--    WHERE instancia = 'Thalys Henrique Paraguai Vieira';
--
--   SELECT public.crm_vendas_wa_carrinho(
--     'b4da100e-1344-47de-a137-10dc041bf3ea','Thalys Henrique Paraguai Vieira',
--     'TESTE1','558981018574@s.whatsapp.net','ADICIONAR',
--     '933787d3-1359-4426-b06d-a7825eab8b7b', 3, '', '');
--
--   SELECT public.crm_vendas_wa_carrinho(
--     'b4da100e-1344-47de-a137-10dc041bf3ea','Thalys Henrique Paraguai Vieira',
--     'TESTE2','558981018574@s.whatsapp.net','ADICIONAR',
--     'fd7f40ec-1ace-42ec-b7c8-74ad46f8622a', 4, '', '');
--
--   SELECT public.crm_vendas_wa_carrinho(
--     'b4da100e-1344-47de-a137-10dc041bf3ea','Thalys Henrique Paraguai Vieira',
--     'TESTE3','558981018574@s.whatsapp.net','ADICIONAR',
--     '4e621dc3-83e4-4fa8-838d-188f4ae70e46', 5, '', '');
--
--   SELECT public.crm_vendas_wa_carrinho(
--     'b4da100e-1344-47de-a137-10dc041bf3ea','Thalys Henrique Paraguai Vieira',
--     'TESTE3','558981018574@s.whatsapp.net','RESUMIR', '', NULL, '', '');
-- ROLLBACK;

-- ---------------------------------------------------------------------
-- 4. COMO DESFAZER
-- ---------------------------------------------------------------------
-- DROP FUNCTION IF EXISTS public.crm_vendas_wa_carrinho(uuid,text,text,text,text,text,integer,text,text);
-- DROP TABLE    IF EXISTS public.crm_vendas_wa_carrinho_itens;
