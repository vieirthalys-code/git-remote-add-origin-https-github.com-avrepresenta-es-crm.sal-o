# AV Catálogo 360

Catálogo público das lojas do CRM de Vendas 360. O cliente entra, escolhe cor,
tamanho e quantidade, monta uma sacola e manda o pedido para o WhatsApp da loja.
Não tem pagamento e não tem login de cliente.

**No ar em:** https://catalogo.avtecnologias.com.br/av-representacoes

## O que é cada coisa

| Arquivo | Para que serve |
| --- | --- |
| `01-base.sql` | As quatro tabelas do catálogo |
| `02-funcoes-site.sql` | `crm_catalogo_conferir` e `crm_catalogo_intencao_criar` |
| `03-funcao-vitrine.sql` | `crm_catalogo_publico` e `crm_catalogo_reservado` |
| `99-desfazer.sql` | Roteiro para desfazer tudo, na ordem inversa |
| `site/fonte/` | O código do site |
| `site/teste/` | Banco de mentira, servidor local e os 18 testes de navegador |

## Como o site conversa com o banco

O site **não passa pelo n8n**. Ele fala direto com o Postgres do Cloudfy por
TCP, e só pode chamar três funções — nada mais. O papel `crm_catalogo_site`
não enxerga nenhuma tabela: se alguém puser a mão na senha dele, não consegue
ler produto, cliente nem pedido, só o que as três funções devolvem.

Preço de custo e margem nunca saem do banco: a função da vitrine não
seleciona `custo_medio`.

Cada loja é resolvida no servidor, pelo endereço (`/av-representacoes`), nunca
por nada que venha do navegador. Produto de uma loja no endereço de outra dá
404.

## Montar e publicar

```
cd site
npm install
node montar.mjs                  # gera pronto/worker.js
```

O pacote vai para a Cloudflare no worker `av-catalogo-360`
(`nodejs_compat`, data de compatibilidade 2026-11-01).

Variáveis do worker:

- `LOJA_PADRAO` — para onde a raiz redireciona (`av-representacoes`)
- `BANCO_URL` — **secret**, nunca variável comum nem arquivo
- `DOMINIOS_DAS_LOJAS` — opcional, JSON de domínio → loja

## Rodar na sua máquina

```
cd site
node montar-teste.mjs                     # banco de mentira
PORTA=8787 node teste/servidor.mjs &
SITE=http://localhost:8787 node teste/navegar.mjs
```

## O que foi conferido

18 testes de navegador passaram duas vezes: uma contra o banco de mentira e
outra contra um PostgreSQL de verdade com os seis produtos reais. Sem rolagem
na horizontal no computador nem no celular, sem erro de JavaScript, sacola
sempre reconferida no servidor, pedido repetido não vira dois, e isolamento
entre lojas testado nos dois sentidos.
