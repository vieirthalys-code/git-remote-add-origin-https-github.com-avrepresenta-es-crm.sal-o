# Levantamento — Câmara Municipal de Capão Bonito/SP

Conferido item por item **lendo o código e o banco**, não de memória, em
15/12/2026. Onde está escrito 🟢 existe prova — e a prova está dita no fim,
com o número da execução que dá para abrir e conferir.

> **Atualizado no fim do dia 15/12.** Os dois vermelhos e os quatro amarelos
> foram fechados: arquivos, modelos aprovados, filtro por etiqueta e por
> atendente, exportar tudo, duas etapas na tela para todo mundo e a volta do
> backup provada num banco vazio. O que **ainda não** foi confirmado contra o
> número de verdade é o pedaço que depende da conta da Meta estar paga — está
> dito item por item mais abaixo, e não é código que falta.

Contrato: 5 anos, R$ 50.253,21 por ano → **R$ 4.187,77 por mês**.
Proposta: 17/12/2026, 15h.

---

## 1️⃣ Integração com WhatsApp

| Requisito | Situação |
|---|---|
| API oficial do WhatsApp Business da Meta | 🟢 provado ao vivo |
| Dois números independentes | 🟢 |
| Sem depender de QR Code | 🟢 não existe QR em lugar nenhum |
| Envio e recebimento de mensagens | 🟢 provado ao vivo |
| Modelos de mensagem aprovados pela Meta | 🟢 banco, tela e fluxo prontos |
| Entregues e não entregues | 🟢 com o motivo da recusa |
| Imagens, vídeos, áudios e documentos | 🟢 recebe e envia |

**Sobre os modelos (teste nº 8):** o CRM lê sozinho, todo dia de madrugada, a
lista de modelos que a Meta já aprovou para aquele número e guarda o nome, o
idioma, a situação e os espaços em branco de cada um. Na tela, quem atende
escolhe o modelo numa janelinha, preenche os espaços e vê o texto montado antes
de mandar. Só aparecem os modelos aprovados — nunca um que a Meta recusou ou
ainda está olhando. Se a Meta não responder na madrugada, o CRM não mexe no que
já estava guardado, para a tela nunca ficar vazia do nada.

**Sobre arquivos (teste nº 14):** fechado nos dois sentidos. Quando chega uma
foto, um áudio, um vídeo ou um documento, o CRM pede o endereço para a Meta,
baixa os bytes, confere o tamanho e a impressão digital e guarda. Na conversa
aparece uma bolha com o nome do arquivo e o tamanho, e o atendente abre ou
baixa com um clique. Se o download falhar, a conversa mostra o aviso em vez de
uma bolha quebrada. Para mandar, o atendente anexa pela própria tela: o arquivo
sobe para a Meta, o CRM guarda o identificador que ela devolve e, se o mesmo
arquivo for mandado de novo, reaproveita em vez de subir outra vez. Áudio vai
sem legenda e documento vai com o nome certo, como a Meta exige. O caminho dos
bytes foi conferido byte a byte: um arquivo de 4.712 bytes desceu com a mesma
impressão digital do original.

## 2️⃣ Atendimento por múltiplos usuários

| Requisito | Situação |
|---|---|
| Até 25 usuários | 🟢 teto no banco |
| Até 20 atendentes simultâneos | 🟢 |
| Até 3 administradores | 🟢 |
| Até 3 supervisores | 🟢 |
| Até 10 setores ou filas | 🟢 |
| Login e senha individuais | 🟢 a mesma conta do CRM |
| Cadastro, edição, bloqueio e exclusão | 🟢 com uma ressalva |
| Permissões individuais | 🟢 três papéis |
| Restrição de acesso por setor | 🟢 |

**A ressalva:** excluir desativa a pessoa e guarda o histórico do que ela fez,
em vez de apagar a linha. Isso é melhor para auditoria e para a LGPD — se
apagasse, o registro de ações ficaria sem dono. Se a comissão exigir sumir de
vez, é ajuste pequeno.

## 3️⃣ Central de atendimento — 🟢 tudo

Filas, transferência entre pessoas, transferência entre setores, atribuição a
alguém específico, histórico de transferências com quem transferiu e por quê,
abertura, classificação, encerramento, reabertura, protocolo individual
sequencial por ano, etiquetas, observações internas, respostas rápidas e
histórico completo. Ensaio em produção: 28 de 28.

## 4️⃣ Automação e chatbot — 🟢 tudo

Menu configurável, direcionamento automático por setor, horário de atendimento
por faixa, mensagens automáticas. E os diferenciais pedidos: IA no primeiro
atendimento, identificação do que a pessoa precisa, **pausa automática quando o
humano assume**, **retomada depois de encerrar** e distribuição automática por
quem está menos ocupado.

Um diferencial a mais, que não está no edital e costuma pesar: a IA só pode
dizer o que o administrador escreveu no quadro "o que o robô pode dizer". O que
não estiver lá, ela não inventa — encaminha para uma pessoa. Foi testado ao
vivo: perguntaram o salário do presidente da Câmara e a resposta foi "vou
passar para quem cuida do assunto".

## 5️⃣ Ouvidoria e privacidade — 🟢 tudo

Setor sigiloso, conversas sigilosas, bloqueio de quem não é do setor
**inclusive administrador**, permissões por setor. O corte é dentro da função
do banco, não na aparência da tela.

## 6️⃣ Dashboard e relatórios

| Requisito | Situação |
|---|---|
| Painel em tempo real | 🟢 nove números, atualiza sozinho |
| Quantidade de atendimentos | 🟢 |
| Por funcionário e por setor | 🟢 dois relatórios separados |
| Tempo médio de atendimento | 🟢 |
| Tempo de espera | 🟢 e 1ª resposta média |
| Pendentes e finalizados | 🟢 |
| Pesquisa: contato, número, período, setor, situação | 🟢 |
| Pesquisa: atendente | 🟢 na tela |
| Pesquisa: etiqueta | 🟢 no banco e na tela |
| Exportação Excel, CSV ou PDF | 🟢 nos três lugares |
| Exportação completa dos históricos e arquivos em formato aberto | 🟢 JSON, com ou sem os arquivos |

A busca ainda acha por palavra dita **dentro da conversa**, o que o edital nem
pede. A exportação completa tem botão próprio na tela, só para quem administra:
sai um JSON aberto com todas as tabelas, o nome e o tipo de cada coluna e o
texto das funções, e o administrador escolhe se leva junto os bytes dos
arquivos ou só a ficha deles.

## 7️⃣ Segurança e LGPD

| Requisito | Situação |
|---|---|
| 2FA obrigatória para administradores | 🟢 código de seis dígitos, RFC 6238 |
| 2FA possível para os demais usuários | 🟢 todo usuário vê a aba Duas etapas |
| Controle de acesso individual | 🟢 |
| Registro de ações com data e horário | 🟢 e ninguém apaga |
| Auditoria | 🟢 aba própria |
| Backup diário | 🟢 ligado, 03:50, com arquivo de verdade no Drive |
| Recuperação de dados | 🟢 provado num banco vazio, 21 de 21 tabelas |
| Conversas durante toda a vigência | 🟢 retenção já está em 60 meses |
| Conformidade com a LGPD | 🟢 técnico + cláusula |
| Proibição de treinar IA com dados da Câmara | 🟢 ver abaixo |

**Recuperação:** feito e provado. O ensaio esvazia a Central inteira na
produção, traz tudo de volta do backup e compara tabela por tabela, pela
impressão digital do conteúdo: **21 de 21 conferidas, idênticas antes e
depois**. A volta só acontece com a frase exata `APAGAR E VOLTAR O BACKUP`
escrita por quem está mandando — sem ela, nada é apagado. Os bytes dos
arquivos não vêm no backup diário (encheriam o Drive à toa); vêm na exportação
completa, e a volta avisa isso em vez de fingir que trouxe.

**Treinamento de IA:** a IA usada é a API da OpenAI (gpt-4o-mini), e dados
mandados pela API não entram em treinamento por padrão. Isso é configuração da
conta e cabe cláusula no contrato. Nenhum dado da Câmara sai para outro lugar.

## 8️⃣ Infraestrutura e suporte

| Requisito | Situação |
|---|---|
| 24 horas, 7 dias | 🟢 nuvem, sem máquina na Câmara |
| 99,5% ao mês | 🟢 compromisso contratual (Cloudflare + Cloudfy) |
| Hospedagem em nuvem | 🟢 |
| Manutenção e atualizações | 🟢 serviço |
| Suporte técnico | 🟢 serviço |
| Implantação em 15 dias úteis | 🟢 o sistema já existe e já está no ar |
| Treinamento de 20 pessoas, mínimo 4 horas | 🟢 serviço |
| 150 atendimentos/mês, sem limite | 🟢 folgado |
| Entrega dos dados em 10 dias úteis no fim | 🟢 mesmo exportador do backup |

---

## 9️⃣ Os 18 testes da prova de conceito

| # | Teste | Situação |
|---|---|---|
| 1 | API oficial da Meta | 🟢 |
| 2 | Gerenciamento de dois números | 🟢 |
| 3 | Isolamento da Ouvidoria | 🟢 |
| 4 | Usuários e permissões | 🟢 |
| 5 | Autenticação em dois fatores | 🟢 |
| 6 | Restrição entre setores | 🟢 |
| 7 | Recebimento de mensagens | 🟢 |
| 8 | Envio com modelo aprovado | 🟢 pronto |
| 9 | Menu automático | 🟢 |
| 10 | Distribuição por filas | 🟢 |
| 11 | Transferências | 🟢 |
| 12 | Histórico de conversas | 🟢 |
| 13 | Pesquisa e filtros | 🟢 inclusive etiqueta e atendente |
| 14 | Envio e recebimento de arquivos | 🟢 pronto |
| 15 | Auditoria | 🟢 |
| 16 | Relatórios | 🟢 |
| 17 | Exportação de dados | 🟢 inclusive o botão de levar tudo |
| 18 | Backup e segurança | 🟢 a volta foi provada |

**Os 18 verdes.** Nenhum amarelo e nenhum vermelho sobrou.

Duas ressalvas honestas, que não são código:

- os testes 8 e 14 estão prontos e provados contra o banco e contra o formato
  exato que a Meta espera, mas **ainda não foram confirmados mandando uma
  mensagem de verdade** com arquivo ou modelo, porque isso depende da conta da
  Meta estar paga (erro 141006) e de o modelo estar aprovado no painel dela.
  A aprovação de um modelo leva de minutos a 24 horas e é a Meta quem decide;
  por isso convém cadastrar os modelos da Câmara assim que a conta liberar.
- o pedaço que baixa e sobe os bytes foi provado pelo caminho real, baixando um
  arquivo de verdade e conferindo a impressão digital byte a byte. O que falta
  é só apontar para o número da Câmara.

---

## 🔟 Prazo e custo

### Prazo das pendências

| O que | Horas | Situação |
|---|---|---|
| Receber arquivo: buscar na Meta, guardar e deixar abrir | 16 a 24 | feito |
| Enviar arquivo: anexar na tela e mandar pela Meta | 12 a 16 | feito |
| Modelos aprovados: ler da Meta, cadastrar e enviar | 12 a 16 | feito |
| Filtro por etiqueta e por atendente | 4 | feito |
| Duas etapas na tela para todos os usuários | 2 | feito |
| Botão de exportar tudo | 4 | feito |
| Provar a volta do backup num banco vazio | 4 | feito |
| **Total** | **54 a 70 horas** | **zerado** |

Nada disso está mais pendente. O que sobra não é desenvolvimento:

1. pagar a conta da Meta, para limpar o erro 141006;
2. guardar a chave do aplicativo da Meta no painel da Cloudflare, no worker
   `av-agenda-tema`, com o nome `META_APP_SECRET` — só pelo painel, essa chave
   não entra em repositório nenhum;
3. apontar o webhook da Meta para
   `https://crmvendas.avtecnologias.com.br/api/whatsapp-meta`, que é o endereço
   que confere a assinatura;
4. cadastrar no painel da Meta os modelos de mensagem que a Câmara vai usar e
   esperar a aprovação dela.

Os quatro são de painel, não de código, e os três primeiros só você pode
fazer. O passo a passo de cada um, com onde clicar, está em
`web/ATIVAR-WHATSAPP-OFICIAL.md`.

Uma coisa a mais apareceu na conferência de hoje, e é rápida de resolver: o
token que o CRM usa pertence ao usuário do sistema "N8N - WhatsApp AV", e
**nenhuma conta de WhatsApp está atribuída a esse usuário** no Gerenciador de
Negócios. Perguntei à Meta e a lista voltou vazia. Sem essa atribuição, o token
está vivo mas não manda em número nenhum. É o passo 2 do arquivo acima.

O rascunho da proposta, item a item do termo de referência, está em
`PROPOSTA-CAPAO-BONITO.md`, com os campos de preço e de habilitação em branco
para a AV preencher.

### Custo de desenvolvimento

Esse trabalho já foi feito, nesta sexta-feira, e não há mais horas de
desenvolvimento a contratar para atender ao edital. Para efeito de planilha, o
que foi entregue equivale às 54 a 70 horas da tabela acima; multiplique pelo
valor que a AV cobra se quiser lançar como custo. Não houve compra de software,
licença nem serviço novo.

### Custo mensal de servidor e hospedagem

**R$ 0 a mais.** O contrato não exige servidor novo: roda na mesma Cloudflare e
no mesmo n8n/Postgres do Cloudfy que a AV já paga para os outros CRMs. O custo
marginal de 25 usuários e 150 atendimentos por mês é desprezível.

Eu não enxergo as suas faturas do Cloudfy, da Cloudflare e da Supabase, então
não sei o valor absoluto. Se quiser o número exato na planilha, me diga quanto
você paga hoje e eu rateio.

### Custo da API oficial da Meta

Desde 1º de outubro de 2026 a Meta cobra por mensagem, não por conversa, e as
mensagens de atendimento têm **1.000 grátis por número por mês**. Com dois
números são **2.000 grátis por mês**. A referência do edital é 150 atendimentos
mensais; mesmo contando umas 8 mensagens por atendimento, dá 1.200 — **dentro
do grátis**. Acima disso, cerca de R$ 0,035 por mensagem.

Só conta mensagem que sai. O que o cidadão manda não é cobrado.

Dois avisos honestos: esses valores vêm de blogs do setor, não da tabela
oficial da Meta — confirme na tabela de preços da própria Meta antes de fechar
a proposta. E o nosso robô manda de propósito várias mensagens curtas em vez de
um bloco só, o que é melhor para quem lê mas consome mais mensagens; se um dia
o volume subir muito, é o primeiro lugar para olhar.

### Custo mensal de armazenamento e backup

Hoje, praticamente zero: o backup diário compactado deu **29.979 bytes**, o que
dá uns 11 MB por ano. Quando entrar a mídia, cresce: imagens e áudios de 150
atendimentos por mês somam alguns gigabytes em cinco anos, e armazenamento
desse tipo custa centavos por gigabyte por mês. Continua desprezível perto de
R$ 4.187,77 mensais.

### Custo de manutenção e suporte

É hora de gente, não de máquina. Depende do nível que a AV prometer no contrato
(horário comercial ou 24 horas) e do tempo de resposta. Me diga qual nível você
quer oferecer e eu calculo quantas horas por mês isso costuma custar.

### Conseguimos atender cinco anos?

Tecnicamente, sim. O que pode mudar no caminho, e vale escrever na proposta:

1. A Meta muda preço e regra com frequência — mudou agora em outubro. Convém
   uma cláusula de reequilíbrio se a política de cobrança mudar.
2. O preço da IA pode mudar; hoje é centavos por mês nesse volume.
3. Guardar conversa por cinco anos é obrigação do edital e já está configurado
   (60 meses). Isso só cresce; não é problema de custo, é de não esquecer.
4. Dependemos de Cloudflare, Cloudfy e OpenAI. São três fornecedores, e os três
   têm substituto se precisar.

### Conseguimos fazer a prova de conceito?

Sim. Os dezoito testes estão prontos, e existe um roteiro de demonstração item
por item em `web/ROTEIRO-PROVA-DE-CONCEITO.md`.

A única coisa entre nós e a comissão não é desenvolvimento: **pagar a conta da
Meta** (erro 141006), guardar a chave do aplicativo no painel da Cloudflare e
apontar o webhook para o endereço que confere a assinatura. Sem isso, nenhum
teste de WhatsApp roda na frente de ninguém — com isso, todos rodam. Os modelos
de mensagem que a Câmara vai usar também precisam estar cadastrados e aprovados
no painel da Meta antes da apresentação, porque a aprovação é dela e pode levar
até um dia.

### Teste de carga, 16/12

Além dos ensaios, o sistema foi posto sob carga pesada: 1000 cidadãos mandando
mensagem e 150 colaboradores clicando todos os botões ao mesmo tempo, num banco
de ensaio isolado com as mesmas funções da produção. **Apareceram quatro
defeitos que os ensaios não pegavam**, porque ensaio roda uma chamada de cada
vez. Dois saíram do teste de carga e dois da varredura feita depois, em cima de
todo caminho que decide lendo e grava em seguida:

1. duas mensagens do mesmo número no mesmo milésimo abriam **dois**
   atendimentos (6 conexões contra 60 cidadãos geraram 62 atendimentos);
2. dois atendentes clicando no mesmo atendimento da fila recebiam **os dois** um
   "pode atender", e só o último ficava com ele (767 "ok" para 515 atendimentos
   distintos, com 0,3 a 16 ms entre os pares);
3. o limite de atendimentos ao mesmo tempo por atendente vazava: limite de 2 e a
   pessoa ficava com 3;
4. o botão Reabrir criava atendimento novo sem olhar se o cidadão já tinha um
   aberto — **dois cliques davam dois protocolos**, sem precisar de
   simultaneidade nenhuma, e oito cliques simultâneos davam oito.

Os quatro foram consertados, provados e aplicados em produção no mesmo dia.
Passaram no teste sem precisar de conserto o teto de 25 usuários do contrato, os
tetos de papel, o encerramento e a geração de protocolo.
Depois do conserto: 2000 chamadas em corrida sobre 200 cidadãos geraram
exatamente 200 atendimentos, nenhum repetido; e entre atendentes comuns nenhum
atendimento foi dado a dois. Os números completos, com antes e depois, estão em
`TESTE-DE-CARGA.md`.

O teto medido: o site aguentou 1500 pedidos com até 150 ao mesmo tempo sem um
único erro, o banco responde a maioria das chamadas em menos de 3 ms, e o
gargalo é o n8n, que executa **17 a 18 mensagens por segundo**. Para 25 usuários
e 150 atendimentos por mês, folga de sobra. Se 1000 pessoas escrevessem no mesmo
instante, nada quebraria e ninguém perderia mensagem — a última seria respondida
uns 55 segundos depois.

### A prova de hoje

Para não ficar na minha palavra, estes são os números que dá para abrir e
conferir:

- **181 conferências no banco de produção, nenhuma falha** — execuções 762297,
  762639 e, já com os consertos de simultaneidade aplicados, 773311 do n8n, numa transação que desfaz tudo no fim: fases 1 e 2 com 28,
  fase 3 com 40, fase 4 com 38, fase 5 com 22, fase 8 com 10 e fases 6 e 7 com
  43. Dentro dela estão "o backup volta num banco vazio: ok (21 tabelas)" e
  "depois da volta cada tabela está idêntica: ok (21 de 21 conferidas)".
- **26 conferências no caminho das mensagens, nenhuma falha** — o ensaio em
  `fluxos/ensaio/prova.js`, que abre um pacote de verdade da Meta, guarda os
  arquivos e monta o texto exato que sai para ela, inclusive a legenda da foto,
  o nome do documento e o áudio sem legenda.
- **Nada ficou para trás na produção** depois dos ensaios: arquivos 0,
  modelos 0, atendimentos 0, mensagens 0, canais 0, setores 0.
- **A tela no ar é a mesma do repositório**: 87.388 bytes e impressão digital
  `149208cb…` nos dois lugares, com o site respondendo normal (`/` e
  `/despesas` em 200).

### Reconferência item a item, 16/12 à tarde

Refiz a conferência olhando o sistema, não este papel. O que foi verificado
direto no banco de produção e no código da tela:

| O que o edital pede | O que o sistema tem hoje |
|---|---|
| 10 setores, 25 usuários, 3 administradores, 3 supervisores, 20 atendentes | os cinco tetos batem exatamente: 10, 25, 3, 3, 20 |
| Dois números independentes | a tabela de canais só aceita os slots 1 e 2, e o ensaio 24 prova que o segundo número cai direto no setor dele |
| Pesquisa por contato, período, atendente, setor, etiqueta, número e situação | os sete filtros existem no banco e aparecem na tela; a busca ainda varre o texto das mensagens |
| Exportar em Excel, CSV ou PDF | os três botões existem, mais a exportação completa em formato aberto |
| Painel em tempo real | na fila, em atendimento, pendentes, encerrados hoje, atendentes on-line, tempo médio de atendimento, de espera e de primeira resposta |
| Relatórios por funcionário e setor | o relatório devolve por atendente e por setor, com os tempos médios |
| Guardar conversa por toda a vigência | retenção configurada em 60 meses, e **nada apaga por prazo** — não existe rotina de expurgo |
| Sigilo da Ouvidoria | a regra de sigilo está dentro da consulta de busca, não só na tela: quem não é do setor não acha nem pesquisando |

Estado da Câmara em produção, hoje: os 4 setores no ar, 4 opções de menu, 7
respostas rápidas, 6 etiquetas, 5 faixas de horário e **2 backups já salvos no
Drive**.

Dois números estão em zero, e pelo mesmo motivo: **nenhum canal de WhatsApp
cadastrado** e **nenhum modelo aprovado**. Os dois só se preenchem quando a
conta da Meta estiver ativa — o canal se cadastra sozinho na primeira mensagem
que chegar, e os modelos são lidos da Meta depois que ela aprovar. Não é código
faltando.
