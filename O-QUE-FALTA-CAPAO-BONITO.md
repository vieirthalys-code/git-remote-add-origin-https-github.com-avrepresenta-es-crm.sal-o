# O que falta — Câmara Municipal de Capão Bonito/SP

Escrito em 16/12/2026. **A proposta tem que estar entregue amanhã, 17/12, às
15h.** Faltam cerca de 27 horas.

De exigência técnica do termo de referência, não falta nada: os nove blocos
estão atendidos e os 18 testes da prova de conceito estão prontos e provados
contra o banco de produção — 181 conferências, zero falhas, na última rodada de
ontem. O detalhe item por item está em `LEVANTAMENTO-EDITAL-CAPAO-BONITO.md`.

O que falta se divide em três coisas bem diferentes, e só a primeira tem prazo
de amanhã.

---

## 1. O papel da proposta — é isso que vence ou perde o prazo

O rascunho está pronto em `PROPOSTA-CAPAO-BONITO.md`, com o texto de
atendimento a cada item do termo de referência já escrito. Faltam os campos que
só a AV tem:

| O que falta | Onde está no arquivo |
|---|---|
| Razão social, CNPJ, endereço, telefone e e-mail | item 1, Identificação |
| Nome, cargo e CPF do representante legal | item 1, e a assinatura no fim |
| Horário do suporte: comercial ou 24x7 | item 6 |
| Prazo de resposta que a AV assume | item 6 |
| Canais de suporte: telefone, e-mail, WhatsApp | item 6 |
| Preço mensal, anual e total | item 8 |
| Data e assinatura | item 9 |

Sobre o preço, para referência: o valor que a Câmara publicou é de **R$
50.253,21 por ano**, ou **R$ 4.187,77 por mês**. Isso é teto, não é o que a AV
precisa cobrar.

**Faltam também os documentos de habilitação** — certidões, contrato social,
atestados de capacidade técnica e o que mais o edital pedir. Essa parte não
estava no texto que você me mandou: você me passou o termo de referência (as
exigências do sistema) e os 18 testes, mas não a parte do edital que lista os
documentos da empresa. Se me mandar essa parte, eu monto a lista de conferência
igual fiz com o resto.

---

## 2. Os cinco passos de painel da Meta — valem para a demonstração

Nenhum deles é código, e os três primeiros só você consegue fazer, porque
dependem de quem é dono da conta. O passo a passo com onde clicar está em
`web/ATIVAR-WHATSAPP-OFICIAL.md`.

1. **Pagar a conta da Meta**, para limpar o erro 141006.
2. **Atribuir a conta do WhatsApp ao usuário do sistema "N8N - WhatsApp AV"**.
   Isso apareceu na conferência de ontem: o token está vivo, mas nenhuma conta
   de WhatsApp está atribuída a esse usuário — perguntei à Meta e a lista voltou
   vazia. Sem isso o token não manda em número nenhum.
3. **Guardar a chave do aplicativo** no painel da Cloudflare, no worker
   `av-agenda-tema`, com o nome `META_APP_SECRET`. Só pelo painel: essa chave
   não entra em repositório nenhum.
4. **Apontar o webhook da Meta** para
   `https://crmvendas.avtecnologias.com.br/api/whatsapp-meta`, que é o endereço
   que confere a assinatura, e assinar o campo `messages`.
5. **Cadastrar os modelos de mensagem** no painel da Meta. Os seis textos já
   estão escritos, prontos para colar, em `web/MODELOS-DE-MENSAGEM-META.md`.
   Quem aprova é a Meta e leva de minutos a 24 horas — por isso convém
   cadastrar assim que a conta liberar, e não na véspera da apresentação.

Esses cinco não atrasam a entrega da proposta. Eles atrasam a **demonstração**:
dois dos 18 testes — o 8, dos modelos aprovados, e o 14, de mandar e receber
arquivo — estão prontos e provados contra o banco e contra o formato exato que
a Meta espera, mas ainda não foram confirmados mandando uma mensagem de
verdade, porque isso depende da conta estar paga e do modelo aprovado.

Se a demonstração for marcada para daqui a uma semana ou mais, dá tempo
tranquilo. Se for para os próximos dias, o passo 1 precisa sair hoje.

---

## 3. A montagem da demonstração

A Câmara já está montada no sistema de produção: quatro setores (Protocolo e
Atendimento, Legislativo, Administrativo e Financeiro, e Ouvidoria Municipal
como sigilosa), o menu de quatro opções, horário de segunda a sexta das 8h às
17h, as mensagens de saudação e encerramento, seis etiquetas, sete respostas
rápidas e a retenção de 60 meses. Isso foi aplicado e conferido.

Falta uma coisa só, e é na tela do próprio CRM: **criar os três logins** que a
demonstração usa — uma supervisão, um atendente do protocolo e um atendente da
ouvidoria. Eu não consigo criar login, porque a autenticação fica no Supabase e
eu não tenho acesso de escrita lá. Depois de criados, você me manda os três
e-mails, eu troco no arquivo `sql/demonstracao-equipe.sql` (hoje está com
e-mail de mentira, de propósito) e rodo a amarração — cada um vendo só o setor
dele. Isso leva cinco minutos e já está testado.

Serve para provar na frente da comissão o teste 3: o atendente do protocolo não
enxerga o ticket sigiloso da ouvidoria. Provei isso num banco de ensaio — o da
ouvidoria vê e recebe, o do protocolo e a supervisão recebem `SEM_ACESSO_AO_SETOR`.

---

## 4. Duas coisas que eu preciso de você para fechar a minha parte

- **Um print do botão dentro de botão** no Atendimento ao vivo. Varri o arquivo
  inteiro da tela e não existe um `<button>` dentro de outro ali, então ou é
  outra tela ou é algo que só o print mostra.
- **A senha de passagem entre a Cloudflare e o n8n**, do passo 7 do arquivo de
  ativação. A Cloudflare já manda desde ontem; falta o valor nos dois painéis.
  Não é exigência do edital — é uma fresta de segurança que eu quis fechar antes
  de alguém de fora olhar o sistema.

---

## Ordem que eu seguiria

**Hoje:** preencher os campos da proposta, decidir o preço, juntar os documentos
de habilitação e pagar a conta da Meta (o pagamento leva um tempo para a Meta
processar, então quanto antes melhor).

**Amanhã de manhã:** conferir a proposta assinada e entregar antes das 15h.

**Depois da entrega:** os passos 2 a 5 da Meta, os três logins, e aí eu fecho a
confirmação dos testes 8 e 14 com mensagem de verdade e te mostro o registro de
cada pedaço.
