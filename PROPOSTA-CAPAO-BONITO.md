# Proposta — Câmara Municipal de Capão Bonito/SP

Rascunho para a AV revisar, completar os campos entre colchetes, imprimir e
assinar. Nada aqui foi enviado a ninguém.

Prazo de entrega da proposta: **17/12/2026, 15h**.

---

## 1. Identificação

| | |
|---|---|
| Proponente | [razão social da AV] |
| CNPJ | [CNPJ] |
| Endereço | [endereço] |
| Telefone / e-mail | [contato] |
| Representante legal | [nome, cargo, CPF] |
| Validade da proposta | 60 (sessenta) dias |

---

## 2. Objeto

Fornecimento, implantação, treinamento, hospedagem, manutenção e suporte de
sistema de atendimento ao cidadão por WhatsApp, integrado à API oficial do
WhatsApp Business da Meta, com central de atendimento multiusuário, chatbot,
ouvidoria sigilosa, painel, relatórios e backup, pelo prazo de 60 (sessenta)
meses.

O sistema ofertado é a **Central de Atendimento do CRM de Vendas AV**, software
próprio, já desenvolvido e em operação, hospedado em nuvem. Não se trata de
desenvolvimento a iniciar: a implantação consiste em configurar a Câmara no
sistema que já existe.

---

## 3. Declaração de atendimento ao Termo de Referência

A proponente declara que o sistema ofertado atende integralmente aos
requisitos abaixo, e se compromete a demonstrá-los na prova de conceito.

### 3.1 Integração com WhatsApp

| Requisito | Atende | Como |
|---|---|---|
| API oficial do WhatsApp Business da Meta | Sim | Integração direta com a Graph API da Meta, versão v22.0 |
| Dois números independentes | Sim | Dois canais, cada um com destino próprio (setor fixo ou menu) |
| Sem depender de QR Code | Sim | Não há leitura de QR Code em nenhum ponto do sistema |
| Envio e recebimento de mensagens | Sim | Webhook de entrada com conferência de assinatura e fila de saída |
| Modelos de mensagem aprovados pela Meta | Sim | Lista lida automaticamente da conta da Meta e oferecida na tela |
| Confirmação de entregue e não entregue | Sim | Situação por mensagem, com o motivo da recusa quando houver |
| Imagens, vídeos, áudios e documentos | Sim | Recebimento e envio, com o arquivo guardado no banco da Câmara |

### 3.2 Atendimento por múltiplos usuários

| Requisito | Atende | Como |
|---|---|---|
| Até 25 usuários | Sim | Teto verificado pelo próprio banco de dados |
| Até 20 atendentes simultâneos | Sim | Teto por papel |
| Até 3 administradores e 3 supervisores | Sim | Teto por papel |
| Até 10 setores ou filas | Sim | Teto por empresa |
| Login e senha individuais | Sim | Conta individual, sem senha compartilhada |
| Cadastro, edição, bloqueio e exclusão | Sim | A exclusão inativa a conta e preserva o histórico de auditoria |
| Permissões individuais | Sim | Administrador, supervisor e atendente |
| Restrição de acesso por setor | Sim | Aplicada no banco, não apenas na tela |

### 3.3 Central de atendimento

| Requisito | Atende | Como |
|---|---|---|
| Filas de atendimento | Sim | Fila por setor, com assunção individual |
| Transferência entre atendentes e entre setores | Sim | Com registro de quem transferiu e por quê |
| Atribuição a atendente específico | Sim | |
| Abertura, classificação, encerramento e reabertura | Sim | |
| Protocolo individual | Sim | Sequencial por ano, vinculando o retorno do cidadão ao atendimento anterior |
| Etiquetas e observações internas | Sim | A observação interna nunca é vista pelo cidadão |
| Respostas rápidas | Sim | |
| Histórico completo | Sim | |

### 3.4 Automação e chatbot

| Requisito | Atende | Como |
|---|---|---|
| Menu automático configurável | Sim | Opções e destinos definidos pelo administrador |
| Direcionamento automático por setor | Sim | |
| Horário de atendimento | Sim | Por faixa de dia e hora |
| Mensagens automáticas | Sim | Saudação, fora de horário e encerramento |
| IA no primeiro atendimento | Sim | Responde somente com o conteúdo que o administrador autorizou |
| Pausa automática quando o humano assume | Sim | |
| Retomada após o encerramento | Sim | |
| Distribuição automática por carga | Sim | Pelo atendente menos ocupado do setor |

### 3.5 Ouvidoria e privacidade

| Requisito | Atende | Como |
|---|---|---|
| Setor e conversas sigilosas | Sim | |
| Bloqueio de quem não é do setor | Sim | Inclusive administrador; o corte é no banco |
| Permissões por setor | Sim | |

### 3.6 Painel e relatórios

| Requisito | Atende | Como |
|---|---|---|
| Painel em tempo real | Sim | Nove indicadores, com atualização automática |
| Quantidade de atendimentos | Sim | |
| Por funcionário e por setor | Sim | Dois relatórios distintos |
| Tempo médio de atendimento e de espera | Sim | Inclusive tempo médio de primeira resposta |
| Pendentes e finalizados | Sim | |
| Pesquisa por contato, número, período, setor, situação, etiqueta e atendente | Sim | Filtros combináveis |
| Exportação em Excel, CSV e PDF | Sim | Nas telas de busca, relatórios e auditoria |
| Exportação completa em formato aberto | Sim | Arquivo único em JSON, com os históricos e, opcionalmente, os arquivos |

### 3.7 Segurança e LGPD

| Requisito | Atende | Como |
|---|---|---|
| 2FA obrigatória para administradores | Sim | Código de seis dígitos, padrão RFC 6238 |
| 2FA facultativa para os demais usuários | Sim | Cada usuário habilita a sua |
| Controle de acesso individual | Sim | |
| Registro de ações com data e hora | Sim | Imutável: nenhum usuário apaga registro |
| Auditoria | Sim | Tela própria, com exportação |
| Backup diário | Sim | Automático, com conferência de que o arquivo chegou ao destino |
| Recuperação de dados | Sim | Restauração verificada tabela a tabela |
| Guarda das conversas por toda a vigência | Sim | Retenção configurada em 60 meses |
| Conformidade com a LGPD | Sim | Dados hospedados em nuvem, com acesso individual e registro de acesso |
| Proibição de treinar IA com dados da Câmara | Sim | Declaração no item 7 desta proposta |

### 3.8 Infraestrutura e suporte

| Requisito | Atende | Como |
|---|---|---|
| Disponibilidade 24 horas, 7 dias | Sim | Nuvem, sem equipamento instalado na Câmara |
| Disponibilidade mensal de 99,5% | Sim | Compromisso contratual |
| Hospedagem em nuvem | Sim | |
| Manutenção e atualizações | Sim | Incluídas no valor mensal |
| Suporte técnico | Sim | Conforme item 6 |
| Implantação em até 15 dias úteis | Sim | Conforme item 5 |
| Treinamento de 20 pessoas, mínimo de 4 horas | Sim | Conforme item 5 |
| 150 atendimentos por mês, sem limite contratual | Sim | Sem teto de mensagens no sistema |
| Entrega dos dados em até 10 dias úteis no encerramento | Sim | Mesmo exportador do item 3.6 |

---

## 4. Prova de conceito

A proponente se compromete a demonstrar, em ambiente real, os 18 testes
previstos no edital. Cada um deles tem roteiro de demonstração definido, e os
que dependem de conta ativa junto à Meta serão executados com os números
indicados pela Câmara.

| # | Teste | Como será demonstrado |
|---|---|---|
| 1 | API oficial da Meta | Mensagem real entrando e saindo, sem QR Code |
| 2 | Gerenciamento de dois números | Dois canais atendendo em paralelo, com destinos diferentes |
| 3 | Isolamento da Ouvidoria | Tentativa de acesso por usuário de outro setor, negada |
| 4 | Usuários e permissões | Cadastro, papéis e recusa ao exceder o teto |
| 5 | Autenticação em dois fatores | Entrada com código de seis dígitos |
| 6 | Restrição entre setores | Conversa de um setor invisível para outro |
| 7 | Recebimento de mensagens | Mensagem abrindo atendimento com protocolo |
| 8 | Envio com modelo aprovado | Escolha do modelo, preenchimento dos campos e envio |
| 9 | Menu automático | Escolha de opção levando ao setor correspondente |
| 10 | Distribuição por filas | Atendimento indo para o atendente menos ocupado |
| 11 | Transferências | Transferência entre pessoas e entre setores, com registro |
| 12 | Histórico de conversas | Conversa completa, com entradas e saídas |
| 13 | Pesquisa e filtros | Busca combinando período, setor, etiqueta e atendente |
| 14 | Envio e recebimento de arquivos | Foto e documento recebidos e abertos; arquivo anexado e enviado |
| 15 | Auditoria | Registro das ações da própria demonstração |
| 16 | Relatórios | Relatório por setor e por atendente |
| 17 | Exportação de dados | CSV, Excel, PDF e a exportação completa em JSON |
| 18 | Backup e segurança | Backup do dia e restauração conferida tabela a tabela |

---

## 5. Prazos

| Etapa | Prazo |
|---|---|
| Implantação e configuração | Até 15 dias úteis da ordem de serviço |
| Treinamento (20 pessoas, mínimo de 4 horas) | Dentro do prazo de implantação |
| Entrega dos dados no encerramento do contrato | Até 10 dias úteis |

A implantação compreende o cadastro dos setores, da equipe, do menu, do horário
de atendimento e dos dois números oficiais, além do treinamento. O sistema em
si já se encontra desenvolvido e em operação.

---

## 6. Nível de serviço e suporte

| | |
|---|---|
| Disponibilidade | 99,5% ao mês |
| Horário de atendimento do suporte | [definir: comercial ou 24x7] |
| Prazo de resposta | [definir] |
| Canais de suporte | [definir: telefone, e-mail, WhatsApp] |

---

## 7. Declarações

1. Os dados da Câmara são hospedados em nuvem, em banco de dados dedicado à
   Câmara, e não são compartilhados com terceiros.
2. Os dados da Câmara **não são utilizados para treinamento de modelos de
   inteligência artificial**, por nenhuma das partes nem por fornecedor de
   serviço contratado pela proponente.
3. Os registros de conversas são mantidos por toda a vigência contratual
   (60 meses) e entregues à Câmara no encerramento, em formato aberto.
4. O sistema não exige equipamento instalado na Câmara.
5. A proponente se responsabiliza pela manutenção corretiva e evolutiva do
   sistema durante toda a vigência.

---

## 8. Preço

Valor de referência do edital: **R$ 50.253,21 por ano**, equivalentes a
R$ 4.187,77 por mês, para 60 meses.

| Item | Valor mensal | Valor anual | Valor total (60 meses) |
|---|---|---|---|
| Licença de uso, hospedagem, manutenção e suporte | R$ [ ] | R$ [ ] | R$ [ ] |

Observações para quem for fechar o preço:

- não há compra de software, licença de terceiros nem servidor novo para
  atender a este contrato: o sistema roda na mesma infraestrutura que a AV já
  mantém;
- o custo variável relevante é o das mensagens cobradas pela Meta, que depende
  do volume e da política de preços dela;
- convém prever **cláusula de reequilíbrio** para o caso de alteração da
  política de cobrança da Meta, que mudou em outubro de 2026.

---

## 9. Assinatura

Capão Bonito, [data].

\
\
_______________________________________\
[nome do representante legal]\
[cargo] — [razão social]\
CNPJ [CNPJ]
