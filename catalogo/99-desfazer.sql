-- AV Catálogo 360 — desfazer tudo, na ordem inversa.
--
-- Nada aqui apaga dado de produto, de estoque ou de pedido: o catálogo só
-- acrescentou tabelas próprias e funções de leitura. As tabelas do CRM
-- (crm_estoque_produtos, crm_estoque_variantes, crm_pedidos_pix...) não são
-- tocadas por este arquivo.
--
-- Rode por partes, conferindo entre uma e outra. Cada bloco é independente.

-- ---------------------------------------------------------------------
-- 1. Tirar o acesso do site, sem derrubar nada mais
--    (basta isto para o catálogo público parar de responder)
-- ---------------------------------------------------------------------
-- REVOKE EXECUTE ON FUNCTION public.crm_catalogo_publico(text, jsonb)              FROM crm_catalogo_site;
-- REVOKE EXECUTE ON FUNCTION public.crm_catalogo_conferir(text, jsonb)             FROM crm_catalogo_site;
-- REVOKE EXECUTE ON FUNCTION public.crm_catalogo_intencao_criar(text, jsonb, jsonb) FROM crm_catalogo_site;
-- REVOKE USAGE ON SCHEMA public FROM crm_catalogo_site;

-- ---------------------------------------------------------------------
-- 2. Apagar o papel de acesso do site
-- ---------------------------------------------------------------------
-- DROP ROLE IF EXISTS crm_catalogo_site;   -- criado como NOLOGIN; a senha foi posta pelo painel

-- ---------------------------------------------------------------------
-- 3. Apagar as funções (o CRM não usa nenhuma delas)
-- ---------------------------------------------------------------------
-- DROP FUNCTION IF EXISTS public.crm_catalogo_intencao_criar(text, jsonb, jsonb);
-- DROP FUNCTION IF EXISTS public.crm_catalogo_conferir(text, jsonb);
-- DROP FUNCTION IF EXISTS public.crm_catalogo_publico(text, jsonb);
-- DROP FUNCTION IF EXISTS public.crm_catalogo_reservado(uuid, uuid, text);

-- ---------------------------------------------------------------------
-- 4. Apagar as tabelas do catálogo
--    ATENÇÃO: o passo 4 apaga os pedidos que chegaram pelo catálogo
--    (crm_catalogo_intencoes). Faça cópia antes se quiser guardar:
--      CREATE TABLE copia_intencoes AS TABLE crm_catalogo_intencoes;
--      CREATE TABLE copia_intencao_itens AS TABLE crm_catalogo_intencao_itens;
-- ---------------------------------------------------------------------
-- DROP TABLE IF EXISTS public.crm_catalogo_intencao_itens;
-- DROP TABLE IF EXISTS public.crm_catalogo_intencoes;
-- DROP TABLE IF EXISTS public.crm_catalogo_produtos;
-- DROP TABLE IF EXISTS public.crm_catalogo_lojas;

-- ---------------------------------------------------------------------
-- 5. Conferência: depois do passo 4 isto tem que voltar tudo zerado
-- ---------------------------------------------------------------------
-- SELECT
--   (SELECT count(*) FROM information_schema.tables
--      WHERE table_schema='public' AND table_name LIKE 'crm_catalogo%') AS tabelas,
--   (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
--      WHERE n.nspname='public' AND p.proname LIKE 'crm_catalogo%')     AS funcoes,
--   (SELECT count(*) FROM pg_roles WHERE rolname='crm_catalogo_site')   AS papel;

-- ---------------------------------------------------------------------
-- 6. Fora do banco, para desfazer por completo
-- ---------------------------------------------------------------------
-- Worker da Cloudflare:  apagar o script av-catalogo-360
-- Domínio:               apagar o domínio personalizado catalogo.avtecnologias.com.br
--                        (o registro AAAA some junto)
-- Nada mais foi criado na conta da Cloudflare.
