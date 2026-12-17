-- =====================================================================
-- Produtos de teste da Fashion Kids
-- =====================================================================
-- Seis produtos para exercitar o catálogo inteiro: com variação, com
-- promoção, esgotado, sem variação, mostrando quantidade, e um fora do
-- site de propósito (para provar que publicar é opt-in).
--
-- Dá para rodar quantas vezes quiser: apaga os FK-TESTE-% antes.
-- Para TIRAR tudo, rode só os dois DELETE do começo.

DELETE FROM public.crm_estoque_variantes v
 USING public.crm_estoque_produtos p
 WHERE v.produto_id = p.id
   AND p.empresa_id = '9eed3374-0b50-4c8d-899c-78dcd6f9fe8d'
   AND p.sku LIKE 'FK-TESTE-%';

DELETE FROM public.crm_estoque_produtos
 WHERE empresa_id = '9eed3374-0b50-4c8d-899c-78dcd6f9fe8d'
   AND sku LIKE 'FK-TESTE-%';

INSERT INTO public.crm_estoque_produtos
  (empresa_id, sku, nome, categoria, unidade, custo_medio, preco_venda, quantidade, estoque_minimo, catalogo)
SELECT '9eed3374-0b50-4c8d-899c-78dcd6f9fe8d', d.sku, d.nome, d.categoria, 'UN', 0, d.preco, d.qtd, 0,
  jsonb_build_object(
    'tipo','Produto', 'status','Ativo', 'descricao', d.descricao, 'codigo_barras','',
    'imagens','[]'::jsonb, 'variacoes', d.variacoes, 'teste', true,
    'site', jsonb_build_object(
      'publicar', d.publicar, 'destaque', d.destaque, 'novidade', d.novidade,
      'ordem', d.ordem, 'exibir_preco', true, 'exibir_disponibilidade', true,
      'exibir_quantidade', d.mostrar_qtd,
      'preco_promocional', d.promo, 'promo_inicio', d.promo_de, 'promo_fim', d.promo_ate))
FROM (VALUES
  ('FK-TESTE-01','Body Manga Longa','Bebe',49.90,6,
   'Body de algodao com botao de pressao, macio para o dia a dia.',
   true,false,false,10,false,'','','',
   '[{"cor":"Branco","tamanho":"RN","hex":"#F3F4F6"},{"cor":"Branco","tamanho":"P","hex":"#F3F4F6"},{"cor":"Azul","tamanho":"P","hex":"#60A5FA"}]'::jsonb),
  ('FK-TESTE-02','Vestido Floral','Menina',89.90,9,
   'Vestido leve de verao, estampa floral, com forro.',
   true,true,true,20,false,'','','',
   '[{"cor":"Rosa","tamanho":"2","hex":"#F9A8D4"},{"cor":"Rosa","tamanho":"4","hex":"#F9A8D4"},{"cor":"Amarelo","tamanho":"4","hex":"#FDE047"}]'::jsonb),
  ('FK-TESTE-03','Conjunto Moletom','Menino',119.90,5,
   'Blusa e calca de moletom flanelado, quentinho para o friozinho.',
   true,true,false,30,false,'89.90',
   (now() - interval '1 hour')::text, (now() + interval '7 days')::text, '[]'::jsonb),
  ('FK-TESTE-04','Tenis Infantil','Calcado',139.90,0,
   'Tenis com velcro, solado antiderrapante.',
   true,false,false,40,false,'','','',
   '[{"cor":"Unica","tamanho":"24","hex":"#94A3B8"},{"cor":"Unica","tamanho":"25","hex":"#94A3B8"},{"cor":"Unica","tamanho":"26","hex":"#94A3B8"}]'::jsonb),
  ('FK-TESTE-05','Kit 3 Pares de Meia','Acessorio',29.90,20,
   'Tres pares de meia de algodao, cores sortidas.',
   true,false,false,50,true,'','','', '[]'::jsonb),
  ('FK-TESTE-06','Pijama Soft','Menino',79.90,4,
   'Pijama de malha macia. Este fica FORA do site de proposito.',
   false,false,false,60,false,'','','', '[]'::jsonb)
) AS d(sku,nome,categoria,preco,qtd,descricao,publicar,destaque,novidade,ordem,mostrar_qtd,promo,promo_de,promo_ate,variacoes);

INSERT INTO public.crm_estoque_variantes (empresa_id, produto_id, chave, cor, tamanho, hex, quantidade)
SELECT p.empresa_id, p.id,
       lower(btrim(v->>'cor')) || '|' || lower(btrim(COALESCE(v->>'tamanho',''))),
       v->>'cor', COALESCE(v->>'tamanho',''), v->>'hex',
       CASE WHEN p.sku = 'FK-TESTE-04' THEN 0
            ELSE floor(p.quantidade / GREATEST(1, jsonb_array_length(p.catalogo->'variacoes'))) END
  FROM public.crm_estoque_produtos p,
       LATERAL jsonb_array_elements(p.catalogo->'variacoes') v
 WHERE p.empresa_id = '9eed3374-0b50-4c8d-899c-78dcd6f9fe8d'
   AND p.sku LIKE 'FK-TESTE-%';
