# Regras deste projeto

## Regra principal, para todos os prompts

Toda mensagem que o robô manda para cliente segue `REGRAS-DO-ROBO.md`:
mensagens **separadas** (nunca um bloco longo), foto do catálogo **sempre com
nome, descrição e valor** (quantidade só se o cliente perguntar, e só produto
que está no catálogo), **tom otimista** com um elogio ao produto logo depois de
apresentá-lo, **nunca informação do sistema** (código, SKU, ID de pedido, nome
de robô ou de atendimento numerado, nada técnico), **uma mensagem por opção**
com tamanho, cor e valor juntos, e o robô **apenas responde, nunca inicia nem
dispara**.

Soma-se a isso: **escrever como gente, não como texto gerado** (sem "Claro!",
"Fico à disposição", "Prezado cliente", sem marcação, sem linguagem de folheto)
e o **jeito de vender** — entender antes de oferecer, no máximo uma pergunta por
resposta, validar a objeção antes de responder, recolocar valor em vez de dar
desconto, e pedir a decisão com pergunta fechada sobre uma opção.

Ao escrever ou alterar qualquer prompt do robô, reler esse arquivo e manter
todas as nove regras.

## Como trabalhar aqui

- Não perder dados.
- Não deixar o sistema fora do ar.
- Tudo reversível; avisar antes de ação irreversível.
- **Nunca pedir para colar segredo, token ou senha no chat.** Credencial só
  pelo painel (Cloudflare, Cloudfy) ou variável de ambiente.
- Não apagar nem quebrar o que não foi feito por mim sem perguntar antes.
- Não mudar configuração de segurança sem confirmar.
- Testar antes de dizer que está pronto, e mostrar a prova.

## Onde as coisas moram

- **Site do CRM de Vendas:** worker Cloudflare `av-agenda-tema` (tema, CSS/JS
  injetados) e `crmvendas-av-fix` (páginas e arquivos `av-fix-*`). O segundo
  reescreve o HTML **depois** do primeiro.
- **Robô de vendas:** workflow n8n `qqgL5oFesxXnhI2G`
  ("AV CRM Vendas 360 - OpenAI WhatsApp Isolado HOMOLOGACAO"), que apesar do
  nome é o que está em produção recebendo o webhook.
- **Banco:** Supabase `eancpttjrcetmpyqwanw` (nuvem) e Postgres do Cloudfy.
