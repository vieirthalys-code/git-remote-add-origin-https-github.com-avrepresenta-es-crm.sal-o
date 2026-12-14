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

## Feito em 14/12: limite de login por IP, de 20 para 120

`CRM_LOGIN_RATE` não era variável, e sim um **binding de rate limit** do
Cloudflare no worker `crmvendas` (namespace 35002). O código, na função
`securityLimit`, conta por `CF-Connecting-IP` quando o caminho é
`/api/login-session`. Com 20 por minuto, 100 pessoas atrás do mesmo IP de
escritório davam HTTP 429 a partir da 21ª.

Agora está **120 por minuto por IP**. O `CRM_API_RATE` continua 180 por minuto,
e para chamada com token ele conta por token, não por IP.

Como foi feito, sem derrubar nada e sem perder segredo:

1. O método foi testado primeiro num worker descartável (`av-teste-binding-inherit`,
   já apagado), para confirmar que `{"type":"inherit","name":"X"}` preserva o
   binding existente. Confirmado para `plain_text`, `secret_text` e `ratelimit`.
2. `PATCH /workers/scripts/crmvendas/settings`, em `multipart/form-data` com a
   parte `settings` (JSON puro dá HTTP 415), mandando os 23 bindings como
   `inherit` e só o `CRM_LOGIN_RATE` declarado com o limite novo. A lista foi
   montada a partir da configuração lida na hora, não digitada.
3. Conferido depois: 24 bindings antes, 24 depois, nenhum faltando nem com tipo
   trocado, os 7 segredos no lugar.

**Para voltar atrás:** o worker `crmvendas` está na versão 92. A versão
anterior é a 91 (`38151829-2066-4f03-8178-eb2e49e14824`, de 13/12). Voltar para
ela restaura código e bindings juntos.

Atenção de segurança: esse limite por IP é a trava de força bruta na borda.
Com 120 por minuto, uma tentativa de adivinhar senha a partir de um único IP
passa a ter mais fôlego. A proteção que resolve isso de verdade é contar
tentativa **por conta**, não por IP, e isso exige mexer no código do worker
`crmvendas`, que não é meu.

## O que NÃO deve ser feito: subir max_connections

`max_connections` tem contexto `postmaster`: **só muda com restart do
Postgres**, o que derruba CRM, robô e Chatwoot juntos. E a medição mostra que
não é necessário: com a consulta mais pesada em 1 ms, as cerca de 60 conexões
livres atendem milhares de consultas por segundo. Se um dia for preciso, o
caminho sem parada é PgBouncer na frente, não o restart.

## O que falta, e só pelo painel do Cloudfy

1. **Número de workers e concorrência do n8n.** Não dá para ler com acesso de
   leitura; é configuração de infraestrutura. Para atender 100 ao mesmo tempo em
   poucos segundos são necessários da ordem de 100 lugares.
2. **Teste de carga real do caminho do robô.** Não foi feito. Não dá para rodar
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
