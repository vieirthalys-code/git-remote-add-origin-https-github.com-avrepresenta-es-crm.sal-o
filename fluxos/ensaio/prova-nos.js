// Ensaio dos dois nos de codigo que cuidam de quando algo da errado. Sao
// justamente os que, quebrando, fazem a mensagem do cidadao sumir calada:
//
//   . "Quebrar em mensagens" (fluxo de entrada) descobre de qual atendimento e
//     cada resposta da IA. Isso era procurado pela ligacao entre os itens,
//     dentro do laco -- e quando a IA falhava a ligacao se perdia, a passada
//     inteira caia e a pergunta do cidadao ia junto.
//
//   . "Empacotar a recusa" (fluxo de disparo) guarda o motivo da recusa da
//     Meta. Agora tambem recebe a recusa de subir arquivo, que nao passa pelo
//     no de juntar os envios -- entao a busca do numero da mensagem precisa
//     aguentar nao achar.
//
// O codigo dos nos fica em nos/*.txt, copia fiel do que esta publicado no n8n.
// Mudou la, atualizar aqui.
//
// Rodar com: node fluxos/ensaio/prova-nos.js

const fs = require('fs');
const path = require('path');
const leNo = (nome) => fs.readFileSync(path.join(__dirname, 'nos', nome), 'utf8');

let n = 0;
let falhas = 0;
function conferir(oque, ok, detalhe) {
  n++;
  if (!ok) falhas++;
  console.log(String(n).padStart(2) + ' ' + oque + ': ' +
    (ok ? 'ok' + (detalhe ? ' (' + detalhe + ')' : '') : 'FALHOU ' + (detalhe || '')));
}

// ------------------------------------------------- Quebrar em mensagens
console.log('--- Quebrar em mensagens (fluxo de entrada) ---');
{
  const codigo = leNo('quebrar-em-mensagens.txt');

  // monta o mesmo mundo que o n8n entrega para um no de codigo
  function rodar(itens, conversas) {
    const $input = { all: () => itens };
    const $ = (nome) => {
      if (conversas === 'quebrou') throw new Error("Can't determine which item to use");
      if (nome === 'Montar a conversa') return { all: () => conversas };
      throw new Error('no desconhecido: ' + nome);
    };
    return new Function('$input', '$', 'Buffer', codigo + '\n')($input, $, Buffer);
  }
  const abrir = (r) => r.map((x) => JSON.parse(Buffer.from(x.json.b64, 'base64').toString('utf8')));
  const resposta = (msgs) => ({ json: { choices: [{ message: { content: JSON.stringify({ mensagens: msgs }) } }] } });
  const conversa = (t) => ({ json: { ticket_id: t } });

  // dois cidadaos na mesma remessa: cada resposta tem que ir para o seu
  const a = abrir(rodar(
    [resposta(['oi dona maria', 'ja vou ver']), resposta(['bom dia seu joao'])],
    [conversa('TK-MARIA'), conversa('TK-JOAO')]));
  conferir('dois cidadaos de uma vez, cada resposta no atendimento certo',
    a.length === 3 && a[0].ticket_id === 'TK-MARIA' && a[1].ticket_id === 'TK-MARIA' && a[2].ticket_id === 'TK-JOAO',
    a.map((x) => x.ticket_id + '=' + x.texto).join(' | '));

  // a IA falhou para um dos dois: o outro continua sendo atendido
  const b = abrir(rodar(
    [{ json: { error: 'tempo esgotado' } }, resposta(['bom dia seu joao'])],
    [conversa('TK-MARIA'), conversa('TK-JOAO')]));
  conferir('IA falhou para um: o outro e respondido e o primeiro fica na fila',
    b.length === 1 && b[0].ticket_id === 'TK-JOAO', b.map((x) => x.ticket_id).join(','));

  // a ligacao entre os itens se perdeu: era isso que derrubava a passada
  let c = null;
  let erro = null;
  try { c = rodar([resposta(['oi'])], 'quebrou'); } catch (e) { erro = e.message; }
  conferir('ligacao entre itens perdida nao derruba a passada',
    erro === null && c.length === 0, erro ? 'estourou: ' + erro : 'devolveu ' + c.length + ' mensagens');

  // veio resposta sem a conversa correspondente
  const d = abrir(rodar([resposta(['oi']), resposta(['tchau'])], [conversa('TK-SO-UM')]));
  conferir('resposta sem conversa correspondente nao vira mensagem orfa',
    d.length === 1 && d[0].ticket_id === 'TK-SO-UM', d.map((x) => x.ticket_id).join(','));

  // a IA devolveu lixo
  const e2 = abrir(rodar([{ json: { choices: [{ message: { content: 'isso nao e json' } }] } }], [conversa('TK-X')]));
  conferir('IA devolvendo lixo nao vira mensagem nenhuma', e2.length === 0, e2.length + ' mensagens');

  // no maximo quatro falas, e sem marcacao de texto
  const f = abrir(rodar([resposta(['**negrito**', '# titulo', '- lista', '`codigo`', 'quinta'])], [conversa('TK-Y')]));
  conferir('no maximo quatro falas, e sem marcacao de texto',
    f.length === 4 && f.every((x) => !/[*#`]/.test(x.texto)), f.map((x) => x.texto).join(' | '));
}

// ------------------------------------------------- Empacotar a recusa
console.log('');
console.log('--- Empacotar a recusa (fluxo de disparo) ---');
{
  const codigo = leNo('empacotar-a-recusa.txt');

  function rodar(json, nos) {
    const $ = (nome) => {
      if (!(nome in nos)) throw new Error("Can't determine which item to use");
      return { item: { json: nos[nome] } };
    };
    return new Function('$json', '$', 'Buffer', codigo)(json, $, Buffer);
  }
  const motivoDe = (r) => Buffer.from(r.json.b64, 'base64').toString('utf8');

  // a Meta recusou o envio: o caminho de sempre
  const a = rodar({ error: { message: '(#131030) numero nao esta na lista de permitidos' } },
    { 'Juntar os envios': { mensagem_id: 'MSG-1' } });
  conferir('recusa do envio: acha a mensagem e guarda o motivo',
    a.json.mensagem_id === 'MSG-1' && /131030/.test(motivoDe(a)),
    a.json.mensagem_id + ' / ' + motivoDe(a).slice(0, 40));

  // a Meta recusou subir o arquivo: nunca passou por "Juntar os envios"
  const b = rodar({ error: { message: 'file too large' } },
    { 'Pegar o arquivo': { mensagem_id: 'MSG-2' } });
  conferir('recusa de subir o arquivo: acha a mensagem pelo no do arquivo',
    b.json.mensagem_id === 'MSG-2' && /too large/.test(motivoDe(b)),
    b.json.mensagem_id + ' / ' + motivoDe(b));

  // perdeu a ligacao com os dois: nao pode estourar
  let c = null;
  let erro = null;
  try { c = rodar({ mensagem_id: 'MSG-3', error: { message: 'deu ruim' } }, {}); } catch (e) { erro = e.message; }
  conferir('sem ligacao nenhuma: nao estoura e usa o proprio item',
    erro === null && c.json.mensagem_id === 'MSG-3', erro ? 'estourou: ' + erro : c.json.mensagem_id);

  // erro sem mensagem legivel
  const d = rodar({ error: { codigo: 500 } }, { 'Juntar os envios': { mensagem_id: 'MSG-4' } });
  conferir('erro sem texto legivel vira texto mesmo assim',
    d.json.mensagem_id === 'MSG-4' && motivoDe(d).length > 0, motivoDe(d));

  // motivo enorme nao estoura o limite do banco
  const e2 = rodar({ error: { message: 'x'.repeat(5000) } }, { 'Juntar os envios': { mensagem_id: 'MSG-5' } });
  conferir('motivo enorme e cortado antes de ir para o banco',
    motivoDe(e2).length === 380, motivoDe(e2).length + ' letras');

  // virgula e aspas no motivo, que era o que quebrava a consulta
  const f = rodar({ error: { message: 'erro: "token", invalido, veja' } },
    { 'Juntar os envios': { mensagem_id: 'MSG-6' } });
  conferir('virgula e aspas no motivo atravessam inteiras',
    motivoDe(f) === 'erro: "token", invalido, veja', motivoDe(f));
}

console.log('');
console.log((n - falhas) + ' de ' + n + ' passaram');
process.exit(falhas ? 1 : 0);
