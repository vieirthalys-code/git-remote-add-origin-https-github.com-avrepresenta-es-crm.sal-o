-- AV Catalogo 360 - parte 2: as duas funcoes que o site usa para fechar pedido.
-- Nada aqui altera funcao que ja existia. crm_estoque_api continua intacta.
-- Desfazer: DROP FUNCTION das duas, no 99-desfazer.sql.

-- A) Conferir a sacola. O site NUNCA decide preco nem estoque: manda os itens
--    e recebe de volta a sacola ja corrigida, com o preco que vale agora.
CREATE OR REPLACE FUNCTION public.crm_catalogo_conferir(p_slug text, p_itens jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $funcao$
DECLARE
  v_loja    RECORD;
  v_empresa UUID;
  v_rec     RECORD;
  v_prod    RECORD;
  v_cor     TEXT;
  v_tam     TEXT;
  v_qvar    NUMERIC;
  v_chave   TEXT;
  v_pedida  NUMERIC;
  v_qtd     NUMERIC;
  v_disp    NUMERIC;
  v_preco   NUMERIC(14,2);
  v_aviso   TEXT;
  v_itens   JSONB := '[]'::jsonb;
  v_total   NUMERIC(14,2) := 0;
  v_fora    INTEGER := 0;
  v_cortado INTEGER := 0;
  v_linhas  INTEGER := 0;
BEGIN
  IF jsonb_typeof(COALESCE(p_itens, '[]'::jsonb)) IS DISTINCT FROM 'array' THEN
    RETURN jsonb_build_object('ok', FALSE, 'erro', 'ITENS_INVALIDOS');
  END IF;

  SELECT l.* INTO v_loja
    FROM public.crm_catalogo_lojas l
   WHERE lower(l.slug) = lower(BTRIM(COALESCE(p_slug, ''))) AND l.publicado = TRUE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'erro', 'LOJA_NAO_ENCONTRADA');
  END IF;
  v_empresa := v_loja.empresa_id;

  FOR v_rec IN SELECT value AS item FROM jsonb_array_elements(p_itens) LOOP
    v_linhas := v_linhas + 1;
    EXIT WHEN v_linhas > 30;
    CONTINUE WHEN jsonb_typeof(v_rec.item) IS DISTINCT FROM 'object';
    CONTINUE WHEN NULLIF(BTRIM(COALESCE(v_rec.item->>'produto_id','')),'') IS NULL;
    CONTINUE WHEN BTRIM(COALESCE(v_rec.item->>'produto_id','')) !~*
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';

    v_chave  := BTRIM(COALESCE(v_rec.item->>'variacao', ''));
    v_pedida := LEAST(99, GREATEST(1, FLOOR(COALESCE(NULLIF(v_rec.item->>'quantidade','')::numeric, 1))));
    v_aviso  := NULL;
    v_cor    := '';
    v_tam    := '';

    SELECT p.id, p.nome, p.quantidade, p.preco_venda, p.catalogo,
           cp.exibir_preco, cp.exibir_disponibilidade,
           (cp.preco_promocional IS NOT NULL
            AND cp.preco_promocional < p.preco_venda
            AND (cp.promo_inicio IS NULL OR cp.promo_inicio <= now())
            AND (cp.promo_fim    IS NULL OR cp.promo_fim    >  now())) AS em_promocao,
           cp.preco_promocional
      INTO v_prod
      FROM public.crm_catalogo_itens cp
      JOIN public.crm_estoque_produtos p
        ON p.id = cp.produto_id AND p.empresa_id = cp.empresa_id
     WHERE cp.empresa_id = v_empresa
       AND cp.produto_id = (BTRIM(v_rec.item->>'produto_id'))::uuid
       AND cp.publicar = TRUE
       AND UPPER(COALESCE(p.catalogo->>'status', 'ATIVO')) <> 'INATIVO';

    IF NOT FOUND THEN
      v_fora := v_fora + 1;
      CONTINUE;
    END IF;

    v_preco := CASE WHEN v_prod.em_promocao THEN v_prod.preco_promocional ELSE v_prod.preco_venda END;

    IF v_chave <> '' THEN
      SELECT v.cor, v.tamanho, v.quantidade
        INTO v_cor, v_tam, v_qvar
        FROM public.crm_estoque_variantes v
       WHERE v.empresa_id = v_empresa AND v.produto_id = v_prod.id AND v.chave = v_chave;
      IF NOT FOUND THEN
        v_fora := v_fora + 1;
        CONTINUE;
      END IF;
      v_disp := GREATEST(0, v_qvar - public.crm_catalogo_reservado(v_empresa, v_prod.id, v_chave));
    ELSE
      v_disp := GREATEST(0, v_prod.quantidade - public.crm_catalogo_reservado(v_empresa, v_prod.id, NULL));
    END IF;

    -- So mexe na quantidade quando a loja mostra disponibilidade. Quem esconde
    -- e porque trabalha sob encomenda: ai quem confirma e a loja na conversa.
    v_qtd := v_pedida;
    IF v_prod.exibir_disponibilidade THEN
      IF v_disp <= 0 THEN
        v_fora := v_fora + 1;
        CONTINUE;
      END IF;
      IF v_pedida > v_disp THEN
        v_qtd := v_disp;
        v_cortado := v_cortado + 1;
        v_aviso := 'Temos ' || trim(to_char(v_disp, 'FM999999999')) || ' por enquanto, ajustei a quantidade.';
      END IF;
    END IF;

    v_total := v_total + CASE WHEN v_prod.exibir_preco THEN ROUND(v_preco * v_qtd, 2) ELSE 0 END;

    v_itens := v_itens || jsonb_build_array(jsonb_build_object(
      'produto_id',  v_prod.id,
      'variacao',    v_chave,
      'cor',         COALESCE(v_cor, ''),
      'tamanho',     COALESCE(v_tam, ''),
      'nome',        v_prod.nome,
      'exibir_preco', v_prod.exibir_preco,
      'preco_unitario', CASE WHEN v_prod.exibir_preco THEN v_preco END,
      'em_promocao', v_prod.em_promocao,
      'quantidade',  v_qtd,
      'quantidade_pedida', v_pedida,
      'subtotal',    CASE WHEN v_prod.exibir_preco THEN ROUND(v_preco * v_qtd, 2) END,
      'tem_foto',    jsonb_array_length(COALESCE(v_prod.catalogo->'imagens', '[]'::jsonb)) > 0,
      'aviso',       v_aviso
    ));
  END LOOP;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'loja', jsonb_build_object('slug', v_loja.slug, 'titulo', v_loja.titulo, 'whatsapp', public.crm_catalogo_whatsapp(v_loja.empresa_id, v_loja.whatsapp)),
    'itens', v_itens,
    'total', v_total,
    'aviso_geral', CASE
      WHEN v_fora > 0 AND v_cortado > 0 THEN 'Tirei da lista o que saiu do ar e acertei a quantidade do resto. Dê uma conferida antes de enviar.'
      WHEN v_fora > 0 THEN 'Tirei da lista o que saiu do ar. Dê uma conferida antes de enviar.'
      WHEN v_cortado > 0 THEN 'Acertei a quantidade ao que temos agora.'
      ELSE NULL END,
    'servidor_em', now()
  );
END;
$funcao$;

-- B) Registrar a intencao de compra. Reconfere tudo antes de gravar e devolve
--    a sacola valida para o site escrever a mensagem do WhatsApp.
CREATE OR REPLACE FUNCTION public.crm_catalogo_intencao_criar(p_slug text, p_itens jsonb, p_cliente jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $funcao$
DECLARE
  v_conf    JSONB;
  v_empresa UUID;
  v_chave   TEXT;
  v_id      UUID;
  v_numero  BIGINT;
  v_tenta   INTEGER := 0;
BEGIN
  v_conf := public.crm_catalogo_conferir(p_slug, p_itens);
  IF COALESCE((v_conf->>'ok')::boolean, FALSE) IS NOT TRUE THEN
    RETURN v_conf;
  END IF;
  IF jsonb_array_length(COALESCE(v_conf->'itens', '[]'::jsonb)) = 0 THEN
    RETURN jsonb_build_object('ok', FALSE, 'erro', 'SACOLA_VAZIA', 'conferencia', v_conf);
  END IF;

  SELECT l.empresa_id INTO v_empresa
    FROM public.crm_catalogo_lojas l
   WHERE lower(l.slug) = lower(BTRIM(COALESCE(p_slug, ''))) AND l.publicado = TRUE;

  v_chave := LEFT(NULLIF(BTRIM(COALESCE(p_cliente->>'chave', '')), ''), 80);
  IF v_chave IS NULL THEN v_chave := gen_random_uuid()::text; END IF;

  -- Mesma chave, mesmo pedido: nao duplica se o cliente apertar duas vezes.
  SELECT i.id INTO v_id
    FROM public.crm_catalogo_intencoes i
   WHERE i.empresa_id = v_empresa AND i.chave_cliente = v_chave;

  IF v_id IS NULL THEN
    LOOP
      v_tenta := v_tenta + 1;
      BEGIN
        SELECT COALESCE(MAX(i.numero), 0) + 1 INTO v_numero
          FROM public.crm_catalogo_intencoes i WHERE i.empresa_id = v_empresa;

        INSERT INTO public.crm_catalogo_intencoes (empresa_id, numero, chave_cliente, total, origem, situacao)
        VALUES (v_empresa, v_numero, v_chave, (v_conf->>'total')::numeric, 'Catalogo Digital', 'Aguardando atendimento')
        RETURNING id INTO v_id;

        INSERT INTO public.crm_catalogo_intencao_itens
          (intencao_id, linha, produto_id, nome, cor, tamanho, quantidade, preco_unitario, subtotal)
        SELECT v_id,
               (ordinalidade)::int,
               (item->>'produto_id')::uuid,
               LEFT(COALESCE(item->>'nome', ''), 200),
               LEFT(COALESCE(item->>'cor', ''), 60),
               LEFT(COALESCE(item->>'tamanho', ''), 30),
               (item->>'quantidade')::numeric,
               COALESCE(NULLIF(item->>'preco_unitario', '')::numeric, 0),
               COALESCE(NULLIF(item->>'subtotal', '')::numeric, 0)
          FROM jsonb_array_elements(v_conf->'itens') WITH ORDINALITY AS t(item, ordinalidade);

        EXIT;
      EXCEPTION WHEN unique_violation THEN
        IF v_tenta >= 4 THEN RAISE; END IF;
        SELECT i.id INTO v_id
          FROM public.crm_catalogo_intencoes i
         WHERE i.empresa_id = v_empresa AND i.chave_cliente = v_chave;
        IF v_id IS NOT NULL THEN EXIT; END IF;
      END;
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'loja', v_conf->'loja',
    'itens', v_conf->'itens',
    'total', (v_conf->>'total')::numeric,
    'aviso_geral', v_conf->'aviso_geral'
  );
END;
$funcao$;

-- Quem pode chamar: o site, e so isso. A funcao auxiliar de reservas continua
-- fora do alcance de qualquer um de fora.
REVOKE ALL ON FUNCTION public.crm_catalogo_conferir(text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.crm_catalogo_intencao_criar(text, jsonb, jsonb) FROM PUBLIC;
