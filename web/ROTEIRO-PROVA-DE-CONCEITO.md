# Roteiro da prova de conceito — Câmara Municipal de Capão Bonito

Para quem for demonstrar. Cada bloco do edital, onde está na tela, o que
clicar na frente da comissão e a prova que já existe gravada.

Tudo abre em **Atendimento ao vivo**, dentro do CRM de Vendas. Lá em cima
ficam as abas: Fila, Meus atendimentos, Buscar, Relatórios, Cadastros e
Registro. As três últimas só aparecem para administrador e supervisor.

## 1. WhatsApp oficial, dois números, sem QR Code

**Onde:** Cadastros › Números oficiais.

**Como mostrar:** a tela traz sempre os dois lugares, mesmo vazios. Em cada
um entra o identificador que a Meta dá ao número, o telefone, um apelido e
para onde vai quem chegar por ali — um setor fixo ou o menu do robô. Dá para
desligar um número sem apagar o cadastro. Número com atendimento em aberto o
sistema se recusa a apagar.

Vale dizer na hora: não existe QR Code em lugar nenhum. A ligação é pela API
oficial da Meta, com webhook. Mensagem que chegar de um identificador que não
está cadastrado é recusada.

**Prova gravada:** ensaio da fase 4, 38 de 38 em produção, cobrindo os dois
números trabalhando independentes. E um teste pelo WhatsApp de verdade: a
Meta confirmou o endereço, a mensagem abriu atendimento com protocolo, veio
saudação e menu em mensagens separadas, a escolha do menu levou ao setor, a
IA respondeu e o recibo de leitura marcou a mensagem como lida.

**Falta:** ativar os números na conta da Meta, que depende do pagamento
(erro 141006). O resto já está pronto esperando por eles.

## 2. Os números de gente: 25, 20, 3, 3 e 10

**Onde:** Cadastros › Equipe (o teto aparece escrito na própria tela) e
Cadastros › Setores.

**Como mostrar:** a tela da Equipe mostra "X de 25 pessoas · X de 3
administradores · X de 3 supervisores · X de 20 atendentes". Tentar cadastrar
o quarto administrador para ver o sistema recusar é uma boa demonstração.
Setores param em 10.

Os três papéis são administrador, supervisor e atendente, e cada um enxerga
coisa diferente: atendente vê a fila e o que é dele; supervisor vê a casa
toda, distribui e transfere; administrador cuida dos cadastros.

**Prova gravada:** ensaio da fase 3, 40 de 40 em produção, com os tetos
conferidos um por um.

## 3. Fila, transferência, protocolo, etiqueta, nota interna, resposta pronta

**Onde:** Fila e Meus atendimentos. Os cadastros de etiqueta e de resposta
pronta ficam em Cadastros.

**Como mostrar, em ordem:**

1. Na Fila, assumir um atendimento. Ele sai da fila de todo mundo e vai para
   Meus atendimentos.
2. Mostrar o protocolo no alto da conversa. Ele é sequencial por ano
   (2026-000001, 2026-000002). Se o cidadão voltar depois de encerrado, o
   atendimento novo nasce ligado ao antigo.
3. Pôr uma etiqueta.
4. Escrever uma nota interna, e dizer o que ela é: só a equipe vê, o cidadão
   nunca.
5. Usar uma resposta pronta.
6. Transferir para outro setor ou para outra pessoa, e mostrar que a
   transferência fica registrada com quem transferiu e por quê.
7. Marcar como "aguardando retorno" e depois encerrar.

**Prova gravada:** ensaio da fase 2, 28 de 28 em produção.

## 4. Robô: menu, horário e a IA que sai da frente

**Onde:** Cadastros › Menu do robô, Cadastros › Horário e Cadastros ›
Configuração.

**Como mostrar:** o menu é montado na tela, opção por opção, cada uma
apontando para um setor. O horário é por faixa: dia da semana, abre, fecha, e vale
para a central inteira ou só para um setor. Para fechar no almoço, cadastram-se
duas faixas no mesmo dia — 08:00 às 12:00 e 13:00 às 17:00. Sem nenhuma faixa
cadastrada, a central atende a qualquer hora, e feriado fecha o dia inteiro.
Fora do horário o robô avisa e guarda o recado.

Na Configuração tem o quadro **"O que o robô pode dizer"**. É o ponto que
mais impressiona: o texto escrito ali é tudo que a IA tem permissão de
responder. O que não estiver escrito, ela não inventa — encaminha para uma
pessoa. Demonstração que foi feita e funcionou: com um texto curto sobre
horário e endereço, a pergunta "vocês abrem no sábado?" foi respondida em
quatro mensagens separadas, e a pergunta "qual foi o salário do presidente da
Câmara em 2024?" recebeu "vou passar para quem cuida do assunto".

E o combinado da IA com a pessoa: quando alguém assume o atendimento, a IA
cala na hora. Quando o atendimento é encerrado, ela volta a atender quem
chegar depois. Dá para ligar e desligar a IA no meio da conversa, à mão.

**Prova gravada:** ensaio da fase 4, 38 de 38, e o teste pelo WhatsApp de
verdade citado no bloco 1.

## 5. Ouvidoria sigilosa

**Onde:** Cadastros › Setores, na marca "sigiloso".

**Como mostrar:** criar um setor sigiloso e mandar um atendimento para ele.
Quem não é daquele setor não vê o atendimento, não vê a conversa e não acha
na busca — **nem administrador**. Na tela some; no banco também, porque o
corte é dentro da função, não na aparência.

**Prova gravada:** fase 4 confere isso, inclusive o caso do administrador que
não é do setor.

## 6. Painel em tempo real, busca e exportação

**Onde:** o painel fica no alto, sempre visível. Busca e Relatórios são abas.

**Como mostrar:** o painel traz nove números: na fila, em atendimento,
aguardando retorno, encerrados hoje, **espera média**, **duração média**,
**1ª resposta média**, gente atendendo agora e se o atendimento está aberto ou
fora do horário. Enquanto a tela está em Fila ou em Meus atendimentos, eles se
atualizam sozinhos de 12 em 12 segundos, sem ninguém apertar nada.

Em Buscar: por protocolo, por nome, por número de telefone, por período (De e
Até), por setor e por situação. Vale demonstrar uma coisa que costuma
surpreender: a busca também acha por uma palavra dita dentro da conversa, não
só pelo que está no cadastro.

Em Relatórios: o resumo por setor com atendimentos, encerrados, espera média
e duração média. Nos três lugares — Buscar, Relatórios e Registro — ficam os
mesmos botões: **Baixar CSV**, **Baixar Excel** e **Gerar PDF**. O PDF sai
pela impressão do navegador, já formatado só com a tabela, sem menu nem
botão.

## 7. Segurança: duas etapas, registro, auditoria, backup, LGPD

**Onde:** Cadastros › Duas etapas, aba Registro, e o backup roda sozinho.

**Como mostrar:**

- **Duas etapas:** na tela de Duas etapas o administrador liga a exigência.
  Dali em diante, administrador sem segunda etapa não entra. O código é o
  padrão de seis dígitos do Google Authenticator e semelhantes (RFC 6238).
- **Registro:** a aba Registro lista o que cada pessoa fez, com data, hora,
  quem foi e em qual atendimento. Assumir, transferir, encerrar, reabrir,
  ligar e desligar a IA, mexer em cadastro — tudo cai ali. Ninguém apaga.
- **Backup diário:** roda todo dia às 03:50 e manda o arquivo para o Google
  Drive. O arquivo leva todas as tabelas da Central, o nome e o tipo de cada
  coluna e o texto de todas as funções, que é o que faz dar para voltar de
  verdade. Depois de mandar, o sistema confere que chegou e só então marca
  como salvo; se não confirmar, para com erro e avisa. Arquivo com mais de 45
  dias é apagado, nunca deixando menos de sete guardados.
- **LGPD e treinar IA:** os dados da Câmara ficam no banco da Câmara. A IA é
  consultada sem autorização de treinamento, e o contrato pode dizer isso com
  todas as letras.

**Prova gravada:** fase 3, 40 de 40, com os seis números oficiais de teste do
padrão de código. Fase 5, 22 de 22. E um backup de verdade no Google Drive:
arquivo `crm-atendimento-backup-2026-12-15_1141.json.gz`, 29.979 bytes,
registrado e conferido pela impressão digital.

## 8. Disponibilidade, nuvem, implantação e treinamento

Site em nuvem na Cloudflare, banco e automações em nuvem no Cloudfy. Não tem
máquina na Câmara para dar defeito.

Implantação em 15 dias úteis: o sistema já existe e já está no ar. O que entra
no prazo é cadastrar setores, equipe, menu, horário e os dois números, mais o
treinamento.

Treinamento para 20 pessoas: a tela foi escrita para quem nunca usou nada
disso. Não aparece código, nem sigla, nem nome técnico em canto nenhum.

## 9. O que dizer se perguntarem o que ainda não está pronto

Duas coisas, e as duas com resposta:

1. **Os dois números oficiais ainda não estão ativos na Meta** — depende do
   pagamento da conta. O sistema inteiro já está pronto para eles: é cadastrar
   o identificador na tela Números oficiais e apontar o webhook.
2. **A chave do aplicativo da Meta ainda precisa ser guardada no painel da
   Cloudflare.** A conferência da assinatura `X-Hub-Signature-256` já está
   feita e testada: chamada com assinatura trocada, com o corpo mexido depois
   de assinado ou sem assinatura nenhuma é recusada e não chega no banco. Falta
   só guardar a chave, o que é de propósito uma coisa que só a Câmara ou a AV
   fazem pelo painel — ela não fica escrita em arquivo nenhum do sistema.

Se perguntarem como a assinatura é conferida, a resposta curta: a Meta assina
cada chamada; o sistema refaz a conta com a chave do aplicativo e compara antes
de deixar o recado entrar. Enquanto a chave não estiver guardada, a porta fica
fechada em vez de aberta — recusa tudo, em vez de deixar passar sem conferir.
