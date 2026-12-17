-- Ajustes da loja, editados dentro do CRM de Vendas.
--
-- Antes disto, a linha de public.crm_catalogo_lojas so era criada e mudada por
-- SQL na mao: nenhuma funcao escrevia nela. Esta aqui e a unica que escreve, e
-- so o administrador da empresa consegue chamar.
--
-- O numero de WhatsApp NAO entra aqui de proposito: ele vem do canal conectado
-- na Central de Atendimento, para ninguem digitar o mesmo numero duas vezes.
--
-- Para desfazer:  DROP FUNCTION public.crm_catalogo_loja_api(uuid,text,jsonb);
--                 e tirar a linha de desvio de crm_estoque_escalavel_api
--                 (o 07-desvio-da-loja.sql faz e desfaz essa parte).

CREATE OR REPLACE FUNCTION public.crm_catalogo_loja_api(p_empresa uuid, p_token text, p_dados jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_acao   TEXT := COALESCE(p_dados->>'acao','');
  v_login  BOOLEAN := FALSE;
  v_admin  BOOLEAN := FALSE;
  v_l      public.crm_catalogo_lojas%ROWTYPE;
  v_existe BOOLEAN := FALSE;
  v_slug   TEXT;
  v_titulo TEXT;
  v_chamada TEXT;
  v_descricao TEXT;
  v_trocas TEXT;
  v_logo   TEXT;
  v_banner TEXT;
  v_tinta  TEXT;
  v_fundo  TEXT;
  v_destaque TEXT;
  v_publicado BOOLEAN;
  v_reservados TEXT[] := ARRAY['api','assets','favicon','favicon.ico','robots.txt','sitemap.xml',
                               'imagem','produto','sacola','ir','_health','www','admin','loja'];
  -- Imagem: ou vazio, ou um endereco https, ou a propria foto embutida.
  v_re_img TEXT := '^(https://[^[:space:]]+|data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$';
BEGIN
  IF p_empresa IS NULL OR jsonb_typeof(p_dados) IS DISTINCT FROM 'object' THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'DADOS_INVALIDOS');
  END IF;

  SELECT COUNT(*) > 0,
         COALESCE(BOOL_OR(UPPER(BTRIM(COALESCE(u.perfil, ''))) = 'ADMIN'), FALSE)
    INTO v_login, v_admin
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

  SELECT * INTO v_l FROM public.crm_catalogo_lojas WHERE empresa_id = p_empresa;
  v_existe := FOUND;

  ---------------------------------------------------------------- ler
  IF v_acao = 'loja_ler' THEN
    RETURN jsonb_build_object(
      'ok', true,
      'existe', v_existe,
      'pode_editar', v_admin,
      'loja', jsonb_build_object(
        'slug',            COALESCE(v_l.slug, ''),
        'publicado',       COALESCE(v_l.publicado, false),
        'titulo',          COALESCE(v_l.titulo, ''),
        'chamada',         COALESCE(v_l.chamada, ''),
        'descricao',       COALESCE(v_l.descricao, ''),
        'politica_trocas', COALESCE(v_l.politica_trocas, ''),
        'logo',            COALESCE(v_l.logo_url, ''),
        'banner',          COALESCE(v_l.banner_url, ''),
        'cores', jsonb_build_object(
          'tinta',    COALESCE(v_l.cor_tinta, '#20201e'),
          'fundo',    COALESCE(v_l.cor_fundo, '#f6f5f2'),
          'destaque', COALESCE(v_l.cor_destaque, '#2b6e93'))),
      'whatsapp', public.crm_catalogo_whatsapp(p_empresa, COALESCE(v_l.whatsapp, '')));
  END IF;

  IF v_acao <> 'loja_salvar' THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'ACAO_INVALIDA');
  END IF;

  ---------------------------------------------------------------- salvar
  IF NOT v_admin THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'NAO_AUTORIZADO',
      'mensagem', 'Somente o administrador pode mexer nos ajustes da loja.');
  END IF;

  v_titulo    := BTRIM(COALESCE(p_dados->>'titulo', ''));
  v_chamada   := BTRIM(COALESCE(p_dados->>'chamada', ''));
  v_descricao := BTRIM(COALESCE(p_dados->>'descricao', ''));
  v_trocas    := BTRIM(COALESCE(p_dados->>'politica_trocas', ''));
  v_logo      := BTRIM(COALESCE(p_dados->>'logo', ''));
  v_banner    := BTRIM(COALESCE(p_dados->>'banner', ''));
  v_tinta     := LOWER(BTRIM(COALESCE(p_dados#>>'{cores,tinta}',    '#20201e')));
  v_fundo     := LOWER(BTRIM(COALESCE(p_dados#>>'{cores,fundo}',    '#f6f5f2')));
  v_destaque  := LOWER(BTRIM(COALESCE(p_dados#>>'{cores,destaque}', '#2b6e93')));
  v_publicado := COALESCE((p_dados->>'publicado')::boolean, FALSE);

  IF v_titulo = '' OR LENGTH(v_titulo) > 80 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'TITULO_INVALIDO',
      'mensagem', 'O nome da loja precisa ter de 1 a 80 letras.');
  END IF;
  IF LENGTH(v_chamada) > 160 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'CHAMADA_LONGA',
      'mensagem', 'A frase de abertura passou de 160 letras.');
  END IF;
  IF LENGTH(v_descricao) > 2000 OR LENGTH(v_trocas) > 2000 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'TEXTO_LONGO',
      'mensagem', 'Cada texto da loja cabe em até 2000 letras.');
  END IF;
  IF v_tinta !~ '^#[0-9a-f]{6}$' OR v_fundo !~ '^#[0-9a-f]{6}$' OR v_destaque !~ '^#[0-9a-f]{6}$' THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'COR_INVALIDA',
      'mensagem', 'Cor fora do formato #rrggbb.');
  END IF;
  IF v_logo <> '' AND v_logo !~ v_re_img THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'LOGO_INVALIDA',
      'mensagem', 'A logo precisa ser uma imagem ou um endereço https.');
  END IF;
  IF v_banner <> '' AND v_banner !~ v_re_img THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'BANNER_INVALIDO',
      'mensagem', 'O banner precisa ser uma imagem ou um endereço https.');
  END IF;
  IF LENGTH(v_logo) > 400000 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'LOGO_GRANDE',
      'mensagem', 'A logo ficou pesada demais. Escolha uma imagem menor.');
  END IF;
  IF LENGTH(v_banner) > 900000 THEN
    RETURN jsonb_build_object('ok', false, 'erro', 'BANNER_GRANDE',
      'mensagem', 'O banner ficou pesado demais. Escolha uma imagem menor.');
  END IF;

  -- O endereco da loja so e escolhido uma vez. Depois ele vira link que gente
  -- de fora ja guardou, e pode estar amarrado a um dominio proprio.
  IF v_existe THEN
    v_slug := v_l.slug;
  ELSE
    v_slug := LOWER(BTRIM(COALESCE(p_dados->>'slug', '')));
    IF v_slug !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' OR v_slug LIKE '%--%' THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ENDERECO_INVALIDO',
        'mensagem', 'O endereço da loja usa letras minúsculas, números e hífen, de 3 a 40 caracteres.');
    END IF;
    IF v_slug = ANY (v_reservados) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ENDERECO_RESERVADO',
        'mensagem', 'Esse endereço é usado pelo próprio site. Escolha outro.');
    END IF;
    IF EXISTS (SELECT 1 FROM public.crm_catalogo_lojas WHERE slug = v_slug) THEN
      RETURN jsonb_build_object('ok', false, 'erro', 'ENDERECO_OCUPADO',
        'mensagem', 'Já existe uma loja com esse endereço. Escolha outro.');
    END IF;
  END IF;

  IF v_existe THEN
    UPDATE public.crm_catalogo_lojas
       SET publicado = v_publicado, titulo = v_titulo, chamada = v_chamada,
           descricao = v_descricao, politica_trocas = v_trocas,
           logo_url = v_logo, banner_url = v_banner,
           cor_tinta = v_tinta, cor_fundo = v_fundo, cor_destaque = v_destaque,
           atualizado_em = now()
     WHERE empresa_id = p_empresa
    RETURNING * INTO v_l;
  ELSE
    INSERT INTO public.crm_catalogo_lojas
      (empresa_id, slug, publicado, titulo, chamada, descricao, whatsapp,
       cor_tinta, cor_fundo, cor_destaque, logo_url, banner_url, politica_trocas)
    VALUES
      (p_empresa, v_slug, v_publicado, v_titulo, v_chamada, v_descricao, '',
       v_tinta, v_fundo, v_destaque, v_logo, v_banner, v_trocas)
    RETURNING * INTO v_l;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'existe', true,
    'pode_editar', true,
    'mensagem', CASE WHEN v_existe THEN 'Ajustes da loja salvos.' ELSE 'Loja criada no site.' END,
    'loja', jsonb_build_object(
      'slug', v_l.slug, 'publicado', v_l.publicado, 'titulo', v_l.titulo,
      'chamada', v_l.chamada, 'descricao', v_l.descricao,
      'politica_trocas', v_l.politica_trocas,
      'logo', v_l.logo_url, 'banner', v_l.banner_url,
      'cores', jsonb_build_object('tinta', v_l.cor_tinta, 'fundo', v_l.cor_fundo,
                                  'destaque', v_l.cor_destaque)),
    'whatsapp', public.crm_catalogo_whatsapp(p_empresa, v_l.whatsapp));
END
$fn$;

ALTER FUNCTION public.crm_catalogo_loja_api(uuid, text, jsonb) OWNER TO postgres;
REVOKE ALL ON FUNCTION public.crm_catalogo_loja_api(uuid, text, jsonb) FROM PUBLIC;
