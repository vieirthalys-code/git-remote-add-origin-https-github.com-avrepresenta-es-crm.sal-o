-- ============================================================================
-- Central de Atendimento - fase 7: modelos de mensagem aprovados pela Meta
--
-- Fora da janela de 24 horas o WhatsApp so deixa a empresa falar primeiro por
-- um modelo ja aprovado pela Meta. Quem aprova e a Meta, no painel dela; aqui
-- a gente guarda a lista, mostra para o atendente e registra o que foi usado.
--
-- Roda quantas vezes quiser: nao apaga nada e nao derruba nada.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.crm_atend_modelos (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id      uuid NOT NULL,
  nome            text NOT NULL,
  idioma          text NOT NULL DEFAULT 'pt_BR',
  categoria       text,
  situacao        text NOT NULL DEFAULT 'PENDENTE'
                  CHECK (situacao IN ('APROVADO','PENDENTE','RECUSADO','PAUSADO')),
  corpo           text,
  cabecalho       text,
  rodape          text,
  variaveis       integer NOT NULL DEFAULT 0,
  componentes     jsonb,
  meta_id         text,
  visto_em        timestamptz NOT NULL DEFAULT now(),
  criado_em       timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS crm_atend_modelos_chave
  ON public.crm_atend_modelos (empresa_id, nome, idioma);
CREATE INDEX IF NOT EXISTS crm_atend_modelos_situacao
  ON public.crm_atend_modelos (empresa_id, situacao);

ALTER TABLE public.crm_atend_modelos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crm_atend_modelos FROM PUBLIC;

DO $pol$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies
                  WHERE schemaname = 'public' AND tablename = 'crm_atend_modelos'
                    AND policyname = 'av360_runtime_tenant_token') THEN
    EXECUTE $p$
      CREATE POLICY av360_runtime_tenant_token ON public.crm_atend_modelos
        FOR SELECT TO crm_vendas_runtime
        USING (empresa_id::text = current_setting('request.jwt.claim.empresa_id', true))
    $p$;
  END IF;
EXCEPTION WHEN undefined_object THEN
  NULL;  -- o papel do site nao existe neste banco; segue sem a politica
END
$pol$;

-- ---------------------------------------------------------------------------
-- Guardar o que a Meta respondeu. Quem chama e o fluxo do n8n, que pergunta
-- para a Meta quais modelos existem. Aqui so entra o que ela devolveu.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_atend_modelos_guardar(p_dados jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_emp uuid; v_item jsonb; v_comp jsonb; v_c jsonb;
  v_corpo text; v_cab text; v_rod text; v_vars integer;
  v_guardados integer := 0; v_nomes text[] := '{}';
BEGIN
  IF NOT coalesce((p_dados->>'empresa_id') ~* '^[0-9a-f-]{36}$', false) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'EMPRESA_NAO_INFORMADA');
  END IF;
  v_emp := (p_dados->>'empresa_id')::uuid;

  IF jsonb_typeof(p_dados->'modelos') <> 'array' THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'LISTA_INVALIDA');
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_dados->'modelos')
  LOOP
    CONTINUE WHEN coalesce(btrim(v_item->>'name'), '') = '';

    v_comp := CASE WHEN jsonb_typeof(v_item->'components') = 'array'
                   THEN v_item->'components' ELSE '[]'::jsonb END;
    v_corpo := NULL; v_cab := NULL; v_rod := NULL;

    FOR v_c IN SELECT * FROM jsonb_array_elements(v_comp)
    LOOP
      IF upper(coalesce(v_c->>'type','')) = 'BODY'   THEN v_corpo := v_c->>'text'; END IF;
      IF upper(coalesce(v_c->>'type','')) = 'HEADER' THEN v_cab   := v_c->>'text'; END IF;
      IF upper(coalesce(v_c->>'type','')) = 'FOOTER' THEN v_rod   := v_c->>'text'; END IF;
    END LOOP;

    -- quantas lacunas o corpo tem: {{1}}, {{2}}...
    SELECT count(*) INTO v_vars
      FROM regexp_matches(coalesce(v_corpo,''), '\{\{[0-9]+\}\}', 'g');

    INSERT INTO public.crm_atend_modelos
      (empresa_id, nome, idioma, categoria, situacao, corpo, cabecalho, rodape,
       variaveis, componentes, meta_id, visto_em)
    VALUES (v_emp,
            left(btrim(v_item->>'name'), 200),
            left(coalesce(NULLIF(btrim(coalesce(v_item->>'language','')),''), 'pt_BR'), 20),
            left(NULLIF(btrim(coalesce(v_item->>'category','')),''), 40),
            CASE upper(coalesce(v_item->>'status',''))
                 WHEN 'APPROVED' THEN 'APROVADO'
                 WHEN 'REJECTED' THEN 'RECUSADO'
                 WHEN 'PAUSED'   THEN 'PAUSADO'
                 ELSE 'PENDENTE' END,
            v_corpo, v_cab, v_rod, coalesce(v_vars, 0), v_comp,
            NULLIF(btrim(coalesce(v_item->>'id','')), ''), now())
    ON CONFLICT (empresa_id, nome, idioma) DO UPDATE
       SET categoria   = EXCLUDED.categoria,
           situacao    = EXCLUDED.situacao,
           corpo       = EXCLUDED.corpo,
           cabecalho   = EXCLUDED.cabecalho,
           rodape      = EXCLUDED.rodape,
           variaveis   = EXCLUDED.variaveis,
           componentes = EXCLUDED.componentes,
           meta_id     = coalesce(EXCLUDED.meta_id, public.crm_atend_modelos.meta_id),
           visto_em    = now();

    v_guardados := v_guardados + 1;
    v_nomes := v_nomes || left(btrim(v_item->>'name'), 200);
  END LOOP;

  -- modelo que sumiu da Meta nao some daqui: fica pausado, para nao perder o
  -- historico de quem ja usou
  UPDATE public.crm_atend_modelos
     SET situacao = 'PAUSADO'
   WHERE empresa_id = v_emp
     AND situacao = 'APROVADO'
     AND NOT (nome = ANY (v_nomes));

  RETURN jsonb_build_object('ok', true, 'guardados', v_guardados,
    'aprovados', (SELECT count(*) FROM public.crm_atend_modelos
                   WHERE empresa_id = v_emp AND situacao = 'APROVADO'));
END
$fn$;

REVOKE ALL ON FUNCTION public.crm_atend_modelos_guardar(jsonb) FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- Montar o recado pronto a partir de um modelo. Confere se o modelo existe,
-- se esta aprovado e se vieram todas as lacunas. Devolve o texto ja preenchido
-- (para a conversa na tela) e os componentes no formato que a Meta espera.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.crm_atend_modelo_montar(p_dados jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_m public.crm_atend_modelos%ROWTYPE;
  v_vals jsonb; v_txt text; v_i integer; v_par jsonb := '[]'::jsonb;
BEGIN
  IF NOT coalesce((p_dados->>'empresa_id') ~* '^[0-9a-f-]{36}$', false) THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'EMPRESA_NAO_INFORMADA');
  END IF;

  SELECT * INTO v_m FROM public.crm_atend_modelos
   WHERE empresa_id = (p_dados->>'empresa_id')::uuid
     AND nome = btrim(coalesce(p_dados->>'nome',''))
     AND idioma = coalesce(NULLIF(btrim(coalesce(p_dados->>'idioma','')),''), 'pt_BR');
  IF v_m.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'MODELO_NAO_ENCONTRADO');
  END IF;
  IF v_m.situacao <> 'APROVADO' THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'MODELO_NAO_APROVADO',
      'situacao', v_m.situacao);
  END IF;

  v_vals := CASE WHEN jsonb_typeof(p_dados->'valores') = 'array'
                 THEN p_dados->'valores' ELSE '[]'::jsonb END;
  IF jsonb_array_length(v_vals) <> v_m.variaveis THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'FALTA_PREENCHER',
      'pede', v_m.variaveis, 'veio', jsonb_array_length(v_vals));
  END IF;

  v_txt := coalesce(v_m.corpo, '');
  FOR v_i IN 1 .. v_m.variaveis LOOP
    v_txt := replace(v_txt, '{{' || v_i || '}}',
                     coalesce(v_vals->>(v_i - 1), ''));
    v_par := v_par || jsonb_build_array(jsonb_build_object(
               'type', 'text', 'text', coalesce(v_vals->>(v_i - 1), '')));
  END LOOP;

  RETURN jsonb_build_object('ok', true,
    'nome', v_m.nome, 'idioma', v_m.idioma, 'categoria', v_m.categoria,
    'texto', v_txt,
    'componentes', CASE WHEN v_m.variaveis > 0
                        THEN jsonb_build_array(jsonb_build_object(
                               'type', 'body', 'parameters', v_par))
                        ELSE '[]'::jsonb END);
END
$fn$;

REVOKE ALL ON FUNCTION public.crm_atend_modelo_montar(jsonb) FROM PUBLIC;
