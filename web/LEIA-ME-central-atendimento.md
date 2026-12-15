# Central de Atendimento (licitação Capão Bonito)

O que foi acrescentado ao CRM de Vendas para atender o edital da Câmara
Municipal de Capão Bonito. Tudo é acréscimo: nenhuma tabela, tela, rota ou
arquivo que já existia foi apagado ou alterado.

## Onde cada coisa mora

**Banco (Postgres do Cloudfy)** — 18 tabelas novas, todas com nome começando
em `crm_atend_`, e cinco funções. Os arquivos que criam tudo isso estão em
`sql/`:

- `atendimento-fase1.sql` — as tabelas, com RLS por empresa.
- `atendimento-fase2.sql` — `crm_atend_api`, a função de operação do dia a dia
  (fila, assumir, responder, nota, etiqueta, transferir, pendente, encerrar,
  reabrir, ligar e desligar a IA, busca, relatório, registro de ações).
- `atendimento-fase3.sql` — `crm_atend_cadastro_api`, os cadastros (setores,
  equipe, etiquetas, respostas prontas, horário, feriados, menu do chatbot,
  configuração) com os tetos do edital, mais a verificação em duas etapas
  obrigatória para administrador.
- `atendimento-fase2-ensaio.sql` e `atendimento-fase3-ensaio.sql` — os ensaios
  que conferem tudo e desfazem no fim.

Tetos gravados no banco, como o edital pede: 10 setores, 25 pessoas na equipe,
3 administradores, 3 supervisores, 20 atendentes.

**Tela** — `web/av-central-atendimento.js`. Entra dentro de "Atendimento ao
vivo", com um botão para voltar à visão antiga. A tela antiga continua inteira;
ela só fica escondida enquanto a Central está aberta.

**Caminho até o banco** — o navegador chama `POST /api/atendimento` no próprio
site. Quem responde é o worker Cloudflare `av-agenda-tema`, que confere o
formato do pedido e repassa para o fluxo n8n
`AV CRM Vendas - API da Central de Atendimento` (id `tSLy1vPUSyxjK11s`), que
chama a função no banco. Quem autoriza é a sessão do CRM, a mesma de
`/api/monitor` e `/api/estoque`; não existe senha nova em lugar nenhum.

## O que foi mexido fora do repositório

1. Worker `av-agenda-tema`: ganhou a constante `CENTRAL_JS`, a rota
   `/av-central-atendimento.js`, a rota `/api/atendimento` e a injeção do
   script nas páginas do CRM de Vendas. O binding `AVFIX` continua igual.
2. Cloudflare, rota nova: `crmvendas.avtecnologias.com.br/api/atendimento*`
   apontando para `av-agenda-tema`. Foi preciso porque já existia a rota
   `crmvendas.avtecnologias.com.br/api/*` sem worker, que manda todo `/api/`
   direto para a origem. Essa rota antiga não foi tocada.
3. n8n: o fluxo `tSLy1vPUSyxjK11s`, ativo.

Para desfazer: apagar a rota `/api/atendimento*` no Cloudflare, desativar o
fluxo no n8n e tirar as três inserções do worker. As tabelas podem ficar — elas
não atrapalham nada e não são lidas por nenhuma tela antiga.

## Prova

- Ensaio da fase 2, em produção: 28 de 28.
- Ensaio da fase 3, em produção: 40 de 40, incluindo os seis números oficiais
  do padrão de código de seis dígitos (RFC 6238).
- Ensaio ponta a ponta, em produção, pela mesma consulta que o site faz:
  15 de 15 (execução n8n 758820).
- Tela no navegador, contra uma cópia fiel da API: 49 de 49, sem erro de
  página e sem barra de rolagem lateral em 390 px.
- Depois de cada ensaio, as 18 tabelas voltaram a zero registro.

## O que ainda falta para a prova de conceito do edital

- Ligar o robô do WhatsApp na fila: hoje ele responde no fluxo antigo. Falta
  fazer a mensagem que chega abrir atendimento na fila e a IA parar sozinha
  quando alguém assume.
- Os dois números oficiais pela API da Meta, que dependem do pagamento da conta
  (erro 141006).
