# Modelos de mensagem para submeter à Meta

> **16/12/2026 — já estão submetidos.** Não precisa cadastrar à mão: mandei os
> seis pela própria interface da Meta, pelo fluxo n8n *"AV Central - Ferramenta:
> mandar os modelos para a Meta"*. A Meta confirmou os seis como `PENDING`, em
> `pt_BR`, categoria Utilidade, nenhum recusado. Para conferir a situação a
> qualquer momento, rode o fluxo *"AV Central - Ferramenta: conferir a conta da
> Meta"*.
>
> Os nomes gravados levam o prefixo `camara_`: `camara_retomada_atendimento`,
> `camara_resposta_disponivel`, `camara_andamento_pedido`,
> `camara_documento_pendente`, `camara_atendimento_encerrado` e
> `camara_ouvidoria_retorno`. O prefixo entrou porque os nomes sem ele ficaram
> travados na Meta: cadastrei os seis sem acento por engano, apaguei para
> corrigir, e a Meta segura o nome de um modelo apagado por um bom tempo antes
> de deixar reusar. O nome é só identificação interna — o cidadão não vê, e o
> CRM lê a lista direto da Meta, então ele se vira com o nome que vier.
>
> O texto abaixo é o que foi enviado, com acento e tudo.

Para colar no painel, um por um. Quem aprova é a Meta, e leva de minutos a um
dia — por isso cadastre assim que a conta liberar, não na véspera.

**Onde:** business.facebook.com › Gerenciador do WhatsApp › Modelos de mensagem
› Criar modelo.

Em todos: **Categoria → Utilidade** e **Idioma → Português (BR)**. Utilidade é
a categoria certa porque são avisos sobre um atendimento que já existe; se
cadastrar como Marketing, a Meta cobra mais caro e aprova mais devagar.

Depois de aprovados, o CRM lê a lista sozinho toda madrugada e eles aparecem no
botão **Modelo**, dentro da conversa. Para não esperar a madrugada, abra no n8n
o fluxo *"AV Central de Atendimento - Modelos aprovados pela Meta"* e clique em
executar.

## Por que existem modelos

O WhatsApp só deixa escrever livremente para quem falou com você nas últimas 24
horas. Passou disso, só sai mensagem com modelo aprovado. É exatamente o caso do
teste nº 8 do edital: falar com o cidadão depois de um dia, quando a resposta do
setor ficou pronta.

---

## 1. camara_retomada_atendimento

Para voltar a falar com quem procurou a Câmara e já passou das 24 horas.

| Campo | O que pôr |
|---|---|
| Nome | `camara_retomada_atendimento` |
| Corpo | Oi, {{1}}. Aqui é o atendimento da Câmara. Voltei para falar do que você pediu sobre {{2}}. Posso continuar por aqui? |
| Rodapé | Câmara Municipal de Capão Bonito |
| Exemplo da lacuna 1 | Maria |
| Exemplo da lacuna 2 | a iluminação da Rua XV |

## 2. camara_resposta_disponivel

Quando o setor respondeu e dá para passar para o cidadão.

| Campo | O que pôr |
|---|---|
| Nome | `camara_resposta_disponivel` |
| Corpo | Oi, {{1}}. A resposta sobre {{2}} chegou aqui. Quer que eu mande por aqui mesmo? |
| Rodapé | Câmara Municipal de Capão Bonito |
| Exemplo da lacuna 1 | João |
| Exemplo da lacuna 2 | o pedido de informação |

## 3. camara_andamento_pedido

Para avisar que o pedido andou, sem prometer prazo.

| Campo | O que pôr |
|---|---|
| Nome | `camara_andamento_pedido` |
| Corpo | Oi, {{1}}. Seu pedido sobre {{2}} está com o setor responsável. Assim que tiver resposta eu te aviso por aqui. |
| Rodapé | Câmara Municipal de Capão Bonito |
| Exemplo da lacuna 1 | Ana |
| Exemplo da lacuna 2 | a cópia da ata |

## 4. camara_documento_pendente

Quando falta um documento para o pedido seguir.

| Campo | O que pôr |
|---|---|
| Nome | `camara_documento_pendente` |
| Corpo | Oi, {{1}}. Para seguir com o seu pedido sobre {{2}}, ainda falta um documento. Pode mandar por aqui, em foto ou PDF? |
| Rodapé | Câmara Municipal de Capão Bonito |
| Exemplo da lacuna 1 | Carlos |
| Exemplo da lacuna 2 | o requerimento |

## 5. camara_atendimento_encerrado

Aviso de encerramento, para quem já saiu da janela de 24 horas.

| Campo | O que pôr |
|---|---|
| Nome | `camara_atendimento_encerrado` |
| Corpo | Oi, {{1}}. Seu atendimento sobre {{2}} foi encerrado. Se precisar de outra coisa, é só mandar mensagem por aqui. |
| Rodapé | Câmara Municipal de Capão Bonito |
| Exemplo da lacuna 1 | Beatriz |
| Exemplo da lacuna 2 | a poda da árvore |

## 6. camara_ouvidoria_retorno

Esse é de propósito o único com **uma lacuna só**: na Ouvidoria o assunto não
vai escrito na mensagem, para não expor o que a pessoa registrou caso outra
pessoa veja a tela do celular dela.

| Campo | O que pôr |
|---|---|
| Nome | `camara_ouvidoria_retorno` |
| Corpo | Oi, {{1}}. Sobre o que você registrou na Ouvidoria, já tenho um retorno. Posso falar por aqui? |
| Rodapé | Câmara Municipal de Capão Bonito |
| Exemplo da lacuna 1 | Maria |

---

## O que faz a Meta recusar

Vale conferir antes de enviar, porque recusa custa um dia:

- **lacuna no começo ou no fim do corpo.** Todos os seis acima começam com "Oi,"
  e terminam com texto, de propósito.
- **duas lacunas coladas**, tipo `{{1}} {{2}}`.
- **exemplo em branco.** A Meta pede um exemplo para cada lacuna, e é por ele
  que o revisor entende o modelo. Os exemplos estão nas tabelas acima.
- **lacuna no cabeçalho ou no rodapé.** Nenhum dos seis usa cabeçalho, e o
  rodapé é texto fixo. O CRM preenche lacuna do corpo; se puser uma no
  cabeçalho, a tela não vai ter onde preencher.
- **cara de propaganda** num modelo de Utilidade: nada de "aproveite",
  "imperdível", "clique aqui".
- **colchete de preenchimento**, tipo `[nome]`. A lacuna é `{{1}}`.

## O que não entra nessas mensagens, nunca

Número de protocolo, código de atendimento, nome de setor numerado, nome de
sistema. O cidadão recebe só o que interessa a ele. Se precisar identificar o
assunto, use a lacuna 2, escrita como uma pessoa escreveria: "a iluminação da
Rua XV", não "OS 4471".

---

## Prova de que esses seis funcionam no CRM

Não escrevi no escuro: passei os seis pelo sistema, como se tivessem voltado
aprovados da Meta. Resultado:

- guardados: `{"ok": true, "aprovados": 6, "guardados": 6}`;
- lacunas contadas certo: duas em cada um, e uma só no `camara_ouvidoria_retorno`;
- texto montado, com as lacunas preenchidas:
  *"Oi, João. A resposta sobre o pedido de informação chegou aqui. Quer que eu
  mande por aqui mesmo?"*;
- o que sai para a Meta, no formato que ela exige:
  `[{"type":"body","parameters":[{"text":"João","type":"text"},{"text":"o pedido de informação","type":"text"}]}]`;
- e mandar sem preencher uma lacuna é recusado (`FALTA_PREENCHER`), em vez de
  sair uma mensagem com buraco.
