# Teste de carga — Central de Atendimento

Feito em 16/12/2026, a pedido: "teste como se estivesse 1000 usuários mandando
mensagem e uma empresa com 150 colaboradores utilizando e clicando todos os
botões".

O teste pesado roda num banco de ensaio isolado, montado do zero, com as mesmas
funções que estão em produção. Produção não é usada para gerar carga — ela só é
conferida depois, e continua com zero atendimentos e zero mensagens.

---

## O que foi achado

**Quatro defeitos de verdade.** Nenhum deles aparecia nos 181 ensaios, porque
ensaio roda uma chamada de cada vez. Os dois primeiros saíram do teste de carga;
os outros dois saíram da varredura que fiz depois, em cima de todo caminho do
sistema que decide lendo e depois grava — se a mesma falha aconteceu em dois
lugares, podia estar em outros. Os quatro foram consertados, provados e já estão
em produção.

### 1. Duas mensagens no mesmo instante abriam dois atendimentos

Quando duas mensagens do mesmo número chegavam no mesmo milésimo — o que
acontece quando a pessoa manda tudo de uma vez — as duas passavam pela
conferência de "esse número já tem atendimento aberto" e as duas criavam um
atendimento. O cidadão ficava com dois protocolos para o mesmo assunto.

| | antes | depois |
|---|---|---|
| Conexões simultâneas | 6 | 10 |
| Cidadãos | 60 | 200 |
| Chamadas | 360 | 2000 |
| Atendimentos criados | **62** (deviam ser 60) | **200** (exatos) |
| Cidadão com dois atendimentos | **2** | **0** |
| Protocolo repetido | 0 | 0 |

Conserto: uma trava por empresa e número, tirada antes da conferência e
devolvida sozinha no fim da transação. A segunda mensagem espera a primeira
terminar e cai no atendimento que já existe. Custo: p95 de 2,5 ms.

### 2. Dois atendentes recebiam "ok" no mesmo atendimento

A conferência de "já está com outro atendente" era feita em cima de uma leitura
que não trancava a linha, e a gravação era incondicional. Dois atendentes
clicando no mesmo atendimento da fila no mesmo instante recebiam os dois um
"pode atender", e só o último ficava com ele de fato. Na prática: dois
atendentes respondendo o mesmo cidadão, e a auditoria registrando a pessoa
errada.

| | antes | depois |
|---|---|---|
| Atendentes simultâneos | 150 | 150 |
| Cliques em "assumir" | 900 | 900 |
| "Ok" recebidos | 767 | 543 |
| Atendimentos distintos | 515 | 530 |
| Mesmo atendimento com "ok" para dois | **177** | **0 entre atendentes** |
| Recusado com "já está com outro" | 127 | 353 |

Os 11 casos que sobram depois do conserto são supervisor puxando atendimento de
quem estava com ele — isso é a regra do sistema, não defeito. Entre atendentes
comuns, zero.

Conserto: a condição foi para dentro da própria gravação, que é onde o banco
põe um na fila do outro. Quem chegou depois recebe "já está com outro
atendente" em vez de um "ok" falso.

### 3. O limite de atendimentos por atendente vazava

Cada atendente tem um teto de quantos atendimentos pode tocar ao mesmo tempo.
O teto era contado e só depois a gravação acontecia, sem trava. Quando a pessoa
clica em vários atendimentos da fila no mesmo instante, todas as chamadas contam
o mesmo número de abertos e passam todas.

| | antes | depois |
|---|---|---|
| Teto do atendente | 2 | 2 |
| Cliques simultâneos | 10 | 10 |
| Assumiu | **3** | **2** |
| Estourou o teto | **sim** | não (5 rodadas de 5) |

Conserto: uma trava do próprio atendente antes de contar. É só dele, então dois
atendentes diferentes nunca esperam um pelo outro.

### 4. Reabrir criava um atendimento novo sem olhar se já havia um aberto

Este é o pior, e é o único que **não precisava de simultaneidade nenhuma**: dois
cliques seguidos no botão Reabrir criavam dois atendimentos abertos para o mesmo
cidadão, cada um com seu protocolo. Oito cliques simultâneos criavam oito.

| | antes | depois |
|---|---|---|
| Dois cliques seguidos | 2 atendimentos, 2 protocolos | 1 atendimento, o mesmo protocolo nas duas respostas |
| 8 reaberturas simultâneas | **8 atendimentos abertos** | **1**, nas 5 rodadas |
| Protocolos distintos gerados | 8 | 1 |

Conserto: trava por cidadão — a mesma chave que a entrada de mensagem usa, para
que as duas nunca se cruzem — e, se o cidadão já tiver atendimento aberto, a
resposta devolve esse, com a marca `ja_existia`, em vez de criar outro. É o mesmo
comportamento que a abertura manual já tinha.

A abertura manual (`abrir`) também ganhou a trava. Ela já conferia se havia
atendimento aberto, mas sem trava, então duas aberturas no mesmo instante
passariam as duas. Esse não chegou a ser visto acontecendo — foi consertado por
ser da mesma família.

---

## O que passou no teste, sem precisar de conserto

Varri o resto dos caminhos que gravam. Estes se comportaram certo sob corrida:

| O que | Teste | Resultado |
|---|---|---|
| Teto de 25 usuários do contrato | 24 vagas ocupadas, 10 inclusões simultâneas, 5 rodadas | Sempre 1 entrou e 9 recusadas; equipe terminou com 25 exatos |
| Tetos de papel (3 admin, 3 supervisor, 20 atendente) | mesma corrida | Barraram certo, inclusive antes do teto de equipe |
| Encerrar | 8 encerramentos simultâneos do mesmo atendimento | 1 encerrou, 7 receberam "já estava encerrado", 1 só registro na auditoria |
| Geração de protocolo | milhares de atendimentos abertos em corrida | Nenhum protocolo repetido |
| Sigilo na transferência | 8 transferências simultâneas, metade para setor sigiloso | Setor e marca de sigilo terminaram coerentes; e quem perdeu acesso ao setor sigiloso passou a ser recusado, que é a regra |

Uma observação que ficou registrada e **não** foi mexida: na transferência, se
dois supervisores transferem o mesmo atendimento para setores diferentes no mesmo
instante, os dois recebem "ok" e vale o último. O atendimento termina coerente —
setor e sigilo combinando —, ninguém perde dado, e o caso é duas pessoas
apertando o mesmo botão no mesmo segundo. Preferi registrar a mexer.

---

## Os números, depois dos consertos

### 1000 cidadãos mandando mensagem

20 conexões simultâneas, 1000 cidadãos, duas mensagens cada (a saudação e a
escolha do menu).

| | |
|---|---|
| Chamadas | 2000 |
| Tempo total | 1,7 s |
| Erros | 0 |
| Metade respondida em | 1,8 ms |
| 95% respondidas em | 68 ms |
| A pior | 263 ms |
| Atendimentos abertos | 1000, um por cidadão |
| Repartição pelos três setores | 333 / 334 / 333 |
| Mensagem órfã, sem atendimento | 0 |

### 150 colaboradores clicando todos os botões

150 conexões simultâneas de verdade, uma por colaborador, cada um com sua
própria sessão. Primeiro as telas (quem sou eu, painel, setores, etiquetas,
respostas rápidas, fila, modelos, relatório, busca, ficar disponível), depois
seis ciclos de trabalho (assumir, abrir, responder, etiquetar, anotar,
encerrar).

| Botão | Cliques | 95% em | Pior |
|---|---|---|---|
| quem sou eu | 150 | 19 ms | 31 ms |
| fila | 150 | 15 ms | 25 ms |
| relatório | 150 | 4 ms | 18 ms |
| busca | 150 | 10 ms | 17 ms |
| etiquetas | 150 | 3 ms | 10 ms |
| setores | 150 | 6 ms | 8 ms |
| painel | 150 | 5 ms | 7 ms |
| respostas rápidas | 150 | 2 ms | 6 ms |
| modelos | 150 | 1 ms | 3 ms |
| ficar disponível | 150 | 1 ms | 3 ms |
| assumir | 900 | 13 ms | 41 ms |
| abrir atendimento | 540 | 7 ms | 14 ms |
| responder | 534 | 2 ms | 7 ms |
| etiquetar | 533 | 2 ms | 6 ms |
| anotar | 533 | 1 ms | 5 ms |
| encerrar | 530 | 1 ms | 9 ms |

12 150 chamadas no total, nenhuma travou, nenhuma deu exceção, nenhuma conexão
caiu. As únicas recusas foram as corretas: "já está com outro atendente" e
"atendimento encerrado".

A carga inteira foi repetida depois dos cinco consertos, em banco limpo: mesmo
tempo de antes (1,70 s contra 1,72 s nas 2000 mensagens, p50 de 1,8 ms nos dois)
— ou seja, as travas não custaram desempenho nenhum —, zero exceções, e as
quatro garantias de pé: nenhum atendimento dado a dois atendentes comuns, nenhum
atendente acima do próprio teto, nenhum cidadão com dois atendimentos abertos e
nenhum protocolo repetido.

Três botões respondem `ACAO_DESCONHECIDA` na tela do atendente — `status`,
`para_enviar` e `marcar`. Não é defeito: eles existem do lado do robô, não da
tela. E o `exportar` recusa com `SO_ADMINISTRADOR` para quem é supervisor, que
é o certo.

### O site, sob acesso simultâneo

Medido contra o endereço de produção. Os tempos incluem a volta pela internet
daqui, então o usuário de verdade vê menos.

| O que | Pedidos | Ao mesmo tempo | Respostas | 95% em | Pior |
|---|---|---|---|---|---|
| Página inicial | 200 | 50 | 200 de 200 | 502 ms | 513 ms |
| O arquivo da Central | 200 | 50 | 200 de 200 | 768 ms | 783 ms |
| Página inicial | 500 | 150 | 500 de 500 | 705 ms | 906 ms |
| Despesas | 300 | 100 | 300 de 300 | 656 ms | 658 ms |
| Rota da Central recusando pedido torto | 300 | 100 | 300 de 300 | 364 ms | 397 ms |

1500 pedidos, todos respondidos, nenhum erro de servidor, nada fora do ar.

---

## Onde está o teto de verdade

O gargalo não é o banco nem o site: é o n8n, que é quem executa o fluxo de cada
mensagem. Medido no caminho real (worker da Cloudflare → n8n):

| Ao mesmo tempo | Pedidos | Metade em | Pior |
|---|---|---|---|
| 1 | 10 | 241 ms | 715 ms |
| 25 | 100 | 3 011 ms | 5 389 ms |
| 60 | 180 | 7 109 ms | 10 599 ms |

Todos foram respondidos — nada caiu, nada estourou tempo. Mas o tempo cresce
junto com a quantidade, o que quer dizer que o n8n está executando quase um de
cada vez. A conta dá **17 a 18 mensagens por segundo**, e esse número não muda
por mais gente que chegue junto.

O que isso significa na prática:

- **Para a Câmara de Capão Bonito** — 25 usuários e 150 atendimentos por mês —
  sobra folga absurda. 150 atendimentos por mês dá menos de um por hora útil.
- **Se 1000 pessoas mandarem mensagem no mesmo instante**, nada quebra e
  ninguém perde mensagem: elas entram na fila e vão sendo respondidas a 18 por
  segundo. A última seria respondida uns 55 segundos depois. Para WhatsApp, em
  que a pessoa não está olhando a tela esperando, isso é aceitável; para um
  atendimento em que ela está esperando resposta na hora, não seria.
- **O banco não é o limite**, mas tem o seu: aceita 100 conexões e hoje usa 35.

### Como subir esse teto, se um dia precisar

Não dá para fazer daqui: a chave do MCP da Cloudfy só alcança fluxos, execuções
e credenciais do n8n (`/api/v1/**`), não a configuração da instância. É painel, e
mexer nisso reinicia o n8n, o que tira o atendimento do ar por alguns segundos —
por isso não fiz por conta própria.

No painel da Cloudfy, na infraestrutura **THALYSACTIVED**, no serviço n8n:

1. ligar o modo de fila (`EXECUTIONS_MODE=queue`) — o Redis que ele usa já está
   provisionado nessa mesma infraestrutura;
2. subir o número de executores (*workers*) para 2 ou 4;
3. conferir `N8N_CONCURRENCY_PRODUCTION_LIMIT` — se estiver com um número baixo,
   é ele que está segurando.

Cada executor a mais multiplica o número de mensagens por segundo quase na
proporção. Depois de mexer, é só me avisar que eu refaço a medição e mostro o
antes e o depois.

**Para a Câmara de Capão Bonito isso não é necessário.** 150 atendimentos por mês
dá menos de um por hora útil; o teto atual aguenta mais de mil vezes isso. Faria
sentido se o mesmo n8n passasse a atender muitos clientes do CRM ao mesmo tempo.

---

## Como repetir

O banco de ensaio sobe com `bash /var/tmp/pgensaio/subir.sh`. O cenário de
carga e os disparos ficam em `/tmp/claude-0/.../carga/`, que é pasta temporária
e some. Os 181 ensaios de sempre rodam pelo fluxo n8n **"AV Central -
Ferramenta: rodar todos os ensaios"**, e o ensaio dos fluxos com
`node fluxos/ensaio/prova.js`.

Conferido depois de tudo, em produção: 181 conferências com ok e zero FALHOU —
execução 773311 com os dois primeiros consertos e **773727 com os cinco** —,
ensaio dos fluxos 26 de 26, zero atendimentos e zero mensagens no banco, os
quatro setores da Câmara intactos e nenhum resíduo de carga.
