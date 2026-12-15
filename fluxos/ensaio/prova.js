// Ensaio dos fluxos do WhatsApp oficial, sem depender da Meta.
// Roda o codigo exato dos nos e as consultas exatas dos nos de banco contra o
// banco de ensaio, com um pacote igual ao que a Meta manda de verdade.
const { execFileSync } = require('child_process');
const lerORecado = require('./ler-o-recado.js');
const envio = require('./montar-envio.js');

const CONN = ['-h', '/var/tmp/pgensaio/run', '-p', '5433', '-U', 'postgres', '-d', 'postgres', '-X', '-A', '-t', '-q'];

function sql(texto, params) {
  const args = CONN.slice();
  (params || []).forEach((v, i) => args.push('--set=p' + (i + 1) + '=' + v));
  let q = texto;
  (params || []).forEach((v, i) => { q = q.split('$' + (i + 1)).join(":'p" + (i + 1) + "'"); });
  args.push('-v', 'ON_ERROR_STOP=1', '-f', '-');
  return execFileSync('psql', args, { encoding: 'utf8', input: q, maxBuffer: 256 * 1024 * 1024 }).trim();
}
function json(texto, params) { const s = sql(texto, params); return s ? JSON.parse(s) : null; }

let n = 0; const linhas = []; let falhas = 0;
function conferir(oque, ok, detalhe) {
  n++;
  if (!ok) falhas++;
  linhas.push(String(n).padStart(2) + ' ' + oque + ': ' + (ok ? 'ok' + (detalhe ? ' (' + detalhe + ')' : '') : 'FALHOU ' + (detalhe || '')));
}

// ---------------------------------------------------------------- semear
const FONE = '900000000099';
sql("DELETE FROM public.crm_atend_mensagens WHERE ticket_id IN (SELECT id FROM public.crm_atend_tickets WHERE numero_cliente = '5515999990099')");
sql("DELETE FROM public.crm_atend_tickets WHERE numero_cliente = '5515999990099'");
sql("DELETE FROM public.crm_atend_canais WHERE phone_number_id = $1", [FONE]);
sql("DELETE FROM public.crm_atend_setores WHERE nome = 'Protocolo (ensaio dos fluxos)'");
sql("DELETE FROM public.crm_atend_modelos WHERE nome = 'aviso_protocolo_fluxo'");

const EMP = sql("SELECT u.empresa_id FROM public.crm_usuarios u WHERE u.ativo IS TRUE AND upper(u.perfil) = 'ADMIN' AND u.auth_user_id IS NOT NULL ORDER BY u.id LIMIT 1");
if (!EMP) { console.log('FALHOU: sem empresa com administrador'); process.exit(1); }
const SETOR = sql("INSERT INTO public.crm_atend_setores (empresa_id, nome, descricao, sigiloso, ativo, ordem) VALUES ($1::uuid, 'Protocolo (ensaio dos fluxos)', 'apagar', false, true, 0) RETURNING id", [EMP]);
sql("DELETE FROM public.crm_atend_canais WHERE empresa_id = $1::uuid AND slot = 2", [EMP]);
sql("INSERT INTO public.crm_atend_canais (empresa_id, slot, phone_number_id, numero, nome, setor_padrao_id, ativo) VALUES ($1::uuid, 2, $2, '5515900000099', 'Ensaio dos fluxos', $3::uuid, true)", [EMP, FONE, SETOR]);

// ------------------------------------------------- o pacote que a Meta manda
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const PDF = Buffer.from('%PDF-1.4 parecer de ensaio', 'utf8');
const pacote = {
  object: 'whatsapp_business_account',
  entry: [{
    id: '770880890042001',               // numero da conta da Meta
    changes: [{
      field: 'messages',
      value: {
        messaging_product: 'whatsapp',
        metadata: { display_phone_number: '5515900000099', phone_number_id: FONE },
        contacts: [{ profile: { name: 'Maria do ensaio' }, wa_id: '5515999990099' }],
        messages: [
          { from: '5515999990099', id: 'wamid.TEXTO1', timestamp: '1797300000', type: 'text', text: { body: 'bom dia, tem um buraco na minha rua' } },
          { from: '5515999990099', id: 'wamid.FOTO1', timestamp: '1797300001', type: 'image',
            image: { id: '1122334455', mime_type: 'image/png', sha256: 'x', caption: 'olha o tamanho do buraco' } },
          { from: '5515999990099', id: 'wamid.DOC1', timestamp: '1797300002', type: 'document',
            document: { id: '5566778899', mime_type: 'application/pdf', sha256: 'y', filename: 'parecer, da "vistoria"/2026.pdf' } }
        ],
        statuses: [{ id: 'wamid.SAIU1', status: 'delivered', timestamp: '1797300003', recipient_id: '5515999990099' }]
      }
    }]
  }]
};

// ======================= 1. ABRIR O PACOTE =======================
const itens = lerORecado(pacote);
conferir('o pacote da Meta e aberto em tres mensagens e um recibo',
  itens.length === 4 && itens.filter(i => i.json.tipo === 'mensagem').length === 3
    && itens.filter(i => i.json.tipo === 'recibo').length === 1,
  itens.length + ' itens');

const msgs = itens.filter(i => i.json.tipo === 'mensagem').map(i => i.json);
const abertos = msgs.map(m => JSON.parse(Buffer.from(m.b64, 'base64').toString('utf8')));

conferir('a legenda da foto vira o texto da mensagem',
  abertos[1].texto === 'olha o tamanho do buraco' && abertos[1].tipo === 'IMAGEM',
  abertos[1].texto);

conferir('o nome do documento perde virgula, aspas e barra',
  msgs[2].media_nome === 'parecer da vistoria2026.pdf',
  msgs[2].media_nome);

conferir('a foto sem nome ganha um nome pelo tipo',
  msgs[1].media_nome === 'foto.png' && msgs[1].media_mime === 'image/png',
  msgs[1].media_nome);

conferir('o numero da conta da Meta vem junto em toda mensagem',
  abertos.every(a => a.waba_id === '770880890042001'), abertos[0].waba_id);

conferir('mensagem de texto nao carrega arquivo nenhum',
  msgs[0].media_id === '' && abertos[0].tipo === 'TEXTO', '');

// ============ 2. A CONSULTA EXATA DO NO "Entrada na Central" ============
const ENTRADA = "SELECT to_jsonb(x) FROM (SELECT public.crm_atend_canal_waba(s.d) AS w,\n" +
  "       public.crm_atend_robo_api('entrada', s.d) AS r,\n" +
  "       $2::text AS media_id, $3::text AS media_nome, $4::text AS media_mime\n" +
  "  FROM (SELECT convert_from(decode($1, 'base64'), 'UTF8')::jsonb AS d) s) x;";
const linhasEntrada = msgs.map(m => json(ENTRADA, [m.b64, m.media_id, m.media_nome, m.media_mime]));

conferir('a Central aceita as tres mensagens e devolve o numero de cada uma',
  linhasEntrada.every(l => l && l.r && l.r.ok === true && l.r.mensagem_id),
  linhasEntrada.map(l => (l.r || {}).protocolo).join(' '));

conferir('as tres caem no mesmo atendimento',
  new Set(linhasEntrada.map(l => l.r.ticket_id)).size === 1,
  linhasEntrada[0].r.protocolo);

const waba = sql("SELECT waba_id FROM public.crm_atend_canais WHERE phone_number_id = $1", [FONE]);
conferir('o canal aprendeu sozinho a conta da Meta', waba === '770880890042001', waba);

const tipos = sql("SELECT string_agg(tipo, ',' ORDER BY criado_em) FROM public.crm_atend_mensagens WHERE ticket_id = $1::uuid", [linhasEntrada[0].r.ticket_id]);
conferir('a conversa guarda texto, imagem e documento', tipos === 'TEXTO,IMAGEM,DOCUMENTO', tipos);

// ============ 3. A CONSULTA EXATA DO NO "Guardar o arquivo" ============
const GUARDAR = "SELECT public.crm_atend_arquivo_guardar(\n" +
  "         convert_from(decode($1, 'base64'), 'UTF8')::jsonb\n" +
  "         || jsonb_build_object('b64', $2::text)) AS r;";

// a foto desce certinho
const dadosFoto = Buffer.from(JSON.stringify({
  mensagem_id: linhasEntrada[1].r.mensagem_id, nome: msgs[1].media_nome,
  mime: 'image/png', wa_media_id: msgs[1].media_id }), 'utf8').toString('base64');
const rFoto = JSON.parse(sql(GUARDAR, [dadosFoto, PNG.toString('base64')]));
conferir('a foto que a pessoa mandou e guardada', rFoto.ok === true && !!rFoto.arquivo_id, rFoto.arquivo_id);

const sha = sql("SELECT sha256 FROM public.crm_atend_arquivos WHERE id = $1::uuid", [rFoto.arquivo_id]);
const shaCerto = require('crypto').createHash('sha256').update(PNG).digest('hex');
conferir('os bytes chegaram sem um fio fora do lugar', sha === shaCerto, sha.slice(0, 16) + '...');

const ficha = json("SELECT to_jsonb(x) FROM (SELECT midia_nome, midia_mime, midia_bytes, midia_url FROM public.crm_atend_mensagens WHERE id = $1::uuid) x", [linhasEntrada[1].r.mensagem_id]);
conferir('a conversa passa a mostrar o anexo com nome e tamanho',
  ficha.midia_nome === 'foto.png' && ficha.midia_mime === 'image/png'
  && Number(ficha.midia_bytes) === PNG.length && ficha.midia_url === rFoto.arquivo_id,
  ficha.midia_nome + ' ' + ficha.midia_bytes + ' B');

// o documento tambem desce
const dadosDoc = Buffer.from(JSON.stringify({
  mensagem_id: linhasEntrada[2].r.mensagem_id, nome: msgs[2].media_nome,
  mime: 'application/pdf', wa_media_id: msgs[2].media_id }), 'utf8').toString('base64');
const rDoc = JSON.parse(sql(GUARDAR, [dadosDoc, PDF.toString('base64')]));
conferir('o documento tambem e guardado', rDoc.ok === true && !!rDoc.arquivo_id, rDoc.arquivo_id);

// ============ 4. QUANDO O ARQUIVO NAO DESCE ============
const FALHOU = "SELECT public.crm_atend_arquivo_falhou(convert_from(decode($1, 'base64'), 'UTF8')::jsonb) AS r;";
const dadosRuim = Buffer.from(JSON.stringify({
  mensagem_id: linhasEntrada[0].r.mensagem_id,
  erro: 'nao deu para baixar o arquivo que a pessoa mandou (tempo esgotado)' }), 'utf8').toString('base64');
JSON.parse(sql(FALHOU, [dadosRuim]));
const erro = sql("SELECT erro FROM public.crm_atend_mensagens WHERE id = $1::uuid", [linhasEntrada[0].r.mensagem_id]);
conferir('anexo que nao desceu aparece na conversa, nao some calado',
  erro.indexOf('nao deu para baixar') === 0, erro);

// ============ 5. A VOLTA: O QUE SAI PELA META ============
const TICKET = linhasEntrada[0].r.ticket_id;
// uma resposta de texto
JSON.parse(sql("SELECT public.crm_atend_robo_api('falar', jsonb_build_object('ticket_id', $1::text, 'texto', 'ja mandei a equipe olhar')) AS r", [TICKET])).r;
// uma resposta com a foto que a propria pessoa mandou de volta (prova o caminho do arquivo)
JSON.parse(sql("SELECT public.crm_atend_robo_api('falar', jsonb_build_object('ticket_id', $1::text, 'texto', 'confere se e esse o buraco', 'arquivo_id', $2::text)) AS r", [TICKET, rFoto.arquivo_id])).r;
// um modelo aprovado, do jeito que a tela grava
const comp = JSON.stringify([{ type: 'body', parameters: [{ type: 'text', text: 'Maria' }, { type: 'text', text: linhasEntrada[0].r.protocolo }] }]);
sql("SELECT public.crm_atend_robo_api('falar', jsonb_build_object('ticket_id', $1::text, 'texto', 'Ola Maria, seu protocolo foi respondido.', 'modelo_nome', 'aviso_protocolo_fluxo', 'modelo_dados', jsonb_build_object('idioma', 'pt_BR', 'componentes', $2::jsonb))) AS r", [TICKET, comp]);

const fila = json("SELECT public.crm_atend_robo_api('para_enviar', jsonb_build_object('limite', 20))");
const separados = envio.separar(fila).filter(s => s.json.ticket_id === TICKET);
conferir('a fila devolve as tres respostas e nenhuma e jogada fora',
  separados.length === 3, separados.map(s => s.json.via).join(' '));

if (process.env.DEBUG) { console.log('FILA', JSON.stringify(fila).slice(0,3000)); console.log('SEPARADOS', JSON.stringify(separados.map(s=>s.json.via))); }
const porVia = {};
separados.forEach(s => { porVia[s.json.via] = s.json; });
conferir('cada resposta sai pelo caminho certo',
  !!porVia.texto && !!porVia.arquivo && !!porVia.modelo, Object.keys(porVia).join(' '));

// -- texto
const bodyTexto = envio.direto(porVia.texto).json.corpo;
conferir('o texto sai no formato que a Meta espera',
  bodyTexto.messaging_product === 'whatsapp' && bodyTexto.type === 'text'
  && bodyTexto.to === '5515999990099' && bodyTexto.text.body === 'ja mandei a equipe olhar'
  && bodyTexto.text.preview_url === false, JSON.stringify(bodyTexto.text));

// -- modelo
const bodyModelo = envio.direto(porVia.modelo).json.corpo;
conferir('o modelo aprovado sai como modelo, com as lacunas ja preenchidas',
  bodyModelo.type === 'template' && bodyModelo.template.name === 'aviso_protocolo_fluxo'
  && bodyModelo.template.language.code === 'pt_BR'
  && bodyModelo.template.components[0].parameters[1].text === linhasEntrada[0].r.protocolo,
  JSON.stringify(bodyModelo.template.language) + ' ' + bodyModelo.template.components[0].parameters.length + ' lacunas');

// -- arquivo: a consulta exata do no "Pegar o arquivo"
const PEGAR = "SELECT to_jsonb(x) FROM (SELECT public.crm_atend_envio_detalhe(jsonb_build_object('mensagem_id', $1::text)) AS d,\n" +
  "       $1::text AS mensagem_id, $2::text AS para, $3::text AS phone_number_id,\n" +
  "       $4::text AS wa_media_id, $5::text AS arquivo_id) x;";
const peg = json(PEGAR, [porVia.arquivo.mensagem_id, porVia.arquivo.para, porVia.arquivo.phone_number_id,
                         porVia.arquivo.wa_media_id || '', porVia.arquivo.arquivo_id || '']);
conferir('o banco entrega os bytes do arquivo para subir na Meta',
  peg.d.ok === true && peg.d.arquivo && peg.d.arquivo.b64 === PNG.toString('base64')
  && Number(peg.d.arquivo.bytes) === PNG.length,
  peg.d.arquivo.nome + ' ' + peg.d.arquivo.bytes + ' B');

// ja estava na Meta? veio do proprio recebimento, entao sim
conferir('arquivo que ja tem identificador da Meta nao sobe duas vezes',
  (peg.wa_media_id || '').length >= 5, peg.wa_media_id);

const bodyArquivo = envio.arquivo(peg, peg).json.corpo;
conferir('a foto sai como foto, com a legenda do atendente',
  bodyArquivo.type === 'image' && bodyArquivo.image.id === msgs[1].media_id
  && bodyArquivo.image.caption === 'confere se e esse o buraco',
  JSON.stringify(bodyArquivo.image));

// e um documento que ainda nao subiu?
const NAMETA = "SELECT public.crm_atend_arquivo_na_meta(jsonb_build_object('arquivo_id', $1::text, 'wa_media_id', '')) AS r;";
sql(NAMETA, [rDoc.arquivo_id]);
sql("SELECT public.crm_atend_robo_api('falar', jsonb_build_object('ticket_id', $1::text, 'texto', 'segue o parecer', 'arquivo_id', $2::text)) AS r", [TICKET, rDoc.arquivo_id]);
const fila2 = json("SELECT public.crm_atend_robo_api('para_enviar', jsonb_build_object('limite', 20))");
const doc = envio.separar(fila2).map(s => s.json).filter(s => s.arquivo_id === rDoc.arquivo_id)[0];
conferir('documento sem identificador da Meta vai pelo caminho de subir primeiro',
  doc && doc.via === 'arquivo' && !doc.wa_media_id, doc ? String(doc.wa_media_id) : 'nao achei');

const peg2 = json(PEGAR, [doc.mensagem_id, doc.para, doc.phone_number_id, doc.wa_media_id || '', doc.arquivo_id || '']);
// depois de subir, a Meta devolve um id; o no "Guardar o id da Meta" grava e passa adiante
sql("SELECT public.crm_atend_arquivo_na_meta(jsonb_build_object('arquivo_id', $1::text, 'wa_media_id', 'META-9988776655')) AS r", [rDoc.arquivo_id]);
const bodyDoc = envio.arquivo({ wa_media_id: 'META-9988776655' }, peg2).json.corpo;
conferir('o documento sai como documento, com nome de arquivo e legenda',
  bodyDoc.type === 'document' && bodyDoc.document.id === 'META-9988776655'
  && bodyDoc.document.filename === 'parecer da vistoria2026.pdf'
  && bodyDoc.document.caption === 'segue o parecer',
  JSON.stringify(bodyDoc.document));

const guardado = sql("SELECT wa_media_id FROM public.crm_atend_arquivos WHERE id = $1::uuid", [rDoc.arquivo_id]);
conferir('o identificador da Meta fica guardado para o proximo envio',
  guardado === 'META-9988776655', guardado);

// audio nao leva legenda
const bodyAudio = envio.arquivo({ wa_media_id: 'META-AUDIO' }, {
  para: '5515999990099', mensagem_id: 'x', phone_number_id: FONE,
  d: { ok: true, texto: 'nao devia aparecer', arquivo: { mime: 'audio/ogg', nome: 'audio.ogg' } } }).json.corpo;
conferir('audio sai sem legenda, que o WhatsApp nao aceita',
  bodyAudio.type === 'audio' && !bodyAudio.audio.caption, JSON.stringify(bodyAudio.audio));

// ---------------------------------------------------------------- limpar
sql("DELETE FROM public.crm_atend_arquivos WHERE id IN ($1::uuid, $2::uuid)", [rFoto.arquivo_id, rDoc.arquivo_id]);
sql("DELETE FROM public.crm_atend_mensagens WHERE ticket_id = $1::uuid", [TICKET]);
sql("DELETE FROM public.crm_atend_tickets WHERE id = $1::uuid", [TICKET]);
sql("DELETE FROM public.crm_atend_canais WHERE phone_number_id = $1", [FONE]);
sql("DELETE FROM public.crm_atend_setores WHERE id = $1::uuid", [SETOR]);

console.log('\n' + linhas.join('\n'));
console.log('\n' + (n - falhas) + ' de ' + n + ' passaram' + (falhas ? '  -- ' + falhas + ' FALHARAM' : ''));
process.exit(falhas ? 1 : 0);
