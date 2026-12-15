# Os fluxos do WhatsApp oficial

Tres fluxos no n8n fazem a conversa andar entre o WhatsApp e a Central de
Atendimento. Quem manda no conteudo e sempre o banco: o fluxo so leva e traz.

## Entrada (`vPCrDtoTrm6LLyeR`)

Recebe o aviso da Meta, abre o pacote e, para cada mensagem:

1. grava a mensagem na Central e, de quebra, aprende a qual conta da Meta
   aquele telefone pertence (a Meta diz isso em todo pacote);
2. se veio foto, video, audio ou documento junto, pede o endereco do arquivo
   para a Meta, baixa os bytes e guarda. Se o download falhar, escreve na
   propria mensagem que o anexo nao desceu, para o atendente ver;
3. se o banco ja devolveu uma resposta pronta (menu, fora de horario), poe na
   fila. Se o atendimento esta com a IA, pergunta para ela e poe na fila.

O robo so responde. Nunca inicia conversa e nunca dispara nada sozinho.

## Disparo (`OjO301nw252LpmAt`)

Pega ate 20 mensagens da fila por vez e leva cada uma para a Meta no formato
certo:

- **texto** vai como texto;
- **arquivo** sobe na Meta na primeira vez e depois reusa o identificador que
  ela devolveu, entao o mesmo arquivo nunca sobe duas vezes;
- **modelo aprovado** vai como modelo, com as lacunas ja preenchidas pelo
  banco. Quem escolhe o modelo e preenche e sempre um atendente, na tela.

O que a Meta aceitou vira recibo na conversa. O que ela recusou vira o motivo,
escrito na mensagem, em portugues.

## Modelos (`8Ggv3lK7gO1L05j6`)

Uma vez por dia pergunta a Meta quais modelos ja foram aprovados e atualiza a
lista. Modelo que sumiu da Meta fica pausado, nunca apagado.

## O ensaio

`fluxos/ensaio/prova.js` roda o codigo exato dos nos e as consultas exatas dos
nos de banco contra o banco de ensaio, com um pacote igual ao que a Meta manda
de verdade (texto, foto com legenda, documento com nome sujo e recibo de
entrega). Sao 26 conferencias, do pacote que chega ate o JSON que sairia para a
Meta.

```
node fluxos/ensaio/prova.js
```

Precisa do banco de ensaio no ar. O que depende da Meta de verdade (a chamada
que sobe e baixa os bytes) foi provado em separado, baixando um arquivo real
pelo mesmo caminho e conferindo a impressao digital byte a byte.
