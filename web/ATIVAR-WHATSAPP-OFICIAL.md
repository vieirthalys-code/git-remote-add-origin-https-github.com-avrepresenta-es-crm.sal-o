# Ligar o WhatsApp oficial — o que falta, na ordem

O sistema está pronto e provado. O que falta é tudo de painel: quatro coisas
que só quem tem a conta pode fazer, e uma que se faz na própria tela do CRM.
Está em ordem de dependência: cada passo precisa do anterior.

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
URL conseguiria injetar mensagem falsa. (Dá para fechar isso também, com uma
senha de passagem entre a Cloudflare e o n8n. É meia hora de trabalho e eu não
mexi porque é configuração de segurança e você pediu para avisar antes.)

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

---

## Depois dos seis passos

O primeiro teste de verdade é mandar uma mensagem com foto para o número. O que
deve acontecer, em ordem: abre atendimento com protocolo, a foto aparece na
conversa com nome e tamanho, abre ao clicar, e a resposta do atendente sai pelo
WhatsApp.

Se quiser, eu acompanho esse primeiro teste e confirmo cada pedaço pelos
registros — é só avisar quando os passos 1 a 4 estiverem feitos.
