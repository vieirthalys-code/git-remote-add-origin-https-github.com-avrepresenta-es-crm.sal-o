// ===== copia exata do no "Ler o recado" do fluxo de entrada =====
module.exports = function (pacoteBruto) {
const saida = [];
const pacote = pacoteBruto || {};
const entradas = Array.isArray(pacote.entry) ? pacote.entry : [];

const emB64 = (o) => Buffer.from(JSON.stringify(o), 'utf8').toString('base64');

const texto = (m) => {
  if (!m) return '';
  if (m.type === 'text') return (m.text || {}).body || '';
  if (m.type === 'button') return (m.button || {}).text || '';
  if (m.type === 'interactive') {
    const i = m.interactive || {};
    return (i.button_reply || {}).title || (i.list_reply || {}).title || '';
  }
  return (m[m.type] || {}).caption || '';
};

const TIPOS = { text: 'TEXTO', image: 'IMAGEM', video: 'VIDEO', audio: 'AUDIO', document: 'DOCUMENTO', sticker: 'IMAGEM' };

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4',
  'video/3gpp': '3gp', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/amr': 'amr',
  'audio/aac': 'aac', 'audio/mp4': 'm4a', 'application/pdf': 'pdf' };
const COMO = { image: 'foto', video: 'video', audio: 'audio', sticker: 'figurinha', document: 'arquivo' };
const limpar = (s) => String(s || '').replace(/[^A-Za-z0-9 ._-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 100);

const midia = (m) => {
  if (!m || m.type === 'text' || !TIPOS[m.type]) return null;
  const p = m[m.type] || {};
  if (!p.id) return null;
  const mime = String(p.mime_type || '').split(';')[0].trim();
  let nome = limpar(p.filename || '');
  if (!nome) nome = (COMO[m.type] || 'arquivo') + '.' + (EXT[mime] || 'bin');
  return { id: String(p.id), mime, nome };
};

for (const e of entradas) {
  const waba = (e.id || '').toString();
  for (const c of (Array.isArray(e.changes) ? e.changes : [])) {
    const v = c.value || {};
    const fone = ((v.metadata || {}).phone_number_id || '').toString();
    const nomes = {};
    for (const ct of (Array.isArray(v.contacts) ? v.contacts : [])) {
      nomes[ct.wa_id] = ((ct.profile || {}).name || '').toString().slice(0, 120);
    }
    for (const m of (Array.isArray(v.messages) ? v.messages : [])) {
      const arq = midia(m);
      const dados = {
        phone_number_id: fone,
        waba_id: waba,
        numero: (m.from || '').toString(),
        nome: nomes[m.from] || null,
        texto: texto(m).slice(0, 4000),
        tipo: TIPOS[m.type] || 'TEXTO',
        wa_id: (m.id || '').toString(),
      };
      if (arq) { dados.midia_nome = arq.nome; dados.midia_mime = arq.mime; }
      if (!dados.phone_number_id || !dados.numero) continue;
      saida.push({ json: { tipo: 'mensagem', b64: emB64(dados), numero: dados.numero,
                           media_id: arq ? arq.id : '', media_nome: arq ? arq.nome : '',
                           media_mime: arq ? arq.mime : '' } });
    }
    for (const s of (Array.isArray(v.statuses) ? v.statuses : [])) {
      const erro = Array.isArray(s.errors) && s.errors[0]
        ? ('(' + (s.errors[0].code || '') + ') ' + (s.errors[0].title || s.errors[0].message || ''))
        : '';
      saida.push({ json: { tipo: 'recibo', b64: emB64({ wa_id: (s.id || '').toString(), entrega: (s.status || '').toString(), erro }) } });
    }
  }
}
return saida;
};
