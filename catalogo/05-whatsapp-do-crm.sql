-- =====================================================================
-- O WhatsApp do catálogo sai do que está conectado no CRM
-- =====================================================================
-- Ninguém digita o mesmo número em dois lugares. Se a empresa tem canal
-- ligado na Central de Atendimento, o catálogo usa esse. Quando a pessoa
-- trocar o número lá, o site acompanha sozinho, sem ninguém lembrar de
-- mexer aqui.
--
-- O campo `whatsapp` da loja virou reserva: só vale enquanto a empresa
-- não tem canal nenhum conectado. É o caso de quem ainda não ligou o
-- WhatsApp no CRM mas já quer o catálogo recebendo pedido.
--
-- Roda dentro das funções do site, que são SECURITY DEFINER, então o
-- papel do site continua sem enxergar a tabela de canais.

CREATE OR REPLACE FUNCTION public.crm_catalogo_whatsapp(p_empresa uuid, p_guardado text)
RETURNS text
LANGUAGE sql
STABLE
SET search_path TO 'public', 'pg_temp'
AS $funcao$
  SELECT COALESCE(
    -- 1º: o canal ligado na Central de Atendimento, o de menor slot
    (SELECT c.so FROM (
        SELECT regexp_replace(COALESCE(k.numero, ''), '[^0-9]', '', 'g') AS so, k.slot
          FROM public.crm_atend_canais k
         WHERE k.empresa_id = p_empresa AND k.ativo
      ) c
      WHERE length(c.so) BETWEEN 10 AND 15
      ORDER BY c.slot
      LIMIT 1),
    -- 2º: o que estiver guardado no cadastro da loja
    NULLIF(regexp_replace(COALESCE(p_guardado, ''), '[^0-9]', '', 'g'), ''),
    -- 3º: nada. A sacola avisa e o botão de finalizar fica desligado.
    ''
  );
$funcao$;

REVOKE ALL ON FUNCTION public.crm_catalogo_whatsapp(uuid, text) FROM PUBLIC;

COMMENT ON FUNCTION public.crm_catalogo_whatsapp(uuid, text) IS
  'Numero de WhatsApp do catalogo: primeiro o canal ativo da Central de Atendimento, depois o campo da loja, senao vazio.';
