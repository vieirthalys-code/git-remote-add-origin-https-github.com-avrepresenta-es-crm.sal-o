# Capacidade: o que está medido e o que falta

Medições de 14/12/2026, no ambiente de produção (`possessivebull`).

## O que está medido e aprovado

| O que | Resultado |
|---|---|
| Site do CRM, 100 acessos simultâneos | 1.435 req/s, p95 120 ms, zero erro |
| Consulta mais pesada do robô (catálogo + 30 mensagens de histórico) | **1,07 ms** de execução, 1,28 ms de planejamento |
| Tabelas quentes | pequenas e indexadas (eventos 240 kB, produtos 1,7 MB) |
| Modo de execução do n8n | **fila** (Redis/Bull) — pico entra na fila, não é descartado |
| Folga do Redis | 16 MB usados de 15 GB; 38 clientes de 10.000 |
| Carga real hoje | ~3.050 execuções em 7 dias, ~18 por hora |

## O gargalo verdadeiro: lugar na fila, não banco

O banco **não** é o limite: 1 ms por mensagem significa que 100 atendimentos
simultâneos custam cerca de 0,3 segundo de banco no total.

O que segura é o tempo que cada atendimento ocupa um lugar de execução:

- `PAUSA | AGUARDAR RESPOSTA HUMANA 5 SEGUNDOS DA CHEGADA` é um nó Wait de até
  5 segundos, e roda em toda mensagem.
- A chamada do modelo de IA leva alguns segundos.

Somando, cada mensagem ocupa um lugar por volta de 7 a 11 segundos. Então a
vazão é, aproximadamente:

    mensagens por segundo = (workers x concorrencia) / 10 segundos

Com poucos lugares, 100 clientes ao mesmo tempo **não derrubam** o sistema: a
fila cresce e o último cliente espera. É atraso, não queda.

As esperas de 8 a 10 segundos entre mensagens **não** ocupam lugar: são
parâmetro mandado para a API do WhatsApp (`options_message.delay` e
`typing_ms`), quem espera é o provedor.

## O que falta, e só pelo painel do Cloudfy

1. **Número de workers e concorrência do n8n.** Não dá para ler com acesso de
   leitura; é configuração de infraestrutura. Para atender 100 ao mesmo tempo em
   poucos segundos são necessários da ordem de 100 lugares.
2. **Conexões do Postgres.** O servidor aceita **100 no total** e 37 já estão em
   uso em repouso (12 do pool do n8n, 4 do Chatwoot, 9 das APIs Supabase e da
   ponte, mais processos internos). Sobram cerca de 60. Como cada consulta dura
   1 ms, a conexão gira rápido e isso só vira problema se a concorrência for
   muito alta — mas é o teto de cima. Subir `max_connections`, ou pôr um
   PgBouncer na frente, remove o teto.
3. **Teste de carga real do caminho do robô.** Não foi feito. Não dá para rodar
   contra produção sem mandar mensagem de verdade para cliente, e duplicar o
   workflow não passa pelo limite de tamanho da ferramenta (o JSON tem 567 mil
   caracteres).

## Achados soltos

- `crm_vendas_wa_eventos` é consultada com seq scan **porque a tabela é
  minúscula hoje** (98 linhas). O índice `idx_crm_vendas_wa_eventos_historico`
  existe e passa a ser usado quando crescer. Nada a fazer.
- Chatwoot está devolvendo HTTP 401 na credencial guardada. Não afeta o robô de
  vendas (que usa Evolution e Meta), mas o atendimento pelo Chatwoot está fora.
- Os 13 workflows temporários estão **inativos**: não consomem nada em execução.
  Apagar é arrumação, não desempenho.
- 100 workflows ativos nesta instância, de 464 no total. Nenhum deles é
  descartável pelo nome: os que têm "TESTE" ou "BACKUP" no nome são rotinas de
  verdade (teste semanal de restauração de backup, backup diário, liberação de
  teste grátis do produto jurídico).
