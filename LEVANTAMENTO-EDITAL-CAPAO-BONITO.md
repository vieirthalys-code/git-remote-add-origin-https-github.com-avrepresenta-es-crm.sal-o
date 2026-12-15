# Levantamento — Câmara Municipal de Capão Bonito/SP

Conferido item por item **lendo o código e o banco**, não de memória, em
15/12/2026. Onde está escrito 🟢 existe prova; onde está 🟡 ou 🔴 eu digo
exatamente o que falta.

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
| **Modelos de mensagem aprovados pela Meta** | 🔴 **falta** |
| Entregues e não entregues | 🟢 com o motivo da recusa |
| **Imagens, vídeos, áudios e documentos** | 🟡 recebe / 🔴 envia |

**Sobre os modelos:** no banco existe a coluna `modelo_nome` e o tipo `MODELO`,
mas não existe tela para cadastrar modelo, não existe leitura dos modelos
aprovados na conta da Meta e não existe envio por modelo. É o teste nº 8 da
prova de conceito.

**Sobre arquivos:** o fluxo já identifica o tipo certo do que chega (imagem,
vídeo, áudio, documento, figurinha) e o banco tem os campos prontos
(`midia_url`, `midia_nome`, `midia_mime`, `midia_bytes`). O que falta é o
pedaço do meio: a Meta manda só um identificador do arquivo, e ninguém ainda
busca o arquivo na Meta nem guarda em lugar nenhum. Hoje o atendente vê
"imagem" escrito, sem conseguir abrir. E na saída a função do banco só aceita
texto, então **não dá para o atendente mandar arquivo**. É o teste nº 14.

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
| Pesquisa: **atendente** | 🟡 o banco aceita, a tela não oferece |
| Pesquisa: **etiqueta** | 🔴 não existe no banco |
| Exportação Excel, CSV ou PDF | 🟢 nos três lugares |
| **Exportação completa dos históricos e arquivos em formato aberto** | 🟡 |

A busca ainda acha por palavra dita **dentro da conversa**, o que o edital nem
pede. A exportação completa já existe por baixo (o backup gera um JSON aberto
com todas as tabelas, o nome e o tipo de cada coluna e o texto das funções),
mas falta um botão para o cliente baixar tudo sozinho, e a parte dos
**arquivos** depende do item de mídia do bloco 1.

## 7️⃣ Segurança e LGPD

| Requisito | Situação |
|---|---|
| 2FA obrigatória para administradores | 🟢 código de seis dígitos, RFC 6238 |
| **2FA possível para os demais usuários** | 🟡 o banco já permite, a tela não mostra |
| Controle de acesso individual | 🟢 |
| Registro de ações com data e horário | 🟢 e ninguém apaga |
| Auditoria | 🟢 aba própria |
| Backup diário | 🟢 ligado, 03:50, com arquivo de verdade no Drive |
| **Recuperação de dados** | 🟡 ver abaixo |
| Conversas durante toda a vigência | 🟢 retenção já está em 60 meses |
| Conformidade com a LGPD | 🟢 técnico + cláusula |
| Proibição de treinar IA com dados da Câmara | 🟢 ver abaixo |

**Recuperação:** o backup leva tudo que é preciso para voltar — os dados, o
nome e o tipo de cada coluna e o texto de todas as funções. Mas **eu nunca
executei a volta num banco vazio para ver acontecer**. Enquanto não fizer esse
teste eu não escrevo 🟢 aqui. É meio dia de trabalho, e vale fazer antes da
prova de conceito, porque é o teste nº 18.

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
| 8 | **Envio com modelo aprovado** | 🔴 **risco de eliminação** |
| 9 | Menu automático | 🟢 |
| 10 | Distribuição por filas | 🟢 |
| 11 | Transferências | 🟢 |
| 12 | Histórico de conversas | 🟢 |
| 13 | Pesquisa e filtros | 🟡 falta etiqueta e atendente na tela |
| 14 | **Envio e recebimento de arquivos** | 🔴 **risco de eliminação** |
| 15 | Auditoria | 🟢 |
| 16 | Relatórios | 🟢 |
| 17 | Exportação de dados | 🟡 falta o botão de exportar tudo |
| 18 | Backup e segurança | 🟡 falta provar a volta do backup |

**13 verdes, 3 amarelos e 2 vermelhos.** Os dois vermelhos são os que eliminam.

---

## 🔟 Prazo e custo

### Prazo das pendências

| O que | Horas |
|---|---|
| Receber arquivo: buscar na Meta, guardar e deixar abrir | 16 a 24 |
| Enviar arquivo: anexar na tela e mandar pela Meta | 12 a 16 |
| Modelos aprovados: ler da Meta, cadastrar e enviar | 12 a 16 |
| Filtro por etiqueta e por atendente | 4 |
| Duas etapas na tela para todos os usuários | 2 |
| Botão de exportar tudo | 4 |
| Provar a volta do backup num banco vazio | 4 |
| **Total** | **54 a 70 horas** |

São **7 a 9 dias úteis** de uma pessoa trabalhando só nisso. Dá para fazer
antes da convocação, que vem depois da abertura das propostas. O que **não** dá
é deixar para os 5 dias da prova de conceito, porque o edital diz com todas as
letras que não há prazo extra para desenvolver o que não existe.

Recomendação: fechar os dois vermelhos (28 a 40 horas) antes de qualquer outra
coisa.

### Custo de desenvolvimento

Não ponho preço aqui porque o preço é a sua hora, não a minha estimativa. São
54 a 70 horas; multiplique pelo valor que a AV cobra. Não há compra de
software, licença nem serviço novo para fazer esse trabalho.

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

Sim, **desde que os dois vermelhos sejam fechados antes da convocação**. Treze
dos dezoito testes já têm prova gravada hoje, e eu deixei escrito um roteiro de
demonstração, item por item, em `web/ROTEIRO-PROVA-DE-CONCEITO.md`.

Falta também uma coisa que não é desenvolvimento: **pagar a conta da Meta**
(erro 141006) e guardar a chave do aplicativo no painel da Cloudflare. Sem
isso, nenhum dos testes de WhatsApp roda na frente da comissão.
