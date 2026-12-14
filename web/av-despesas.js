/* AV Despesas e Lucro - CRM Vendas 360
   Repoe o modulo de despesas que ficou sem arquivo desde 2026-11.
   Faz tres coisas:
   1. poe "Despesas" no menu lateral de todas as paginas;
   2. monta a tela de Despesas em /despesas;
   3. poe o bloco de lucro real no Relatorios.
   Alem disso, garante o botao Excluir na tabela do Estoque e DRE,
   caso o navegador esteja com copia velha do arquivo de estoque. */
(function () {
  'use strict';
  if (window.__avDespesasLucro) return;
  window.__avDespesasLucro = true;

  var CATEGORIAS = ['Aluguel', 'Compras', 'Energia', 'Água', 'Internet e telefone', 'Frete', 'Marketing',
    'Salários', 'Impostos e taxas', 'Manutenção', 'Outras despesas'];

  function brl(n) { return Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function hoje() { var d = new Date(); return d.getFullYear() + '-' + dois(d.getMonth() + 1) + '-' + dois(d.getDate()); }
  function mesDeHoje() { var d = new Date(); return d.getFullYear() + '-' + dois(d.getMonth() + 1); }
  function dois(n) { return (n < 10 ? '0' : '') + n; }
  function fmtData(d) {
    if (!d) return '-';
    var p = String(d).slice(0, 10).split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : String(d);
  }
  function nomeDoMes(m) {
    var meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto',
      'setembro', 'outubro', 'novembro', 'dezembro'];
    var p = String(m || '').split('-');
    if (p.length < 2) return String(m || '');
    return meses[Number(p[1]) - 1] + ' de ' + p[0];
  }
  function numero(txt) {
    var t = String(txt == null ? '' : txt).trim().replace(/[^0-9,.-]/g, '');
    if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
    var n = Number(t);
    return isFinite(n) ? n : NaN;
  }

  function aviso(texto) {
    try {
      var t = document.getElementById('toast');
      if (t) {
        t.textContent = texto;
        t.classList.add('show');
        setTimeout(function () { t.classList.remove('show'); }, 4000);
        return;
      }
    } catch (e) { }
    try { window.alert(texto); } catch (e) { }
  }

  function credenciais() {
    var t = window.CRMTenant || {};
    return { empresa: String(t.empresaId || '').trim(), token: String(t.tenantToken || '').trim() };
  }
  function ehAdmin() {
    try { return String(sessionStorage.getItem('crm_perfil') || '').toUpperCase() === 'ADMIN'; } catch (e) { return false; }
  }
  function esperarLogin(cb) {
    var n = 0;
    (function tenta() {
      var c = credenciais();
      if (c.empresa && c.token) return cb(c);
      if (++n > 120) return cb(null);
      setTimeout(tenta, 100);
    })();
  }

  function api(acao, dados) {
    var c = credenciais();
    if (!c.empresa || !c.token) return Promise.reject(new Error('Entre na sua conta para ver as despesas.'));
    var corpo = { empresa_id: c.empresa, acao: acao };
    for (var k in (dados || {})) if (Object.prototype.hasOwnProperty.call(dados, k)) corpo[k] = dados[k];
    var ctrl = new AbortController();
    var to = setTimeout(function () { ctrl.abort(); }, 35000);
    return fetch('/api/estoque', {
      method: 'POST', cache: 'no-store', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.token },
      body: JSON.stringify(corpo), signal: ctrl.signal
    }).then(function (r) {
      clearTimeout(to);
      return r.json().catch(function () { return null; }).then(function (j) {
        if (!r.ok || !j || j.ok !== true) {
          throw new Error((j && (j.mensagem || j.erro)) || 'Não deu para falar com o servidor agora.');
        }
        return j;
      });
    }, function () { clearTimeout(to); throw new Error('A conexão demorou demais. Tente de novo.'); });
  }

  /* ---------------- menu ---------------- */
  function porMenu() {
    try {
      var jaTem = document.querySelector('a.nav[data-page="despesas"]');
      if (!jaTem) {
        var ancora = document.querySelector('a.nav[data-page="financeiro"]')
          || document.querySelector('a.nav[data-page="estoque"]');
        if (!ancora || !ancora.parentNode) return;
        var a = document.createElement('a');
        a.className = 'nav';
        a.setAttribute('data-page', 'despesas');
        a.href = '/despesas';
        a.innerHTML = '▤ <span>Despesas</span>';
        ancora.parentNode.insertBefore(a, ancora.nextSibling);
      }
      if ((document.body.getAttribute('data-page') || '') === 'despesas') {
        var meu = document.querySelector('a.nav[data-page="despesas"]');
        if (meu) meu.className = 'nav active';
        var rel = document.querySelector('a.nav[data-page="relatorios"]');
        if (rel) rel.className = 'nav';
      }
    } catch (e) { }
  }

  /* ---------------- estilo ---------------- */
  function porEstilo() {
    if (document.getElementById('av-despesas-css')) return;
    var s = document.createElement('style');
    s.id = 'av-despesas-css';
    s.textContent = [
      '.av-dsp-cartoes{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px;margin:18px 0}',
      '.av-dsp-cartao{border:1px solid rgba(15,23,42,.10);border-radius:14px;padding:14px 16px;background:var(--card,#fff)}',
      '.av-dsp-cartao small{display:block;opacity:.7;font-size:.78rem;margin-bottom:6px}',
      '.av-dsp-cartao strong{display:block;font-size:1.32rem;line-height:1.2}',
      '.av-dsp-cartao.bom strong{color:#15803d}.av-dsp-cartao.ruim strong{color:#b91c1c}',
      '.av-dsp-barra{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:14px 0}',
      '.av-dsp-barra label{display:flex;flex-direction:column;gap:4px;font-size:.82rem;opacity:.85}',
      '.av-dsp-tab{width:100%;border-collapse:collapse;font-size:.92rem}',
      '.av-dsp-tab th,.av-dsp-tab td{padding:10px 12px;border-bottom:1px solid rgba(15,23,42,.08);text-align:left}',
      '.av-dsp-tab th{font-size:.76rem;letter-spacing:.04em;text-transform:uppercase;opacity:.65}',
      '.av-dsp-tab td.v,.av-dsp-tab th.v{text-align:right;white-space:nowrap}',
      '.av-dsp-vazio{padding:18px;opacity:.7}',
      '.av-dsp-tab button{font-size:.82rem;padding:5px 10px;margin-left:6px}',
      '.av-dsp-sobre{overflow:auto}',
      '.av-dsp-modal{position:fixed;inset:0;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px}',
      '.av-dsp-modal .cx{background:var(--card,#fff);border-radius:16px;padding:20px;max-width:440px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,.25)}',
      '.av-dsp-modal h3{margin:0 0 14px}',
      '.av-dsp-modal label{display:block;margin-bottom:12px;font-size:.84rem}',
      '.av-dsp-modal input,.av-dsp-modal select{width:100%;padding:9px 11px;border-radius:9px;border:1px solid rgba(15,23,42,.18);margin-top:4px;font:inherit}',
      '.av-dsp-modal .pe{display:flex;gap:10px;justify-content:flex-end;margin-top:6px}',
      '@media (prefers-color-scheme:dark){.av-dsp-cartao{border-color:rgba(255,255,255,.14)}',
      '.av-dsp-tab th,.av-dsp-tab td{border-bottom-color:rgba(255,255,255,.10)}',
      '.av-dsp-modal input,.av-dsp-modal select{border-color:rgba(255,255,255,.22);background:transparent;color:inherit}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  /* ---------------- tela de despesas ---------------- */
  var estado = { mes: mesDeHoje(), dre: {}, despesas: [], todas: false, ocupado: false };

  function cartoes(d) {
    var resultado = Number(d.resultado || 0);
    return '<div class="av-dsp-cartoes">'
      + cartao('Receita de vendas', brl(d.receita), '')
      + cartao('Custo dos produtos (CMV)', '- ' + brl(d.cmv), '')
      + cartao('Lucro bruto', brl(d.lucro_bruto), '')
      + cartao('Despesas do mês', '- ' + brl(d.despesas), '')
      + cartao('Lucro real, já tirando as despesas', brl(resultado), resultado >= 0 ? 'bom' : 'ruim')
      + '</div>';
  }
  function cartao(titulo, valor, classe) {
    return '<div class="av-dsp-cartao ' + classe + '"><small>' + esc(titulo) + '</small><strong>' + esc(valor) + '</strong></div>';
  }

  function listaDoMes() {
    if (estado.todas) return estado.despesas;
    var m = estado.mes;
    return estado.despesas.filter(function (x) { return String(x.data || '').slice(0, 7) === m; });
  }

  function desenhar() {
    var alvo = document.getElementById('avDespesasApp');
    if (!alvo) return;
    var d = estado.dre || {};
    var lista = listaDoMes();
    var soma = lista.reduce(function (a, x) { return a + Number(x.valor || 0); }, 0);
    var html = ''
      + '<div class="head"><div><small>DINHEIRO QUE SAI</small>'
      + '<h1 class="crm-page-primary-title">Despesas</h1>'
      + '<p>Aluguel, compras, energia, salários e tudo o mais que sai do caixa. O que você lança aqui entra na conta do lucro real.</p></div>'
      + '<button class="secondary" type="button" id="avDspNova">+ Lançar despesa</button></div>'
      + '<div class="av-dsp-barra"><label>Mes<input type="month" id="avDspMes" value="' + esc(estado.mes) + '"></label>'
      + '<button class="secondary" type="button" id="avDspTodas">' + (estado.todas ? 'Ver só o mês escolhido' : 'Ver todos os meses') + '</button></div>'
      + cartoes(d)
      + '<article class="panel"><h3>' + (estado.todas ? 'Todas as despesas lançadas' : 'Despesas de ' + esc(nomeDoMes(estado.mes))) + '</h3>'
      + '<div class="av-dsp-sobre"><table class="av-dsp-tab"><thead><tr><th>Data</th><th>Despesa</th><th>Categoria</th><th class="v">Valor</th><th class="v">Ação</th></tr></thead><tbody>'
      + (lista.length ? lista.map(function (x) {
        return '<tr><td>' + esc(fmtData(x.data)) + '</td><td><strong>' + esc(x.descricao) + '</strong></td><td>' + esc(x.categoria) + '</td>'
          + '<td class="v">' + esc(brl(x.valor)) + '</td>'
          + '<td class="v"><button type="button" data-dsp-editar="' + esc(x.id) + '">Editar</button>'
          + '<button type="button" data-dsp-excluir="' + esc(x.id) + '">Excluir</button></td></tr>';
      }).join('') : '')
      + '</tbody>'
      + (lista.length ? '<tfoot><tr><td colspan="3"><strong>Total</strong></td><td class="v"><strong>' + esc(brl(soma)) + '</strong></td><td></td></tr></tfoot>' : '')
      + '</table>'
      + (lista.length ? '' : '<div class="av-dsp-vazio">Nenhuma despesa lançada'
        + (estado.todas ? '' : ' em ' + esc(nomeDoMes(estado.mes)) + '. Se você lançou em outro mês, troque o mês ali em cima ou clique em "Ver todos os meses"') + '.</div>')
      + '</div></article>';
    alvo.innerHTML = html;
    ligarEventos(alvo);
  }

  function ligarEventos(alvo) {
    var mes = alvo.querySelector('#avDspMes');
    if (mes) mes.addEventListener('change', function () {
      estado.mes = mes.value || mesDeHoje();
      carregar();
    });
    var todas = alvo.querySelector('#avDspTodas');
    if (todas) todas.addEventListener('click', function () { estado.todas = !estado.todas; desenhar(); });
    var nova = alvo.querySelector('#avDspNova');
    if (nova) nova.addEventListener('click', function () { formulario(null); });
    alvo.addEventListener('click', function (ev) {
      var be = ev.target.closest && ev.target.closest('[data-dsp-editar]');
      if (be) {
        var id = be.getAttribute('data-dsp-editar');
        var item = estado.despesas.filter(function (x) { return String(x.id) === String(id); })[0];
        if (item) formulario(item);
        return;
      }
      var bx = ev.target.closest && ev.target.closest('[data-dsp-excluir]');
      if (bx) {
        var idx = bx.getAttribute('data-dsp-excluir');
        var it = estado.despesas.filter(function (x) { return String(x.id) === String(idx); })[0];
        var nome = it && it.descricao ? it.descricao : 'esta despesa';
        if (!window.confirm('Apagar ' + nome + ' de vez?\n\nO lucro do mês vai subir, porque essa saída deixa de contar.')) return;
        api('excluir_despesa', { despesa_id: idx }).then(function () {
          aviso(nome + ' saiu da conta.');
          carregar();
        }, function (e) { aviso(e.message); });
      }
    });
  }

  function formulario(item) {
    var editando = !!item;
    var fundo = document.createElement('div');
    fundo.className = 'av-dsp-modal';
    fundo.innerHTML = '<div class="cx"><h3>' + (editando ? 'Mudar despesa' : 'Lançar despesa') + '</h3>'
      + '<label>O que foi<input id="avDspDesc" maxlength="200" placeholder="Aluguel da loja" value="' + esc(item ? item.descricao : '') + '"></label>'
      + '<label>Categoria<select id="avDspCat">' + CATEGORIAS.map(function (c) {
        var sel = item && String(item.categoria) === c ? ' selected' : '';
        return '<option' + sel + '>' + esc(c) + '</option>';
      }).join('') + '</select></label>'
      + '<label>Valor em reais<input id="avDspVal" inputmode="decimal" placeholder="1000,00" value="' + esc(item ? String(item.valor).replace('.', ',') : '') + '"></label>'
      + '<label>Dia<input type="date" id="avDspData" value="' + esc(item ? String(item.data).slice(0, 10) : hoje()) + '"></label>'
      + '<div class="pe"><button type="button" class="secondary" id="avDspCancelar">Deixa pra lá</button>'
      + '<button type="button" id="avDspSalvar">' + (editando ? 'Salvar' : 'Lançar') + '</button></div></div>';
    document.body.appendChild(fundo);
    function fechar() { try { document.body.removeChild(fundo); } catch (e) { } }
    fundo.querySelector('#avDspCancelar').addEventListener('click', fechar);
    fundo.addEventListener('click', function (e) { if (e.target === fundo) fechar(); });
    fundo.querySelector('#avDspSalvar').addEventListener('click', function () {
      var desc = String(fundo.querySelector('#avDspDesc').value || '').trim();
      var cat = fundo.querySelector('#avDspCat').value;
      var val = numero(fundo.querySelector('#avDspVal').value);
      var dia = fundo.querySelector('#avDspData').value || hoje();
      if (desc.length < 2) return aviso('Escreva o que foi essa despesa.');
      if (!(val > 0)) return aviso('O valor precisa ser maior que zero.');
      var dados = { descricao: desc, categoria: cat, valor: val.toFixed(2), data: dia };
      var p;
      if (editando) { dados.despesa_id = item.id; p = api('editar_despesa', dados); }
      else { dados.operacao_id = gerarId(); p = api('despesa', dados); }
      p.then(function () {
        fechar();
        aviso(editando ? 'Despesa alterada.' : 'Despesa lançada. Já entrou na conta do lucro.');
        if (!editando) estado.mes = String(dia).slice(0, 7);
        carregar();
      }, function (e) { aviso(e.message); });
    });
    var foco = fundo.querySelector('#avDspDesc');
    if (foco) foco.focus();
  }

  function gerarId() {
    try { if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID(); } catch (e) { }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  function carregar() {
    if (estado.ocupado) return;
    estado.ocupado = true;
    return api('listar', { mes: estado.mes, pagina: 1, limite: 10, busca: '' }).then(function (j) {
      estado.dre = j.dre || {};
      estado.despesas = Array.isArray(j.despesas) ? j.despesas : [];
      estado.ocupado = false;
      desenhar();
      return j;
    }, function (e) {
      estado.ocupado = false;
      var alvo = document.getElementById('avDespesasApp');
      if (alvo) alvo.innerHTML = '<div class="av-dsp-vazio">' + esc(e.message) + '</div>';
      throw e;
    });
  }

  /* ---------------- bloco no Relatorios ---------------- */
  function porRelatorio() {
    var caixa = document.querySelector('.reports');
    if (!caixa || document.getElementById('avLucroPainel')) return;
    var art = document.createElement('article');
    art.className = 'panel';
    art.id = 'avLucroPainel';
    art.innerHTML = '<h3>Lucro real e despesas</h3><div class="av-dsp-vazio">Somando…</div>';
    caixa.appendChild(art);
    var mes = mesDeHoje();
    api('listar', { mes: mes, pagina: 1, limite: 10, busca: '' }).then(function (j) {
      var d = j.dre || {};
      var todas = Array.isArray(j.despesas) ? j.despesas : [];
      var doMes = todas.filter(function (x) { return String(x.data || '').slice(0, 7) === mes; });
      var porCat = {};
      doMes.forEach(function (x) { porCat[x.categoria || 'Outras despesas'] = (porCat[x.categoria || 'Outras despesas'] || 0) + Number(x.valor || 0); });
      var cats = Object.keys(porCat).sort(function (a, b) { return porCat[b] - porCat[a]; });
      art.innerHTML = '<h3>Lucro real e despesas — ' + esc(nomeDoMes(mes)) + '</h3>'
        + cartoes(d)
        + '<table class="av-dsp-tab"><thead><tr><th>Para onde foi o dinheiro</th><th class="v">Valor</th></tr></thead><tbody>'
        + (cats.length ? cats.map(function (c) {
          return '<tr><td>' + esc(c) + '</td><td class="v">' + esc(brl(porCat[c])) + '</td></tr>';
        }).join('') : '<tr><td colspan="2">Nenhuma despesa lançada neste mês.</td></tr>')
        + '</tbody></table>'
        + '<p style="margin-top:12px;font-size:.86rem;opacity:.8">Lucro real = receita de vendas, menos o custo do que foi vendido, menos as despesas lançadas. '
        + 'Para lançar ou mudar uma despesa, use a aba Despesas.</p>';
    }, function (e) {
      art.innerHTML = '<h3>Lucro real e despesas</h3><div class="av-dsp-vazio">' + esc(e.message) + '</div>';
    });
  }

  /* ---------------- reforco do Excluir no Estoque ---------------- */
  function porExcluirEstoque() {
    var corpo = document.getElementById('productsRows');
    if (!corpo) return;
    var esperas = 0;
    (function espera() {
      if (!corpo.querySelector('[data-edit]')) {
        if (++esperas > 150) return;
        return setTimeout(espera, 200);
      }
      /* Se o arquivo de estoque ja veio com o Excluir, nao encosto: senao o
         clique abriria duas perguntas. So entro quando o botao nao esta la. */
      if (corpo.querySelector('[data-excluir]')) return;
      reforcarExcluir(corpo);
    })();
  }

  function reforcarExcluir(corpo) {
    function completar() {
      var linhas = corpo.querySelectorAll('tr');
      for (var i = 0; i < linhas.length; i++) {
        var tr = linhas[i];
        var ed = tr.querySelector('[data-edit]');
        if (!ed || tr.querySelector('[data-excluir]')) continue;
        var b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('data-excluir', ed.getAttribute('data-edit'));
        b.title = 'Apagar este produto do sistema';
        b.textContent = 'Excluir';
        ed.parentNode.appendChild(document.createTextNode(' '));
        ed.parentNode.appendChild(b);
      }
    }
    completar();
    try { new MutationObserver(completar).observe(corpo, { childList: true, subtree: true }); } catch (e) { }
    corpo.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-excluir]');
      if (!b || b.getAttribute('data-av-ja')) return;
      b.setAttribute('data-av-ja', '1');
      var tr = b.closest('tr');
      var nome = tr ? String((tr.querySelector('strong') || tr.cells[0]).textContent || '').trim() : 'este produto';
      if (!window.confirm('Excluir ' + nome + ' de vez do sistema?\n\nSe já tiver venda ou pedido, o sistema recusa e explica. Dá para voltar atrás no relógio do Histórico de ações.')) {
        b.removeAttribute('data-av-ja');
        return;
      }
      api('produto_excluir', { produto_id: b.getAttribute('data-excluir') }).then(function (r) {
        aviso(r.mensagem || 'Produto excluído.');
        var at = document.getElementById('refreshBtn') || document.getElementById('refreshBtnMain');
        if (at) at.click(); else window.location.reload();
      }, function (e) {
        b.removeAttribute('data-av-ja');
        aviso(e.message);
      });
    }, true);
  }

  /* ---------------- partida ---------------- */
  function comecar() {
    porEstilo();
    porMenu();
    var pag = String(document.body.getAttribute('data-page') || '');
    esperarLogin(function (c) {
      if (!c) return;
      if (document.getElementById('avDespesasApp')) {
        if (!ehAdmin()) {
          document.getElementById('avDespesasApp').innerHTML =
            '<div class="av-dsp-vazio">Só quem é administrador da loja vê as despesas.</div>';
          return;
        }
        carregar().catch(function () { });
      }
      if (pag === 'relatorios' && ehAdmin()) porRelatorio();
      if (pag === 'estoque') porExcluirEstoque();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', comecar);
  else comecar();
})();
