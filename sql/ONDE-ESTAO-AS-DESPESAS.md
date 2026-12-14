# As despesas nao sumiram

Conferido em 14/12/2026, no ar.

## Onde elas estao

Pagina **Estoque e DRE** -> aba **DRE e margens**.

Nessa aba tem, nesta ordem:

- botao **+ Lancar despesa**
- (+) Receita de vendas
- (-) Custo dos produtos vendidos (CMV)
- (=) Lucro bruto
- (-) Despesas lancadas
- (=) Resultado gerencial
- Margem bruta do mes
- tabela **Despesas recentes** (Data, Despesa, Categoria, Valor)

O texto da propria tela diz: "Registre aluguel, frete, energia, taxas e outras
despesas para melhorar o resultado."

Existe tambem a pagina separada `/despesas` (titulo "Despesas | CRM Vendas 360"),
que responde HTTP 200. Ela nao tem link no menu lateral.

## Por que parecia vazio

O campo **Periodo do DRE** abre sempre no mes atual:

    document.getElementById('monthFilter').value = new Date().toISOString().slice(0,7)

Em dezembro ele abre em `2026-12`. As despesas lancadas sao de **novembro**:

| data | descricao | categoria | valor |
|---|---|---|---|
| 04/11/2026 | Aluguel | Aluguel | R$ 1.000,00 |
| 04/11/2026 | Pagamentos dos Salarios | Salarios | R$ 3.242,00 |

Total R$ 4.242,00, as duas na tabela `public.crm_estoque_despesas`, empresa
`b4da100e-1344-47de-a137-10dc041bf3ea`. Nenhuma linha foi apagada.

Para ver: mude **Periodo do DRE** para **11/2026**.

## O que o DRE soma

Conferido em `public.crm_estoque_api`, acao `listar`:

    SELECT COALESCE(SUM(receita),0), COALESCE(SUM(cmv),0) INTO v_receita,v_cmv
      FROM public.crm_estoque_movimentos
     WHERE empresa_id=p_empresa AND tipo='VENDA'
       AND criado_em >= v_inicio AND criado_em < v_fim;
    SELECT COALESCE(SUM(valor),0) INTO v_despesas FROM public.crm_estoque_despesas
     WHERE empresa_id=p_empresa AND data>=v_inicio AND data<v_fim;

Ou seja: receita e CMV vem so de movimento `tipo='VENDA'`; despesa vem so da
tabela de despesas. Movimento de ENTRADA e AJUSTE nao entra em nenhuma dessas
contas.
