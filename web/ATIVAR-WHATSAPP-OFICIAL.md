# Ligar o WhatsApp oficial — o que falta, na ordem

O sistema está pronto e provado. O que falta é tudo de painel: cinco coisas
que só quem tem a conta pode fazer, e uma que se faz na própria tela do CRM.
Os passos 1 a 6 estão em ordem de dependência — cada um precisa do anterior. O
passo 7 é de segurança, não depende de nenhum outro e pode ser feito a qualquer
momento, inclusive hoje.

## 1. Pagar a conta da Meta

Enquanto a conta não está regular, a Meta recusa envio (foi o erro 141006).
Painel: **business.facebook.com › Configurações do negócio › Faturamento**.

## 2. Dar a conta do WhatsApp para o usuário do sistema

Esse é um passo que costuma passar batido, e hoje ele está faltando. Confira:

> O token que o CRM usa pertence ao usuário do sistema **"N8N - WhatsApp AV"**.
> Perguntei à Meta, hoje, quais contas de WhatsApp estão atribuídas a esse
> usuário. A resposta foi uma lista vazia. Ou seja: o token está vivo e a Meta
> responde a ele, mas ele ainda não manda em número nenhum.

Painel: **business.facebook.com › Configurações do negócio › Usuários ›
Usuários do sistema**, escolher "N8N - WhatsApp AV", clicar em **Adicionar
ativos**, escolher **Contas do WhatsApp**, marcar a conta e dar as duas
permissões de controle total (gerenciar e enviar mensagens).

Para conferir depois, sem precisar de mim: no n8n, abrir **"AV Central -
Ferramenta: conferir a conta da Meta"** e clicar em executar. Se a conta
aparecer na lista, esse passo está feito.

## 3. Guardar a chave do aplicativo no painel da Cloudflare

A chave (*app secret*) não entra em arquivo nenhum do sistema, de propósito.
Ela fica só no painel.

Painel: **dash.cloudflare.com › Workers & Pages › `av-agenda-tema` ›
Settings › Variables and Secrets › Add › Type: Secret**, com o nome exatamente
`META_APP_SECRET` e o valor copiado de **developers.facebook.com › o seu
aplicativo › Configurações › Básico › Chave secreta do aplicativo**.

Enquanto a chave não estiver guardada, a porta fica **fechada**: o sistema
recusa tudo que chega, em vez de deixar passar sem conferir.

## 4. Apontar o webhook da Meta para o endereço certo

Painel: **developers.facebook.com › o seu aplicativo › WhatsApp ›
Configuração**, campo *Callback URL*:

```
https://crmvendas.avtecnologias.com.br/api/whatsapp-meta
```

No campo *Verify token*, qualquer palavra com 8 letras ou mais serve — ela só é
usada no aperto de mão. Depois, em **Campos do webhook**, assinar `messages`.

Esse endereço é o que confere a assinatura de cada chamada. Não use o endereço
direto do n8n: ele existe, mas não confere assinatura nenhuma — quem souber a
URL conseguiria injetar mensagem falsa. O passo 7 fecha essa porta.

## 5. Cadastrar o número na tela

Painel: o próprio CRM, em **Atendimento ao vivo › Cadastros › Números
oficiais**. Entra o identificador que a Meta dá ao número (*phone number ID*),
o telefone, um apelido e para onde vai quem chegar por ali.

Mensagem que chegar de um identificador que não está cadastrado é recusada, de
propósito.

## 6. Cadastrar os modelos de mensagem

Painel: **business.facebook.com › Gerenciador do WhatsApp › Modelos de
mensagem**. Quem aprova é a Meta, e leva de minutos a um dia — por isso convém
cadastrar assim que a conta liberar, e não na véspera da apresentação.

Depois de aprovados, o CRM lê a lista sozinho toda madrugada. Para não esperar
a madrugada, basta abrir no n8n o fluxo **"AV Central de Atendimento - Modelos
aprovados pela Meta"** e clicar em executar.

## 7. Fechar a porta dos fundos do n8n

Hoje a conferência de assinatura acontece na Cloudflare, no endereço do passo 4.
Só que o endereço direto do n8n continua aberto: quem descobrir aquela URL
manda uma mensagem falsa como se fosse a Meta, e o sistema abre atendimento e
responde. Nunca aconteceu, e a URL não está escrita em lugar nenhum público,
mas é a única fresta que sobrou.

O conserto é uma senha de passagem que só a Cloudflare conhece. A Cloudflare
passou a mandá-la junto de cada chamada (já está no ar, desde 16/12); falta
guardá-la nos dois painéis, e aí o n8n passa a exigir.

São dois painéis e a **mesma** palavra nos dois. Ela não deve passar pelo chat,
nem por e-mail, nem por WhatsApp — é digitada direto no painel, igual a uma
senha de banco.

**Primeiro, tirar a palavra.** Serve qualquer coisa com 40 letras e números
embaralhados, sem espaço e sem acento. Se preferir que o computador sorteie, no
terminal do seu Mac:

```bash
openssl rand -hex 32
```

**Painel 1, Cloudflare.** Workers & Pages › **av-agenda-tema** › Settings ›
Variables and Secrets › *Add*. Tipo **Secret**, nome exatamente:

```
AV_PONTE
```

O valor é a palavra sorteada. Salvar e esperar o worker subir de novo (uns
segundos).

**Painel 2, n8n.** Credentials › *Create credential* › **Header Auth**. Nome da
credencial: `Ponte da Cloudflare`. Nos dois campos:

```
x-av-ponte
```

(esse é o *Header Name*) e, no *Header Value*, a mesma palavra do painel 1.

**Depois me avisa.** Eu ligo a exigência nos dois gatilhos do fluxo de entrada
e faço a prova na sua frente: chamada pela Cloudflare continua entrando, e
chamada direta no endereço do n8n passa a voltar como não autorizada. Isso leva
dois minutos.

Enquanto os dois painéis não estiverem preenchidos, nada muda e nada quebra: a
Cloudflare simplesmente não manda a palavra, e o n8n não cobra. A ordem é
proposital — o contrário derrubaria o atendimento.

---

## Como testar cada passo, na hora

Cada passo tem um jeito de conferir sozinho, sem esperar ninguém. A coluna
"antes" é o que responde hoje, 16/12, conferido agora.

| Passo | Como testar | Antes | Depois de feito |
|---|---|---|---|
| 1. Conta paga | tentar um envio pela tela | recusa `141006` | a mensagem sai |
| 2. Conta atribuída ao usuário | no n8n, executar **"Ferramenta: conferir a conta da Meta"** | lista de contas **vazia** | a conta da Câmara aparece na lista |
| 3. Chave guardada | o comando de teste abaixo | `503 CHAVE_DA_META_NAO_CONFIGURADA` | `403` (assinatura inválida) |
| 4. Webhook apontado | o botão **Verificar e salvar** da própria Meta | — | a Meta aceita e marca `messages` |
| 5. Número cadastrado | abrir **Cadastros › Números oficiais** | nenhum canal | o número aparece com o setor de destino |
| 6. Modelos aprovados | no n8n, executar **"Modelos aprovados pela Meta"** | 0 modelos | os modelos aprovados aparecem na tela de envio |
| 7. Porta dos fundos | o segundo comando abaixo | `200 Workflow was started` | `403` |

Teste do passo 3 — a porta da assinatura:

```bash
curl -i -X POST https://crmvendas.avtecnologias.com.br/api/whatsapp-meta -H 'content-type: application/json' --data '{"object":"whatsapp_business_account","entry":[]}'
```

Teste do passo 7 — a porta dos fundos do n8n:

```bash
curl -i -X POST https://possessivebull-n8n.cloudfy.live/webhook/whatsapp-oficial-67a325ac2c0db1c4 -H 'content-type: application/json' --data '{"object":"whatsapp_business_account","entry":[]}'
```

### O teste final, de ponta a ponta

Com os passos 1 a 5 prontos, mandar uma mensagem de WhatsApp comum, de um
celular qualquer, para o número da Câmara. Em segundos tem que acontecer tudo
isto, e dá para conferir item por item:

1. a mensagem aparece em **Atendimento ao vivo**, na fila;
2. o atendimento ganha um protocolo no formato `2026-000001`;
3. o cidadão recebe de volta o menu automático, em mensagens separadas;
4. escolhendo uma opção, o atendimento vai para o setor daquela opção;
5. um atendente assume e a IA para de responder sozinha;
6. a resposta do atendente chega no celular;
7. a mensagem fica marcada como entregue, e depois como lida.

Se algum desses sete não acontecer, o lugar de olhar é o registro de execuções
do fluxo **"AV Central de Atendimento - WhatsApp oficial (entrada)"** no n8n:
desde 16/12 toda falha ali também dispara um aviso por e-mail.

## Depois dos passos

O primeiro teste de verdade é mandar uma mensagem com foto para o número. O que
deve acontecer, em ordem: abre atendimento com protocolo, a foto aparece na
conversa com nome e tamanho, abre ao clicar, e a resposta do atendente sai pelo
WhatsApp.

Se quiser, eu acompanho esse primeiro teste e confirmo cada pedaço pelos
registros — é só avisar quando os passos 1 a 4 estiverem feitos.
