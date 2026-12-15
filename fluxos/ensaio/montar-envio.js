// ===== copia exata dos nos "Separar os envios", "Montar o envio direto" e
// "Montar o envio do arquivo" do fluxo de disparo =====

exports.separar = function (r) {
  const itens = Array.isArray((r || {}).itens) ? r.itens : [];
  const saida = [];
  for (const i of itens) {
    if (!i || !i.para || !i.phone_number_id) continue;
    const temTexto   = !!(i.texto && String(i.texto).trim());
    const temArquivo = !!i.arquivo_id;
    const temModelo  = !!(i.modelo_nome && String(i.modelo_nome).trim());
    if (!temTexto && !temArquivo && !temModelo) continue;
    saida.push({ json: Object.assign({}, i, {
      via: temArquivo ? 'arquivo' : (temModelo ? 'modelo' : 'texto'),
    }) });
  }
  return saida;
};

exports.direto = function ($json) {
  const i = $json;
  let corpo;
  if (i.via === 'modelo') {
    const d = i.modelo_dados || {};
    const comps = Array.isArray(d.componentes) ? d.componentes : [];
    corpo = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: i.para,
      type: 'template',
      template: { name: i.modelo_nome, language: { code: String(d.idioma || 'pt_BR') } },
    };
    if (comps.length) corpo.template.components = comps;
  } else {
    corpo = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: i.para,
      type: 'text',
      text: { preview_url: false, body: i.texto },
    };
  }
  return { json: { mensagem_id: i.mensagem_id, phone_number_id: i.phone_number_id, corpo } };
};

exports.arquivo = function ($json, antes) {
  const d = antes.d || {};
  const arq = d.arquivo || {};
  const media = String($json.wa_media_id || antes.wa_media_id || '').trim();

  const mime = String(arq.mime || '').toLowerCase();
  const tipo = mime.indexOf('image/') === 0 ? 'image'
             : mime.indexOf('video/') === 0 ? 'video'
             : mime.indexOf('audio/') === 0 ? 'audio'
             : 'document';

  const peca = { id: media };
  const legenda = String(d.texto || '').trim();
  if (legenda && tipo !== 'audio') peca.caption = legenda.slice(0, 1024);
  if (tipo === 'document' && arq.nome) peca.filename = String(arq.nome).slice(0, 120);

  const corpo = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: antes.para,
    type: tipo,
  };
  corpo[tipo] = peca;

  return { json: { mensagem_id: antes.mensagem_id, phone_number_id: antes.phone_number_id, corpo } };
};
