# Central de Atendimento (licitação Capão Bonito)

O que foi acrescentado ao CRM de Vendas para atender o edital da Câmara
Municipal de Capão Bonito. Tudo é acréscimo: nenhuma tabela, tela, rota ou
arquivo que já existia foi apagado ou alterado.

## Onde cada coisa mora

**Banco (Postgres do Cloudfy)** — 22 tabelas novas, todas com nome começando
em `crm_atend_`, e as funções que mexem nelas. Os arquivos que criam tudo isso
estão em `sql/`:

- `atendimento-fase1.sql` — as tabelas, com RLS por empresa.
- `atendimento-fase2.sql` — `crm_atend_api`, a função de operação do dia a dia
  (fila, assumir, responder, nota, etiqueta, transferir, pendente, encerrar,
  reabrir, ligar e desligar a IA, busca, relatório, registro de ações).
- `atendimento-fase3.sql` — `crm_atend_cadastro_api`, os cadastros (setores,
  equipe, etiquetas, respostas prontas, horário, feriados, menu do chatbot,
  configuração) com os tetos do edital, mais a verificação em duas etapas
  obrigatória para administrador.
- `atendimento-fase4.sql` — a porta do robô: a tabela `crm_atend_canais` (os
  dois números oficiais), o campo "o que o robô pode dizer" na configuração e
  `crm_atend_robo_api`, que recebe a mensagem que chega, decide o que fazer,
  guarda a conversa, devolve as falas e controla a fila de envio. Essa função
  **não** é liberada para o site: só o n8n, que tem a senha do banco, a
  alcança.
- `atendimento-fase5-backup.sql` — o backup diário: a tabela
  `crm_atend_backups` (o caderno de tudo que já foi guardado),
  `crm_atend_backup_exportar()`, que monta num arquivo só todas as tabelas da
  Central, com o nome e o tipo de cada coluna e o texto de todas as funções, e
  `crm_atend_backup_situacao()`, que responde se o backup está em dia. Nada
  disso é liberado para o site.
- `atendimento-fase6-arquivos.sql` — os arquivos: a tabela
  `crm_atend_arquivos`, que guarda os bytes de cada foto, vídeo, áudio ou
  documento com a impressão digital, e as funções que o fluxo do WhatsApp usa
  para guardar o que chega, entregar o que vai sair e anotar o identificador
  que a Meta devolve. O teto é 25 MB por arquivo, que é o do WhatsApp.
- `atendimento-fase7-modelos.sql` — os modelos aprovados pela Meta: a tabela
  `crm_atend_modelos`, a função que guarda o que a Meta respondeu (traduzindo
  a situação para português) e a que monta o texto final preenchendo as
  lacunas. Modelo que sumiu da Meta fica pausado, nunca é apagado.
- `atendimento-fase8-meta.sql` — a ponte com a Meta: o número da conta da Meta
  aprendido sozinho na primeira mensagem que chega, a lista desses números
  para o fluxo dos modelos percorrer, e o recado de anexo que não desceu.
- `atendimento-fase2-ensaio.sql`, `atendimento-fase3-ensaio.sql`,
  `atendimento-fase4-ensaio.sql`, `atendimento-fase5-ensaio.sql`,
  `atendimento-fase6-ensaio.sql` e `atendimento-fase8-ensaio.sql` — os ensaios
  que conferem tudo e desfazem no fim. Para rodar os seis de uma vez na
  produção, sem deixar rastro, existe o fluxo n8n
  `AV Central - Ferramenta: rodar todos os ensaios (desfaz tudo no fim)`
  (id `Xk5snOoowV7TBdPo`): cada ensaio roda no próprio bloco, que é desfeito
  antes do seguinte começar, e o relatório dos seis sai junto no fim.

Tetos gravados no banco, como o edital pede: 10 setores, 25 pessoas na equipe,
3 administradores, 3 supervisores, 20 atendentes.

**Tela** — `web/av-central-atendimento.js`. Entra dentro de "Atendimento ao
vivo", com um botão para voltar à visão antiga. A tela antiga continua inteira;
ela só fica escondida enquanto a Central está aberta.

Em Cadastros, duas telas cuidam do robô:

- **Números oficiais** (só administrador): mostra sempre os dois lugares, mesmo
  vazios, e em cada um o identificador da Meta, o telefone, o apelido e para
  onde vai quem chegar por ali — um setor fixo ou o menu. Número com
  atendimento em aberto não é apagado.
- **Configuração**, quadro "O que o robô pode dizer": o texto que o
  administrador escreve ali é tudo que a IA tem permissão de responder. O que
  não estiver escrito, ela não inventa: encaminha para uma pessoa.

**Caminho do WhatsApp** — a Meta chama um endereço de webhook no n8n, com
caminho sorteado e impossível de adivinhar. Dois fluxos cuidam disso:

- `AV Central de Atendimento - WhatsApp oficial (entrada)`
  (id `vPCrDtoTrm6LLyeR`): confere o endereço com a Meta, lê a mensagem, chama
  `crm_atend_robo_api` e, conforme a resposta, põe na fila as falas prontas
  (saudação, menu, aviso de fora de horário) ou pergunta para a IA, com as
  regras de como falar e com o que o administrador escreveu na tela.
  Quando a mensagem vem com foto, vídeo, áudio ou documento, o mesmo fluxo
  pede o endereço do arquivo para a Meta, baixa os bytes e guarda. Se o
  download falhar, escreve na própria mensagem que o anexo não desceu, para o
  atendente ver — nunca some calado.
- `AV Central de Atendimento - Disparar WhatsApp oficial`
  (id `OjO301nw252LpmAt`): tira da fila e manda pela Meta, anota quando sai,
  quando é entregue, quando é lida e, se a Meta recusar, o motivo. Roda quando
  a entrada chama e também de minuto em minuto, para não deixar nada parado.
  Leva três coisas diferentes: texto vai como texto; arquivo sobe na Meta na
  primeira vez e depois reusa o identificador que ela devolveu, então o mesmo
  arquivo nunca sobe duas vezes; modelo aprovado vai como modelo, com as
  lacunas já preenchidas pelo banco.
- `AV Central de Atendimento - Modelos aprovados pela Meta`
  (id `8Ggv3lK7gO1L05j6`): uma vez por dia pergunta à Meta quais modelos já
  foram aprovados e atualiza a lista. Se a Meta não responder, aquela conta é
  pulada e nada do que já está guardado é mexido.

O desenho dos três fluxos e o ensaio deles estão em `fluxos/LEIA-ME.md`.

Só número cadastrado em **Números oficiais** é aceito: mensagem de um
identificador desconhecido é recusada.

**Assinatura da Meta** — a Meta assina cada chamada com o cabeçalho
`X-Hub-Signature-256`. Quem confere é o worker Cloudflare `av-agenda-tema`, na
rota `/api/whatsapp-meta`: ele refaz a conta com a chave do aplicativo, compara
em tempo constante e só então repassa o recado ao n8n, byte por byte igual ao
que chegou. Assinatura trocada, corpo mexido depois de assinado ou chamada sem
assinatura nenhuma param ali e nunca chegam no banco. O GET que a Meta usa para
conferir o endereço é repassado direto, porque nesse não vem assinatura.

A chave do aplicativo fica guardada no painel da Cloudflare, como segredo do
worker, com o nome `META_APP_SECRET`. Ela não está neste repositório, não passa
pelo n8n e não aparece em registro nenhum. Enquanto ela não estiver guardada, a
rota recusa tudo e avisa `CHAVE_DA_META_NAO_CONFIGURADA` — de propósito: é o
estado seguro, e não deixa passar recado não conferido.

Não dava para fazer isso no n8n: o nó de código de lá está com criptografia
desligada (`Module 'crypto' is disallowed`) e sem acesso a variável de
ambiente. Foi medido, não suposto.

O endereço antigo do n8n continua funcionando como estava. Quem escolhe qual
dos dois a Meta vai chamar é quem configura o webhook; para conferir a
assinatura, tem que ser o endereço do site.

**Senha de passagem entre a Cloudflare e o n8n** — como o endereço do n8n
continua aberto, o worker passou a mandar junto de cada chamada (GET e POST) o
cabeçalho `x-av-ponte`, com o valor do segredo `AV_PONTE`. Enquanto esse
segredo não existir no painel, o worker não manda cabeçalho nenhum e tudo
funciona como antes — essa ordem é de propósito, para não derrubar o
atendimento. Depois que o mesmo valor estiver guardado nos dois painéis
(segredo `AV_PONTE` na Cloudflare e uma credencial *Header Auth* `x-av-ponte`
no n8n), basta exigir essa credencial nos dois gatilhos do fluxo de entrada e a
chamada direta no endereço do n8n passa a ser recusada. O passo a passo está em
`web/ATIVAR-WHATSAPP-OFICIAL.md`, passo 7.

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
3. n8n: o fluxo `tSLy1vPUSyxjK11s`, ativo, mais os dois fluxos do WhatsApp
   oficial, `vPCrDtoTrm6LLyeR` e `OjO301nw252LpmAt`, também ativos.
3b. Worker `av-agenda-tema`: a rota `/api/whatsapp-meta`, que confere a
   assinatura da Meta, mais a rota Cloudflare
   `crmvendas.avtecnologias.com.br/api/whatsapp-meta*` apontando para ele.
   Foi preciso pelo mesmo motivo da rota `/api/atendimento*`: a rota antiga
   `/api/*` manda tudo direto para a origem. A antiga não foi tocada.
   **Atenção para quem for publicar o worker de novo:** segredo não volta da
   API com valor nenhum, então ao republicar é preciso mandar o binding como
   `{"type":"inherit","name":"META_APP_SECRET"}`. Mandar `secret_text` sem
   texto apaga a chave.
4. n8n: o fluxo `AV Central de Atendimento - BACKUP DIARIO DO BANCO
   (GOOGLE DRIVE)` (id `RudwS3RpwhNNy9un`), ativo, todo dia às 03:50 de
   Brasília. É o mesmo desenho do backup do CRM Jurídico, que já roda: monta o
   arquivo, compacta, manda para a mesma pasta do Google Drive, confere que
   chegou pelo número do arquivo e pela impressão digital do conteúdo, e só
   então marca como salvo. Se não confirmar, o fluxo para com erro e avisa.
   Arquivo com mais de 45 dias é apagado, e nunca abaixo de sete guardados.

Para desfazer: apagar a rota `/api/atendimento*` no Cloudflare, desativar o
fluxo no n8n e tirar as três inserções do worker. As tabelas podem ficar — elas
não atrapalham nada e não são lidas por nenhuma tela antiga.

## Prova

- Ensaio da fase 2, em produção: 28 de 28.
- Ensaio da fase 3, em produção: 40 de 40, incluindo os seis números oficiais
  do padrão de código de seis dígitos (RFC 6238).
- Ensaio da fase 4, em produção: 38 de 38 (execução n8n 759201), cobrindo os
  dois números independentes, o menu, a Ouvidoria sigilosa fechada até para
  administrador que não é do setor, a IA que cala quando alguém assume e volta
  depois de encerrar, a fila de envio sem mensagem repetida, os recibos de
  entrega e de leitura, a recusa da Meta anotada com o motivo e o protocolo
  novo ligado ao antigo quando o cidadão volta.
- Ensaio ponta a ponta, em produção, pela mesma consulta que o site faz:
  15 de 15 (execução n8n 758820).
- WhatsApp de verdade, pelo endereço real do webhook: a Meta confirmou o
  endereço, a mensagem abriu atendimento com protocolo, vieram saudação e menu
  em mensagens separadas, a escolha do menu levou ao setor sem repetir a
  saudação, a IA respondeu, o disparo chamou a Meta e o recibo de leitura
  mudou a mensagem para lida.
- Tela no navegador, contra uma cópia fiel da API: 49 de 49, sem erro de
  página e sem barra de rolagem lateral em 390 px. A tela dos números oficiais
  foi conferida do mesmo jeito: os dois lugares aparecem, o identificador sem
  pé nem cabeça é recusado antes de sair do navegador e o que vai para o banco
  ao salvar é exatamente o que foi digitado.
- Ensaio da busca por período, no navegador: 8 de 8, sem erro de página. O
  período de trás para frente nem sai do navegador, e o que vai para o banco é
  `de` e `ate` no formato que a função espera.
- O arquivo da tela que está no ar é byte a byte igual ao deste repositório
  (sha256 `149208cb1abc59a6240513e15d0297e70ca72f524aaf55dfc36b5a776cc97291`,
  87.388 bytes).
- Ensaio da fase 5, em produção: 22 de 22 (execução n8n 759507), cobrindo o
  arquivo que abre e diz o formato, as 19 tabelas da Central inteiras dentro
  dele, a mensagem sigilosa e o atendimento sigiloso guardados, o nome e o tipo
  de cada coluna e o texto das 16 funções (é o que faz dar para voltar), a
  impressão digital que repete quando o conteúdo é o mesmo e muda quando o
  conteúdo muda, e o site sem permissão nem de gerar backup nem de ver o
  caderno.
- Backup de verdade no Google Drive, rodado à mão uma vez (execução n8n
  759553): arquivo `crm-atendimento-backup-2026-12-15_1141.json.gz`, 29.979
  bytes, com as 19 tabelas, registrado no caderno como `SALVO_NO_DRIVE` e
  conferido pela impressão digital. Perguntando ao banco como está o backup:
  `em_dia: true`.
- Ensaio das fases 6 e 7, em produção: 43 de 43, cobrindo o arquivo que chega
  e é guardado com a impressão digital conferida, a recusa de arquivo vazio, de
  base64 estragado e de arquivo acima de 25 MB, quem pode e quem não pode
  baixar, a baixa registrada no livro, os modelos da Meta guardados e
  traduzidos, o modelo recusado que não sai, a lacuna em branco que não sai, a
  exportação completa em formato aberto só para administrador, e a Central
  esvaziada e trazida inteira de volta do backup, com as 21 tabelas conferidas
  uma a uma.
- Ensaio da fase 8, em produção: 10 de 10.
- Os seis ensaios do banco rodados de uma vez na produção (execução n8n
  762297): 28, 40, 38, 22, 10 e 43 — 181 conferências, nenhuma falha, e no
  banco não sobrou nada.
- Ensaio dos fluxos do WhatsApp (`fluxos/ensaio/prova.js`): 26 de 26, com um
  pacote igual ao que a Meta manda de verdade — texto, foto com legenda,
  documento com vírgula e aspas no nome e recibo de entrega. Vai do pacote que
  chega até o JSON que sairia para a Meta, passando pelas consultas exatas dos
  nós de banco.
- O trecho que depende da Meta de verdade (baixar os bytes de um arquivo) foi
  provado em separado, pelo mesmo caminho de nós: arquivo baixado, virado em
  base64 e conferido no banco — 4.712 bytes e impressão digital
  `1b22a63195202806c07801469a6b36bc32ab7781de5371e55f147585907a3716`, igual à
  do arquivo no repositório, byte por byte.
- Depois de cada ensaio, as 22 tabelas voltaram a zero registro.

## O que ainda falta para a prova de conceito do edital

- Os dois números oficiais pela API da Meta, que dependem do pagamento da conta
  (erro 141006). O sistema inteiro já está pronto para eles: é só cadastrar o
  identificador de cada número na tela "Números oficiais" e apontar o webhook
  da Meta para o endereço do fluxo de entrada.
- Guardar a chave do aplicativo da Meta no painel da Cloudflare, no worker
  `av-agenda-tema`, com o nome `META_APP_SECRET`. Sem ela, a rota que confere a
  assinatura recusa tudo. Só pelo painel: essa chave não entra aqui nem no
  repositório.
- Apontar o webhook da Meta para
  `https://crmvendas.avtecnologias.com.br/api/whatsapp-meta` em vez do endereço
  do n8n, para que a assinatura seja conferida.
- Guardar a senha de passagem `AV_PONTE` nos dois painéis (Cloudflare e n8n),
  para fechar o endereço direto do n8n. O worker já manda o cabeçalho desde
  16/12; falta o valor nos painéis e exigir a credencial nos dois gatilhos.
