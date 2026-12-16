# Revisão nó a nó do n8n e da Cloudfy — 16/12/2026

Olhei um por um os nós dos cinco fluxos da Central de Atendimento e do fluxo de
alerta, e conferi os serviços da Cloudfy. Não foi leitura por cima: li o código
de cada nó de código, cada consulta de banco, cada condição e o que cada nó faz
quando a coisa dá errado.

A pergunta era: o que pode cair, travar ou dar erro. Achei cinco coisas.
Todas consertadas e provadas.

## Como estavam os serviços da Cloudfy

| Serviço | Estado |
|---|---|
| n8n | responde, 431 ms |
| Postgres | responde, 515 ms |
| Redis | responde, 541 ms |
| Evolution (WhatsApp não oficial) | responde, 507 ms |
| Supabase | responde, 429 ms |
| Chatwoot | **credencial recusada (401)** |

O Chatwoot está com a senha guardada errada. **Não atrapalha em nada aqui**: a
Central fala direto com a Meta, não passa pelo Chatwoot. Fica anotado porque um
dia pode ser usado.

## O que achei de errado, e o conserto

### 1. A mesma mensagem podia sair duas vezes para o cidadão

A fila de saída marca a mensagem como "saindo" para dois disparos nunca levarem
a mesma. Isso estava certo. Mas existe também um destravamento: o que fica preso
"saindo" tempo demais volta sozinho para a fila, senão uma mensagem ficaria
parada para sempre se o disparo morresse no meio.

Esse destravamento contava o tempo **desde que a mensagem foi escrita**, não
desde que ela começou a sair. Numa fila grande, a mensagem espera sua vez e já
entra em voo "vencida": a passada seguinte a devolvia para a fila enquanto a
primeira ainda estava mandando, e o cidadão recebia a mesma coisa duas vezes.

**Provado antes de consertar**, no banco de ensaio: a primeira passada entregou
a mensagem ao disparo, e a segunda entregou a mesma mensagem de novo.

Agora a fila anota a hora de começar a sair, e só destrava o que está parado há
mais de 15 minutos — folga maior que o tempo máximo de uma passada do disparo.
Depois do conserto: sai uma vez só, e as duas passadas seguintes não repetem. O
que travou de verdade há 20 minutos continua voltando para a fila, e o que está
saindo há 2 minutos não é mexido.

### 2. Arquivo que a Meta não aceita ficava tentando para sempre, calado

No caminho de arquivo, três nós não tinham tratamento de erro: virar o arquivo,
subir na Meta e guardar o identificador. Se a Meta recusasse o arquivo (grande
demais, tipo não aceito), a passada inteira caía. A mensagem continuava na fila,
era pega de novo um minuto depois, falhava de novo — para sempre, e ninguém
ficava sabendo.

Agora a recusa de subir arquivo vai para o mesmo lugar que a recusa de envio: a
mensagem é marcada como falhou, com o motivo, e o atendente vê na tela.

### 3. Mensagem já entregue podia ser enviada de novo

Os nós que anotam "saiu" e "a Meta recusou" não tentavam de novo. Se o banco
desse um soluço de um segundo bem nessa hora, a mensagem **já tinha chegado no
celular do cidadão** mas continuava marcada como "saindo" — e seria enviada de
novo na passada seguinte.

Agora esses dois nós tentam até quatro vezes, com pausa entre as tentativas.

O nó que **manda** pela Meta continua sem nova tentativa, de propósito: tentar
de novo um envio é justamente o que duplica mensagem quando a primeira deu certo
e só a resposta se perdeu.

### 4. Mensagem do cidadão podia sumir sem deixar rastro

O fluxo de entrada responde 200 para a Meta na hora em que recebe, antes de
gravar. É o certo (a Meta corta quem demora), mas quer dizer que qualquer falha
depois disso some com a mensagem: a Meta acha que entregou, e o cidadão fica
sem resposta.

Nenhum nó de banco desse fluxo tentava de novo. Agora todos tentam, e o que
grava a mensagem do cidadão tenta quatro vezes.

Outro ponto no mesmo fluxo: o nó que quebra a resposta da IA em mensagens
descobria de qual atendimento era cada resposta pela ligação entre os itens,
dentro do laço. Quando a IA falha, o nó dela continua assim mesmo e essa ligação
pode se perder — e aí o laço estourava, derrubando a passada inteira, levando
junto a mensagem de quem escreveu. Agora a conta é por posição, protegida, e sem
saber de qual atendimento é, ele não escreve nada: melhor não responder do que
responder para a pessoa errada.

### 5. Falha de automação morria calada

Existe um fluxo de alerta pronto, com aviso por e-mail e uma pausa de 15 minutos
para não encher a caixa. Só que **nenhum dos quatro fluxos da Central apontava
para ele** — só o de backup apontava. No n8n, o fluxo de alerta só dispara para
quem aponta para ele nas configurações.

Agora os quatro apontam. E os que não tinham limite de tempo ganharam um, para
nenhuma passada ficar pendurada para sempre.

| Fluxo | Avisa em caso de falha | Limite de tempo |
|---|---|---|
| WhatsApp oficial (entrada) | ligado | 5 min |
| API da Central | ligado | 30 s |
| Disparar WhatsApp oficial | ligado | 10 min |
| Modelos aprovados pela Meta | ligado | 10 min |
| Backup diário | já estava | 30 min |

## O que estava bom e não precisou mexer

- **A reserva da fila.** `FOR UPDATE ... SKIP LOCKED` com a marcação na mesma
  transação: dois disparos ao mesmo tempo nunca levam a mesma mensagem.
- **O fluxo de backup.** É o mais bem feito de todos: limite de tempo, aviso de
  falha, parada com erro se o backup não for confirmado, e uma trava que só
  apaga backup antigo se houver pelo menos 7 recentes.
- **A API da Central.** Confere o formato antes de encostar no banco, o nó do
  banco tem tratamento de erro, e a resposta cai em "servidor indisponível" em
  vez de deixar a tela travada esperando.
- **Todos os nós de código.** Escritos com cuidado: `|| {}` em tudo, conferência
  de lista antes de percorrer, leitura de JSON dentro de proteção.
- **Nome de arquivo que o cidadão manda.** Já era limpo de vírgula, aspas e
  barra antes de ir para o banco.

Também troquei, nos dois fluxos, os valores que vão para o banco de "texto
separado por vírgula" para **lista**. O n8n reparte aquele texto nas vírgulas, e
bastava um tipo de arquivo com vírgula para desalinhar a consulta inteira. Em
lista isso não existe mais. A API da Central já fazia assim; agora os outros
também.

## O que não dá para provar daqui

- **O e-mail de alerta chegando.** No n8n o fluxo de alerta só dispara em
  execução de verdade, não em teste. Conferi que a corrente está inteira (o
  gatilho de erro, a função que grava e decide, a pausa de 15 minutos, o envio),
  mas a prova final é a primeira falha de verdade.
- **O caminho de arquivo de ponta a ponta.** Depende da conta da Meta estar
  ativa, que é o item que está parado no painel.

## Prova

| O que foi rodado | Resultado |
|---|---|
| Ensaios do banco, no ensaio | 182 de 182 |
| Ensaios do banco, **em produção** | 182 de 182, nenhuma falha |
| Ensaio dos fluxos (`prova.js`) | 26 de 26 |
| Ensaio dos nós de erro (`prova-nos.js`, novo) | 12 de 12 |
| Aperto de mão Meta → Cloudflare → n8n | chegou e voltou |
| Site (início, despesas, arquivo da Central) | 200, 200, 200 |
| Arquivo da Central no ar x no repositório | mesmo `sha256` |
| Os cinco fluxos | continuam ativos |

Os ensaios de produção desfazem tudo no fim: não fica nada no banco.

O ensaio 22 da fase 4 precisou ser corrigido junto. Ele envelhecia só a hora em
que a mensagem foi escrita, e o que passou a valer é a hora de começar a sair.
Já que estava ali, ganhou o par que faltava — o 22b, que é justamente o que pega
a duplicata.
