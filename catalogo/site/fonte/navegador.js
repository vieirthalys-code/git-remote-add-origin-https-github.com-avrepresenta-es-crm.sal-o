/* JavaScript que roda no navegador do cliente. Cuida só de três coisas:
   os filtros da vitrine, as escolhas na página do produto e a sacola.
   Preço, estoque e promoção nunca são decididos aqui: a sacola é sempre
   reconferida no servidor antes de virar pedido. */

export const NAVEGADOR = `
(function () {
  "use strict";
  var caixa = document.getElementById("dados-do-catalogo");
  if (!caixa) return;
  var DADOS = JSON.parse(caixa.textContent);
  var BASE = DADOS.base;
  var CHAVE = "av-sacola:" + DADOS.loja.slug;

  /* ---------- sacola guardada no aparelho do cliente ---------- */
  function lerSacola() {
    try {
      var cru = localStorage.getItem(CHAVE);
      var lista = cru ? JSON.parse(cru) : [];
      return Array.isArray(lista) ? lista.filter(function (i) { return i && i.produto_id; }) : [];
    } catch (e) { return []; }
  }
  function gravarSacola(lista) {
    try { localStorage.setItem(CHAVE, JSON.stringify(lista)); } catch (e) {}
    pintarContador();
  }
  function pintarContador() {
    var n = lerSacola().reduce(function (s, i) { return s + (Number(i.quantidade) || 0); }, 0);
    Array.prototype.forEach.call(document.querySelectorAll("[data-conta-sacola]"), function (el) {
      el.textContent = String(n);
      if (n > 0) { el.removeAttribute("hidden"); } else { el.setAttribute("hidden", ""); }
    });
    /* o botao que acompanha a rolagem so faz sentido com a sacola cheia, e o
       rodape ganha folga embaixo para nao ficar escondido atras dele */
    var flutuante = document.querySelector("[data-carrinho]");
    if (flutuante) {
      if (n > 0) { flutuante.removeAttribute("hidden"); } else { flutuante.setAttribute("hidden", ""); }
    }
    if (document.body) {
      document.body.classList[flutuante && n > 0 ? "add" : "remove"]("com-carrinho");
    }
  }
  pintarContador();

  function dinheiro(v) {
    var n = Number(v);
    if (!isFinite(n)) return "";
    return "R$ " + n.toFixed(2).replace(".", ",").replace(/\\B(?=(\\d{3})+(?!\\d))/g, ".");
  }
  function recado(texto, elemento) {
    var el = elemento || document.querySelector("[data-recado]");
    if (!el) return;
    if (!texto) { el.setAttribute("hidden", ""); el.textContent = ""; return; }
    el.textContent = texto;
    el.removeAttribute("hidden");
  }

  function esc(t) {
    return String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /* Foto de cada cor. A mesma conta de paginas.js (chaveDaCor e indiceDaCor):
     a primeira foto marcada com a cor; se nenhuma tem a cor, a primeira foto
     sem cor marcada (vale para todas); se nao houver, a primeira. */
  function chaveDaCor(c) {
    return String(c == null ? "" : c).trim().slice(0, 50).toLowerCase();
  }
  function fotoDaCor(produtoId, cor) {
    var c = chaveDaCor(cor);
    return BASE + "/imagem/" + produtoId + (c ? "/cor/" + encodeURIComponent(c) : "/0");
  }

  /* ---------- aviso rapido (toast) ----------
     Um recado curto no pe da tela que some sozinho. Para de contar enquanto
     o mouse ou o foco estao nele, e pode trazer um botao (Desfazer, Ver
     sacola). Leitor de tela ouve pelo aria-live. */
  var caixaAvisos = null;
  function avisar(texto, acao) {
    if (!caixaAvisos) {
      caixaAvisos = document.createElement("div");
      caixaAvisos.className = "avisos";
      caixaAvisos.setAttribute("role", "status");
      caixaAvisos.setAttribute("aria-live", "polite");
      document.body.appendChild(caixaAvisos);
    }
    var t = document.createElement("div");
    t.className = "aviso";
    t.setAttribute("data-toast", "");
    var frase = document.createElement("span");
    frase.textContent = texto;
    t.appendChild(frase);
    var tempo = null;
    function fechar() {
      clearTimeout(tempo);
      t.classList.remove("aberto");
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 260);
    }
    function contar(ms) { clearTimeout(tempo); tempo = setTimeout(fechar, ms); }
    if (acao) {
      var b;
      if (acao.href) { b = document.createElement("a"); b.href = acao.href; }
      else {
        b = document.createElement("button");
        b.type = "button";
        b.addEventListener("click", function () { fechar(); acao.fazer(); });
      }
      b.className = "aviso-acao";
      b.textContent = acao.rotulo;
      t.appendChild(b);
    }
    var x = document.createElement("button");
    x.type = "button";
    x.className = "aviso-fechar";
    x.setAttribute("aria-label", "Fechar aviso");
    x.textContent = "\\u00d7";
    x.addEventListener("click", fechar);
    t.appendChild(x);
    caixaAvisos.appendChild(t);
    while (caixaAvisos.children.length > 2) caixaAvisos.removeChild(caixaAvisos.firstChild);
    requestAnimationFrame(function () { requestAnimationFrame(function () { t.classList.add("aberto"); }); });
    t.addEventListener("mouseenter", function () { clearTimeout(tempo); });
    t.addEventListener("focusin", function () { clearTimeout(tempo); });
    t.addEventListener("mouseleave", function () { contar(2500); });
    t.addEventListener("focusout", function () { contar(2500); });
    contar(acao ? 6000 : 3500);
    return fechar;
  }

  /* ---------- janela de decisao (modal) ----------
     Para tudo ate a pessoa escolher. O botao que nao apaga nada vem com o
     foco, Esc e clique fora contam como "nao". */
  function perguntar(o) {
    return new Promise(function (resolver) {
      var d = document.createElement("dialog");
      if (typeof d.showModal !== "function") { resolver(true); return; }
      d.className = "modal";
      d.setAttribute("aria-labelledby", "modal-titulo");
      d.setAttribute("aria-describedby", "modal-texto");
      d.setAttribute("data-modal", "");
      d.innerHTML = '<div class="modal-miolo"><h2 id="modal-titulo"></h2><p id="modal-texto"></p>' +
        '<div class="modal-acoes"><button type="button" class="botao vazado" data-nao></button>' +
        '<button type="button" class="botao" data-sim></button></div></div>';
      d.querySelector("h2").textContent = o.titulo;
      d.querySelector("p").textContent = o.texto || "";
      d.querySelector("[data-nao]").textContent = o.nao || "Cancelar";
      d.querySelector("[data-sim]").textContent = o.sim || "Confirmar";
      var respondeu = false;
      function acabar(r) {
        if (respondeu) return;
        respondeu = true;
        d.classList.add("fechando");
        setTimeout(function () { d.close(); if (d.parentNode) d.parentNode.removeChild(d); resolver(r); }, 140);
      }
      d.querySelector("[data-nao]").addEventListener("click", function () { acabar(false); });
      d.querySelector("[data-sim]").addEventListener("click", function () { acabar(true); });
      d.addEventListener("cancel", function (e) { e.preventDefault(); acabar(false); });
      d.addEventListener("click", function (e) { if (e.target === d) acabar(false); });
      document.body.appendChild(d);
      d.showModal();
      d.querySelector("[data-nao]").focus();
    });
  }

  /* ---------- a lupa do cabecalho ---------- */
  /* A busca fica guardada numa gaveta embaixo da barra. A lupa abre e fecha;
     ao abrir, o cursor ja vai para o campo. Esc fecha e devolve o foco. */
  var lupa = document.querySelector("[data-abre-busca]");
  var gaveta = document.getElementById("gaveta-busca");
  if (lupa && gaveta) {
    var mostrarGaveta = function (abrir) {
      if (abrir) gaveta.removeAttribute("hidden"); else gaveta.setAttribute("hidden", "");
      lupa.setAttribute("aria-expanded", abrir ? "true" : "false");
    };
    lupa.addEventListener("click", function () {
      var abrir = gaveta.hasAttribute("hidden");
      mostrarGaveta(abrir);
      if (abrir) { var c = gaveta.querySelector("input"); if (c) c.focus(); }
    });
    gaveta.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { mostrarGaveta(false); lupa.focus(); }
    });
  }
  /* Fora da vitrine nao ha o que filtrar ali mesmo: buscar leva de volta
     para a vitrine, ja com a busca feita. */
  var campoLink = document.querySelector("[data-busca-link]");
  if (campoLink) {
    campoLink.addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return;
      e.preventDefault();
      var termo = campoLink.value.trim();
      var destino = campoLink.getAttribute("data-base") || "/";
      location.href = destino + (termo ? "?busca=" + encodeURIComponent(termo) : "");
    });
  }

  /* ---------- vitrine: busca e categorias ---------- */
  if (DADOS.pagina === "loja") {
    var campoBusca = document.querySelector("[data-busca]");
    var area = document.querySelector("[data-resultado]");
    var filtro = { busca: campoBusca ? campoBusca.value.trim() : "", categoria: "", ofertas: false };
    var marcado = document.querySelector('.chip[data-categoria][aria-pressed="true"]');
    if (marcado) {
      filtro.categoria = marcado.getAttribute("data-categoria") || "";
      filtro.ofertas = marcado.getAttribute("data-ofertas") === "1";
    }
    var espera = null;
    var pedidoAtual = 0;
    var levarAoResultado = false;

    /* Cada resultado fica guardado enquanto a pagina esta aberta: voltar para
       um topico ja visto e na hora. O que esta na tela ao abrir ja conta. */
    function consulta(f) {
      var q = new URLSearchParams();
      if (f.busca) q.set("busca", f.busca);
      if (f.categoria) q.set("categoria", f.categoria);
      if (f.ofertas) q.set("ofertas", "1");
      return q.toString();
    }
    var memoria = {};
    memoria[consulta(filtro)] = Promise.resolve({ ok: true, html: area.innerHTML });
    function pedir(qs) {
      if (!memoria[qs]) {
        memoria[qs] = fetch(BASE + "/api/vitrine?" + qs, { headers: { accept: "application/json" } })
          .then(function (r) { if (!r.ok) throw new Error("falhou " + r.status); return r.json(); })
          .catch(function (e) { delete memoria[qs]; throw e; });
      }
      return memoria[qs];
    }
    /* O esqueleto: cartoes cinza no formato dos de verdade, para a espera nao
       virar tela vazia. So aparece se a resposta passar de um instante. */
    function esqueleto() {
      var n = Math.max(2, Math.min(8, document.querySelectorAll("[data-grade] .cartao").length || 4));
      var html = '<p class="contagem"><span class="esqueleto esq-texto"></span></p><ul class="grade" aria-hidden="true">';
      for (var i = 0; i < n; i++) {
        html += '<li class="cartao esqueleto-cartao"><div class="esqueleto esq-foto"></div><div class="cartao-texto">' +
          '<span class="esqueleto esq-linha"></span><span class="esqueleto esq-linha curta"></span>' +
          '<span class="esqueleto esq-linha preco"></span></div></li>';
      }
      return html + "</ul>";
    }

    function buscar() {
      var meu = ++pedidoAtual;
      var qs = consulta(filtro);
      area.setAttribute("aria-busy", "true");
      var atraso = setTimeout(function () { if (meu === pedidoAtual) area.innerHTML = esqueleto(); }, 120);
      pedir(qs)
        .then(function (d) {
          clearTimeout(atraso);
          if (meu !== pedidoAtual) return;
          area.innerHTML = d.html || "";
          area.removeAttribute("aria-busy");
          /* na loja com endereco proprio a base e vazia; sem a barra, "" deixaria
             o endereco antigo (?ofertas=1) parado na barra do navegador */
          var url = (BASE || "/") + (qs ? "?" + qs : "");
          history.replaceState(null, "", url);
          if (levarAoResultado) {
            levarAoResultado = false;
            var barra = document.querySelector(".topo");
            var alto = barra ? barra.getBoundingClientRect().height : 0;
            var onde = area.getBoundingClientRect().top;
            /* so rola se o resultado estiver escondido embaixo da foto */
            if (onde > innerHeight * 0.6 || onde < alto) {
              var reduzir = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
              window.scrollTo({ top: onde + scrollY - alto - 8, behavior: reduzir ? "auto" : "smooth" });
            }
          }
        })
        .catch(function () {
          clearTimeout(atraso);
          if (meu !== pedidoAtual) return;
          area.removeAttribute("aria-busy");
          area.innerHTML = '<div class="vazio"><h2>Não deu para carregar agora</h2>' +
            '<p>Confira a internet e tente de novo.</p><p><button type="button" class="botao vazado" data-tentar>Tentar de novo</button></p></div>';
          var tentar = area.querySelector("[data-tentar]");
          if (tentar) tentar.addEventListener("click", buscar);
        });
    }

    if (campoBusca) {
      campoBusca.addEventListener("input", function () {
        filtro.busca = campoBusca.value.trim();
        clearTimeout(espera);
        espera = setTimeout(buscar, 280);
      });
    }
    Array.prototype.forEach.call(document.querySelectorAll(".chip[data-categoria]"), function (chip) {
      /* o topico reage antes do clique: ao passar o mouse, ao focar ou ao
         encostar o dedo, o resultado ja comeca a vir */
      function adiantar() {
        pedir(consulta({ busca: filtro.busca, categoria: chip.getAttribute("data-categoria") || "",
          ofertas: chip.getAttribute("data-ofertas") === "1" })).catch(function () {});
      }
      chip.addEventListener("pointerenter", adiantar);
      chip.addEventListener("focus", adiantar);
      chip.addEventListener("touchstart", adiantar, { passive: true });
      chip.addEventListener("click", function () {
        filtro.categoria = chip.getAttribute("data-categoria") || "";
        filtro.ofertas = chip.getAttribute("data-ofertas") === "1";
        Array.prototype.forEach.call(document.querySelectorAll(".chip[data-categoria]"), function (c) {
          c.setAttribute("aria-pressed", c === chip ? "true" : "false");
        });
        levarAoResultado = true;
        buscar();
      });
    });
  }

  /* ---------- página do produto ---------- */
  if (DADOS.pagina === "produto") {
    var P = DADOS.produto;
    var escolhido = { cor: "", tamanho: "" };

    var miniaturas = Array.prototype.slice.call(document.querySelectorAll("[data-ver-foto]"));
    function verFoto(i) {
      var principal = document.querySelector("[data-foto-principal]");
      if (principal) principal.src = BASE + "/imagem/" + P.id + "/" + i;
      miniaturas.forEach(function (o) {
        o.setAttribute("aria-current", o.getAttribute("data-ver-foto") === String(i) ? "true" : "false");
      });
    }
    miniaturas.forEach(function (b) {
      b.addEventListener("click", function () { verFoto(b.getAttribute("data-ver-foto")); });
    });

    /* Ao tocar numa cor, a foto grande vira a foto daquela cor e as
       miniaturas de outras cores saem da fila. Fotos sem cor marcada valem
       para todas. Se a loja nao marcou nenhuma foto, nada muda. */
    var coresDasFotos = (P.fotos_cor || []).map(chaveDaCor);
    var temFotoMarcada = coresDasFotos.some(function (c) { return !!c; });
    function indiceDaCor(cor) {
      var quero = chaveDaCor(cor), n = Number(P.fotos) || coresDasFotos.length, i;
      if (!quero || !n) return 0;
      for (i = 0; i < n; i++) if (coresDasFotos[i] === quero) return i;
      for (i = 0; i < n; i++) if (!coresDasFotos[i]) return i;
      return 0;
    }
    function fotosDaCorEscolhida() {
      if (!temFotoMarcada) return;
      var quero = chaveDaCor(escolhido.cor), vistas = 0;
      miniaturas.forEach(function (b) {
        var cor = b.getAttribute("data-cor-da-foto") || "";
        var mostra = !quero || !cor || cor === quero;
        if (b.parentNode) b.parentNode.hidden = !mostra;
        if (mostra) vistas++;
      });
      var fila = document.querySelector(".miniaturas");
      if (fila) fila.hidden = vistas < 2;
      verFoto(indiceDaCor(escolhido.cor));
    }

    function variacaoEscolhida() {
      if (!P.variacoes || !P.variacoes.length) return null;
      return P.variacoes.filter(function (v) {
        return (!escolhido.cor || v.cor === escolhido.cor) && (!escolhido.tamanho || v.tamanho === escolhido.tamanho);
      })[0] || null;
    }
    function ajustarDisponiveis() {
      Array.prototype.forEach.call(document.querySelectorAll('[data-grupo] .opcao'), function (op) {
        var grupo = op.parentNode.getAttribute("data-grupo");
        var valor = op.getAttribute("data-valor");
        var combina = (P.variacoes || []).filter(function (v) {
          if (grupo === "cor") return v.cor === valor && (!escolhido.tamanho || v.tamanho === escolhido.tamanho);
          return v.tamanho === valor && (!escolhido.cor || v.cor === escolhido.cor);
        });
        /* Quem diz se a peca pode ser vendida e o campo "disponivel", que vem
           pronto do servidor. A quantidade so aparece quando a loja escolhe
           mostrar o estoque, entao ela nunca pode ser a unica resposta. */
        var temAlgum = combina.some(function (v) {
          if (typeof v.disponivel === "boolean") return v.disponivel;
          var q = v.quantidade_disponivel != null ? v.quantidade_disponivel : v.quantidade;
          return q == null || Number(q) > 0;
        });
        op.disabled = combina.length > 0 && !temAlgum;
      });
    }

    /* Quantas pecas tem. A mesma conta de paginas.js (pecasDisponiveis e
       textoDasPecas). Quando a loja nao ligou a quantidade no CRM, o numero
       vem vazio e nada aparece. */
    var caixaPecas = document.querySelector("[data-estoque]");
    function contarPecas(q) {
      if (q == null || q === "") return null;
      var n = Number(q);
      return isFinite(n) ? Math.max(0, Math.floor(n)) : null;
    }
    function pecasDisponiveis(escolha) {
      var lista = P.variacoes || [];
      if (!lista.length) return contarPecas(P.quantidade_disponivel);
      var juntas = lista.filter(function (v) {
        return (!escolha.cor || v.cor === escolha.cor) && (!escolha.tamanho || v.tamanho === escolha.tamanho);
      });
      if (!juntas.length) return null;
      var soma = 0;
      for (var i = 0; i < juntas.length; i++) {
        var n = contarPecas(juntas[i].quantidade_disponivel);
        if (n == null) return null;
        soma += n;
      }
      return soma;
    }
    function textoDasPecas(n, escolha) {
      if (n == null) return "";
      var quanto = n <= 0 ? "esgotado" : n === 1 ? "1 peça disponível" : n + " peças disponíveis";
      var qual = [escolha.cor || "", escolha.tamanho ? (escolha.cor ? "tamanho " : "Tamanho ") + escolha.tamanho : ""]
        .filter(Boolean).join(", ");
      if (!qual) return n <= 0 ? "" : quanto;
      return qual + ": " + quanto;
    }
    /* O limite do campo Quantidade so vale quando ja da para saber qual peca
       e: produto sem cor e tamanho, ou cor e tamanho escolhidos. */
    function limiteDaQuantidade() {
      var lista = P.variacoes || [];
      var faltaCor = lista.some(function (v) { return v.cor; }) && !escolhido.cor;
      var faltaTam = lista.some(function (v) { return v.tamanho; }) && !escolhido.tamanho;
      if (faltaCor || faltaTam) return null;
      var n = pecasDisponiveis(escolhido);
      return n != null && n > 0 ? n : null;
    }
    function pintarPecas() {
      if (caixaPecas) {
        var texto = textoDasPecas(pecasDisponiveis(escolhido), escolhido);
        caixaPecas.textContent = texto;
        caixaPecas.hidden = !texto;
      }
      ajustarQtd();
    }
    Array.prototype.forEach.call(document.querySelectorAll("[data-grupo]"), function (grupo) {
      var qual = grupo.getAttribute("data-grupo");
      Array.prototype.forEach.call(grupo.querySelectorAll(".opcao"), function (op) {
        op.addEventListener("click", function () {
          var valor = op.getAttribute("data-valor");
          escolhido[qual] = escolhido[qual] === valor ? "" : valor;
          Array.prototype.forEach.call(grupo.querySelectorAll(".opcao"), function (o) {
            o.setAttribute("aria-pressed", o.getAttribute("data-valor") === escolhido[qual] ? "true" : "false");
          });
          ajustarDisponiveis();
          pintarPecas();
          if (qual === "cor") fotosDaCorEscolhida();
          recado("");
        });
      });
    });
    ajustarDisponiveis();

    var campoQtd = document.querySelector("[data-quantidade]");
    var bMenos = document.querySelector("[data-menos]");
    var bMais = document.querySelector("[data-mais]");
    /* no 1 o "menos" fica apagado: menos que uma peca nao existe. Quando a
       loja mostra a quantidade, o "mais" para no que tem da peca escolhida. */
    function ajustarQtd() {
      if (!campoQtd) return;
      var limite = limiteDaQuantidade();
      var n = Math.max(1, parseInt(campoQtd.value, 10) || 1);
      if (limite != null && n > limite) n = limite;
      if (String(n) !== campoQtd.value) campoQtd.value = String(n);
      if (limite != null) campoQtd.max = String(limite); else campoQtd.removeAttribute("max");
      if (bMenos) bMenos.disabled = n <= 1;
      if (bMais) bMais.disabled = limite != null && n >= limite;
    }
    function mexerQtd(passo) {
      campoQtd.value = String(Math.max(1, (parseInt(campoQtd.value, 10) || 1) + passo));
      ajustarQtd();
    }
    if (bMenos) bMenos.addEventListener("click", function () { mexerQtd(-1); });
    if (bMais) bMais.addEventListener("click", function () { mexerQtd(1); });
    if (campoQtd) campoQtd.addEventListener("change", ajustarQtd);
    pintarPecas();

    var bGuardar = document.querySelector("[data-guardar]");
    if (bGuardar) bGuardar.addEventListener("click", function () {
      var cores = (P.variacoes || []).filter(function (v) { return v.cor; }).length;
      var tams = (P.variacoes || []).filter(function (v) { return v.tamanho; }).length;
      if (cores && !escolhido.cor) { recado("Escolha a cor para continuar."); return; }
      if (tams && !escolhido.tamanho) { recado("Escolha o tamanho para continuar."); return; }
      var v = variacaoEscolhida();
      var quantidade = Math.max(1, parseInt(campoQtd ? campoQtd.value : "1", 10) || 1);
      var sacola = lerSacola();
      var chave = v ? v.chave : "";
      var jaTem = sacola.filter(function (i) { return i.produto_id === P.id && (i.variacao || "") === chave; })[0];
      if (jaTem) { jaTem.quantidade = (Number(jaTem.quantidade) || 0) + quantidade; }
      else { sacola.push({ produto_id: P.id, variacao: chave, quantidade: quantidade }); }
      gravarSacola(sacola);
      recado("");
      var qual = [P.nome, v ? [v.cor, v.tamanho].filter(Boolean).join(" · ") : ""].filter(Boolean).join(" · ");
      avisar((qual || "A peça") + " foi para a sacola.", { rotulo: "Ver sacola", href: BASE + "/sacola" });
    });
  }

  /* ---------- sacola ---------- */
  if (DADOS.pagina === "sacola") {
    var lista = document.querySelector("[data-itens]");
    var vazia = document.querySelector("[data-sacola-vazia]");
    var resumo = document.querySelector("[data-resumo]");

    function pintar(resposta) {
      var itens = (resposta && resposta.itens) || [];
      lista.removeAttribute("aria-busy");
      if (!itens.length) {
        lista.innerHTML = "";
        vazia.removeAttribute("hidden");
        resumo.setAttribute("hidden", "");
        return;
      }
      vazia.setAttribute("hidden", "");
      resumo.removeAttribute("hidden");
      lista.innerHTML = itens.map(function (i) {
        var detalhe = esc([i.cor, i.tamanho].filter(Boolean).join(" · "));
        var foto = i.tem_foto
          ? '<img src="' + esc(fotoDaCor(i.produto_id, i.cor)) + '" alt="" width="80" height="100" loading="lazy" decoding="async">'
          : "";
        /* produto e variacao em atributos separados: a variacao "preto|32"
           ja tem barra dentro, e juntar tudo com barra perdia a peca */
        return '<li class="item" data-item data-produto="' + esc(i.produto_id) + '" data-variacao="' + esc(i.variacao || "") +
          '" data-rotulo="' + esc([i.nome, [i.cor, i.tamanho].filter(Boolean).join(" · ")].filter(Boolean).join(" · ")) + '">' +
          '<div class="foto">' + foto + "</div>" +
          "<div>" +
            "<h3>" + esc(i.nome) + "</h3>" +
            (detalhe ? '<p class="variacao">' + detalhe + "</p>" : "") +
            (i.aviso ? '<p class="recado">' + esc(i.aviso) + "</p>" : "") +
            '<div class="linha-fim">' +
              '<div class="quantidade">' +
                '<button type="button" data-passo="-1" aria-label="' + (Number(i.quantidade) <= 1 ? "Tirar da sacola" : "Diminuir") + '">\\u2212</button>' +
                '<input type="number" min="1" value="' + esc(i.quantidade) + '" data-qtd inputmode="numeric" aria-label="Quantidade de ' + esc(i.nome) + '">' +
                '<button type="button" data-passo="1" aria-label="Aumentar">+</button>' +
              "</div>" +
              "<span>" + (i.exibir_preco ? dinheiro(i.subtotal) : "Sob consulta") + "</span>" +
              '<button type="button" class="tirar">Tirar da sacola</button>' +
            "</div>" +
          "</div>" +
        "</li>";
      }).join("");
      var qtdTotal = itens.reduce(function (s, i) { return s + Number(i.quantidade); }, 0);
      document.querySelector("[data-soma-itens]").textContent = String(qtdTotal);
      document.querySelector("[data-soma-total]").textContent = dinheiro(resposta.total);
      if (resposta.aviso_geral) recado(resposta.aviso_geral); else recado("");
    }

    function conferir() {
      var sacola = lerSacola();
      if (!sacola.length) { pintar({ itens: [], total: 0 }); return Promise.resolve(); }
      lista.setAttribute("aria-busy", "true");
      return fetch(BASE + "/api/sacola", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ itens: sacola })
      }).then(function (r) { return r.json(); }).then(function (d) {
        if (!d.ok) { recado(d.mensagem || "Não consegui conferir a sacola agora."); return; }
        /* o servidor manda de volta a sacola já corrigida: some o que saiu do ar */
        var corrigida = d.itens.map(function (i) {
          return { produto_id: i.produto_id, variacao: i.variacao || "", quantidade: i.quantidade };
        });
        gravarSacola(corrigida);
        pintar(d);
      }).catch(function () {
        lista.removeAttribute("aria-busy");
        recado("Não consegui conferir a sacola agora. Tente de novo.");
      });
    }

    function acharNaSacola(li) {
      var sacola = lerSacola();
      var produto = li.getAttribute("data-produto");
      var variacao = li.getAttribute("data-variacao") || "";
      var pos = -1;
      sacola.forEach(function (i, k) { if (pos < 0 && i.produto_id === produto && (i.variacao || "") === variacao) pos = k; });
      return { sacola: sacola, pos: pos, item: pos >= 0 ? sacola[pos] : null };
    }

    /* tirar pede confirmacao; depois de tirar, o aviso oferece desfazer */
    function tirar(li) {
      var nome = li.getAttribute("data-rotulo") || "a peça";
      perguntar({ titulo: "Tirar da sacola?", texto: nome + " vai sair da sua sacola.", sim: "Tirar", nao: "Manter" })
        .then(function (sim) {
          if (!sim) return;
          var a = acharNaSacola(li);
          if (!a.item) return;
          var tirado = a.item;
          a.sacola.splice(a.pos, 1);
          gravarSacola(a.sacola);
          conferir();
          avisar(nome + " saiu da sacola.", { rotulo: "Desfazer", fazer: function () {
            var agora = lerSacola();
            agora.splice(Math.min(a.pos, agora.length), 0, tirado);
            gravarSacola(agora);
            conferir();
            avisar(nome + " voltou para a sacola.");
          } });
        });
    }

    lista.addEventListener("click", function (ev) {
      var botao = ev.target.closest ? ev.target.closest("button") : null;
      var li = ev.target.closest ? ev.target.closest("[data-item]") : null;
      if (!botao || !li) return;
      var a = acharNaSacola(li);
      if (!a.item) return;
      if (botao.classList.contains("tirar")) { tirar(li); return; }
      var passo = Number(botao.getAttribute("data-passo") || 0);
      if (!passo) return;
      var atual = Number(a.item.quantidade) || 1;
      /* no 1, o "menos" vira a pergunta de tirar, em vez de nao fazer nada */
      if (passo < 0 && atual <= 1) { tirar(li); return; }
      a.item.quantidade = Math.max(1, atual + passo);
      gravarSacola(a.sacola);
      conferir();
    });
    lista.addEventListener("change", function (ev) {
      if (!ev.target.hasAttribute || !ev.target.hasAttribute("data-qtd")) return;
      var li = ev.target.closest("[data-item]");
      if (!li) return;
      var a = acharNaSacola(li);
      if (!a.item) return;
      a.item.quantidade = Math.max(1, parseInt(ev.target.value, 10) || 1);
      gravarSacola(a.sacola);
      conferir();
    });

    /* Uma chave sorteada para cada sacola. Apertar de novo com a mesma sacola
       manda a mesma chave, e o pedido nao duplica; outra sacola, outra chave. */
    var CHAVE_PEDIDO = CHAVE + ":pedido";
    function chaveDaSacola(sacola) {
      var foto = JSON.stringify(sacola);
      try {
        var guardada = JSON.parse(localStorage.getItem(CHAVE_PEDIDO) || "null");
        if (guardada && guardada.sacola === foto && /^[A-Za-z0-9]{16,40}$/.test(guardada.chave || "")) return guardada.chave;
      } catch (e) {}
      var bytes = new Uint8Array(12);
      try { crypto.getRandomValues(bytes); } catch (e) {
        for (var i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      }
      var nova = Array.prototype.map.call(bytes, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
      try { localStorage.setItem(CHAVE_PEDIDO, JSON.stringify({ sacola: foto, chave: nova })); } catch (e) {}
      return nova;
    }

    var bFinalizar = document.querySelector("[data-finalizar]");
    if (bFinalizar) bFinalizar.addEventListener("click", function () {
      var sacola = lerSacola();
      if (!sacola.length) { recado("Sua sacola está vazia."); return; }
      bFinalizar.disabled = true;
      var antes = bFinalizar.textContent;
      bFinalizar.textContent = "Preparando o pedido...";
      fetch(BASE + "/api/finalizar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        /* a sacola nao pede nome nem observacao: a loja ja ve quem e pelo
           numero do WhatsApp, e o resto se combina na conversa */
        body: JSON.stringify({ itens: sacola, chave: chaveDaSacola(sacola) })
      }).then(function (r) { return r.json(); }).then(function (d) {
        bFinalizar.disabled = false;
        bFinalizar.textContent = antes;
        if (!d.ok || !d.url_whatsapp) { recado(d.mensagem || "Não consegui montar o pedido agora."); conferir(); return; }
        try { localStorage.removeItem(CHAVE); localStorage.removeItem(CHAVE_PEDIDO); } catch (e) {}
        pintarContador();
        window.location.href = d.url_whatsapp;
      }).catch(function () {
        bFinalizar.disabled = false;
        bFinalizar.textContent = antes;
        recado("Não consegui montar o pedido agora. Tente de novo.");
      });
    });

    conferir();
  }
})();
`;
