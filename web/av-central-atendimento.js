/* AV Central de Atendimento - CRM Vendas 360
Tela da central de atendimento por WhatsApp: fila, conversa, transferencia,
protocolo, etiquetas, notas internas, respostas prontas, painel em tempo real,
busca com exportacao, cadastros, registro de acoes e conferencia em duas etapas.

Monta dentro da pagina "Atendimento ao vivo" sem apagar nada do que ja existe:
a visao antiga continua la, a um clique de distancia. */
(function () {
'use strict';
if (window.__avCentralAtendimento) return;
window.__avCentralAtendimento = true;

/* ---------------------------------------------------------------- ajudas */
function esc(s) {
return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
});
}
function dois(n) { return (n < 10 ? '0' : '') + n; }
function hora(iso) {
var d = new Date(iso);
return isFinite(d.getTime()) ? dois(d.getHours()) + ':' + dois(d.getMinutes()) : '--:--';
}
function dataHora(iso) {
var d = new Date(iso);
if (!isFinite(d.getTime())) return '-';
return dois(d.getDate()) + '/' + dois(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + dois(d.getHours()) + ':' + dois(d.getMinutes());
}
function tempo(seg) {
var s = Math.max(0, Math.round(Number(seg) || 0));
if (s < 60) return s + ' s';
if (s < 3600) return Math.floor(s / 60) + ' min';
var h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
return h + 'h' + (m ? ' ' + m + 'min' : '');
}
function telefone(n) {
var t = String(n || '').replace(/\D/g, '');
if (t.length === 13) return '+' + t.slice(0, 2) + ' (' + t.slice(2, 4) + ') ' + t.slice(4, 9) + '-' + t.slice(9);
if (t.length === 12) return '+' + t.slice(0, 2) + ' (' + t.slice(2, 4) + ') ' + t.slice(4, 8) + '-' + t.slice(8);
return String(n || '');
}
function aviso(texto) {
try {
var t = document.getElementById('toast');
if (t) {
t.textContent = texto; t.classList.add('show');
setTimeout(function () { t.classList.remove('show'); }, 4000);
return;
}
} catch (e) { }
try { window.alert(texto); } catch (e) { }
}
function el(tag, cls, html) {
var n = document.createElement(tag);
if (cls) n.className = cls;
if (html != null) n.innerHTML = html;
return n;
}
function q(sel) { return document.querySelector(sel); }
function qa(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

/* ----------------------------------------------------------------- rede */
function credenciais() {
var t = window.CRMTenant || {};
return { empresa: String(t.empresaId || '').trim(), token: String(t.tenantToken || '').trim() };
}
function esperarLogin(cb) {
var n = 0;
(function tenta() {
var c = credenciais();
if (c.empresa && c.token) return cb(c);
if (++n > 150) return cb(null);
setTimeout(tenta, 100);
})();
}
function chamar(familia, acao, dados) {
var c = credenciais();
if (!c.empresa || !c.token) return Promise.reject(new Error('Entre na sua conta para abrir a central.'));
var ctrl = new AbortController();
var to = setTimeout(function () { ctrl.abort(); }, 30000);
return fetch('/api/atendimento', {
method: 'POST', cache: 'no-store', credentials: 'same-origin',
headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.token },
body: JSON.stringify({ empresa_id: c.empresa, token: c.token, acao: acao, familia: familia, dados: dados || {} }),
signal: ctrl.signal
}).then(function (r) {
clearTimeout(to);
return r.json().catch(function () { return null; }).then(function (j) {
if (!j) throw new Error('Não deu para falar com o servidor agora.');
return j;
});
}, function () { clearTimeout(to); throw new Error('A conexão demorou demais. Tente de novo.'); });
}
function op(acao, dados) { return chamar('operacao', acao, dados); }
function cad(acao, dados) { return chamar('cadastro', acao, dados); }
/* Igual ao resto do CRM: avisa com palavra de gente, sem codigo na tela. */
var FALAS = {
SESSAO_INVALIDA: 'Sua sessão expirou. Entre de novo.',
FORA_DA_EQUIPE: 'Você ainda não faz parte da equipe de atendimento.',
USUARIO_BLOQUEADO: 'Seu acesso ao atendimento está bloqueado.',
SEM_ACESSO_AO_SETOR: 'Esse atendimento é de um setor que você não acompanha.',
SO_ADMINISTRADOR: 'Só quem é administrador pode fazer isso.',
SEM_PERMISSAO: 'Você não tem permissão para isso.',
SO_ADMIN_OU_SUPERVISOR: 'Só administrador ou supervisor vê isso.',
CONFIGURE_O_2FA: 'Ligue a conferência em duas etapas para mexer nos cadastros.',
PRECISA_2FA: 'Confirme o código de seis dígitos para continuar.',
LIMITE_SIMULTANEOS: 'Você já está com o número máximo de atendimentos ao mesmo tempo.',
LIMITE_DE_SETORES: 'O contrato permite dez setores.',
LIMITE_DE_USUARIOS: 'O contrato permite vinte e cinco pessoas.',
LIMITE_DO_PAPEL: 'Já está no limite desse tipo de acesso.',
SETOR_COM_ATENDIMENTO: 'Esse setor ainda tem atendimento em aberto.',
PESSOA_COM_ATENDIMENTO: 'Essa pessoa ainda tem atendimento em aberto.',
SETOR_REPETIDO: 'Já existe um setor com esse nome.',
OPCAO_REPETIDA: 'Já existe essa opção no menu desse número.',
CODIGO_NAO_CONFERE: 'Esse código não confere.',
CODIGO_JA_USADO: 'Espere o próximo código aparecer no aplicativo.',
CODIGO_INVALIDO: 'O código precisa ter seis dígitos.',
ATENDIMENTO_ENCERRADO: 'Esse atendimento já foi encerrado.',
NUMERO_INVALIDO: 'Esse número de telefone não parece certo.',
PESSOA_NAO_E_DO_CRM: 'Essa pessoa ainda não tem acesso ao CRM.',
NAO_PODE_SE_REMOVER: 'Você não pode tirar a si mesmo da equipe.',
DESTINO_SEM_ACESSO_AO_SETOR: 'Quem você escolheu não acompanha esse setor.',
HORA_FINAL_ANTES_DA_INICIAL: 'A hora de fechar precisa ser depois da hora de abrir.',
FALTA_DIA_OU_HORA: 'Escolha o dia, a hora de abrir e a de fechar.',
FALTA_ATALHO_OU_TEXTO: 'Preencha o atalho e o texto da resposta.',
FALTA_OPCAO_OU_ROTULO: 'Preencha o que o cidadão digita e como aparece no menu.',
FALTA_O_NOME: 'Escreva o nome.',
FALTA_A_DATA: 'Escolha a data.',
FALTA_A_PESSOA: 'Escolha a pessoa.',
FALTA_A_LISTA_DE_SETORES: 'Escolha ao menos um setor.',
DISTRIBUICAO_INVALIDA: 'Essa forma de distribuir não existe.',
PAPEL_INVALIDO: 'Esse tipo de acesso não existe.',
JA_ESTA_LIGADO: 'A conferência em duas etapas já está ligada. Desligue antes de gerar outra chave.',
AINDA_NAO_CONFIRMOU: 'Confirme a chave no aplicativo antes.',
NAO_GEROU_O_SEGREDO: 'Gere a chave antes de digitar o código.',
JA_ESTAVA_ENCERRADO: 'Esse atendimento já estava encerrado.',
AINDA_ESTA_ABERTO: 'Esse atendimento ainda está aberto.',
SETOR_NAO_ENCONTRADO: 'Esse setor não existe mais.',
PESSOA_NAO_ESTA_NA_EQUIPE: 'Essa pessoa não está na equipe.',
ATENDIMENTO_NAO_ENCONTRADO: 'Esse atendimento não foi encontrado.'
};
function fala(r) {
if (!r) return 'Não deu certo.';
if (r.mensagem) return r.mensagem;
return FALAS[r.erro] || 'Não deu certo agora. Tente de novo.';
}
function deuCerto(r) {
if (r && r.ok === true) return true;
aviso(fala(r));
return false;
}

/* ---------------------------------------------------------------- estilo */
function estilo() {
if (document.getElementById('av-central-css')) return;
var s = el('style'); s.id = 'av-central-css';
s.textContent = [
'.av-ct-troca{display:flex;gap:8px;margin:0 0 14px;flex-wrap:wrap}',
'.av-ct-troca button{border:1px solid rgba(15,23,42,.16);background:transparent;color:inherit;border-radius:999px;padding:7px 15px;font:inherit;cursor:pointer}',
'.av-ct-troca button.on{background:var(--av-acento,#1f3a68);color:#fff;border-color:transparent}',
'.av-ct-cartoes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,186px),1fr));gap:12px;margin:0 0 16px}',
/* No celular, 186px da uma ficha por linha e vira uma coluna comprida. */
'@media (max-width:560px){.av-ct-cartoes{grid-template-columns:repeat(auto-fit,minmax(min(100%,138px),1fr));gap:8px}}',
'.av-ct-cartao{border:1px solid rgba(15,23,42,.10);border-radius:14px;padding:12px 14px;background:var(--card,#fff);min-width:0}',
'.av-ct-cartao small{display:block;opacity:.7;font-size:.74rem;margin-bottom:5px;line-height:1.3}',
'.av-ct-cartao strong{display:block;font-size:1.26rem;line-height:1.2;overflow-wrap:anywhere}',
'.av-ct-abas{display:flex;gap:4px;flex-wrap:wrap;border-bottom:1px solid rgba(15,23,42,.12);margin-bottom:16px}',
'.av-ct-abas button{border:0;background:transparent;color:inherit;font:inherit;padding:9px 14px;cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-1px}',
'.av-ct-abas button.on{border-bottom-color:var(--av-acento,#1f3a68);font-weight:600}',
/* O tema do CRM poe um risco cinza de 2px embaixo de todo botao e arredonda
   o canto. Em cima das abas isso dava um risco desencontrado sob cada uma e
   apagava a marca da aba escolhida. */
'html body .av-ct-raiz .av-ct-abas button{position:relative;border:0 !important;border-radius:0 !important;background:transparent !important;box-shadow:none !important;min-height:0 !important}',
/* A marca da aba aberta e desenhada por fora da borda, porque a borda e
   disputada pelo tema. Assim ela aparece sempre. */
'html body .av-ct-raiz .av-ct-abas button.on{font-weight:600}',
'html body .av-ct-raiz .av-ct-abas button.on::after{content:"";position:absolute;left:8px;right:8px;bottom:0;height:3px;border-radius:2px 2px 0 0;background:var(--av-acento,#1f3a68)}',
'.av-ct-corpo{min-height:200px}',
'.av-ct-duas{display:grid;grid-template-columns:minmax(260px,360px) 1fr;gap:16px;align-items:start}',
'@media (max-width:900px){.av-ct-duas{grid-template-columns:1fr}}',
'.av-ct-lista{display:flex;flex-direction:column;gap:8px;max-height:60vh;overflow:auto}',
'.av-ct-item{border:1px solid rgba(15,23,42,.10);border-radius:12px;padding:10px 12px;background:var(--card,#fff);cursor:pointer;text-align:left;font:inherit;color:inherit;width:100%}',
'.av-ct-item.on{border-color:var(--av-acento,#1f3a68);box-shadow:0 0 0 1px var(--av-acento,#1f3a68) inset}',
'.av-ct-item .l1{display:flex;justify-content:space-between;gap:8px;align-items:baseline}',
'.av-ct-item .l1 strong{overflow-wrap:anywhere}',
'.av-ct-item .l1 time{font-size:.74rem;opacity:.65;white-space:nowrap}',
'.av-ct-item .l2{font-size:.8rem;opacity:.75;margin-top:3px;overflow-wrap:anywhere}',
'.av-ct-sel{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}',
'.av-ct-sel span{font-size:.68rem;border-radius:999px;padding:2px 9px;background:rgba(15,23,42,.08);white-space:nowrap}',
'.av-ct-conversa{border:1px solid rgba(15,23,42,.10);border-radius:14px;background:var(--card,#fff);display:flex;flex-direction:column;min-height:420px}',
'.av-ct-topo{padding:12px 14px;border-bottom:1px solid rgba(15,23,42,.10)}',
'.av-ct-topo h3{margin:0 0 4px;font-size:1.02rem;overflow-wrap:anywhere}',
'.av-ct-topo .meta{font-size:.78rem;opacity:.75;overflow-wrap:anywhere}',
'.av-ct-acoes{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}',
'.av-ct-acoes button{border:1px solid rgba(15,23,42,.16);background:transparent;color:inherit;border-radius:9px;padding:6px 11px;font:inherit;font-size:.82rem;cursor:pointer}',
'.av-ct-acoes button.forte{background:var(--av-acento,#1f3a68);color:#fff;border-color:transparent}',
'.av-ct-fluxo{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:9px;max-height:46vh}',
'.av-ct-bolha{max-width:78%;border-radius:13px;padding:8px 12px;font-size:.9rem;line-height:1.42;overflow-wrap:anywhere}',
'.av-ct-bolha.de-fora{align-self:flex-start;background:rgba(15,23,42,.07)}',
'.av-ct-bolha.de-casa{align-self:flex-end;background:var(--av-acento,#1f3a68);color:#fff}',
'.av-ct-bolha.sistema{align-self:center;background:transparent;font-size:.76rem;opacity:.7;text-align:center;max-width:92%}',
'.av-ct-bolha .pe{display:block;font-size:.67rem;opacity:.75;margin-top:4px}',
'.av-ct-escrever{border-top:1px solid rgba(15,23,42,.10);padding:11px 13px;display:flex;flex-direction:column;gap:8px}',
'.av-ct-escrever textarea{width:100%;min-height:62px;resize:vertical;border-radius:10px;border:1px solid rgba(15,23,42,.18);padding:9px 11px;font:inherit;background:transparent;color:inherit}',
'.av-ct-escrever .pe{display:flex;gap:8px;justify-content:space-between;align-items:center;flex-wrap:wrap}',
'.av-ct-tab{width:100%;border-collapse:collapse;font-size:.88rem}',
'.av-ct-tab th,.av-ct-tab td{padding:9px 11px;border-bottom:1px solid rgba(15,23,42,.08);text-align:left;vertical-align:top}',
'.av-ct-tab th{font-size:.72rem;letter-spacing:.04em;text-transform:uppercase;opacity:.65;white-space:nowrap}',
'.av-ct-tab td.v,.av-ct-tab th.v{text-align:right;white-space:nowrap}',
'.av-ct-rolar{overflow:auto}',
'.av-ct-vazio{padding:20px;opacity:.7}',
'.av-ct-filtro{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin:0 0 14px}',
'.av-ct-filtro label{display:flex;flex-direction:column;gap:4px;font-size:.78rem;opacity:.85}',
'.av-ct-filtro input,.av-ct-filtro select{padding:8px 10px;border-radius:9px;border:1px solid rgba(15,23,42,.18);font:inherit;background:transparent;color:inherit;min-width:140px}',
'.av-ct-filtro button{border:1px solid rgba(15,23,42,.16);background:transparent;color:inherit;border-radius:9px;padding:8px 13px;font:inherit;cursor:pointer}',
'.av-ct-sair{display:flex;gap:7px;flex-wrap:wrap;margin:0 0 12px}',
'.av-ct-sair button{border:1px solid rgba(15,23,42,.16);background:transparent;color:inherit;border-radius:9px;padding:6px 12px;font:inherit;font-size:.82rem;cursor:pointer}',
'.av-ct-sub{display:flex;gap:4px;flex-wrap:wrap;margin:0 0 14px}',
'.av-ct-sub button{border:1px solid rgba(15,23,42,.14);background:transparent;color:inherit;border-radius:999px;padding:5px 13px;font:inherit;font-size:.82rem;cursor:pointer}',
'.av-ct-sub button.on{background:rgba(15,23,42,.08);font-weight:600}',
'.av-ct-cx{position:fixed;inset:0;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px}',
'.av-ct-cx .dentro{background:var(--card,#fff);border-radius:16px;padding:20px;max-width:470px;width:100%;max-height:88vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.25)}',
'.av-ct-cx h3{margin:0 0 14px}',
'.av-ct-cx label{display:block;margin-bottom:12px;font-size:.82rem}',
'.av-ct-cx input,.av-ct-cx select,.av-ct-cx textarea{width:100%;padding:9px 11px;border-radius:9px;border:1px solid rgba(15,23,42,.18);margin-top:4px;font:inherit;background:transparent;color:inherit}',
'.av-ct-cx .linha{display:flex;gap:10px;justify-content:flex-end;margin-top:8px;flex-wrap:wrap}',
'.av-ct-cx .linha button{border:1px solid rgba(15,23,42,.16);background:transparent;color:inherit;border-radius:9px;padding:8px 14px;font:inherit;cursor:pointer}',
'.av-ct-cx .linha button.forte{background:var(--av-acento,#1f3a68);color:#fff;border-color:transparent}',
'.av-ct-cx .caixas{display:flex;flex-direction:column;gap:6px;max-height:210px;overflow:auto;margin-top:4px}',
'.av-ct-cx .caixas label{display:flex;gap:8px;align-items:center;margin:0}',
'.av-ct-cx .caixas input{width:auto;margin:0}',
'.av-ct-chaves{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.95rem;line-height:1.9;letter-spacing:.06em;word-break:break-all}',
'.av-ct-aviso{border-left:3px solid #b45309;padding:9px 12px;background:rgba(180,83,9,.08);border-radius:0 9px 9px 0;font-size:.84rem;margin:0 0 14px}',
'@media print{body *{visibility:hidden}.av-ct-imprimir,.av-ct-imprimir *{visibility:visible}',
'.av-ct-imprimir{position:absolute;inset:0;padding:0;width:100%}.av-ct-naoimprime{display:none!important}}',
'@media (prefers-color-scheme:dark){.av-ct-cartao,.av-ct-item,.av-ct-conversa{border-color:rgba(255,255,255,.14)}',
'.av-ct-tab th,.av-ct-tab td,.av-ct-topo,.av-ct-escrever{border-bottom-color:rgba(255,255,255,.10);border-top-color:rgba(255,255,255,.10)}',
'.av-ct-bolha.de-fora,.av-ct-item .av-ct-sel span,.av-ct-sub button.on{background:rgba(255,255,255,.10)}',
'.av-ct-filtro input,.av-ct-filtro select,.av-ct-cx input,.av-ct-cx select,.av-ct-cx textarea,.av-ct-escrever textarea{border-color:rgba(255,255,255,.22)}}'
].join('\n');
document.head.appendChild(s);
}

/* ---------------------------------------------------------------- estado */
var E = {
eu: null, aba: 'fila', sub: 'setores',
ticket: null, detalhe: null,
painel: {}, fila: [], meus: [], achados: [], pagina: 1,
setores: [], etiquetas: [], respostas: [], equipe: [], limites: null,
config: null, horarios: null, feriados: [], menu: [], registro: [], relatorio: null,
dois: null, ocupado: false, relogio: null, aberta: false
};
function admin() { return E.eu && E.eu.papel === 'ADMIN'; }
function gestor() { return E.eu && (E.eu.papel === 'ADMIN' || E.eu.papel === 'SUPERVISOR'); }

/* ----------------------------------------------------------- caixa de dialogo */
function caixa(titulo, corpo, aoConfirmar, rotulo) {
/* Uma caixa de cada vez: se outra ficou aberta, ela sai primeiro. */
qa('.av-ct-cx').forEach(function (v) { try { v.parentNode.removeChild(v); } catch (e) { } });
var fundo = el('div', 'av-ct-cx');
fundo.innerHTML = '<div class="dentro" role="dialog" aria-modal="true"><h3>' + esc(titulo) + '</h3>'
+ '<div class="recheio">' + corpo + '</div>'
+ '<div class="linha"><button type="button" data-fecha>Cancelar</button>'
+ (aoConfirmar ? '<button type="button" class="forte" data-ok>' + esc(rotulo || 'Salvar') + '</button>' : '')
+ '</div></div>';
function fechar() { try { document.body.removeChild(fundo); } catch (e) { } }
fundo.addEventListener('click', function (ev) {
if (ev.target === fundo || ev.target.hasAttribute('data-fecha')) return fechar();
if (ev.target.hasAttribute('data-ok') && aoConfirmar) {
var r = aoConfirmar(fundo, fechar);
if (r !== false) { /* quem confirma decide se fecha */ }
}
});
document.body.appendChild(fundo);
var primeiro = fundo.querySelector('input,select,textarea');
if (primeiro) try { primeiro.focus(); } catch (e) { }
return { no: fundo, fechar: fechar };
}
function campo(nome, rotulo, valor, tipo, extra) {
return '<label>' + esc(rotulo) + '<input name="' + nome + '" type="' + (tipo || 'text') + '" value="'
+ esc(valor == null ? '' : valor) + '"' + (extra || '') + '></label>';
}
function escolha(nome, rotulo, itens, atual) {
return '<label>' + esc(rotulo) + '<select name="' + nome + '">'
+ itens.map(function (i) {
return '<option value="' + esc(i.v) + '"' + (String(i.v) === String(atual) ? ' selected' : '') + '>' + esc(i.t) + '</option>';
}).join('') + '</select></label>';
}
function marca(nome, rotulo, ligado) {
return '<label style="display:flex;gap:8px;align-items:center"><input name="' + nome + '" type="checkbox"'
+ (ligado ? ' checked' : '') + ' style="width:auto;margin:0"> ' + esc(rotulo) + '</label>';
}
function ler(no, nome) {
var c = no.querySelector('[name="' + nome + '"]');
if (!c) return null;
if (c.type === 'checkbox') return c.checked;
return c.value;
}

/* ------------------------------------------------------------- exportacao */
function baixar(nome, texto, tipo) {
try {
var b = new Blob(['﻿' + texto], { type: tipo + ';charset=utf-8' });
var a = el('a'); a.href = URL.createObjectURL(b); a.download = nome;
document.body.appendChild(a); a.click();
setTimeout(function () { URL.revokeObjectURL(a.href); try { document.body.removeChild(a); } catch (e) { } }, 1500);
} catch (e) { aviso('Este navegador não deixou baixar o arquivo.'); }
}
function baixarBytes(nome, b64, tipo) {
try {
var cru = atob(String(b64 || '').replace(/\s+/g, ''));
var bytes = new Uint8Array(cru.length);
for (var i = 0; i < cru.length; i++) bytes[i] = cru.charCodeAt(i);
var b = new Blob([bytes], { type: tipo || 'application/octet-stream' });
var a = el('a'); a.href = URL.createObjectURL(b); a.download = nome || 'arquivo';
document.body.appendChild(a); a.click();
setTimeout(function () { URL.revokeObjectURL(a.href); try { document.body.removeChild(a); } catch (e) { } }, 1500);
} catch (e) { aviso('Este navegador não deixou baixar o arquivo.'); }
}
function tamanho(n) {
n = Number(n || 0);
if (!n) return '';
if (n < 1024) return n + ' B';
if (n < 1048576) return (n / 1024).toFixed(0) + ' KB';
return (n / 1048576).toFixed(1) + ' MB';
}
function paraCsv(colunas, linhas) {
var sep = ';';
function cel(v) {
var t = String(v == null ? '' : v);
return /[";\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
}
return [colunas.map(cel).join(sep)].concat(linhas.map(function (l) { return l.map(cel).join(sep); })).join('\r\n');
}
function paraExcel(titulo, colunas, linhas) {
return '<html><head><meta charset="utf-8"></head><body><table border="1">'
+ '<thead><tr>' + colunas.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>'
+ linhas.map(function (l) { return '<tr>' + l.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('')
+ '</tbody></table></body></html>';
}
function imprimir(titulo, colunas, linhas) {
var velho = document.getElementById('av-ct-imprimir');
if (velho) try { velho.parentNode.removeChild(velho); } catch (e) { }
var caixaImp = el('div', 'av-ct-imprimir'); caixaImp.id = 'av-ct-imprimir';
caixaImp.innerHTML = '<h2 style="margin:0 0 4px">' + esc(titulo) + '</h2>'
+ '<p style="margin:0 0 14px;font-size:.8rem">Emitido em ' + esc(dataHora(new Date().toISOString())) + '</p>'
+ '<table class="av-ct-tab" style="width:100%"><thead><tr>'
+ colunas.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>'
+ linhas.map(function (l) { return '<tr>' + l.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('')
+ '</tbody></table>';
document.body.appendChild(caixaImp);
setTimeout(function () {
try { window.print(); } catch (e) { aviso('Este navegador não abriu a impressão.'); }
setTimeout(function () { try { document.body.removeChild(caixaImp); } catch (e) { } }, 800);
}, 60);
}
function barraSaida(titulo, colunas, linhas, raiz) {
var b = el('div', 'av-ct-sair av-ct-naoimprime');
b.innerHTML = '<button type="button" data-s="csv">Baixar CSV</button>'
+ '<button type="button" data-s="xls">Baixar Excel</button>'
+ '<button type="button" data-s="pdf">Gerar PDF</button>';
b.addEventListener('click', function (ev) {
var k = ev.target.getAttribute && ev.target.getAttribute('data-s');
if (!k) return;
var arq = titulo.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
if (!linhas.length) return aviso('Não há nada para exportar nesta lista.');
if (k === 'csv') return baixar(arq + '.csv', paraCsv(colunas, linhas), 'text/csv');
if (k === 'xls') return baixar(arq + '.xls', paraExcel(titulo, colunas, linhas), 'application/vnd.ms-excel');
if (k === 'pdf') return imprimir(titulo, colunas, linhas);
});
raiz.appendChild(b);
}

/* -------------------------------------------------------------- esqueleto */
function porMenu() {
try {
if (q('a.nav[data-page="central"]')) return;
var ancora = q('a.nav[data-page="monitor"]') || q('a.nav[data-page="clientes"]');
if (!ancora || !ancora.parentNode) return;
var a = el('a', 'nav');
a.setAttribute('data-page', 'central');
a.href = '/atendimento-ao-vivo?central=1';
a.innerHTML = '☎ <span>Central de Atendimento</span>';
ancora.parentNode.insertBefore(a, ancora.nextSibling);
} catch (e) { }
}
function alvo() {
return q('main') || q('.conteudo') || q('#app') || document.body;
}
/* A tela antiga do monitor sao estes pedacos, nunca o <main> inteiro.
   Antes a busca caia no paragrafo de erro #monitorError, cujo pai E o <main>:
   dai a Central ia parar FORA do main, comecando no zero da tela, escondida
   por baixo do menu lateral -- e "esconder a tela antiga" virava esconder a
   pagina inteira, que o tema recusa com !important. Resultado: tudo torto e
   as duas telas empilhadas. */
function pedacosDaAntiga(pai) {
var achados = [];
['.monitor-workspace', '.monitor-wrap', '.monitor-lower', '.monitor-metrics',
 '.monitor-action', '#monitorError'].forEach(function (s) {
Array.prototype.slice.call(pai.querySelectorAll(s)).forEach(function (n) {
if (n && achados.indexOf(n) < 0) achados.push(n);
});
});
return achados;
}
/* O tema do CRM escreve display com !important, entao esconder sem forca nao
   surtia efeito nenhum. */
function aparecer(n, sim) {
if (!n || !n.style) return;
if (sim) n.style.removeProperty('display');
else n.style.setProperty('display', 'none', 'important');
}
/* O menu lateral continuava aceso em "Atendimento ao vivo" mesmo com a
   Central na tela, porque as duas moram no mesmo endereco. Quem clicou em
   Central de Atendimento tem que ver Central de Atendimento aceso. */
function marcarMenu(central) {
var c = q('a.nav[data-page="central"]');
var m = q('a.nav[data-page="monitor"]');
function liga(n, sim) {
if (!n || !n.classList) return;
if (sim) { n.classList.add('active'); n.setAttribute('aria-current', 'page'); }
else { n.classList.remove('active'); n.removeAttribute('aria-current'); }
}
liga(c, central); liga(m, !central);
}
function montar() {
if (document.getElementById('av-central')) return;
var pai = alvo();
var antigos = pedacosDaAntiga(pai);
var temAntiga = antigos.length > 0;

var troca = el('div', 'av-ct-troca av-ct-naoimprime');
troca.innerHTML = '<button type="button" data-v="central">Central de Atendimento</button>'
+ (temAntiga ? '<button type="button" data-v="antiga">Vis\u00e3o antiga</button>' : '');

var raiz = el('section', 'av-ct-raiz'); raiz.id = 'av-central';
raiz.innerHTML = '<div class="av-ct-cartoes av-ct-naoimprime" id="av-ct-painel"></div>'
+ '<nav class="av-ct-abas av-ct-naoimprime" id="av-ct-abas"></nav>'
+ '<div class="av-ct-corpo" id="av-ct-corpo"><p class="av-ct-vazio">Carregando a central\u2026</p></div>';

/* A Central entra DENTRO do <main>, logo depois do cabecalho da pagina, para
   herdar a margem que afasta o conteudo do menu lateral. */
var cab = pai.querySelector('.monitor-header, .page-header, .crm-page-header');
var ponto = (cab && cab.parentNode === pai) ? cab.nextSibling : pai.firstChild;
pai.insertBefore(troca, ponto);
pai.insertBefore(raiz, troca.nextSibling);

/* O titulo da pagina continua dizendo "Atendimento ao vivo" enquanto quem
   esta na tela e a Central. Troca enquanto ela esta aberta, e devolve na
   visao antiga. */
var tit = pai.querySelector('.monitor-header h1');
var titVelho = tit ? tit.textContent : '';
var sub = pai.querySelector('.monitor-header p');
var subVelho = sub ? sub.textContent : '';

function ver(qual) {
E.aberta = (qual === 'central');
raiz.style.display = E.aberta ? '' : 'none';
troca.style.display = '';
antigos.forEach(function (n) { aparecer(n, !E.aberta); });
marcarMenu(E.aberta);
if (tit) tit.textContent = E.aberta ? 'Central de Atendimento' : titVelho;
if (sub) sub.textContent = E.aberta
? 'Fila, atendimentos, busca e relat\u00f3rios num lugar s\u00f3.' : subVelho;
qa('.av-ct-troca button').forEach(function (b) {
b.className = b.getAttribute('data-v') === qual ? 'on' : '';
});
if (E.aberta) comecar();
}
troca.addEventListener('click', function (ev) {
var v = ev.target.getAttribute && ev.target.getAttribute('data-v');
if (v) ver(v);
});
var pedeCentral = /[?&]central=1/.test(location.search) || !temAntiga;
ver(pedeCentral ? 'central' : 'antiga');
}

var ABAS = [
{ k: 'fila', t: 'Fila' },
{ k: 'meus', t: 'Meus atendimentos' },
{ k: 'buscar', t: 'Buscar' },
{ k: 'relatorio', t: 'Relatórios' },
{ k: 'cadastros', t: 'Cadastros' },
{ k: 'registro', t: 'Registro' }
];
function pintarAbas() {
var n = document.getElementById('av-ct-abas');
if (!n) return;
n.innerHTML = ABAS.filter(function (a) {
if (a.k === 'cadastros') return true;  /* quem nao e gestor ve so Duas etapas */
if (a.k === 'registro' || a.k === 'relatorio') return gestor();
return true;
}).map(function (a) {
/* aria-pressed diz qual aba esta aberta para quem usa leitor de tela, e
   tira essas abas da regra do tema que pintava um risco cinza embaixo de
   cada uma e apagava a marca da aba escolhida. */
var aberta = E.aba === a.k;
return '<button type="button" data-a="' + a.k + '" aria-pressed="' + (aberta ? 'true' : 'false')
+ '" class="' + (aberta ? 'on' : '') + '">' + esc(a.t) + '</button>';
}).join('');
if (!n.__ligado) {
n.__ligado = true;
n.addEventListener('click', function (ev) {
var k = ev.target.getAttribute && ev.target.getAttribute('data-a');
if (!k || k === E.aba) return;
E.aba = k; E.ticket = null; E.detalhe = null;
pintarAbas(); pintar();
/* Trocar de aba tambem busca o que aquela aba mostra; sem isso,
   Relatorios e Registro ficavam presos no "carregando". */
if (k === 'cadastros') carregarCadastros(function () { if (E.aba === 'cadastros') pintarCadastros(); });
else atualizar();
});
}
}
function corpo() { return document.getElementById('av-ct-corpo'); }

/* ---------------------------------------------------------------- painel */
function cartao(rotulo, valor) {
return '<div class="av-ct-cartao"><small>' + esc(rotulo) + '</small><strong>' + esc(valor) + '</strong></div>';
}
function pintarPainel() {
var n = document.getElementById('av-ct-painel');
if (!n) return;
var p = E.painel || {};
n.innerHTML = cartao('Na fila', p.na_fila == null ? '-' : p.na_fila)
+ cartao('Em atendimento', p.em_atendimento == null ? '-' : p.em_atendimento)
+ cartao('Aguardando retorno', p.pendentes == null ? '-' : p.pendentes)
+ cartao('Encerrados hoje', p.encerrados_hoje == null ? '-' : p.encerrados_hoje)
+ cartao('Espera média', p.espera_media_seg == null ? '-' : tempo(p.espera_media_seg))
+ cartao('Duração média', p.atendimento_medio_seg == null ? '-' : tempo(p.atendimento_medio_seg))
+ cartao('1ª resposta média', p.primeira_resposta_media_seg == null ? '-' : tempo(p.primeira_resposta_media_seg))
+ cartao('Gente atendendo', p.atendentes_online == null ? '-' : p.atendentes_online)
+ cartao('Atendimento agora', p.aberto === false ? 'Fora do horário' : 'Aberto');
}

/* ------------------------------------------------------- lista e conversa */
function selos(t) {
var s = [];
if (t.sigiloso) s.push('sigiloso');
if (t.ia_ativa) s.push('robô respondendo');
if (t.canal_slot === 2 || t.canal_slot === '2') s.push('2º número');
(t.etiquetas || []).forEach(function (e) { s.push(typeof e === 'string' ? e : (e.nome || '')); });
return s.length ? '<span class="av-ct-sel">' + s.filter(Boolean).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</span>' : '';
}
var SITUACAO = {
NA_FILA: 'na fila', EM_ATENDIMENTO: 'em atendimento',
PENDENTE: 'aguardando retorno', ENCERRADO: 'encerrado'
};
function itemHtml(t) {
return '<button type="button" class="av-ct-item' + (E.ticket === t.id ? ' on' : '') + '" data-t="' + esc(t.id) + '">'
+ '<span class="l1"><strong>' + esc(t.nome || 'Cidadão') + '</strong><time>' + esc(hora(t.ultima_atividade_em || t.aberto_em)) + '</time></span>'
+ '<span class="l2">' + esc(telefone(t.numero)) + ' · ' + esc(t.setor || 'sem setor')
+ ' · ' + esc(SITUACAO[t.status] || String(t.status || '').toLowerCase())
+ (t.status === 'NA_FILA' && t.espera_seg != null ? ' · espera ' + esc(tempo(t.espera_seg)) : '')
+ '</span>' + selos(t) + '</button>';
}
function pintarLista(lista, vazio) {
var c = corpo();
c.innerHTML = '<div class="av-ct-duas"><div><div class="av-ct-lista" id="av-ct-lista"></div></div>'
+ '<div id="av-ct-lado"></div></div>';
var n = document.getElementById('av-ct-lista');
n.innerHTML = lista.length ? lista.map(itemHtml).join('') : '<p class="av-ct-vazio">' + esc(vazio) + '</p>';
n.addEventListener('click', function (ev) {
var b = ev.target.closest && ev.target.closest('[data-t]');
if (!b) return;
E.ticket = b.getAttribute('data-t');
abrirTicket();
});
if (E.ticket) pintarConversa(); else document.getElementById('av-ct-lado').innerHTML =
'<p class="av-ct-vazio">Escolha um atendimento na lista ao lado.</p>';
}
function abrirTicket() {
op('ticket', { ticket_id: E.ticket }).then(function (r) {
if (!deuCerto(r)) { E.ticket = null; E.detalhe = null; return pintar(); }
E.detalhe = r;
pintar();
}, function (e) { aviso(e.message); });
}
/* Le o arquivo que o atendente escolheu e devolve em base64. Sem anexo,
   devolve nada e a resposta segue so com o texto. */
/* O edital pede que a Camara consiga sair com os dados dela quando quiser.
   Isto baixa a conversa inteira num arquivo JSON, que qualquer sistema le,
   e se a pessoa quiser leva os arquivos junto. So administrador. */
function exportarTudo(comArquivos) {
if (E.ocupado) return;
E.ocupado = true;
aviso('Montando a exportação. Pode demorar um pouco.');
var d = {};
if (comArquivos) d.com_arquivos = 'true';
if (BUSCA.de) d.de = BUSCA.de;
if (BUSCA.ate) d.ate = BUSCA.ate;
op('exportar', d).then(function (r) {
E.ocupado = false;
if (!deuCerto(r)) return;
var hoje = new Date().toISOString().slice(0, 10);
baixar('central-de-atendimento-' + hoje + '.json', JSON.stringify(r, null, 2), 'application/json');
aviso(r.atendimentos_total + ' atendimento(s) e ' + (comArquivos ? r.arquivos_total : 0) + ' arquivo(s) no arquivo baixado.');
}, function (e) { E.ocupado = false; aviso(e.message); });
}
function barraExportarTudo(raiz) {
if (!admin()) return;
var b = el('div', 'av-ct-sair av-ct-naoimprime');
b.innerHTML = '<button type="button" data-t="so">Levar tudo (só as conversas)</button>'
+ '<button type="button" data-t="com">Levar tudo (conversas e arquivos)</button>';
b.addEventListener('click', function (ev) {
var k = ev.target.getAttribute && ev.target.getAttribute('data-t');
if (k) exportarTudo(k === 'com');
});
raiz.appendChild(b);
}
function lerArquivo(f) {
if (!f) return Promise.resolve(null);
return new Promise(function (pronto, deu) {
try {
var leitor = new FileReader();
leitor.onerror = function () { deu(new Error('Não consegui ler esse arquivo.')); };
leitor.onload = function () {
var r = String(leitor.result || '');
var corte = r.indexOf(',');
pronto({
b64: corte >= 0 ? r.slice(corte + 1) : r,
nome: f.name || 'arquivo',
mime: f.type || 'application/octet-stream'
});
};
leitor.readAsDataURL(f);
} catch (e) { deu(new Error('Este navegador não deixou ler o arquivo.')); }
});
}
function baixarArquivo(arquivoId, nome) {
if (E.ocupado) return;
E.ocupado = true;
op('arquivo', { arquivo_id: arquivoId }).then(function (r) {
E.ocupado = false;
if (!deuCerto(r)) return;
baixarBytes(r.nome || nome || 'arquivo', r.conteudo_b64, r.mime);
}, function (e) { E.ocupado = false; aviso(e.message); });
}
/* Fora das 24 horas o WhatsApp so aceita modelo que a Meta aprovou. Aqui o
   atendente escolhe um, preenche as lacunas e ve como vai ficar antes de ir. */
function caixaModelo(t) {
op('modelos', {}).then(function (r) {
if (!deuCerto(r)) return;
var lista = r.itens || [];
if (!lista.length) {
return aviso('Ainda não há modelo aprovado pela Meta. Os modelos são aprovados no painel da Meta e entram aqui sozinhos.');
}
var corpoCx = '<label>Modelo<select name="nome">'
+ lista.map(function (m) {
return '<option value="' + esc(m.nome) + '">' + esc(m.nome)
+ (m.categoria ? ' — ' + esc(String(m.categoria).toLowerCase()) : '') + '</option>';
}).join('') + '</select></label>'
+ '<div id="av-ct-lacunas"></div>'
+ '<p id="av-ct-previa" style="margin:10px 0 0;font-size:.85rem;background:rgba(15,23,42,.05);padding:9px 11px;border-radius:9px"></p>';
caixa('Mandar um modelo aprovado', corpoCx, function (no, fechar) {
var nome = String(ler(no, 'nome') || '');
var m = lista.filter(function (x) { return x.nome === nome; })[0];
if (!m) return aviso('Escolha um modelo.');
var valores = [];
for (var i = 1; i <= Number(m.variaveis || 0); i++) {
var v = String(ler(no, 'v' + i) || '').trim();
if (!v) return aviso('Falta preencher a lacuna ' + i + ' do modelo.');
valores.push(v);
}
op('responder', { ticket_id: t.id, modelo_nome: m.nome, modelo_idioma: m.idioma, modelo_valores: valores })
.then(function (res) {
if (deuCerto(res)) { fechar(); recarregarTicket(); }
}, function (e) { aviso(e.message); });
}, 'Enviar');
var sel = q('.av-ct-cx select[name="nome"]');
function desenhar() {
var m = lista.filter(function (x) { return x.nome === (sel ? sel.value : ''); })[0] || lista[0];
var alvo = document.getElementById('av-ct-lacunas');
if (!alvo || !m) return;
var html = '';
for (var i = 1; i <= Number(m.variaveis || 0); i++) {
html += '<label>Lacuna ' + i + '<input name="v' + i + '" placeholder="o que entra no lugar de {{' + i + '}}"></label>';
}
alvo.innerHTML = html;
previa();
alvo.addEventListener('input', previa);
}
function previa() {
var m = lista.filter(function (x) { return x.nome === (sel ? sel.value : ''); })[0] || lista[0];
var alvo = document.getElementById('av-ct-previa');
if (!alvo || !m) return;
var txt = String(m.corpo || '');
for (var i = 1; i <= Number(m.variaveis || 0); i++) {
var cp = q('.av-ct-cx [name="v' + i + '"]');
txt = txt.split('{{' + i + '}}').join(cp && cp.value ? cp.value : '{{' + i + '}}');
}
alvo.innerHTML = '<strong>Como vai chegar:</strong><br>'
+ (m.cabecalho ? esc(m.cabecalho) + '<br>' : '') + esc(txt)
+ (m.rodape ? '<br>' + esc(m.rodape) : '');
}
if (sel) sel.addEventListener('change', desenhar);
desenhar();
}, function (e) { aviso(e.message); });
}
function bolha(m) {
if (m.tipo === 'SISTEMA') return '<div class="av-ct-bolha sistema">' + esc(m.texto || '') + '</div>';
var casa = m.direcao === 'SAIDA';
var corpoMsg = m.texto ? esc(m.texto) : '';
if (!m.texto && !m.arquivo_id) {
corpoMsg = '<em>' + esc(m.midia_nome || (m.tipo || 'arquivo').toLowerCase()) + '</em>';
}
if (m.arquivo_id) {
var nomeArq = m.midia_nome || 'arquivo';
var medida = tamanho(m.midia_bytes);
corpoMsg += (corpoMsg ? '<br>' : '')
+ '<button type="button" class="av-ct-naoimprime" data-arq="' + esc(m.arquivo_id) + '"'
+ ' data-arqnome="' + esc(nomeArq) + '"'
+ ' style="border:0;background:transparent;padding:0;font:inherit;color:inherit;text-decoration:underline;cursor:pointer">'
+ '&#128206; ' + esc(nomeArq) + (medida ? ' (' + esc(medida) + ')' : '') + '</button>';
}
if (m.erro) corpoMsg += '<br><em style="opacity:.75">não saiu: ' + esc(m.erro) + '</em>';
var pe = hora(m.criado_em) + (casa ? (m.por_ia ? ' · robô' : ' · equipe') : '');
return '<div class="av-ct-bolha ' + (casa ? 'de-casa' : 'de-fora') + '">' + corpoMsg
+ '<span class="pe">' + esc(pe) + '</span></div>';
}
function pintarConversa() {
var lado = document.getElementById('av-ct-lado');
if (!lado) return;
var d = E.detalhe;
if (!d || !d.ticket) { lado.innerHTML = '<p class="av-ct-vazio">Carregando o atendimento…</p>'; return; }
var t = d.ticket;
var meu = E.eu && t.atendente_id === E.eu.usuario;
var acoes = [];
if (t.status === 'NA_FILA') acoes.push(['assumir', 'Assumir', 'forte']);
if (t.status === 'PENDENTE' && meu) acoes.push(['assumir', 'Voltar a atender', 'forte']);
if (t.status === 'EM_ATENDIMENTO' && meu) acoes.push(['pendente', 'Aguardar retorno', '']);
if (t.status !== 'ENCERRADO') acoes.push(['transferir', 'Transferir', '']);
if (t.status !== 'ENCERRADO') acoes.push(['encerrar', 'Encerrar', '']);
if (t.status === 'ENCERRADO') acoes.push(['reabrir', 'Reabrir', 'forte']);
acoes.push(['nota', 'Nota interna', '']);
acoes.push(['etiquetar', 'Etiquetas', '']);
if (gestor() && t.status !== 'ENCERRADO') acoes.push(['ia', t.ia_ativa ? 'Pausar o robô' : 'Soltar o robô', '']);

lado.innerHTML = '<div class="av-ct-conversa">'
+ '<div class="av-ct-topo"><h3>' + esc(t.nome || 'Cidadão') + '</h3>'
+ '<div class="meta">' + esc(telefone(t.numero)) + ' · protocolo ' + esc(t.protocolo || '-')
+ ' · ' + esc(t.setor || 'sem setor') + ' · ' + esc(SITUACAO[t.status] || '')
+ (t.reabertura_de_protocolo ? ' · reaberto do protocolo ' + esc(t.reabertura_de_protocolo) : '')
+ (t.sigiloso ? ' · sigiloso' : '')
+ '</div><div class="av-ct-acoes av-ct-naoimprime">'
+ acoes.map(function (a) { return '<button type="button" data-ac="' + a[0] + '" class="' + a[2] + '">' + esc(a[1]) + '</button>'; }).join('')
+ '</div></div>'
+ '<div class="av-ct-fluxo" id="av-ct-fluxo">'
+ ((d.mensagens || []).length ? (d.mensagens || []).map(bolha).join('') : '<p class="av-ct-vazio">Ainda não há mensagem nesta conversa.</p>')
+ '</div>'
+ (t.status === 'ENCERRADO' ? '' :
'<div class="av-ct-escrever av-ct-naoimprime"><textarea id="av-ct-texto" placeholder="Escreva a resposta e aperte Enviar"></textarea>'
+ '<div class="pe"><select id="av-ct-pronta" style="flex:1;min-width:150px;padding:7px 9px;border-radius:9px;border:1px solid rgba(15,23,42,.18);background:transparent;color:inherit">'
+ '<option value="">Resposta pronta…</option>'
+ (E.respostas || []).map(function (r) { return '<option value="' + esc(r.id) + '">' + esc(r.atalho + ' — ' + r.titulo) + '</option>'; }).join('')
+ '</select>'
+ '<label for="av-ct-anexo" title="Anexar foto, vídeo, áudio ou documento"'
+ ' style="border:1px solid rgba(15,23,42,.18);border-radius:9px;padding:7px 11px;cursor:pointer;white-space:nowrap">&#128206; Anexo</label>'
+ '<input id="av-ct-anexo" type="file" style="display:none">'
+ '<button type="button" data-ac="modelo" style="border:1px solid rgba(15,23,42,.18);border-radius:9px;padding:7px 11px;background:transparent;color:inherit;font:inherit;cursor:pointer;white-space:nowrap">Modelo aprovado</button>'
+ '<button type="button" class="forte" data-ac="responder" style="border:0;border-radius:9px;padding:8px 16px;background:var(--av-acento,#1f3a68);color:#fff;font:inherit;cursor:pointer">Enviar</button></div>'
+ '<p id="av-ct-anexonome" style="margin:6px 0 0;font-size:.8rem;opacity:.8"></p></div>')
+ '</div>'
+ ((d.notas || []).length ? '<div style="margin-top:12px"><h4 style="margin:0 0 7px;font-size:.86rem;opacity:.8">Notas internas (o cidadão não vê)</h4>'
+ (d.notas || []).map(function (n) {
return '<p style="margin:0 0 6px;font-size:.84rem"><strong>' + esc(dataHora(n.criado_em)) + '</strong> — ' + esc(n.texto) + '</p>';
}).join('') + '</div>' : '')
+ ((d.transferencias || []).length ? '<div style="margin-top:12px"><h4 style="margin:0 0 7px;font-size:.86rem;opacity:.8">Caminho do atendimento</h4>'
+ (d.transferencias || []).map(function (x) {
return '<p style="margin:0 0 5px;font-size:.82rem">' + esc(dataHora(x.criado_em)) + ' — '
+ esc((x.de_setor || 'início') + ' → ' + (x.para_setor || 'mesmo setor')) + (x.motivo ? ' · ' + esc(x.motivo) : '') + '</p>';
}).join('') + '</div>' : '');

var f = document.getElementById('av-ct-fluxo');
if (f) f.scrollTop = f.scrollHeight;
var pronta = document.getElementById('av-ct-pronta');
if (pronta) pronta.addEventListener('change', function () {
var achou = (E.respostas || []).filter(function (r) { return String(r.id) === pronta.value; })[0];
var ta = document.getElementById('av-ct-texto');
if (achou && ta) { ta.value = achou.texto; ta.focus(); }
pronta.value = '';
});
var anexo = document.getElementById('av-ct-anexo');
if (anexo) anexo.addEventListener('change', function () {
var f = anexo.files && anexo.files[0];
var p = document.getElementById('av-ct-anexonome');
if (!p) return;
if (!f) { p.textContent = ''; return; }
if (f.size > 26214400) {
p.textContent = '';
anexo.value = '';
return aviso('O arquivo tem ' + tamanho(f.size) + '. O limite do WhatsApp é 25 MB.');
}
p.innerHTML = 'vai junto: <strong>' + esc(f.name) + '</strong> (' + esc(tamanho(f.size)) + ') — '
+ '<button type="button" data-ac="tiraranexo" style="border:0;background:transparent;padding:0;font:inherit;color:inherit;text-decoration:underline;cursor:pointer">tirar</button>';
});
lado.addEventListener('click', function (ev) {
var arq = ev.target.getAttribute && ev.target.getAttribute('data-arq');
if (arq) return baixarArquivo(arq, ev.target.getAttribute('data-arqnome'));
var a = ev.target.getAttribute && ev.target.getAttribute('data-ac');
if (a) acao(a, t);
});
}
function recarregarTicket() {
if (E.ticket) abrirTicket(); else atualizar();
}
function acao(a, t) {
if (E.ocupado) return;
if (a === 'tiraranexo') {
var ax = document.getElementById('av-ct-anexo');
var px = document.getElementById('av-ct-anexonome');
if (ax) ax.value = '';
if (px) px.textContent = '';
return;
}
if (a === 'responder') {
var ta = document.getElementById('av-ct-texto');
var txt = ta ? String(ta.value || '').trim() : '';
var anx = document.getElementById('av-ct-anexo');
var arqf = anx && anx.files && anx.files[0];
if (!txt && !arqf) return aviso('Escreva a resposta ou escolha um arquivo antes de enviar.');
if (arqf && arqf.size > 26214400) return aviso('O arquivo tem ' + tamanho(arqf.size) + '. O limite do WhatsApp é 25 MB.');
E.ocupado = true;
return lerArquivo(arqf).then(function (anexado) {
var dados = { ticket_id: t.id };
if (txt) dados.texto = txt;
if (anexado) {
dados.arquivo_b64 = anexado.b64;
dados.arquivo_nome = anexado.nome;
dados.arquivo_mime = anexado.mime;
}
return op('responder', dados);
}).then(function (r) {
E.ocupado = false;
if (deuCerto(r)) {
if (ta) ta.value = '';
if (anx) anx.value = '';
var pn = document.getElementById('av-ct-anexonome');
if (pn) pn.textContent = '';
recarregarTicket();
}
}, function (e) { E.ocupado = false; aviso(e.message); });
}
if (a === 'modelo') return caixaModelo(t);
if (a === 'assumir' || a === 'pendente' || a === 'ia') {
var dados = { ticket_id: t.id };
if (a === 'ia') dados.ativa = !t.ia_ativa;
E.ocupado = true;
return op(a, dados).then(function (r) {
E.ocupado = false;
if (deuCerto(r)) recarregarTicket();
}, function (e) { E.ocupado = false; aviso(e.message); });
}
if (a === 'nota') {
return caixa('Nota interna', '<label>O que registrar<textarea name="texto" rows="4" placeholder="Fica só para a equipe"></textarea></label>',
function (no, fechar) {
var txt = String(ler(no, 'texto') || '').trim();
if (!txt) return aviso('Escreva a nota.');
op('nota', { ticket_id: t.id, texto: txt }).then(function (r) {
if (deuCerto(r)) { fechar(); recarregarTicket(); }
}, function (e) { aviso(e.message); });
}, 'Guardar');
}
if (a === 'encerrar') {
return caixa('Encerrar atendimento',
campo('classificacao', 'Como classificar (ajuda no relatório)', t.classificacao || '')
+ '<p style="font-size:.82rem;opacity:.8;margin:0">Ao encerrar, o robô volta a responder esse número se a configuração permitir.</p>',
function (no, fechar) {
op('encerrar', { ticket_id: t.id, classificacao: ler(no, 'classificacao') || null }).then(function (r) {
if (deuCerto(r)) { fechar(); recarregarTicket(); }
}, function (e) { aviso(e.message); });
}, 'Encerrar');
}
if (a === 'reabrir') {
return caixa('Reabrir atendimento',
'<p style="font-size:.86rem;margin:0 0 6px">Vai sair um protocolo novo, ligado ao protocolo ' + esc(t.protocolo || '') + '.</p>',
function (no, fechar) {
op('reabrir', { ticket_id: t.id }).then(function (r) {
if (deuCerto(r)) { fechar(); E.ticket = r.ticket_id || null; recarregarTicket(); }
}, function (e) { aviso(e.message); });
}, 'Reabrir');
}
if (a === 'transferir') {
var listaSetores = (E.setores || []).filter(function (s) { return s.ativo !== false; })
.map(function (s) { return { v: s.id, t: s.nome }; });
if (!listaSetores.length) return aviso('Cadastre um setor antes de transferir.');
return caixa('Transferir atendimento',
escolha('setor_id', 'Para qual setor', [{ v: '', t: 'Manter o setor' }].concat(listaSetores), t.setor_id || '')
+ campo('motivo', 'Motivo (aparece no caminho do atendimento)', ''),
function (no, fechar) {
var d = { ticket_id: t.id, motivo: ler(no, 'motivo') || null };
var s = ler(no, 'setor_id'); if (s) d.setor_id = s;
op('transferir', d).then(function (r) {
if (deuCerto(r)) { fechar(); recarregarTicket(); }
}, function (e) { aviso(e.message); });
}, 'Transferir');
}
if (a === 'etiquetar') {
var postas = ((E.detalhe && E.detalhe.etiquetas) || []).map(function (x) { return String(x.id); });
var lista = (E.etiquetas || []).filter(function (x) { return x.ativo !== false; });
if (!lista.length) return aviso('Cadastre uma etiqueta antes.');
return caixa('Etiquetas deste atendimento',
'<div class="caixas">' + lista.map(function (x) {
return '<label><input type="checkbox" name="e_' + esc(x.id) + '"' + (postas.indexOf(String(x.id)) >= 0 ? ' checked' : '') + '> ' + esc(x.nome) + '</label>';
}).join('') + '</div>',
function (no, fechar) {
var pedidos = [];
lista.forEach(function (x) {
var marcado = ler(no, 'e_' + x.id);
var tinha = postas.indexOf(String(x.id)) >= 0;
if (marcado && !tinha) pedidos.push(op('etiquetar', { ticket_id: t.id, etiqueta_id: x.id }));
if (!marcado && tinha) pedidos.push(op('desetiquetar', { ticket_id: t.id, etiqueta_id: x.id }));
});
Promise.all(pedidos).then(function () { fechar(); recarregarTicket(); },
function (e) { aviso(e.message); });
}, 'Salvar');
}
}

/* ---------------------------------------------------------------- buscar */
var BUSCA = { busca: '', status: '', setor_id: '', atendente_id: '', etiqueta_id: '', de: '', ate: '', pagina: 1 };
function pintarBuscar() {
var c = corpo();
c.innerHTML = '<div class="av-ct-filtro av-ct-naoimprime">'
+ '<label>Nome, número ou protocolo<input id="bq" value="' + esc(BUSCA.busca) + '" placeholder="ex.: 2026-000012"></label>'
+ '<label>Situação<select id="bs">'
+ [['', 'todas'], ['NA_FILA', 'na fila'], ['EM_ATENDIMENTO', 'em atendimento'],
['PENDENTE', 'aguardando retorno'], ['ENCERRADO', 'encerrado']].map(function (o) {
return '<option value="' + o[0] + '"' + (BUSCA.status === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
}).join('') + '</select></label>'
+ '<label>Setor<select id="bt"><option value="">todos</option>'
+ (E.setores || []).map(function (s) {
return '<option value="' + esc(s.id) + '"' + (BUSCA.setor_id === String(s.id) ? ' selected' : '') + '>' + esc(s.nome) + '</option>';
}).join('') + '</select></label>'
+ '<label>Atendente<select id="bp"><option value="">Qualquer pessoa</option>'
+ (E.equipe || []).filter(function (p) { return p.ativo !== false; }).map(function (p) {
return '<option value="' + esc(p.usuario_id) + '"' + (BUSCA.atendente_id === String(p.usuario_id) ? ' selected' : '') + '>' + esc(p.nome || p.email || 'sem nome') + '</option>';
}).join('') + '</select></label>'
+ '<label>Etiqueta<select id="be"><option value="">Qualquer etiqueta</option>'
+ (E.etiquetas || []).filter(function (x) { return x.ativo !== false; }).map(function (x) {
return '<option value="' + esc(x.id) + '"' + (BUSCA.etiqueta_id === String(x.id) ? ' selected' : '') + '>' + esc(x.nome) + '</option>';
}).join('') + '</select></label>'
+ '<label>De<input id="bd" type="date" value="' + esc(BUSCA.de) + '"></label>'
+ '<label>Até<input id="ba" type="date" value="' + esc(BUSCA.ate) + '"></label>'
+ '<button type="button" id="bgo">Buscar</button></div>'
+ '<div id="av-ct-achados"></div>';
function buscar() {
BUSCA.busca = String((document.getElementById('bq') || {}).value || '').trim();
BUSCA.status = String((document.getElementById('bs') || {}).value || '');
BUSCA.setor_id = String((document.getElementById('bt') || {}).value || '');
BUSCA.atendente_id = String((document.getElementById('bp') || {}).value || '');
BUSCA.etiqueta_id = String((document.getElementById('be') || {}).value || '');
BUSCA.de = String((document.getElementById('bd') || {}).value || '');
BUSCA.ate = String((document.getElementById('ba') || {}).value || '');
if (BUSCA.de && BUSCA.ate && BUSCA.de > BUSCA.ate) return aviso('A data inicial está depois da data final.');
var d = { pagina: 1, limite: 100 };
if (BUSCA.busca) d.busca = BUSCA.busca;
if (BUSCA.status) d.status = BUSCA.status;
if (BUSCA.setor_id) d.setor_id = BUSCA.setor_id;
if (BUSCA.atendente_id) d.atendente_id = BUSCA.atendente_id;
if (BUSCA.etiqueta_id) d.etiqueta_id = BUSCA.etiqueta_id;
if (BUSCA.de) d.de = BUSCA.de;
if (BUSCA.ate) d.ate = BUSCA.ate;
op('tickets', d).then(function (r) {
if (!deuCerto(r)) return;
E.achados = r.itens || [];
pintarAchados();
}, function (e) { aviso(e.message); });
}
c.querySelector('#bgo').addEventListener('click', buscar);
c.querySelector('#bq').addEventListener('keydown', function (ev) { if (ev.key === 'Enter') buscar(); });
if (E.achados && E.achados.length) pintarAchados(); else buscar();
}
function pintarAchados() {
var n = document.getElementById('av-ct-achados');
if (!n) return;
var colunas = ['Protocolo', 'Cidadão', 'Número', 'Setor', 'Situação', 'Atendente', 'Aberto em', 'Encerrado em', 'Espera', 'Mensagens'];
var linhas = (E.achados || []).map(function (t) {
return [t.protocolo || '', t.nome || '', telefone(t.numero), t.setor || '',
SITUACAO[t.status] || t.status || '', t.atendente || '',
dataHora(t.aberto_em), t.encerrado_em ? dataHora(t.encerrado_em) : '',
t.espera_seg == null ? '' : tempo(t.espera_seg), t.mensagens == null ? '' : t.mensagens];
});
n.innerHTML = '';
barraSaida('Atendimentos', colunas, linhas, n);
var tab = el('div', 'av-ct-rolar');
tab.innerHTML = linhas.length
? '<table class="av-ct-tab"><thead><tr>' + colunas.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>'
+ (E.achados || []).map(function (t, i) {
return '<tr data-t="' + esc(t.id) + '" style="cursor:pointer">'
+ linhas[i].map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '</tr>';
}).join('') + '</tbody></table>'
: '<p class="av-ct-vazio">Nenhum atendimento com esse filtro.</p>';
tab.addEventListener('click', function (ev) {
var tr = ev.target.closest && ev.target.closest('[data-t]');
if (!tr) return;
E.ticket = tr.getAttribute('data-t');
E.aba = 'meus';
op('ticket', { ticket_id: E.ticket }).then(function (r) {
if (!deuCerto(r)) return;
E.detalhe = r; pintarAbas(); pintar();
}, function (e) { aviso(e.message); });
});
n.appendChild(tab);
}

/* ------------------------------------------------------------- relatorio */
function pintarRelatorio() {
var c = corpo();
var r = E.relatorio;
if (!r) { c.innerHTML = '<p class="av-ct-vazio">Carregando o relatório…</p>'; return; }
c.innerHTML = '';
if (admin()) {
var cx = el('div'); cx.style.marginBottom = '22px';
cx.innerHTML = '<h3 style="margin:0 0 4px;font-size:1rem">Levar os dados embora</h3>'
+ '<p style="margin:0 0 8px;font-size:.84rem;opacity:.8">Baixa a conversa inteira num arquivo JSON, '
+ 'que qualquer sistema consegue ler. Respeita o período escolhido na aba Buscar.</p>';
barraExportarTudo(cx);
c.appendChild(cx);
}
function bloco(titulo, colunas, linhas) {
var d = el('div'); d.style.marginBottom = '26px';
d.innerHTML = '<h3 style="margin:0 0 10px;font-size:1rem">' + esc(titulo) + '</h3>';
barraSaida(titulo, colunas, linhas, d);
var t = el('div', 'av-ct-rolar');
t.innerHTML = linhas.length
? '<table class="av-ct-tab"><thead><tr>' + colunas.map(function (x) { return '<th>' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>'
+ linhas.map(function (l) { return '<tr>' + l.map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '</tr>'; }).join('')
+ '</tbody></table>'
: '<p class="av-ct-vazio">Ainda não há atendimento para somar aqui.</p>';
d.appendChild(t);
c.appendChild(d);
}
bloco('Atendimento por setor',
['Setor', 'Atendimentos', 'Encerrados', 'Espera média', 'Duração média'],
(r.por_setor || []).map(function (x) {
return [x.setor || 'sem setor', x.atendimentos, x.encerrados, tempo(x.espera_media_seg), tempo(x.atendimento_medio_seg)];
}));
bloco('Atendimento por pessoa',
['Pessoa', 'Atendimentos', 'Encerrados', 'Duração média'],
(r.por_atendente || []).map(function (x) {
return [x.atendente || x.nome || 'sem atendente', x.atendimentos, x.encerrados, tempo(x.atendimento_medio_seg)];
}));
}

/* --------------------------------------------------------------- registro */
function pintarRegistro() {
var c = corpo();
var colunas = ['Quando', 'Quem', 'O que fez', 'Sobre o quê'];
var linhas = (E.registro || []).map(function (x) {
return [dataHora(x.quando), x.quem || '', String(x.acao || '').toLowerCase().replace(/_/g, ' '), x.alvo || ''];
});
c.innerHTML = '';
barraSaida('Registro de acoes', colunas, linhas, c);
var t = el('div', 'av-ct-rolar');
t.innerHTML = linhas.length
? '<table class="av-ct-tab"><thead><tr>' + colunas.map(function (x) { return '<th>' + esc(x) + '</th>'; }).join('') + '</tr></thead><tbody>'
+ linhas.map(function (l) { return '<tr>' + l.map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '</tr>'; }).join('')
+ '</tbody></table>'
: '<p class="av-ct-vazio">Nada registrado ainda.</p>';
c.appendChild(t);
}

/* -------------------------------------------------------------- cadastros */
var SUBS = [
{ k: 'setores', t: 'Setores' }, { k: 'equipe', t: 'Equipe' },
{ k: 'etiquetas', t: 'Etiquetas' }, { k: 'respostas', t: 'Respostas prontas' },
{ k: 'horario', t: 'Horário' }, { k: 'menu', t: 'Menu do robô' },
{ k: 'canais', t: 'Números oficiais' },
{ k: 'config', t: 'Configuração' }, { k: 'dois', t: 'Duas etapas' }
];
var DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
function tabela(colunas, linhas, vazio) {
return linhas.length
? '<div class="av-ct-rolar"><table class="av-ct-tab"><thead><tr>'
+ colunas.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('')
+ '</tr></thead><tbody>' + linhas.join('') + '</tbody></table></div>'
: '<p class="av-ct-vazio">' + esc(vazio) + '</p>';
}
function botaoNovo(rotulo) {
return '<div class="av-ct-sair"><button type="button" data-novo="1">' + esc(rotulo) + '</button></div>';
}
function contador(usados, teto, nome) {
return '<p style="font-size:.8rem;opacity:.75;margin:0 0 12px">' + usados + ' de ' + teto + ' ' + esc(nome)
+ (usados >= teto ? ' — no limite do contrato' : '') + '</p>';
}
function pintarCadastros() {
var c = corpo();
if (!gestor()) E.sub = 'dois';
c.innerHTML = '<nav class="av-ct-sub av-ct-naoimprime">'
+ SUBS.filter(function (s) {
if (s.k === 'dois') return true;              /* a chave de duas etapas e de cada um */
if (!gestor()) return false;                  /* o resto do cadastro e de quem manda */
return s.k === 'etiquetas' || s.k === 'respostas' || s.k === 'horario' || s.k === 'menu' || admin();
})
.map(function (s) {
return '<button type="button" data-s="' + s.k + '" class="' + (E.sub === s.k ? 'on' : '') + '">' + esc(s.t) + '</button>';
}).join('') + '</nav><div id="av-ct-cad"></div>';
c.querySelector('.av-ct-sub').addEventListener('click', function (ev) {
var k = ev.target.getAttribute && ev.target.getAttribute('data-s');
if (!k || k === E.sub) return;
E.sub = k; pintarCadastros();
});
var d = document.getElementById('av-ct-cad');
if (E.sub === 'setores') return cadSetores(d);
if (E.sub === 'equipe') return cadEquipe(d);
if (E.sub === 'etiquetas') return cadEtiquetas(d);
if (E.sub === 'respostas') return cadRespostas(d);
if (E.sub === 'horario') return cadHorario(d);
if (E.sub === 'menu') return cadMenu(d);
if (E.sub === 'canais') return cadCanais(d);
if (E.sub === 'config') return cadConfig(d);
if (E.sub === 'dois') return cadDois(d);
}
function recadastro(acao, dados, depois) {
cad(acao, dados).then(function (r) {
if (!deuCerto(r)) return;
if (depois) depois();
carregarCadastros(function () { pintarCadastros(); });
}, function (e) { aviso(e.message); });
}
function cadSetores(d) {
var lista = (E.setores || []);
var lim = (E.limites && E.limites.setores) || { usados: lista.length, teto: 10 };
d.innerHTML = contador(lim.usados, lim.teto, 'setores ativos')
+ (admin() ? botaoNovo('Novo setor') : '')
+ tabela(['Setor', 'Descrição', 'Sigiloso', 'Na fila', 'Pessoas', 'Situação', ''],
lista.map(function (s) {
return '<tr><td>' + esc(s.nome) + '</td><td>' + esc(s.descricao || '') + '</td>'
+ '<td>' + (s.sigiloso ? 'sim' : 'não') + '</td><td class="v">' + esc(s.na_fila == null ? '-' : s.na_fila) + '</td>'
+ '<td class="v">' + esc(s.pessoas == null ? '-' : s.pessoas) + '</td>'
+ '<td>' + (s.ativo === false ? 'desligado' : 'ativo') + '</td>'
+ '<td class="v av-ct-naoimprime">' + (admin() ? '<button type="button" data-ed="' + esc(s.id) + '">Editar</button>'
+ (s.ativo === false ? '' : '<button type="button" data-rm="' + esc(s.id) + '">Desligar</button>') : '') + '</td></tr>';
}), 'Nenhum setor cadastrado ainda.');
d.addEventListener('click', function (ev) {
var g = function (a) { return ev.target.getAttribute && ev.target.getAttribute(a); };
if (g('data-novo')) return formSetor(null);
if (g('data-ed')) return formSetor(lista.filter(function (s) { return String(s.id) === g('data-ed'); })[0]);
if (g('data-rm')) return caixa('Desligar setor', '<p style="margin:0;font-size:.88rem">O setor sai da lista de escolha, mas o histórico fica guardado.</p>',
function (no, fechar) { recadastro('setor_remover', { id: g('data-rm') }, fechar); }, 'Desligar');
});
}
function formSetor(s) {
caixa(s ? 'Editar setor' : 'Novo setor',
campo('nome', 'Nome do setor', s ? s.nome : '')
+ campo('descricao', 'Descrição', s ? s.descricao : '')
+ campo('ordem', 'Ordem no menu', s ? s.ordem : 0, 'number')
+ marca('sigiloso', 'Sigiloso: só quem é do setor enxerga (Ouvidoria)', s ? !!s.sigiloso : false)
+ (s ? marca('ativo', 'Ativo', s.ativo !== false) : ''),
function (no, fechar) {
var dados = {
nome: ler(no, 'nome'), descricao: ler(no, 'descricao'),
ordem: Number(ler(no, 'ordem') || 0), sigiloso: !!ler(no, 'sigiloso')
};
if (s) { dados.id = s.id; dados.ativo = !!ler(no, 'ativo'); }
if (!String(dados.nome || '').trim()) return aviso('Escreva o nome do setor.');
recadastro('setor_salvar', dados, fechar);
});
}
function cadEquipe(d) {
var lista = (E.equipe || []);
var L = E.limites || {};
d.innerHTML = contador((L.equipe || {}).usados || lista.length, (L.equipe || {}).teto || 25, 'pessoas')
+ '<p style="font-size:.8rem;opacity:.75;margin:-8px 0 12px">'
+ ((L.administradores || {}).usados || 0) + ' de ' + ((L.administradores || {}).teto || 3) + ' administradores · '
+ ((L.supervisores || {}).usados || 0) + ' de ' + ((L.supervisores || {}).teto || 3) + ' supervisores · '
+ ((L.atendentes || {}).usados || 0) + ' de ' + ((L.atendentes || {}).teto || 20) + ' atendentes</p>'
+ botaoNovo('Incluir pessoa')
+ tabela(['Pessoa', 'Acesso', 'Setores', 'Ao mesmo tempo', 'Duas etapas', 'Situação', ''],
lista.map(function (p) {
var nomes = (p.setores || []).map(function (id) {
var s = (E.setores || []).filter(function (x) { return String(x.id) === String(id); })[0];
return s ? s.nome : '';
}).filter(Boolean).join(', ');
return '<tr><td>' + esc(p.nome || p.usuario_id) + '</td>'
+ '<td>' + esc({ ADMIN: 'administrador', SUPERVISOR: 'supervisor', ATENDENTE: 'atendente' }[p.papel] || p.papel) + '</td>'
+ '<td>' + esc(nomes || 'todos') + '</td><td class="v">' + esc(p.max_simultaneos) + '</td>'
+ '<td>' + (p.dois_fatores ? 'ligada' : 'não') + '</td>'
+ '<td>' + (p.ativo === false ? 'desligada' : (p.bloqueado ? 'bloqueada' : (p.disponivel ? 'atendendo' : 'ativa'))) + '</td>'
+ '<td class="v av-ct-naoimprime"><button type="button" data-ed="' + esc(p.usuario_id) + '">Editar</button>'
+ '<button type="button" data-st="' + esc(p.usuario_id) + '">Setores</button>'
+ (p.ativo === false ? '' : '<button type="button" data-rm="' + esc(p.usuario_id) + '">Tirar</button>') + '</td></tr>';
}), 'Ninguém na equipe de atendimento ainda.');
d.addEventListener('click', function (ev) {
var g = function (a) { return ev.target.getAttribute && ev.target.getAttribute(a); };
var acha = function (id) { return lista.filter(function (p) { return String(p.usuario_id) === id; })[0]; };
if (g('data-novo')) return formPessoa(null);
if (g('data-ed')) return formPessoa(acha(g('data-ed')));
if (g('data-st')) return formSetoresDaPessoa(acha(g('data-st')));
if (g('data-rm')) return caixa('Tirar da equipe', '<p style="margin:0;font-size:.88rem">A pessoa sai da equipe de atendimento. O acesso dela ao resto do CRM não muda.</p>',
function (no, fechar) { recadastro('equipe_remover', { usuario_id: g('data-rm') }, fechar); }, 'Tirar');
});
}
function formPessoa(p) {
caixa(p ? 'Editar pessoa' : 'Incluir pessoa na equipe',
(p ? '' : '<p style="font-size:.82rem;opacity:.8;margin:0 0 10px">A pessoa precisa já ter acesso ao CRM. Cole aqui o identificador dela.</p>')
+ campo('usuario_id', 'Identificador da pessoa no CRM', p ? p.usuario_id : '', 'text', p ? ' readonly' : '')
+ campo('nome', 'Nome que aparece na central', p ? p.nome : '')
+ escolha('papel', 'Tipo de acesso', [
{ v: 'ATENDENTE', t: 'atendente' }, { v: 'SUPERVISOR', t: 'supervisor' }, { v: 'ADMIN', t: 'administrador' }
], p ? p.papel : 'ATENDENTE')
+ campo('max_simultaneos', 'Quantos atendimentos ao mesmo tempo', p ? p.max_simultaneos : 5, 'number', ' min="1" max="50"')
+ (p ? marca('bloqueado', 'Bloqueada (não entra na central)', !!p.bloqueado) + marca('ativo', 'Ativa', p.ativo !== false) : ''),
function (no, fechar) {
var dados = {
usuario_id: String(ler(no, 'usuario_id') || '').trim(),
nome: ler(no, 'nome'), papel: ler(no, 'papel'),
max_simultaneos: Number(ler(no, 'max_simultaneos') || 5)
};
if (p) { dados.bloqueado = !!ler(no, 'bloqueado'); dados.ativo = !!ler(no, 'ativo'); }
if (!/^[0-9a-f-]{36}$/i.test(dados.usuario_id)) return aviso('O identificador da pessoa não parece certo.');
recadastro('equipe_salvar', dados, fechar);
});
}
function formSetoresDaPessoa(p) {
if (!p) return;
var marcados = (p.setores || []).map(String);
var lista = (E.setores || []).filter(function (s) { return s.ativo !== false; });
caixa('Setores de ' + (p.nome || 'quem atende'),
'<p style="font-size:.82rem;opacity:.8;margin:0 0 10px">Sem nenhum marcado, a pessoa enxerga todos os setores que não são sigilosos.</p>'
+ '<div class="caixas">' + lista.map(function (s) {
return '<label><input type="checkbox" name="s_' + esc(s.id) + '"' + (marcados.indexOf(String(s.id)) >= 0 ? ' checked' : '') + '> '
+ esc(s.nome) + (s.sigiloso ? ' (sigiloso)' : '') + '</label>';
}).join('') + '</div>',
function (no, fechar) {
var escolhidos = lista.filter(function (s) { return ler(no, 's_' + s.id); }).map(function (s) { return s.id; });
recadastro('equipe_setores', { usuario_id: p.usuario_id, setores: escolhidos }, fechar);
});
}
function cadEtiquetas(d) {
var lista = (E.etiquetas || []);
d.innerHTML = botaoNovo('Nova etiqueta')
+ tabela(['Etiqueta', 'Cor', 'Situação', ''], lista.map(function (x) {
return '<tr><td>' + esc(x.nome) + '</td><td>' + esc(x.cor || '') + '</td>'
+ '<td>' + (x.ativo === false ? 'desligada' : 'ativa') + '</td>'
+ '<td class="v av-ct-naoimprime"><button type="button" data-ed="' + esc(x.id) + '">Editar</button>'
+ (x.ativo === false ? '' : '<button type="button" data-rm="' + esc(x.id) + '">Desligar</button>') + '</td></tr>';
}), 'Nenhuma etiqueta ainda.');
d.addEventListener('click', function (ev) {
var g = function (a) { return ev.target.getAttribute && ev.target.getAttribute(a); };
if (g('data-novo')) return formEtiqueta(null);
if (g('data-ed')) return formEtiqueta(lista.filter(function (x) { return String(x.id) === g('data-ed'); })[0]);
if (g('data-rm')) return recadastro('etiqueta_remover', { id: g('data-rm') });
});
}
function formEtiqueta(x) {
caixa(x ? 'Editar etiqueta' : 'Nova etiqueta',
campo('nome', 'Nome', x ? x.nome : '') + campo('cor', 'Cor', x ? x.cor : '#1f3a68', 'color'),
function (no, fechar) {
var dados = { nome: ler(no, 'nome'), cor: ler(no, 'cor') };
if (x) dados.id = x.id;
if (!String(dados.nome || '').trim()) return aviso('Escreva o nome da etiqueta.');
recadastro('etiqueta_salvar', dados, fechar);
});
}
function cadRespostas(d) {
var lista = (E.respostas || []);
d.innerHTML = botaoNovo('Nova resposta pronta')
+ tabela(['Atalho', 'Título', 'Texto', 'Setor', ''], lista.map(function (x) {
var s = (E.setores || []).filter(function (y) { return String(y.id) === String(x.setor_id); })[0];
return '<tr><td>' + esc(x.atalho) + '</td><td>' + esc(x.titulo) + '</td>'
+ '<td>' + esc(String(x.texto || '').slice(0, 120)) + '</td><td>' + esc(s ? s.nome : 'todos') + '</td>'
+ '<td class="v av-ct-naoimprime"><button type="button" data-ed="' + esc(x.id) + '">Editar</button>'
+ '<button type="button" data-rm="' + esc(x.id) + '">Desligar</button></td></tr>';
}), 'Nenhuma resposta pronta ainda.');
d.addEventListener('click', function (ev) {
var g = function (a) { return ev.target.getAttribute && ev.target.getAttribute(a); };
if (g('data-novo')) return formResposta(null);
if (g('data-ed')) return formResposta(lista.filter(function (x) { return String(x.id) === g('data-ed'); })[0]);
if (g('data-rm')) return recadastro('resposta_remover', { id: g('data-rm') });
});
}
function formResposta(x) {
caixa(x ? 'Editar resposta pronta' : 'Nova resposta pronta',
campo('atalho', 'Atalho (ex.: /prazo)', x ? x.atalho : '')
+ campo('titulo', 'Título', x ? x.titulo : '')
+ '<label>Texto<textarea name="texto" rows="4">' + esc(x ? x.texto : '') + '</textarea></label>'
+ escolha('setor_id', 'Vale para o setor', [{ v: '', t: 'todos os setores' }].concat(
(E.setores || []).map(function (s) { return { v: s.id, t: s.nome }; })), x ? (x.setor_id || '') : ''),
function (no, fechar) {
var dados = { atalho: ler(no, 'atalho'), titulo: ler(no, 'titulo'), texto: ler(no, 'texto') };
var s = ler(no, 'setor_id'); if (s) dados.setor_id = s;
if (x) dados.id = x.id;
if (!String(dados.atalho || '').trim() || !String(dados.texto || '').trim()) return aviso('Preencha o atalho e o texto.');
recadastro('resposta_salvar', dados, fechar);
});
}
function cadHorario(d) {
var lista = (E.horarios || []);
d.innerHTML = '<p style="font-size:.8rem;opacity:.75;margin:0 0 12px">Sem nenhuma faixa cadastrada, a central atende a qualquer hora. Feriado fecha o dia inteiro.</p>'
+ '<div class="av-ct-sair"><button type="button" data-novo="1">Nova faixa de horário</button>'
+ '<button type="button" data-fer="1">Novo feriado</button></div>'
+ tabela(['Dia', 'Abre', 'Fecha', 'Setor', 'Situação', ''], lista.map(function (h) {
var s = (E.setores || []).filter(function (y) { return String(y.id) === String(h.setor_id); })[0];
return '<tr><td>' + esc(DIAS[Number(h.dia_semana)] || h.dia_semana) + '</td><td>' + esc(h.inicio) + '</td>'
+ '<td>' + esc(h.fim) + '</td><td>' + esc(s ? s.nome : 'toda a central') + '</td>'
+ '<td>' + (h.ativo === false ? 'desligada' : 'valendo') + '</td>'
+ '<td class="v av-ct-naoimprime"><button type="button" data-rm="' + esc(h.id) + '">Apagar</button></td></tr>';
}), 'Nenhuma faixa de horário: a central atende a qualquer hora.')
+ '<h3 style="margin:22px 0 10px;font-size:1rem">Feriados</h3>'
+ tabela(['Data', 'O que é', ''], (E.feriados || []).map(function (f) {
return '<tr><td>' + esc(String(f.data).slice(0, 10).split('-').reverse().join('/')) + '</td>'
+ '<td>' + esc(f.descricao || '') + '</td>'
+ '<td class="v av-ct-naoimprime"><button type="button" data-rf="' + esc(f.id) + '">Apagar</button></td></tr>';
}), 'Nenhum feriado cadastrado.');
d.addEventListener('click', function (ev) {
var g = function (a) { return ev.target.getAttribute && ev.target.getAttribute(a); };
if (g('data-novo')) return caixa('Nova faixa de horário',
escolha('dia_semana', 'Dia da semana', DIAS.map(function (t, i) { return { v: i, t: t }; }), 1)
+ campo('inicio', 'Abre às', '08:00', 'time') + campo('fim', 'Fecha às', '17:00', 'time')
+ escolha('setor_id', 'Vale para', [{ v: '', t: 'toda a central' }].concat(
(E.setores || []).map(function (s) { return { v: s.id, t: s.nome }; })), ''),
function (no, fechar) {
var dados = { dia_semana: Number(ler(no, 'dia_semana')), inicio: ler(no, 'inicio'), fim: ler(no, 'fim') };
var s = ler(no, 'setor_id'); if (s) dados.setor_id = s;
recadastro('horario_salvar', dados, fechar);
});
if (g('data-fer')) return caixa('Novo feriado',
campo('data', 'Dia', '', 'date') + campo('descricao', 'O que é', ''),
function (no, fechar) {
if (!ler(no, 'data')) return aviso('Escolha a data.');
recadastro('feriado_salvar', { data: ler(no, 'data'), descricao: ler(no, 'descricao') }, fechar);
});
if (g('data-rm')) return recadastro('horario_remover', { id: g('data-rm') });
if (g('data-rf')) return recadastro('feriado_remover', { id: g('data-rf') });
});
}
function cadMenu(d) {
var lista = (E.menu || []);
d.innerHTML = '<p style="font-size:.8rem;opacity:.75;margin:0 0 12px">É o que o robô oferece quando alguém escreve pela primeira vez. Cada opção leva a um setor.</p>'
+ botaoNovo('Nova opção de menu')
+ tabela(['Número', 'Digita', 'Aparece como', 'Leva para', 'Ordem', 'Situação', ''], lista.map(function (m) {
var s = (E.setores || []).filter(function (y) { return String(y.id) === String(m.setor_id); })[0];
return '<tr><td class="v">' + esc(m.canal_slot) + '</td><td>' + esc(m.opcao) + '</td>'
+ '<td>' + esc(m.rotulo) + '</td><td>' + esc(s ? s.nome : 'fila geral') + '</td>'
+ '<td class="v">' + esc(m.ordem) + '</td><td>' + (m.ativo === false ? 'desligada' : 'ativa') + '</td>'
+ '<td class="v av-ct-naoimprime"><button type="button" data-ed="' + esc(m.id) + '">Editar</button>'
+ '<button type="button" data-rm="' + esc(m.id) + '">Apagar</button></td></tr>';
}), 'O robô ainda não tem menu.');
d.addEventListener('click', function (ev) {
var g = function (a) { return ev.target.getAttribute && ev.target.getAttribute(a); };
if (g('data-novo')) return formMenu(null);
if (g('data-ed')) return formMenu(lista.filter(function (x) { return String(x.id) === g('data-ed'); })[0]);
if (g('data-rm')) return recadastro('menu_remover', { id: g('data-rm') });
});
}
function formMenu(m) {
caixa(m ? 'Editar opção do menu' : 'Nova opção de menu',
escolha('canal_slot', 'Em qual número', [{ v: 1, t: '1º número' }, { v: 2, t: '2º número' }], m ? m.canal_slot : 1)
+ campo('opcao', 'O que o cidadão digita', m ? m.opcao : '')
+ campo('rotulo', 'Como aparece no menu', m ? m.rotulo : '')
+ escolha('setor_id', 'Leva para o setor', [{ v: '', t: 'fila geral' }].concat(
(E.setores || []).map(function (s) { return { v: s.id, t: s.nome }; })), m ? (m.setor_id || '') : '')
+ campo('ordem', 'Ordem', m ? m.ordem : 0, 'number'),
function (no, fechar) {
var dados = {
canal_slot: Number(ler(no, 'canal_slot') || 1), opcao: ler(no, 'opcao'),
rotulo: ler(no, 'rotulo'), ordem: Number(ler(no, 'ordem') || 0)
};
var s = ler(no, 'setor_id'); if (s) dados.setor_id = s;
if (m) dados.id = m.id;
if (!String(dados.opcao || '').trim() || !String(dados.rotulo || '').trim()) return aviso('Preencha o que o cidadão digita e como aparece.');
recadastro('menu_salvar', dados, fechar);
});
}
function cadCanais(d) {
var lista = (E.canais || []);
var achar = function (s) { return lista.filter(function (x) { return Number(x.slot) === s; })[0] || null; };
/* Os dois lugares aparecem sempre, mesmo vazios: quem abre a tela ve que tem dois. */
var linha = function (s) {
var c = achar(s);
var st = c ? (E.setores || []).filter(function (y) { return String(y.id) === String(c.setor_padrao_id); })[0] : null;
return '<tr><td>' + s + 'º</td>'
+ '<td>' + esc(c ? (c.nome || 'sem apelido') : 'ainda não cadastrado') + '</td>'
+ '<td>' + esc(c ? (c.numero || '—') : '—') + '</td>'
+ '<td>' + esc(c ? (st ? st.nome : 'o menu do robô') : '—') + '</td>'
+ '<td>' + (c ? (c.ativo === false ? 'desligado' : 'no ar') : '—') + '</td>'
+ '<td class="v av-ct-naoimprime">'
+ '<button type="button" data-ed="' + s + '">' + (c ? 'Editar' : 'Cadastrar') + '</button>'
+ (c ? '<button type="button" data-rm="' + s + '">Apagar</button>' : '')
+ '</td></tr>';
};
d.innerHTML = '<p style="font-size:.8rem;opacity:.75;margin:0 0 12px">São os dois números de WhatsApp da instituição. Cada um trabalha sozinho: um pode cair direto num setor e o outro abrir o menu. O identificador é aquele número de identificação que a Meta mostra no painel do WhatsApp.</p>'
+ tabela(['Qual', 'Apelido', 'Telefone', 'Quem chega vai para', 'Situação', ''], [linha(1), linha(2)], '')
+ '<p style="font-size:.8rem;opacity:.75;margin:12px 0 0">Número com atendimento em aberto não sai do ar. Para parar de atender sem perder o cadastro, desmarque “no ar”.</p>';
d.addEventListener('click', function (ev) {
var g = function (a) { return ev.target.getAttribute && ev.target.getAttribute(a); };
if (g('data-ed')) return formCanal(Number(g('data-ed')), achar(Number(g('data-ed'))));
if (g('data-rm')) return recadastro('canal_remover', { slot: Number(g('data-rm')) });
});
}
function formCanal(slot, c) {
caixa((c ? 'Editar o ' : 'Cadastrar o ') + slot + 'º número',
campo('phone_number_id', 'Identificador do número na Meta, só números', c ? c.phone_number_id : '', 'text', ' inputmode="numeric"')
+ campo('numero', 'Telefone, do jeito que as pessoas veem', c ? (c.numero || '') : '')
+ campo('nome', 'Apelido, só para a equipe se achar', c ? (c.nome || '') : '')
+ escolha('setor_padrao_id', 'Quem chegar por aqui vai para', [{ v: '', t: 'o menu do robô' }].concat(
(E.setores || []).map(function (s) { return { v: s.id, t: s.nome }; })), c ? (c.setor_padrao_id || '') : '')
+ marca('ativo', 'No ar', c ? c.ativo !== false : true),
function (no, fechar) {
var dados = {
slot: slot,
phone_number_id: String(ler(no, 'phone_number_id') || '').trim(),
numero: ler(no, 'numero'),
nome: ler(no, 'nome'),
setor_padrao_id: ler(no, 'setor_padrao_id') || '',
ativo: ler(no, 'ativo')
};
if (!/^[0-9]{5,30}$/.test(dados.phone_number_id)) return aviso('O identificador da Meta é só de números, com cinco dígitos ou mais.');
recadastro('canal_salvar', dados, fechar);
}, c ? 'Salvar' : 'Cadastrar');
}
function cadConfig(d) {
var c = E.config || {};
d.innerHTML = '<div style="max-width:620px">'
+ '<label style="display:block;margin-bottom:12px;font-size:.82rem">Primeira mensagem<textarea id="c_sauda" rows="2">' + esc(c.msg_saudacao || '') + '</textarea></label>'
+ '<label style="display:block;margin-bottom:12px;font-size:.82rem">Texto do menu<textarea id="c_menu" rows="3">' + esc(c.msg_menu || '') + '</textarea></label>'
+ '<label style="display:block;margin-bottom:12px;font-size:.82rem">Fora do horário<textarea id="c_fora" rows="2">' + esc(c.msg_fora_horario || '') + '</textarea></label>'
+ '<label style="display:block;margin-bottom:12px;font-size:.82rem">Enquanto espera na fila<textarea id="c_esp" rows="2">' + esc(c.msg_espera || '') + '</textarea></label>'
+ '<label style="display:block;margin-bottom:12px;font-size:.82rem">Ao encerrar<textarea id="c_enc" rows="2">' + esc(c.msg_encerramento || '') + '</textarea></label>'
+ '<label style="display:block;margin-bottom:12px;font-size:.82rem">Como distribuir quem chega<select id="c_dist">'
+ [['MENOS_OCUPADO', 'para quem tem menos atendimento'], ['RODIZIO', 'em rodízio'], ['MANUAL', 'ninguém: a equipe puxa da fila']]
.map(function (o) { return '<option value="' + o[0] + '"' + ((c.distribuicao || 'MENOS_OCUPADO') === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('')
+ '</select></label>'
+ '<label style="display:block;margin-bottom:12px;font-size:.82rem">Atendimentos ao mesmo tempo, por pessoa<input id="c_max" type="number" min="1" max="50" value="' + esc(c.max_simultaneos_padrao == null ? 5 : c.max_simultaneos_padrao) + '"></label>'
+ '<label style="display:block;margin-bottom:12px;font-size:.82rem">Guardar o histórico por quantos meses<input id="c_ret" type="number" min="1" max="240" value="' + esc(c.retencao_meses == null ? 60 : c.retencao_meses) + '"></label>'
+ '<label style="display:block;margin-bottom:6px;font-size:.82rem">O que o robô pode dizer<textarea id="c_ctx" rows="7" placeholder="Escreva aqui, com suas palavras, o que o robô tem permissão de responder: horário de funcionamento, endereço, como pedir uma segunda via, para onde encaminhar cada assunto.">' + esc(c.ia_contexto || '') + '</textarea></label>'
+ '<p style="font-size:.78rem;opacity:.7;margin:0 0 14px">O robô só responde com o que estiver escrito aqui. O que não estiver, ele não inventa: encaminha para uma pessoa.</p>'
+ '<label style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><input id="c_ia1" type="checkbox"' + (c.ia_primeiro_atendimento !== false ? ' checked' : '') + '> O robô fala primeiro, antes de alguém assumir</label>'
+ '<label style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><input id="c_ia2" type="checkbox"' + (c.ia_retoma_apos_encerrar !== false ? ' checked' : '') + '> O robô volta a responder depois do atendimento encerrado</label>'
+ '<label style="display:flex;gap:8px;align-items:center;margin-bottom:16px"><input id="c_2fa" type="checkbox"' + (c.exigir_2fa_admin !== false ? ' checked' : '') + '> Exigir conferência em duas etapas de quem é administrador</label>'
+ '<div class="av-ct-sair"><button type="button" id="c_salvar">Salvar configuração</button></div></div>';
d.querySelector('#c_salvar').addEventListener('click', function () {
recadastro('config_salvar', {
msg_saudacao: d.querySelector('#c_sauda').value,
msg_menu: d.querySelector('#c_menu').value,
msg_fora_horario: d.querySelector('#c_fora').value,
msg_espera: d.querySelector('#c_esp').value,
msg_encerramento: d.querySelector('#c_enc').value,
distribuicao: d.querySelector('#c_dist').value,
max_simultaneos_padrao: Number(d.querySelector('#c_max').value || 5),
retencao_meses: Number(d.querySelector('#c_ret').value || 60),
ia_contexto: d.querySelector('#c_ctx').value,
ia_primeiro_atendimento: d.querySelector('#c_ia1').checked,
ia_retoma_apos_encerrar: d.querySelector('#c_ia2').checked,
exigir_2fa_admin: d.querySelector('#c_2fa').checked
}, function () { aviso('Configuração salva.'); });
});
}
function cadDois(d) {
var s = E.dois || {};
d.innerHTML = (s.exigido && !s.ligado ? '<p class="av-ct-aviso">O contrato exige conferência em duas etapas de quem é administrador. Enquanto não ligar, os cadastros ficam travados para você.</p>' : '')
+ '<p style="font-size:.88rem;margin:0 0 14px">'
+ (s.ligado ? 'Está ligada nesta conta.' : 'Ainda não está ligada nesta conta.')
+ (s.ligado ? ' Sobram ' + (s.codigos_reserva || 0) + ' códigos de reserva.' : '')
+ (s.sessao_conferida ? ' Esta sessão já foi conferida.' : '')
+ '</p><div class="av-ct-sair">'
+ (s.ligado ? '<button type="button" data-v="validar">Conferir agora</button>'
+ '<button type="button" data-v="reserva">Usar código de reserva</button>'
+ '<button type="button" data-v="desligar">Desligar</button>'
: '<button type="button" data-v="ligar">Ligar a conferência em duas etapas</button>')
+ '</div>';
d.addEventListener('click', function (ev) {
var v = ev.target.getAttribute && ev.target.getAttribute('data-v');
if (v === 'ligar') return ligarDois();
if (v === 'validar') return caixa('Conferir esta sessão',
campo('codigo', 'Código de seis dígitos do aplicativo', '', 'text', ' inputmode="numeric" maxlength="6"'),
function (no, fechar) {
cad('2fa_validar', { codigo: ler(no, 'codigo') }).then(function (r) {
if (!deuCerto(r)) return;
fechar(); aviso('Sessão conferida.');
carregarCadastros(function () { pintarCadastros(); });
}, function (e) { aviso(e.message); });
}, 'Conferir');
if (v === 'reserva') return caixa('Usar código de reserva',
campo('codigo', 'Um dos códigos de oito dígitos que você guardou', '', 'text', ' inputmode="numeric" maxlength="8"'),
function (no, fechar) {
cad('2fa_reserva', { codigo: ler(no, 'codigo') }).then(function (r) {
if (!deuCerto(r)) return;
fechar(); aviso('Sessão conferida. Sobraram ' + r.restantes + ' códigos.');
carregarCadastros(function () { pintarCadastros(); });
}, function (e) { aviso(e.message); });
}, 'Conferir');
if (v === 'desligar') return caixa('Desligar a conferência',
'<p style="margin:0;font-size:.88rem">Os códigos de reserva somem. Se o contrato exigir duas etapas, você vai precisar ligar de novo antes de mexer nos cadastros.</p>',
function (no, fechar) {
cad('2fa_desligar', {}).then(function (r) {
if (!deuCerto(r)) return;
fechar(); carregarCadastros(function () { pintarCadastros(); });
}, function (e) { aviso(e.message); });
}, 'Desligar');
});
}
function ligarDois() {
cad('2fa_iniciar', {}).then(function (r) {
if (!deuCerto(r)) return;
var segredo = r.segredo || '';
caixa('Ligar a conferência em duas etapas',
'<p style="font-size:.86rem;margin:0 0 10px">Abra o aplicativo de autenticação do celular, escolha incluir uma conta por código e digite a chave abaixo.</p>'
+ '<p class="av-ct-chaves">' + esc(segredo.replace(/(.{4})/g, '$1 ').trim()) + '</p>'
+ '<p style="font-size:.8rem;opacity:.8;margin:10px 0 12px">Depois, digite aqui o código de seis dígitos que aparecer.</p>'
+ campo('codigo', 'Código de seis dígitos', '', 'text', ' inputmode="numeric" maxlength="6"'),
function (no, fechar) {
cad('2fa_confirmar', { codigo: ler(no, 'codigo') }).then(function (res) {
if (!deuCerto(res)) return;
fechar();
var chaves = res.codigos_reserva || [];
caixa('Guarde estes códigos de reserva',
'<p style="font-size:.86rem;margin:0 0 10px">Cada um serve uma vez, para entrar se você ficar sem o celular. Eles não aparecem de novo.</p>'
+ '<p class="av-ct-chaves">' + chaves.map(esc).join('<br>') + '</p>',
function (n2, f2) {
baixar('codigos-de-reserva.txt', chaves.join('\n') + '\n', 'text/plain');
f2(); carregarCadastros(function () { pintarCadastros(); });
}, 'Baixar e fechar');
}, function (e) { aviso(e.message); });
}, 'Confirmar');
}, function (e) { aviso(e.message); });
}

/* ------------------------------------------------------ carregar e pintar */
function carregarCadastros(depois) {
var pedidos = [
cad('limites', {}), cad('setor_listar', {}), cad('etiqueta_listar', {}),
cad('resposta_listar', {}), cad('horario_listar', {}), cad('menu_listar', {}),
cad('config_ler', {}), cad('2fa_estado', {}), cad('canal_listar', {})
];
if (admin()) pedidos.push(cad('equipe_listar', {}));
Promise.all(pedidos).then(function (r) {
if (r[0] && r[0].ok) E.limites = r[0].limites;
if (r[1] && r[1].ok) E.setores = r[1].setores || [];
if (r[2] && r[2].ok) E.etiquetas = r[2].etiquetas || [];
if (r[3] && r[3].ok) E.respostas = r[3].respostas || [];
if (r[4] && r[4].ok) { E.horarios = r[4].horarios || []; E.feriados = r[4].feriados || []; }
if (r[5] && r[5].ok) E.menu = r[5].menu || [];
if (r[6] && r[6].ok) E.config = r[6].config || {};
if (r[7] && r[7].ok) E.dois = r[7];
if (r[8] && r[8].ok) E.canais = r[8].canais || [];
if (r[9] && r[9].ok) E.equipe = r[9].equipe || [];
if (depois) depois();
}, function (e) { aviso(e.message); if (depois) depois(); });
}
function barraFila() {
var eu = E.eu || {};
var minha = (E.equipe || []).filter(function (p) { return String(p.usuario_id) === String(eu.usuario); })[0];
var livre = minha ? minha.disponivel !== false : null;
return '<div class="av-ct-sair av-ct-naoimprime">'
+ '<button type="button" data-f="disp">' + (livre === false ? 'Marcar que estou atendendo' : 'Marcar que parei de atender') + '</button>'
+ (gestor() ? '<button type="button" data-f="dist">Distribuir a fila agora</button>' : '')
+ '<button type="button" data-f="abrir">Começar um atendimento</button></div>';
}
function ligarBarraFila(c) {
c.addEventListener('click', function (ev) {
var f = ev.target.getAttribute && ev.target.getAttribute('data-f');
if (!f) return;
if (f === 'disp') {
var eu = E.eu || {};
var minha = (E.equipe || []).filter(function (p) { return String(p.usuario_id) === String(eu.usuario); })[0];
var livre = minha ? minha.disponivel !== false : false;
return op('disponivel', { disponivel: !livre }).then(function (r) {
if (deuCerto(r)) { aviso(r.disponivel ? 'Você está recebendo da fila.' : 'Você parou de receber da fila.'); atualizar(); }
}, function (e) { aviso(e.message); });
}
if (f === 'dist') return op('distribuir', {}).then(function (r) {
if (deuCerto(r)) { aviso('Fila distribuída.'); atualizar(); }
}, function (e) { aviso(e.message); });
if (f === 'abrir') return caixa('Começar um atendimento',
campo('numero', 'Número de WhatsApp com DDD', '', 'tel')
+ campo('nome', 'Nome do cidadão', '')
+ escolha('setor_id', 'Setor', [{ v: '', t: 'fila geral' }].concat(
(E.setores || []).filter(function (s) { return s.ativo !== false; })
.map(function (s) { return { v: s.id, t: s.nome }; })), '')
+ escolha('canal_slot', 'Por qual número', [{ v: 1, t: '1º número' }, { v: 2, t: '2º número' }], 1),
function (no, fechar) {
var dados = { numero: ler(no, 'numero'), nome: ler(no, 'nome'), canal_slot: Number(ler(no, 'canal_slot') || 1) };
var s = ler(no, 'setor_id'); if (s) dados.setor_id = s;
op('abrir', dados).then(function (r) {
if (!deuCerto(r)) return;
fechar();
E.ticket = r.ticket_id || null;
aviso(r.ja_existia ? 'Esse número já tinha atendimento aberto.' : 'Protocolo ' + (r.protocolo || '') + ' aberto.');
recarregarTicket();
}, function (e) { aviso(e.message); });
}, 'Abrir');
});
}
function pintar() {
pintarAbas();
pintarPainel();
var c = corpo();
if (!c) return;
if (E.aba === 'fila') {
pintarLista(E.fila || [], 'Ninguém esperando na fila agora.');
var b = el('div'); b.innerHTML = barraFila();
var barra = b.firstChild;
c.insertBefore(barra, c.firstChild);
/* O ouvinte vai na barra, que nasce de novo a cada atualizacao. Se fosse
   no corpo, que e sempre o mesmo, ele se empilharia e abriria duas caixas. */
ligarBarraFila(barra);
return;
}
if (E.aba === 'meus') return pintarLista(E.meus || [], 'Você não tem atendimento em andamento.');
if (E.aba === 'buscar') return pintarBuscar();
if (E.aba === 'relatorio') return pintarRelatorio();
if (E.aba === 'cadastros') return pintarCadastros();
if (E.aba === 'registro') return pintarRegistro();
}
function atualizar() {
if (!E.aberta) return;
var pedidos = [op('painel', {}), op('fila', {}), op('meus', {})];
if (E.aba === 'relatorio') pedidos.push(op('relatorio', {}));
if (E.aba === 'registro') pedidos.push(op('auditoria', { limite: 200 }));
Promise.all(pedidos).then(function (r) {
if (r[0] && r[0].ok) E.painel = r[0];
if (r[1] && r[1].ok) E.fila = r[1].itens || [];
if (r[2] && r[2].ok) E.meus = r[2].itens || [];
if (r[3] && r[3].ok) {
if (E.aba === 'relatorio') E.relatorio = r[3];
if (E.aba === 'registro') E.registro = r[3].itens || [];
}
pintar();
}, function () { /* uma falha de rede nao apaga a tela */ });
}
function comecar() {
if (E.relogio) return pintar();
op('quem', {}).then(function (r) {
if (!r || r.ok !== true) {
var c = corpo();
if (c) c.innerHTML = '<p class="av-ct-vazio">' + esc(fala(r)) + '</p>';
return;
}
E.eu = r;
pintarAbas();
op('setores', {}).then(function (s) { if (s && s.ok) E.setores = s.itens || []; });
op('respostas', {}).then(function (s) { if (s && s.ok) E.respostas = s.itens || []; });
op('etiquetas', {}).then(function (s) { if (s && s.ok) E.etiquetas = s.itens || []; });
if (gestor()) carregarCadastros(function () { if (E.aba === 'cadastros') pintarCadastros(); });
atualizar();
E.relogio = setInterval(function () {
if (!E.aberta) return;
if (document.hidden) return;
if (E.aba === 'fila' || E.aba === 'meus') atualizar();
}, 12000);
}, function (e) {
var c = corpo();
if (c) c.innerHTML = '<p class="av-ct-vazio">' + esc(e.message) + '</p>';
});
}

/* ------------------------------------------------------------- comeco */
function ligar() {
estilo();
porMenu();
if ((document.body.getAttribute('data-page') || '') === 'monitor') {
esperarLogin(function (c) {
if (!c) return;
montar();
});
}
}
if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', ligar);
} else { ligar(); }
/* O CRM troca de pagina sem recarregar: fico de olho e remonto quando precisa. */
try {
var observador = new MutationObserver(function () {
porMenu();
if ((document.body.getAttribute('data-page') || '') === 'monitor' && !document.getElementById('av-central')) {
esperarLogin(function (c) { if (c) montar(); });
}
});
observador.observe(document.body, { childList: true, subtree: false, attributes: true, attributeFilter: ['data-page'] });
} catch (e) { }
})();
