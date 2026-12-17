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
    var filtro = { busca: campoBusca ? campoBusca.value : "", categoria: "" };
    var marcado = document.querySelector('.chip[data-categoria][aria-pressed="true"]');
    if (marcado) filtro.categoria = marcado.getAttribute("data-categoria") || "";
    var espera = null;
    var pedidoAtual = 0;
    var levarAoResultado = false;

    function buscar() {
      var meu = ++pedidoAtual;
      var q = new URLSearchParams();
      if (filtro.busca) q.set("busca", filtro.busca);
      if (filtro.categoria) q.set("categoria", filtro.categoria);
      area.setAttribute("aria-busy", "true");
      fetch(BASE + "/api/vitrine?" + q.toString(), { headers: { accept: "application/json" } })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (meu !== pedidoAtual) return;
          area.innerHTML = d.html || "";
          area.removeAttribute("aria-busy");
          var url = BASE + (q.toString() ? "?" + q.toString() : "");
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
          if (meu !== pedidoAtual) return;
          area.removeAttribute("aria-busy");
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
      chip.addEventListener("click", function () {
        filtro.categoria = chip.getAttribute("data-categoria") || "";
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

    Array.prototype.forEach.call(document.querySelectorAll("[data-ver-foto]"), function (b) {
      b.addEventListener("click", function () {
        var i = b.getAttribute("data-ver-foto");
        var principal = document.querySelector("[data-foto-principal]");
        if (principal) principal.src = BASE + "/imagem/" + P.id + "/" + i;
        Array.prototype.forEach.call(document.querySelectorAll("[data-ver-foto]"), function (o) {
          o.setAttribute("aria-current", o === b ? "true" : "false");
        });
      });
    });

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
          recado("");
        });
      });
    });
    ajustarDisponiveis();

    var campoQtd = document.querySelector("[data-quantidade]");
    function mexerQtd(passo) {
      var n = Math.max(1, (parseInt(campoQtd.value, 10) || 1) + passo);
      campoQtd.value = String(n);
    }
    var bMenos = document.querySelector("[data-menos]");
    var bMais = document.querySelector("[data-mais]");
    if (bMenos) bMenos.addEventListener("click", function () { mexerQtd(-1); });
    if (bMais) bMais.addEventListener("click", function () { mexerQtd(1); });
    if (campoQtd) campoQtd.addEventListener("change", function () {
      campoQtd.value = String(Math.max(1, parseInt(campoQtd.value, 10) || 1));
    });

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
      recado("Guardado na sacola. Pode continuar escolhendo ou ir para a sacola.");
    });
  }

  /* ---------- sacola ---------- */
  if (DADOS.pagina === "sacola") {
    var lista = document.querySelector("[data-itens]");
    var vazia = document.querySelector("[data-sacola-vazia]");
    var resumo = document.querySelector("[data-resumo]");

    function pintar(resposta) {
      var itens = (resposta && resposta.itens) || [];
      if (!itens.length) {
        lista.innerHTML = "";
        vazia.removeAttribute("hidden");
        resumo.setAttribute("hidden", "");
        return;
      }
      vazia.setAttribute("hidden", "");
      resumo.removeAttribute("hidden");
      lista.innerHTML = itens.map(function (i) {
        var detalhe = [i.cor, i.tamanho].filter(Boolean).join(" · ");
        var foto = i.tem_foto
          ? '<img src="' + BASE + "/imagem/" + i.produto_id + '/0" alt="" width="80" height="100" loading="lazy" decoding="async">'
          : "";
        return '<li class="item" data-item="' + i.produto_id + "|" + (i.variacao || "") + '">' +
          '<div class="foto">' + foto + "</div>" +
          "<div>" +
            "<h3>" + i.nome + "</h3>" +
            (detalhe ? '<p class="variacao">' + detalhe + "</p>" : "") +
            (i.aviso ? '<p class="recado">' + i.aviso + "</p>" : "") +
            '<div class="linha-fim">' +
              '<div class="quantidade">' +
                '<button type="button" data-passo="-1" aria-label="Diminuir">\\u2212</button>' +
                '<input type="number" min="1" value="' + i.quantidade + '" data-qtd inputmode="numeric" aria-label="Quantidade de ' + i.nome + '">' +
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
      }).catch(function () { recado("Não consegui conferir a sacola agora. Tente de novo."); });
    }

    lista.addEventListener("click", function (ev) {
      var li = ev.target.closest("[data-item]");
      if (!li) return;
      var partes = li.getAttribute("data-item").split("|");
      var sacola = lerSacola();
      var achado = sacola.filter(function (i) { return i.produto_id === partes[0] && (i.variacao || "") === (partes[1] || ""); })[0];
      if (!achado) return;
      if (ev.target.classList.contains("tirar")) {
        gravarSacola(sacola.filter(function (i) { return i !== achado; }));
        conferir();
        return;
      }
      var passo = ev.target.getAttribute && ev.target.getAttribute("data-passo");
      if (passo) {
        achado.quantidade = Math.max(1, (Number(achado.quantidade) || 1) + Number(passo));
        gravarSacola(sacola);
        conferir();
      }
    });
    lista.addEventListener("change", function (ev) {
      if (!ev.target.hasAttribute || !ev.target.hasAttribute("data-qtd")) return;
      var li = ev.target.closest("[data-item]");
      var partes = li.getAttribute("data-item").split("|");
      var sacola = lerSacola();
      var achado = sacola.filter(function (i) { return i.produto_id === partes[0] && (i.variacao || "") === (partes[1] || ""); })[0];
      if (!achado) return;
      achado.quantidade = Math.max(1, parseInt(ev.target.value, 10) || 1);
      gravarSacola(sacola);
      conferir();
    });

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
        body: JSON.stringify({
          itens: sacola,
          nome: (document.querySelector("[data-nome]") || {}).value || "",
          observacao: (document.querySelector("[data-observacao]") || {}).value || ""
        })
      }).then(function (r) { return r.json(); }).then(function (d) {
        bFinalizar.disabled = false;
        bFinalizar.textContent = antes;
        if (!d.ok || !d.url_whatsapp) { recado(d.mensagem || "Não consegui montar o pedido agora."); conferir(); return; }
        try { localStorage.removeItem(CHAVE); } catch (e) {}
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
