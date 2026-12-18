/* Remendos que o av-agenda-tema aplica em cima do av-fix-catalogo.js.
   Cada ancora tem que casar EXATAMENTE UMA VEZ, senao o worker devolve o
   original intacto e avisa no cabecalho x-av-remendo. */

const AJUDANTES = `
    /* ===== AV: o que o produto mostra no catalogo do site =====
       Os ajustes moram em catalogo.site, o mesmo campo que esta pagina ja
       salvava. Nao ha endpoint novo: entra junto no "catalogo_salvar". */
    const AV_SITE_PADRAO = { publicar: false, destaque: false, novidade: false,
        ordem: 0, exibir_preco: true, exibir_disponibilidade: true };

    function avSiteCampo(nome) { return document.getElementById("av-site-" + nome); }

    function avSiteParaCaixa(iso) {
        /* ISO com fuso -> o que o campo de data e hora do navegador espera, no
           horario de quem esta olhando. */
        if (!iso) return "";
        const d = new Date(iso);
        if (isNaN(d.getTime())) return "";
        const p = (n) => String(n).padStart(2, "0");
        return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) +
               "T" + p(d.getHours()) + ":" + p(d.getMinutes());
    }
    function avSiteParaBanco(valor) {
        /* O campo devolve hora local sem fuso. Mandar assim faz o servidor ler
           como se fosse hora dele, e a promocao acaba na hora errada. */
        if (!valor) return "";
        const d = new Date(valor);
        return isNaN(d.getTime()) ? "" : d.toISOString();
    }

    function avSiteMontar() {
        if (document.getElementById("av-site-secao")) return;
        const alvo = elements.variantSection;
        if (!alvo || !alvo.parentNode) return;
        const bloco = document.createElement("div");
        bloco.className = "full";
        bloco.id = "av-site-secao";
        bloco.style.cssText = "border-top:1px solid #e2e1db;margin-top:16px;padding-top:14px";
        bloco.innerHTML =
            '<style>#av-site-secao label.av-campo{display:flex;flex-direction:column;gap:5px;font-size:13px;color:#4a4943}' +
            '#av-site-secao label.av-linha{display:flex!important;flex-direction:row!important;align-items:center;gap:7px;width:auto;flex:0 0 auto;white-space:nowrap;font-size:13.5px;cursor:pointer;margin:0;text-transform:none;letter-spacing:normal}' +
            '#av-site-secao label.av-linha input{width:17px;height:17px;flex:0 0 auto;margin:0}' +
            '#av-site-secao label.av-campo input{width:100%;box-sizing:border-box;padding:7px 9px;border:1px solid #d6d4cc;border-radius:7px;font:inherit;font-size:14px;background:#fff}' +
            '#av-site-secao input[type=checkbox]{accent-color:#2b6e93;margin:0}' +
            '#av-site-detalhe{transition:opacity .15s}</style>' +
            '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:4px">' +
              '<strong style="font-size:14px">No catálogo do site</strong>' +
              '<label class="av-linha" style="font-size:14px">' +
                '<input type="checkbox" id="av-site-publicar" style="width:18px;height:18px">' +
                '<span>Mostrar este item no site</span>' +
              '</label>' +
            '</div>' +
            '<p id="av-site-recado" style="margin:0 0 12px;font-size:12.5px;color:#5b5a55"></p>' +
            '<div id="av-site-detalhe">' +
              '<div style="display:flex;flex-wrap:wrap;gap:14px 22px;margin-bottom:12px;font-size:13.5px">' +
                '<label class="av-linha"><input type="checkbox" id="av-site-destaque"> Destaque</label>' +
                '<label class="av-linha"><input type="checkbox" id="av-site-novidade"> Novidade</label>' +
                '<label class="av-linha"><input type="checkbox" id="av-site-exibir_preco"> Mostrar o preço</label>' +
                '<label class="av-linha"><input type="checkbox" id="av-site-exibir_disponibilidade"> Mostrar se tem em estoque</label>' +
              '</div>' +
              '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(235px,1fr));gap:12px">' +
                '<label class="av-campo">Ordem na vitrine<input type="number" id="av-site-ordem" min="0" step="1" inputmode="numeric"></label>' +
                '<label class="av-campo">Preço promocional<input type="number" id="av-site-preco_promocional" min="0" step="0.01" inputmode="decimal" placeholder="sem promoção"></label>' +
                '<label class="av-campo">A promoção começa<input type="datetime-local" id="av-site-promo_inicio"></label>' +
                '<label class="av-campo">A promoção acaba<input type="datetime-local" id="av-site-promo_fim"></label>' +
              '</div>' +
              '<p id="av-site-aviso" style="margin:10px 0 0;font-size:12.5px;color:#8a3b2f" hidden></p>' +
            '</div>';
        alvo.parentNode.insertBefore(bloco, alvo.nextSibling);

        const mexeu = () => avSiteConferir();
        ["publicar","destaque","novidade","exibir_preco","exibir_disponibilidade",
         "ordem","preco_promocional","promo_inicio","promo_fim"].forEach((n) => {
            const c = avSiteCampo(n);
            if (c) c.addEventListener("input", mexeu);
        });
    }

    function avSiteConferir() {
        const ligado = avSiteCampo("publicar");
        const detalhe = document.getElementById("av-site-detalhe");
        const recado = document.getElementById("av-site-recado");
        const aviso = document.getElementById("av-site-aviso");
        if (!ligado || !detalhe) return;
        detalhe.style.opacity = ligado.checked ? "1" : "0.45";
        detalhe.querySelectorAll("input").forEach((c) => { c.disabled = !ligado.checked; });
        if (recado) recado.textContent = ligado.checked
            ? "Preço e estoque vêm deste cadastro; o site não guarda cópia."
            : "Enquanto estiver desmarcado, este item não aparece no site.";
        if (aviso) {
            const promo = Number(avSiteCampo("preco_promocional") && avSiteCampo("preco_promocional").value);
            const cheio = Number(elements.price && elements.price.value);
            const inicio = avSiteCampo("promo_inicio") ? avSiteCampo("promo_inicio").value : "";
            const fim = avSiteCampo("promo_fim") ? avSiteCampo("promo_fim").value : "";
            let texto = "";
            if (promo > 0 && cheio > 0 && promo >= cheio) texto = "O preço promocional não está abaixo do preço normal, então o site vai mostrar o preço normal.";
            else if (inicio && fim && new Date(fim) <= new Date(inicio)) texto = "A promoção acaba antes de começar.";
            else if (promo > 0 && !fim) texto = "Sem data para acabar, a promoção fica no ar até alguém tirar.";
            aviso.textContent = texto;
            aviso.hidden = !texto;
        }
    }

    function avSiteLer(produto) {
        avSiteMontar();
        const s = (produto && produto.site && typeof produto.site === "object") ? produto.site : {};
        const b = (chave) => {
            const v = s[chave];
            if (v === true || v === false) return v;
            if (typeof v === "string" && v !== "") return v === "true" || v === "t" || v === "1";
            return AV_SITE_PADRAO[chave];
        };
        const por = (nome, valor) => { const c = avSiteCampo(nome); if (c) c.value = valor; };
        const marca = (nome, valor) => { const c = avSiteCampo(nome); if (c) c.checked = valor; };
        marca("publicar", b("publicar"));
        marca("destaque", b("destaque"));
        marca("novidade", b("novidade"));
        marca("exibir_preco", b("exibir_preco"));
        marca("exibir_disponibilidade", b("exibir_disponibilidade"));
        por("ordem", Number(s.ordem || 0));
        por("preco_promocional", (s.preco_promocional === null || s.preco_promocional === undefined || s.preco_promocional === "") ? "" : Number(s.preco_promocional));
        por("promo_inicio", avSiteParaCaixa(s.promo_inicio));
        por("promo_fim", avSiteParaCaixa(s.promo_fim));
        avSiteConferir();
    }

    function avSiteEscrever() {
        /* Sem a secao na tela (modal nunca aberto), devolve o que ja estava
           gravado em vez de inventar: salvar nao pode apagar ajuste do site. */
        if (!document.getElementById("av-site-secao")) {
            const atual = editingId ? products.find((p) => p.id === editingId) : null;
            return (atual && atual.site && typeof atual.site === "object") ? atual.site : {};
        }
        const lido = (nome) => { const c = avSiteCampo(nome); return c ? c.value : ""; };
        const marcado = (nome) => { const c = avSiteCampo(nome); return Boolean(c && c.checked); };
        const promo = lido("preco_promocional");
        return {
            publicar: marcado("publicar"),
            destaque: marcado("destaque"),
            novidade: marcado("novidade"),
            exibir_preco: marcado("exibir_preco"),
            exibir_disponibilidade: marcado("exibir_disponibilidade"),
            ordem: Math.max(0, Math.trunc(Number(lido("ordem") || 0)) || 0),
            preco_promocional: (promo === "" || !(Number(promo) >= 0)) ? "" : Number(promo).toFixed(2),
            promo_inicio: avSiteParaBanco(lido("promo_inicio")),
            promo_fim: avSiteParaBanco(lido("promo_fim"))
        };
    }

    function avSiteSelo(produto) {
        const s = (produto && produto.site && typeof produto.site === "object") ? produto.site : {};
        const no = s.publicar === true || s.publicar === "true" || s.publicar === "t";
        const partes = [];
        if (no) {
            partes.push('<span style="background:#d4edfb;color:#1f3746;border-radius:999px;padding:3px 10px">No site</span>');
            if (s.destaque === true) partes.push('<span style="color:#5b5a55">destaque</span>');
            if (s.novidade === true) partes.push('<span style="color:#5b5a55">novidade</span>');
            const p = Number(s.preco_promocional);
            if (p > 0 && p < Number(produto.preco || 0)) partes.push('<span style="color:#5b5a55">promoção</span>');
        } else {
            partes.push('<span style="color:#8a8982">Fora do site</span>');
        }
        return '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;margin-top:8px">' + partes.join("") + '</div>';
    }

    /* ===== AV: edicao rapida no card =====
       Dois botoes em cada item da lista: por em promocao sem abrir o cadastro
       inteiro, e abrir a peca no site. A promocao salva pelo mesmo
       "catalogo_salvar" de sempre, que por regra do servidor nunca mexe em
       quantidade. O link do site passa por /ir/<empresa>/<produto>, porque
       esta pagina conhece a empresa, nao o apelido da loja. */
    const AV_SITE_ENDERECO = "https://catalogo.avtecnologias.com.br";

    function avRapidoSite(produto) {
        const s = (produto && produto.site && typeof produto.site === "object") ? produto.site : {};
        return { s: s, publicado: s.publicar === true || s.publicar === "true" || s.publicar === "t" };
    }

    function avRapidoBotoes(produto) {
        const info = avRapidoSite(produto);
        const id = escapeHTML(String(produto.id || ""));
        const fora = [];
        if (adminLocal) {
            const tem = Number(info.s.preco_promocional) > 0;
            fora.push('<button class="secondary" type="button" data-action="av-promo" data-id="' + id + '">' +
                (tem ? "Promoção" : "Pôr em promoção") + "</button>");
        }
        if (info.publicado) {
            const endereco = AV_SITE_ENDERECO + "/ir/" + encodeURIComponent(empresaId) + "/" + encodeURIComponent(String(produto.id || ""));
            fora.push('<a class="secondary" href="' + escapeHTML(endereco) + '" target="_blank" rel="noopener"' +
                ' style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none">Ver no site</a>');
        } else {
            fora.push('<button class="secondary" type="button" data-action="av-fora" data-id="' + id + '">Ver no site</button>');
        }
        return fora.join("\\n                    ");
    }

    function avRapidoFechar() {
        document.querySelectorAll(".av-promo-caixa").forEach(function (c) {
            if (c.parentNode) c.parentNode.removeChild(c);
        });
    }

    function avRapidoCampo(nome, rotulo, tipo, valor) {
        const l = document.createElement("label");
        l.style.cssText = "display:flex;flex-direction:column;gap:4px;font-size:12px;color:#4a4943;text-transform:none;letter-spacing:normal;margin:0";
        const t = document.createElement("span");
        t.textContent = rotulo;
        const i = document.createElement("input");
        i.type = tipo;
        i.value = valor || "";
        i.setAttribute("data-campo", nome);
        i.style.cssText = "min-height:34px;font-size:13px;width:100%";
        if (tipo === "number") { i.step = "0.01"; i.min = "0"; i.placeholder = "sem promoção"; }
        l.appendChild(t);
        l.appendChild(i);
        return l;
    }

    function avRapidoAviso(caixa, produto) {
        const aviso = caixa.querySelector(".av-promo-aviso");
        if (!aviso) return;
        const ler = function (n) { const e = caixa.querySelector('[data-campo="' + n + '"]'); return e ? e.value : ""; };
        const promo = Number(ler("preco"));
        const cheio = Number(produto.preco || 0);
        const inicio = ler("inicio");
        const fim = ler("fim");
        let texto = "";
        /* Do mais grave para o menos: de nada adianta avisar da data se o item
           nem aparece no site. */
        if (promo > 0 && !avRapidoSite(produto).publicado) texto = "Este item está fora do site, então a promoção não vai aparecer para ninguém.";
        else if (promo > 0 && cheio > 0 && promo >= cheio) texto = "Esse valor não está abaixo do preço normal, então o site vai mostrar o preço normal.";
        else if (inicio && fim && new Date(fim) <= new Date(inicio)) texto = "A promoção acaba antes de começar.";
        else if (promo > 0 && !fim) texto = "Sem data para acabar, a promoção fica no ar até alguém tirar.";
        aviso.textContent = texto;
        aviso.hidden = !texto;
    }

    function avRapidoBotao(texto, classe, aoClicar) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = classe;
        b.textContent = texto;
        b.style.cssText = "min-height:34px;padding:5px 12px;font-size:13px;width:auto";
        b.addEventListener("click", aoClicar);
        return b;
    }

    function avRapidoAbrir(card, produto) {
        const jaEstava = card.querySelector(".av-promo-caixa");
        avRapidoFechar();
        if (jaEstava) return;

        const info = avRapidoSite(produto);
        const s = info.s;
        const caixa = document.createElement("div");
        caixa.className = "av-promo-caixa";
        caixa.style.cssText = "border-top:1px solid #e2e1db;margin-top:10px;padding-top:10px;display:flex;flex-direction:column;gap:9px";

        const titulo = document.createElement("div");
        titulo.textContent = "Promoção de " + produto.nome;
        titulo.style.cssText = "font-size:13px;font-weight:600;color:#20201e";
        caixa.appendChild(titulo);

        const linha = document.createElement("div");
        linha.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:9px";
        linha.appendChild(avRapidoCampo("preco", "De " + money(produto.preco) + " por", "number",
            Number(s.preco_promocional) > 0 ? String(Number(s.preco_promocional).toFixed(2)) : ""));
        linha.appendChild(avRapidoCampo("inicio", "Começa", "datetime-local", avSiteParaCaixa(s.promo_inicio)));
        linha.appendChild(avRapidoCampo("fim", "Acaba", "datetime-local", avSiteParaCaixa(s.promo_fim)));
        caixa.appendChild(linha);

        const aviso = document.createElement("p");
        aviso.className = "av-promo-aviso";
        aviso.hidden = true;
        aviso.style.cssText = "margin:0;font-size:12px;color:#8a5a00";
        caixa.appendChild(aviso);

        const barra = document.createElement("div");
        barra.style.cssText = "display:flex;gap:8px;flex-wrap:wrap";
        barra.appendChild(avRapidoBotao("Salvar promoção", "primary", function () { avRapidoSalvar(card, produto); }));
        if (Number(s.preco_promocional) > 0) {
            barra.appendChild(avRapidoBotao("Tirar promoção", "danger", function () { avRapidoTirar(produto); }));
        }
        barra.appendChild(avRapidoBotao("Fechar", "secondary", function () { avRapidoFechar(); }));
        caixa.appendChild(barra);

        const acoes = card.querySelector(".product-actions");
        if (acoes && acoes.parentNode) acoes.parentNode.insertBefore(caixa, acoes.nextSibling);
        else card.appendChild(caixa);

        caixa.querySelectorAll("input").forEach(function (i) {
            i.addEventListener("input", function () { avRapidoAviso(caixa, produto); });
            i.addEventListener("change", function () { avRapidoAviso(caixa, produto); });
        });
        avRapidoAviso(caixa, produto);
        const primeiro = caixa.querySelector('[data-campo="preco"]');
        if (primeiro) primeiro.focus();
    }

    function avRapidoSalvar(card, produto) {
        const caixa = card.querySelector(".av-promo-caixa");
        if (!caixa) return;
        const ler = function (n) { const e = caixa.querySelector('[data-campo="' + n + '"]'); return e ? String(e.value).trim() : ""; };
        const preco = ler("preco");
        const inicio = ler("inicio");
        const fim = ler("fim");
        if (preco !== "" && !(Number(preco) > 0)) return showToast("Informe um preço promocional maior que zero.");
        if (inicio && fim && new Date(fim) <= new Date(inicio)) return showToast("A promoção acaba antes de começar. Confira as datas.");
        const novo = Object.assign({}, avRapidoSite(produto).s);
        novo.preco_promocional = preco === "" ? "" : Number(preco).toFixed(2);
        novo.promo_inicio = avSiteParaBanco(inicio);
        novo.promo_fim = avSiteParaBanco(fim);
        avRapidoGravar(produto, novo, preco === "" ? "Promoção tirada." : "Promoção salva.");
    }

    function avRapidoTirar(produto) {
        const novo = Object.assign({}, avRapidoSite(produto).s);
        novo.preco_promocional = "";
        novo.promo_inicio = "";
        novo.promo_fim = "";
        avRapidoGravar(produto, novo, "Promoção tirada. O preço voltou ao normal.");
    }

    async function avRapidoGravar(produto, site, recado) {
        if (!adminLocal) return showToast("Somente o administrador pode mexer na promoção.");
        if (loading) return;
        loading = true;
        try {
            await api("catalogo_salvar", {
                produto_id: produto.id,
                sku: produto.codigoExterno || "",
                nome: produto.nome,
                categoria: produto.categoria || "",
                unidade: produto.unidade || "UN",
                preco: Number(produto.preco || 0).toFixed(2),
                catalogo: {
                    tipo: produto.tipo,
                    status: produto.status,
                    descricao: produto.descricao || "",
                    codigo_barras: produto.codigoBarras || "",
                    imagens: getProductImages(produto),
                    variacoes: getProductVariants(produto).map(function (v) {
                        return { cor: v.cor, tamanho: v.tamanho, hex: sanitizeHex(v.hex) };
                    }),
                    fotos_cor: avCorFotosGuardadas(produto),
                    site: site
                }
            });
            avRapidoFechar();
            await refreshProducts();
            showToast(recado);
        } catch (erro) {
            showToast(erro.message);
        } finally {
            loading = false;
        }
    }



    /* ===== AV: ajustes da loja no site =====
       Uma tela so para o que e da loja inteira, nao de um produto: nome,
       frase de abertura, textos, logo, banner e as tres cores. Entra e sai
       pelas acoes loja_ler e loja_salvar, que o servidor so deixa o
       administrador gravar. O numero de WhatsApp nao esta aqui de proposito:
       ele vem do canal da Central de Atendimento. */
    const AV_LOJA_PADRAO = { tinta: "#20201e", fundo: "#f6f5f2", destaque: "#2b6e93" };
    let avLojaDados = null;
    let avLojaLogo = "";
    let avLojaBanner = "";

    function avLojaBotao() {
        const barra = document.querySelector(".topbar-actions");
        if (!barra || document.getElementById("av-loja-abrir")) return;
        const b = document.createElement("button");
        b.type = "button";
        b.className = "secondary";
        b.id = "av-loja-abrir";
        b.textContent = "Minha loja no site";
        b.addEventListener("click", function () { avLojaAbrir(); });
        barra.insertBefore(b, barra.firstChild);
    }

    function avLojaCaixa() {
        let m = document.getElementById("av-loja-modal");
        if (m) return m;
        m = document.createElement("div");
        m.className = "modal";
        m.id = "av-loja-modal";
        m.setAttribute("role", "dialog");
        m.setAttribute("aria-modal", "true");
        m.setAttribute("aria-hidden", "true");
        m.innerHTML =
            '<style>' +
            '#av-loja-modal .modal-card{max-width:760px}' +
            '#av-loja-modal label.av-l{display:flex;flex-direction:column;gap:5px;font-size:13px;color:#4a4943;text-transform:none;letter-spacing:normal;margin:0}' +
            '#av-loja-modal label.av-l input[type=text],#av-loja-modal label.av-l textarea{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #d6d4cc;border-radius:7px;font:inherit;font-size:14px;background:#fff}' +
            '#av-loja-modal textarea{min-height:84px;resize:vertical}' +
            '#av-loja-modal .av-linha{display:flex;align-items:center;gap:8px;font-size:14px;cursor:pointer;margin:0;text-transform:none;letter-spacing:normal}' +
            '#av-loja-modal .av-linha input{width:18px;height:18px;margin:0;accent-color:#2b6e93}' +
            '#av-loja-modal .av-grade{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:13px}' +
            '#av-loja-modal .av-bloco{border-top:1px solid #e9e8e2;margin-top:15px;padding-top:14px;display:flex;flex-direction:column;gap:12px}' +
            '#av-loja-modal .av-titulo{font-size:13px;font-weight:600;color:#20201e;margin:0}' +
            '#av-loja-modal .av-dica{margin:0;font-size:12.5px;color:#5b5a55}' +
            '#av-loja-modal .av-foto{display:flex;align-items:center;gap:12px;flex-wrap:wrap}' +
            '#av-loja-modal .av-foto .av-mostra{width:84px;height:56px;border:1px solid #e2e1db;border-radius:8px;background:#faf9f6 center/contain no-repeat;flex:0 0 auto}' +
            '#av-loja-modal .av-cores{display:flex;gap:16px;flex-wrap:wrap}' +
            '#av-loja-modal .av-cor{display:flex;flex-direction:column;gap:5px;font-size:12.5px;color:#4a4943}' +
            '#av-loja-modal .av-cor input{width:54px;height:34px;padding:2px;border:1px solid #d6d4cc;border-radius:7px;background:#fff}' +
            '#av-loja-modal .av-ensaio{border:1px solid #e2e1db;border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:9px}' +
            '#av-loja-modal .av-ensaio .av-bolinha{display:inline-block;padding:4px 12px;border-radius:999px;font-size:12.5px}' +
            '</style>' +
            '<div class="modal-card">' +
              '<div class="modal-head">' +
                '<h2>Minha loja no site</h2>' +
                '<button class="secondary" type="button" id="av-loja-x" aria-label="Fechar">Fechar</button>' +
              '</div>' +
              '<div class="modal-body" id="av-loja-corpo"></div>' +
              '<div class="modal-actions">' +
                '<button class="secondary" type="button" id="av-loja-cancelar">Cancelar</button>' +
                '<button class="primary" type="button" id="av-loja-salvar">Salvar</button>' +
              '</div>' +
            '</div>';
        document.body.appendChild(m);
        m.querySelector("#av-loja-x").addEventListener("click", avLojaFechar);
        m.querySelector("#av-loja-cancelar").addEventListener("click", avLojaFechar);
        m.querySelector("#av-loja-salvar").addEventListener("click", avLojaSalvar);
        m.addEventListener("click", function (e) { if (e.target === m) avLojaFechar(); });
        return m;
    }

    function avLojaFechar() {
        const m = document.getElementById("av-loja-modal");
        if (!m) return;
        m.classList.remove("open");
        /* A regra que abre o modal vem de fora deste arquivo; mandar no
           proprio elemento garante que abre e fecha de qualquer jeito. */
        m.style.display = "none";
        m.setAttribute("aria-hidden", "true");
        document.body.style.overflow = "";
    }

    function avLojaCampo(id, rotulo, dica, area) {
        const l = document.createElement("label");
        l.className = "av-l";
        const t = document.createElement("span");
        t.textContent = rotulo;
        l.appendChild(t);
        const c = document.createElement(area ? "textarea" : "input");
        if (!area) c.type = "text";
        c.id = "av-loja-" + id;
        l.appendChild(c);
        if (dica) {
            const p = document.createElement("p");
            p.className = "av-dica";
            p.textContent = dica;
            l.appendChild(p);
        }
        return l;
    }

    /* O logo costuma vir em PNG com fundo transparente, para encaixar em
       qualquer cor. A funcao de encolher do sistema entrega sempre JPEG, que
       nao guarda transparencia: o fundo vira um quadrado branco, que fica
       aparecendo no rodape bege do site. Entao o logo e o banner passam por
       aqui, que so vira JPEG quando a imagem nao tem transparencia nenhuma. */
    function avLojaTemTransparencia(ctx, w, h) {
        try {
            const d = ctx.getImageData(0, 0, w, h).data;
            for (let i = 3; i < d.length; i += 4) { if (d[i] < 250) return true; }
            return false;
        } catch (e) {
            /* se o navegador nao deixar ler os pontos, guardo em PNG, que e o
               seguro: no pior caso o arquivo fica maior, nunca estragado */
            return true;
        }
    }

    function avLojaEncolher(arquivo, maior) {
        return new Promise(function (pronto, errou) {
            const endereco = URL.createObjectURL(arquivo);
            const img = new Image();
            img.onload = function () {
                try {
                    const w0 = img.naturalWidth || img.width;
                    const h0 = img.naturalHeight || img.height;
                    if (!w0 || !h0) throw new Error("imagem sem tamanho");
                    const escala = Math.min(1, maior / Math.max(w0, h0));
                    const w = Math.max(1, Math.round(w0 * escala));
                    const h = Math.max(1, Math.round(h0 * escala));
                    const tela = document.createElement("canvas");
                    tela.width = w;
                    tela.height = h;
                    const ctx = tela.getContext("2d");
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = "high";
                    ctx.drawImage(img, 0, 0, w, h);
                    const transparente = avLojaTemTransparencia(ctx, w, h);
                    const d = transparente ? tela.toDataURL("image/png") : tela.toDataURL("image/jpeg", 0.85);
                    URL.revokeObjectURL(endereco);
                    if (!d || d.length < 32) throw new Error("nao consegui gerar a imagem");
                    pronto(d);
                } catch (e) {
                    URL.revokeObjectURL(endereco);
                    errou(e);
                }
            };
            img.onerror = function () {
                URL.revokeObjectURL(endereco);
                errou(new Error("nao consegui ler a imagem"));
            };
            img.src = endereco;
        });
    }

    function avLojaFoto(qual, rotulo, dica, largura) {
        const bloco = document.createElement("div");
        bloco.className = "av-foto";
        const mostra = document.createElement("div");
        mostra.className = "av-mostra";
        mostra.id = "av-loja-" + qual + "-mostra";
        const lado = document.createElement("div");
        lado.style.cssText = "display:flex;flex-direction:column;gap:5px;min-width:0";
        const nome = document.createElement("div");
        nome.textContent = rotulo;
        nome.style.cssText = "font-size:13px;font-weight:600;color:#20201e";
        const p = document.createElement("p");
        p.className = "av-dica";
        p.textContent = dica;
        const botoes = document.createElement("div");
        botoes.style.cssText = "display:flex;gap:8px;flex-wrap:wrap";
        const arq = document.createElement("input");
        arq.type = "file";
        arq.accept = "image/*";
        arq.id = "av-loja-" + qual + "-arquivo";
        arq.style.display = "none";
        const escolher = document.createElement("button");
        escolher.type = "button";
        escolher.className = "secondary";
        escolher.textContent = "Escolher imagem";
        escolher.style.cssText = "min-height:32px;padding:4px 11px;font-size:13px;width:auto";
        escolher.addEventListener("click", function () { arq.click(); });
        const tirar = document.createElement("button");
        tirar.type = "button";
        tirar.className = "danger";
        tirar.id = "av-loja-" + qual + "-tirar";
        tirar.textContent = "Tirar";
        tirar.style.cssText = "min-height:32px;padding:4px 11px;font-size:13px;width:auto";
        tirar.addEventListener("click", function () {
            if (qual === "logo") avLojaLogo = ""; else avLojaBanner = "";
            avLojaMostrarFotos();
        });
        arq.addEventListener("change", async function () {
            const f = arq.files && arq.files[0];
            arq.value = "";
            if (!f) return;
            try {
                const d = await avLojaEncolher(f, largura);
                if (qual === "logo") avLojaLogo = d; else avLojaBanner = d;
                avLojaMostrarFotos();
            } catch (e) {
                showToast("Não consegui ler essa imagem. Tente outra.");
            }
        });
        botoes.appendChild(escolher);
        botoes.appendChild(tirar);
        botoes.appendChild(arq);
        lado.appendChild(nome);
        lado.appendChild(p);
        lado.appendChild(botoes);
        bloco.appendChild(mostra);
        bloco.appendChild(lado);
        return bloco;
    }

    function avLojaMostrarFotos() {
        const pares = [["logo", avLojaLogo], ["banner", avLojaBanner]];
        pares.forEach(function (par) {
            const m = document.getElementById("av-loja-" + par[0] + "-mostra");
            const t = document.getElementById("av-loja-" + par[0] + "-tirar");
            if (m) m.style.backgroundImage = par[1] ? 'url("' + par[1] + '")' : "none";
            if (t) t.disabled = !par[1];
        });
    }

    function avLojaCor(id, rotulo) {
        const l = document.createElement("label");
        l.className = "av-cor";
        const t = document.createElement("span");
        t.textContent = rotulo;
        const i = document.createElement("input");
        i.type = "color";
        i.id = "av-loja-" + id;
        i.addEventListener("input", avLojaEnsaiar);
        l.appendChild(t);
        l.appendChild(i);
        return l;
    }

    function avLojaEnsaiar() {
        const caixa = document.getElementById("av-loja-ensaio");
        if (!caixa) return;
        const ler = function (id) {
            const c = document.getElementById("av-loja-" + id);
            return (c && c.value) || AV_LOJA_PADRAO[id];
        };
        const tinta = ler("tinta"), fundo = ler("fundo"), destaque = ler("destaque");
        caixa.style.background = fundo;
        caixa.style.color = tinta;
        const nome = caixa.querySelector(".av-ensaio-nome");
        const selo = caixa.querySelector(".av-bolinha");
        const texto = caixa.querySelector(".av-ensaio-texto");
        const titulo = document.getElementById("av-loja-titulo");
        if (nome) nome.textContent = (titulo && titulo.value.trim()) || "Sua loja";
        if (texto) texto.style.color = tinta;
        if (selo) { selo.style.background = destaque; selo.style.color = fundo; }
    }

    function avLojaMontar() {
        const corpo = document.getElementById("av-loja-corpo");
        if (!corpo) return;
        corpo.innerHTML = "";

        const topo = document.createElement("div");
        topo.className = "av-bloco";
        topo.style.borderTop = "0";
        topo.style.marginTop = "0";
        topo.style.paddingTop = "0";
        const liga = document.createElement("label");
        liga.className = "av-linha";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.id = "av-loja-publicado";
        const cbt = document.createElement("span");
        cbt.textContent = "Mostrar a loja no site";
        liga.appendChild(cb);
        liga.appendChild(cbt);
        const end = document.createElement("p");
        end.className = "av-dica";
        end.id = "av-loja-endereco-recado";
        topo.appendChild(liga);
        const ligaQtd = document.createElement("label");
        ligaQtd.className = "av-linha";
        const cbQtd = document.createElement("input");
        cbQtd.type = "checkbox";
        cbQtd.id = "av-loja-exibir_quantidade";
        const cbQtdTexto = document.createElement("span");
        cbQtdTexto.textContent = "Mostrar no site quantas peças tem de cada cor e tamanho";
        ligaQtd.appendChild(cbQtd);
        ligaQtd.appendChild(cbQtdTexto);
        const dicaQtd = document.createElement("p");
        dicaQtd.className = "av-dica";
        dicaQtd.textContent = "A cliente vê, por exemplo, “Vermelho, tamanho 34: 4 peças disponíveis”, e não consegue pôr na sacola mais do que tem.";
        topo.appendChild(ligaQtd);
        topo.appendChild(dicaQtd);
        topo.appendChild(avLojaCampo("endereco", "Endereço da loja", "", false));
        topo.appendChild(end);
        topo.appendChild(avLojaCampo("titulo", "Nome da loja", "É o que aparece no topo do site.", false));
        topo.appendChild(avLojaCampo("chamada", "Frase de abertura", "Uma linha curta embaixo do nome.", false));
        corpo.appendChild(topo);

        const textos = document.createElement("div");
        textos.className = "av-bloco";
        const t1 = document.createElement("p");
        t1.className = "av-titulo";
        t1.textContent = "Textos da loja";
        textos.appendChild(t1);
        textos.appendChild(avLojaCampo("descricao", "Sobre a loja", "Aparece no rodapé, em \\"A loja\\". Quem é você e o que vende.", true));
        textos.appendChild(avLojaCampo("politica_trocas", "Trocas e devoluções", "Aparece no rodapé, em \\"Trocas\\". Prazo e condições.", true));
        corpo.appendChild(textos);

        const fotos = document.createElement("div");
        fotos.className = "av-bloco";
        const t2 = document.createElement("p");
        t2.className = "av-titulo";
        t2.textContent = "Imagens";
        fotos.appendChild(t2);
        fotos.appendChild(avLojaFoto("logo", "Logo", "Quadradinha, ao lado do nome da loja.", 320));
        fotos.appendChild(avLojaFoto("banner", "Banner", "Faixa larga no alto da vitrine.", 1400));
        corpo.appendChild(fotos);

        const cores = document.createElement("div");
        cores.className = "av-bloco";
        const t3 = document.createElement("p");
        t3.className = "av-titulo";
        t3.textContent = "Cores";
        const linha = document.createElement("div");
        linha.className = "av-cores";
        linha.appendChild(avLojaCor("tinta", "Letra"));
        linha.appendChild(avLojaCor("fundo", "Fundo"));
        linha.appendChild(avLojaCor("destaque", "Destaque"));
        const ensaio = document.createElement("div");
        ensaio.className = "av-ensaio";
        ensaio.id = "av-loja-ensaio";
        ensaio.innerHTML =
            '<strong class="av-ensaio-nome" style="font-size:15px">Sua loja</strong>' +
            '<span class="av-ensaio-texto" style="font-size:13px">Assim ficam as cores na vitrine.</span>' +
            '<span><span class="av-bolinha">Novidade</span></span>';
        cores.appendChild(t3);
        cores.appendChild(linha);
        cores.appendChild(ensaio);
        corpo.appendChild(cores);

        const zap = document.createElement("div");
        zap.className = "av-bloco";
        const t4 = document.createElement("p");
        t4.className = "av-titulo";
        t4.textContent = "WhatsApp dos pedidos";
        const p4 = document.createElement("p");
        p4.className = "av-dica";
        p4.id = "av-loja-whatsapp";
        zap.appendChild(t4);
        zap.appendChild(p4);
        corpo.appendChild(zap);

        const titulo = document.getElementById("av-loja-titulo");
        if (titulo) titulo.addEventListener("input", avLojaEnsaiar);
    }

    function avLojaPor(id, valor) {
        const c = document.getElementById("av-loja-" + id);
        if (c) c.value = valor === null || valor === undefined ? "" : String(valor);
    }

    function avLojaVestir(r) {
        const loja = (r && r.loja) || {};
        const cores = loja.cores || {};
        const novo = !(r && r.existe);
        const pode = Boolean(r && r.pode_editar);

        const cb = document.getElementById("av-loja-publicado");
        if (cb) cb.checked = loja.publicado === true;
        const cbQtd = document.getElementById("av-loja-exibir_quantidade");
        if (cbQtd) cbQtd.checked = loja.exibir_quantidade === true;
        avLojaPor("endereco", loja.slug || "");
        avLojaPor("titulo", loja.titulo || "");
        avLojaPor("chamada", loja.chamada || "");
        avLojaPor("descricao", loja.descricao || "");
        avLojaPor("politica_trocas", loja.politica_trocas || "");
        avLojaPor("tinta", cores.tinta || AV_LOJA_PADRAO.tinta);
        avLojaPor("fundo", cores.fundo || AV_LOJA_PADRAO.fundo);
        avLojaPor("destaque", cores.destaque || AV_LOJA_PADRAO.destaque);
        avLojaLogo = loja.logo || "";
        avLojaBanner = loja.banner || "";
        avLojaMostrarFotos();
        avLojaEnsaiar();

        const campoEnd = document.getElementById("av-loja-endereco");
        const recado = document.getElementById("av-loja-endereco-recado");
        if (campoEnd) {
            campoEnd.readOnly = !novo;
            campoEnd.placeholder = "minha-loja";
            campoEnd.style.background = novo ? "#fff" : "#f3f2ee";
        }
        if (recado) {
            recado.textContent = novo
                ? "Escolha com calma: o endereço vira o link que você manda para as clientes, e depois não muda sozinho."
                : "Este é o link da sua loja: " + AV_SITE_ENDERECO + "/" + (loja.slug || "") + " — ele não muda, para não quebrar o que já foi enviado.";
        }

        const zap = document.getElementById("av-loja-whatsapp");
        if (zap) {
            zap.textContent = (r && r.whatsapp)
                ? "Os pedidos vão para o número conectado na Central de Atendimento. Nada para digitar aqui."
                : "Ainda não há número conectado na Central de Atendimento, então a sacola fica guardada e ninguém consegue finalizar.";
        }

        const salvar = document.getElementById("av-loja-salvar");
        if (salvar) {
            salvar.disabled = !pode;
            salvar.textContent = novo ? "Criar a loja" : "Salvar";
        }
        const corpo = document.getElementById("av-loja-corpo");
        if (corpo && !pode) {
            corpo.querySelectorAll("input, textarea, button").forEach(function (c) { c.disabled = true; });
            const aviso = document.createElement("p");
            aviso.className = "av-dica";
            aviso.style.color = "#8a5a00";
            aviso.textContent = "Somente o administrador pode mudar os ajustes da loja.";
            corpo.insertBefore(aviso, corpo.firstChild);
        }
    }

    async function avLojaAbrir() {
        const m = avLojaCaixa();
        avLojaMontar();
        m.classList.add("open");
        m.style.display = "flex";
        m.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
        const corpo = document.getElementById("av-loja-corpo");
        try {
            const r = await api("loja_ler", {});
            avLojaDados = r;
            avLojaVestir(r);
        } catch (erro) {
            if (corpo) corpo.innerHTML = '<p class="av-dica">' + escapeHTML(erro.message) + "</p>";
        }
    }

    async function avLojaSalvar() {
        if (loading) return;
        const ler = function (id) {
            const c = document.getElementById("av-loja-" + id);
            return c ? String(c.value).trim() : "";
        };
        const marcado = function (id) {
            const c = document.getElementById("av-loja-" + id);
            return Boolean(c && c.checked);
        };
        const titulo = ler("titulo");
        if (!titulo) return showToast("Dê um nome à loja antes de salvar.");
        const novo = !(avLojaDados && avLojaDados.existe);
        const endereco = ler("endereco");
        if (novo && !/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(endereco)) {
            return showToast("O endereço da loja usa letras minúsculas, números e hífen, de 3 a 40 caracteres.");
        }
        const corpo = {
            titulo: titulo,
            chamada: ler("chamada"),
            descricao: ler("descricao"),
            politica_trocas: ler("politica_trocas"),
            logo: avLojaLogo,
            banner: avLojaBanner,
            publicado: marcado("publicado"),
            exibir_quantidade: marcado("exibir_quantidade"),
            cores: { tinta: ler("tinta"), fundo: ler("fundo"), destaque: ler("destaque") }
        };
        if (novo) corpo.slug = endereco;
        loading = true;
        const botao = document.getElementById("av-loja-salvar");
        if (botao) botao.disabled = true;
        try {
            const r = await api("loja_salvar", corpo);
            avLojaDados = r;
            avLojaVestir(r);
            showToast((r && r.mensagem) || "Ajustes da loja salvos.");
            avLojaFechar();
        } catch (erro) {
            showToast(erro.message);
        } finally {
            loading = false;
            if (botao) botao.disabled = false;
        }
    }

    /* ===== AV: pedidos que chegaram pelo site =====
       Cada pedido finalizado no site vai para o WhatsApp da loja com um link
       de fotos. Aqui a mesma lista aparece dentro do CRM, para quem separa
       as pecas: foto, cor, tamanho e quantidade de cada uma. A foto e o link
       passam por /ir/<empresa>/..., porque esta pagina conhece a empresa, nao
       o endereco da loja. So le: a acao pedidos_listar nao grava nada, e
       qualquer pessoa logada na empresa pode ver. */
    const AV_PEDIDOS_FUSO = "America/Fortaleza";
    let avPedidosLendo = false;

    function avPedidosBotao() {
        const barra = document.querySelector(".topbar-actions");
        if (!barra || document.getElementById("av-pedidos-abrir")) return;
        const b = document.createElement("button");
        b.type = "button";
        b.className = "secondary";
        b.id = "av-pedidos-abrir";
        b.textContent = "Pedidos do site";
        b.addEventListener("click", function () { avPedidosAbrir(); });
        const loja = document.getElementById("av-loja-abrir");
        if (loja && loja.parentNode === barra) barra.insertBefore(b, loja.nextSibling);
        else barra.insertBefore(b, barra.firstChild);
    }

    function avPedidosCaixa() {
        let m = document.getElementById("av-pedidos-modal");
        if (m) return m;
        m = document.createElement("div");
        m.className = "modal";
        m.id = "av-pedidos-modal";
        m.setAttribute("role", "dialog");
        m.setAttribute("aria-modal", "true");
        m.setAttribute("aria-hidden", "true");
        m.setAttribute("aria-labelledby", "av-pedidos-titulo");
        m.innerHTML =
            '<style>' +
            '#av-pedidos-modal .modal-card{max-width:720px}' +
            '#av-pedidos-modal .av-p-lista{display:flex;flex-direction:column;gap:14px;margin:0;padding:0;list-style:none}' +
            '#av-pedidos-modal .av-p-pedido{border:1px solid #e2e1db;border-radius:10px;padding:14px;display:flex;flex-direction:column;gap:12px;background:#fff}' +
            '#av-pedidos-modal .av-p-topo{display:flex;justify-content:space-between;align-items:baseline;gap:4px 16px;flex-wrap:wrap}' +
            '#av-pedidos-modal .av-p-quando{margin:0;font-size:14px;font-weight:600;color:#20201e}' +
            '#av-pedidos-modal .av-p-resumo{margin:0;font-size:13px;color:#5b5a55;font-variant-numeric:tabular-nums}' +
            '#av-pedidos-modal .av-p-itens{display:flex;flex-direction:column;gap:10px;margin:0;padding:0;list-style:none}' +
            '#av-pedidos-modal .av-p-item{display:grid;grid-template-columns:76px minmax(0,1fr);gap:12px;align-items:center}' +
            '#av-pedidos-modal .av-p-foto{width:76px;height:76px;border-radius:8px;border:1px solid #e9e8e2;background:#faf9f6;overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:11px;color:#8a8982;text-align:center}' +
            '#av-pedidos-modal .av-p-foto img{width:100%;height:100%;object-fit:cover;display:block}' +
            '#av-pedidos-modal .av-p-info{min-width:0}' +
            '#av-pedidos-modal .av-p-nome{margin:0 0 4px;font-size:14px;font-weight:600;color:#20201e;overflow-wrap:anywhere}' +
            '#av-pedidos-modal .av-p-ficha{margin:0;font-size:13px;color:#4a4943;display:flex;flex-wrap:wrap;gap:2px 14px}' +
            '#av-pedidos-modal .av-p-ficha b{font-weight:600;color:#20201e}' +
            '#av-pedidos-modal .av-p-valor{margin:4px 0 0;font-size:13px;color:#5b5a55;font-variant-numeric:tabular-nums}' +
            '#av-pedidos-modal .av-p-abrir{align-self:flex-start;display:inline-flex;align-items:center;justify-content:center;text-decoration:none}' +
            '#av-pedidos-modal .av-p-vazio{display:flex;flex-direction:column;gap:8px;align-items:flex-start;padding:6px 0}' +
            '#av-pedidos-modal .av-p-vazio strong{font-size:15px;color:#20201e}' +
            '#av-pedidos-modal .av-p-vazio p,#av-pedidos-modal .av-p-dica{margin:0;font-size:13px;color:#5b5a55}' +
            '#av-pedidos-modal .av-p-dica{margin-bottom:12px}' +
            '#av-pedidos-modal .av-a{border:1px solid #d9e2f3;border-radius:10px;background:#f5f8fe;padding:12px 14px;margin:0 0 16px;display:flex;flex-direction:column;gap:8px}' +
            '#av-pedidos-modal .av-a:empty{display:none}' +
            '#av-pedidos-modal .av-a-cab{display:flex;align-items:center;gap:8px;flex-wrap:wrap}' +
            '#av-pedidos-modal .av-a-cab h3{margin:0;font-size:14px;font-weight:600;color:#20201e}' +
            '#av-pedidos-modal .av-a-selo{font-size:12px;font-weight:600;color:#1d6b3f;background:#e3f3e9;border-radius:999px;padding:2px 9px}' +
            '#av-pedidos-modal .av-a-texto{margin:0;font-size:13px;line-height:1.45;color:#4a4943}' +
            '#av-pedidos-modal .av-a-botoes{display:flex;flex-wrap:wrap;gap:8px}' +
            '#av-pedidos-modal .av-a-recado{margin:0;font-size:13px;color:#4a4943}' +
            '#av-pedidos-modal .av-a-recado:empty{display:none}' +
            '#av-pedidos-modal .av-a-recado[data-tom="ok"]{color:#1d6b3f}' +
            '#av-pedidos-modal .av-a-recado[data-tom="erro"]{color:#a1321f}' +
            '</style>' +
            '<div class="modal-card">' +
              '<div class="modal-head">' +
                '<h2 id="av-pedidos-titulo">Pedidos do site</h2>' +
                '<button class="secondary" type="button" id="av-pedidos-x" aria-label="Fechar">Fechar</button>' +
              '</div>' +
              '<div class="modal-body">' +
                '<section class="av-a" id="av-avisos" aria-labelledby="av-avisos-titulo"></section>' +
                '<div id="av-pedidos-corpo"></div>' +
              '</div>' +
              '<div class="modal-actions">' +
                '<button class="secondary" type="button" id="av-pedidos-atualizar">Atualizar lista</button>' +
                '<button class="primary" type="button" id="av-pedidos-fechar">Fechar</button>' +
              '</div>' +
            '</div>';
        document.body.appendChild(m);
        m.querySelector("#av-pedidos-x").addEventListener("click", avPedidosFechar);
        m.querySelector("#av-pedidos-fechar").addEventListener("click", avPedidosFechar);
        m.querySelector("#av-pedidos-atualizar").addEventListener("click", function () { avPedidosCarregar(); });
        m.addEventListener("click", function (e) { if (e.target === m) avPedidosFechar(); });
        m.addEventListener("keydown", function (e) { if (e.key === "Escape") avPedidosFechar(); });
        return m;
    }

    function avPedidosFechar() {
        const m = document.getElementById("av-pedidos-modal");
        if (!m) return;
        m.classList.remove("open");
        m.style.display = "none";
        m.setAttribute("aria-hidden", "true");
        document.body.style.overflow = "";
        const b = document.getElementById("av-pedidos-abrir");
        if (b) b.focus();
    }

    function avPedidosPartes(d) {
        const p = {};
        new Intl.DateTimeFormat("pt-BR", {
            timeZone: AV_PEDIDOS_FUSO, day: "2-digit", month: "2-digit", year: "numeric",
            hour: "2-digit", minute: "2-digit", hourCycle: "h23"
        }).formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
        p.dia = p.day + "/" + p.month + "/" + p.year;
        return p;
    }

    function avPedidosQuando(iso) {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return "";
        try {
            const p = avPedidosPartes(d);
            const hora = p.hour + ":" + p.minute;
            if (p.dia === avPedidosPartes(new Date()).dia) return "Hoje às " + hora;
            if (p.dia === avPedidosPartes(new Date(Date.now() - 86400000)).dia) return "Ontem às " + hora;
            return p.dia + " às " + hora;
        } catch (e) {
            return d.toLocaleString("pt-BR");
        }
    }

    function avPedidosPecas(n) {
        n = Math.max(0, Math.round(Number(n) || 0));
        return n === 1 ? "1 peça" : n + " peças";
    }

    function avPedidosItem(i) {
        const id = String(i.produto_id || "");
        const temId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        const foto = temId
            ? '<img alt="" loading="lazy" decoding="async" src="' +
              escapeHTML(AV_SITE_ENDERECO + "/ir/" + encodeURIComponent(empresaId) + "/imagem/" + id.toLowerCase() +
                (avCorChave(i.cor) ? "/" + encodeURIComponent(avCorChave(i.cor)) : "")) + '">'
            : "Sem foto";
        const ficha = [];
        if (String(i.cor || "").trim()) ficha.push("<span>Cor <b>" + escapeHTML(String(i.cor).trim()) + "</b></span>");
        if (String(i.tamanho || "").trim()) ficha.push("<span>Tamanho <b>" + escapeHTML(String(i.tamanho).trim()) + "</b></span>");
        ficha.push("<span>Quantidade <b>" + escapeHTML(String(Math.max(0, Math.round(Number(i.quantidade) || 0)))) + "</b></span>");
        const sub = Number(i.subtotal || 0);
        return '<li class="av-p-item">' +
            '<div class="av-p-foto">' + foto + "</div>" +
            '<div class="av-p-info">' +
              '<p class="av-p-nome">' + escapeHTML(String(i.nome || "Item sem nome")) + "</p>" +
              '<p class="av-p-ficha">' + ficha.join(" ") + "</p>" +
              (sub > 0 ? '<p class="av-p-valor">' + escapeHTML(money(sub)) + "</p>" : "") +
            "</div>" +
            "</li>";
    }

    function avPedidosPedido(p) {
        const itens = Array.isArray(p.itens) ? p.itens : [];
        const codigo = String(p.codigo || "");
        const link = /^[A-Za-z0-9_-]{16,32}$/.test(codigo)
            ? AV_SITE_ENDERECO + "/ir/" + encodeURIComponent(empresaId) + "/pedido/" + codigo
            : "";
        const total = Number(p.total || 0);
        return '<li class="av-p-pedido">' +
            '<div class="av-p-topo">' +
              '<p class="av-p-quando">' + escapeHTML(avPedidosQuando(p.criado_em)) + "</p>" +
              '<p class="av-p-resumo">' + escapeHTML(avPedidosPecas(p.pecas)) +
                (total > 0 ? " · Total " + escapeHTML(money(total)) : "") + "</p>" +
            "</div>" +
            '<ul class="av-p-itens">' + itens.map(avPedidosItem).join("") + "</ul>" +
            (link
              ? '<a class="secondary av-p-abrir" href="' + escapeHTML(link) + '" target="_blank" rel="noopener">Abrir o pedido com as fotos</a>'
              : "") +
            "</li>";
    }

    function avPedidosMostrar(r) {
        const corpo = document.getElementById("av-pedidos-corpo");
        if (!corpo) return;
        const lista = Array.isArray(r && r.pedidos) ? r.pedidos : [];
        if (!lista.length) {
            let proximo = "Quando um cliente finalizar a sacola no site, o pedido aparece aqui e chega no WhatsApp da loja, com a foto de cada peça.";
            let botao = "";
            if (!r || !r.tem_loja) {
                proximo = "Sua loja ainda não está no site. Comece criando a loja, e os pedidos passam a chegar aqui.";
                botao = "Criar minha loja no site";
            } else if (!r.loja_publicada) {
                proximo = "Sua loja está escondida, então ninguém consegue pedir. Abra os ajustes e marque “Mostrar a loja no site”.";
                botao = "Abrir os ajustes da loja";
            }
            corpo.innerHTML = '<div class="av-p-vazio">' +
                "<strong>Nenhum pedido pelo site ainda</strong>" +
                "<p>" + escapeHTML(proximo) + "</p>" +
                (botao ? '<button class="secondary" type="button" id="av-pedidos-ir-loja">' + escapeHTML(botao) + "</button>" : "") +
                "</div>";
            const ir = document.getElementById("av-pedidos-ir-loja");
            if (ir) ir.addEventListener("click", function () { avPedidosFechar(); avLojaAbrir(); });
            return;
        }
        const quantos = lista.length >= 60
            ? "Aqui estão os 60 pedidos mais recentes, do mais novo para o mais antigo."
            : (lista.length === 1 ? "1 pedido" : lista.length + " pedidos") + ", do mais novo para o mais antigo.";
        corpo.innerHTML = '<p class="av-p-dica">' + escapeHTML(quantos) + "</p>" +
            '<ol class="av-p-lista">' + lista.map(avPedidosPedido).join("") + "</ol>";
        corpo.querySelectorAll(".av-p-foto img").forEach(function (img) {
            const semFoto = function () {
                const caixa = img.parentNode;
                if (caixa) caixa.textContent = "Sem foto";
            };
            img.addEventListener("error", semFoto);
            if (img.complete && img.naturalWidth === 0) semFoto();
        });
    }

    async function avPedidosCarregar() {
        if (avPedidosLendo) return;
        const corpo = document.getElementById("av-pedidos-corpo");
        const atualizar = document.getElementById("av-pedidos-atualizar");
        avPedidosLendo = true;
        if (atualizar) atualizar.disabled = true;
        if (corpo && !corpo.querySelector(".av-p-lista")) {
            corpo.innerHTML = '<p class="av-p-dica" role="status">Buscando os pedidos…</p>';
        }
        try {
            const r = await api("pedidos_listar", {});
            avPedidosMostrar(r);
        } catch (erro) {
            if (corpo) {
                corpo.innerHTML = '<div class="av-p-vazio">' +
                    "<strong>Não deu para abrir os pedidos agora</strong>" +
                    "<p>" + escapeHTML(erro.message) + "</p>" +
                    '<button class="secondary" type="button" id="av-pedidos-de-novo">Tentar de novo</button>' +
                    "</div>";
                const de = document.getElementById("av-pedidos-de-novo");
                if (de) de.addEventListener("click", function () { avPedidosCarregar(); });
            }
        } finally {
            avPedidosLendo = false;
            if (atualizar) atualizar.disabled = false;
        }
    }

    async function avPedidosAbrir() {
        const m = avPedidosCaixa();
        m.classList.add("open");
        m.style.display = "flex";
        m.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
        const x = document.getElementById("av-pedidos-x");
        if (x) x.focus();
        avAvisosPreparar();
        await avPedidosCarregar();
    }

    /* Aviso no celular. Quem cuida da loja liga o aviso no aparelho dela, e
       cada pedido novo do site chega como notificacao, mesmo com o CRM
       fechado. O navegador cria a inscricao, o CRM guarda (avisos_ligar) e o
       site manda o aviso cifrado so para aquele aparelho. O arquivo que
       recebe o aviso (/av-avisos-sw.js) mora num escopo proprio, /av-avisos/,
       e nao mexe em nenhuma pagina do CRM. No iPhone so funciona com o CRM na
       tela de inicio (exigencia da Apple). */
    const AV_AVISOS_CHAVE = "BCf9TCrNFM2P3180x8COFHFF5ka-TApefJse02yT5CZ6Xjgn8shODc1e7J-oQH4-caEz8ZM6CopbQGjJUq752hU";
    const AV_AVISOS_ESCOPO = "/av-avisos/";
    const AV_AVISOS_ADIADO = "av-avisos-adiado";
    const AV_AVISOS_DESLIGOU = "av-avisos-desligou";
    let avAvisosOcupado = false;
    let avAvisosAutoPromessa = null;
    let avAvisosCartaoRelogio = null;

    /* Lembretes deste aparelho, por empresa: "Agora não" (fica 3 dias sem
       oferecer) e "desligou" (quem desligou o aviso aqui nao e religado
       sozinho). */
    function avAvisosChave(nome) { return nome + ":" + empresaId; }
    function avAvisosGuardado(nome) {
        try { return localStorage.getItem(avAvisosChave(nome)) || ""; } catch (e) { return ""; }
    }
    function avAvisosGuardar(nome, valor) {
        try {
            if (valor) localStorage.setItem(avAvisosChave(nome), String(valor));
            else localStorage.removeItem(avAvisosChave(nome));
        } catch (e) {}
    }
    function avAvisosAdiado() {
        const quando = Number(avAvisosGuardado(AV_AVISOS_ADIADO)) || 0;
        return quando > 0 && Date.now() - quando < 3 * 86400000;
    }

    function avAvisosSuporte() {
        return Boolean(window.isSecureContext && navigator.serviceWorker && window.PushManager && window.Notification);
    }

    function avAvisosEhIphone() {
        const ua = navigator.userAgent || "";
        return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    }

    function avAvisosEhCelular() {
        return avAvisosEhIphone() || /Android|Mobile/.test(navigator.userAgent || "");
    }

    function avAvisosComoLiberar() {
        if (avAvisosEhIphone())
            return "As notificações do CRM estão bloqueadas neste iPhone. Para liberar, abra Ajustes, Notificações, CRM Vendas e ligue Permitir Notificações. Depois abra o CRM de novo.";
        if (/Android/.test(navigator.userAgent || ""))
            return "As notificações do CRM estão bloqueadas neste celular. Para liberar, toque no ícone ao lado do endereço do site, depois em Permissões, e ligue Notificações. Depois abra o CRM de novo.";
        return "As notificações do CRM estão bloqueadas neste aparelho. Libere nas configurações do navegador, em Notificações, e abra esta tela de novo.";
    }

    function avAvisosNaTelaDeInicio() {
        return navigator.standalone === true ||
            Boolean(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
    }

    function avAvisosAparelho() {
        const ua = navigator.userAgent || "";
        const onde = /iPhone/.test(ua) ? "iPhone"
            : (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) ? "iPad"
            : /Android/.test(ua) ? "Android"
            : /Macintosh/.test(ua) ? "Mac" : "Computador";
        const qual = /SamsungBrowser/.test(ua) ? "Samsung Internet"
            : /Edg[/]/.test(ua) ? "Edge"
            : /Firefox[/]|FxiOS/.test(ua) ? "Firefox"
            : /OPR[/]/.test(ua) ? "Opera"
            : /Chrome[/]|CriOS/.test(ua) ? "Chrome"
            : /Safari[/]/.test(ua) ? "Safari" : "";
        return qual ? onde + " · " + qual : onde;
    }

    function avAvisosBytes(t) {
        const s = String(t || "").replace(/-/g, "+").replace(/_/g, "/");
        const b = atob(s + "===".slice(0, (4 - s.length % 4) % 4));
        const saida = new Uint8Array(b.length);
        for (let i = 0; i < b.length; i++) saida[i] = b.charCodeAt(i);
        return saida;
    }

    /* Inscricao feita com outra chave (troca de chave da AV) nao serve mais. */
    function avAvisosMesmaChave(sub) {
        try {
            const k = sub && sub.options && sub.options.applicationServerKey;
            if (!k) return true;
            const a = new Uint8Array(k), b = avAvisosBytes(AV_AVISOS_CHAVE);
            if (a.length !== b.length) return false;
            for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
            return true;
        } catch (e) { return true; }
    }

    function avAvisosInscricao(sub) {
        const j = (sub && typeof sub.toJSON === "function") ? sub.toJSON() : {};
        const k = j.keys || {};
        const limpa = function (t) { return String(t || "").replace(/[+]/g, "-").replace(/[/]/g, "_").replace(/=+$/, ""); };
        return { endpoint: String(sub.endpoint || ""), keys: { p256dh: limpa(k.p256dh), auth: limpa(k.auth) } };
    }

    async function avAvisosRegistro(criar) {
        let reg = await navigator.serviceWorker.getRegistration(AV_AVISOS_ESCOPO);
        if (!reg && criar) reg = await navigator.serviceWorker.register("/av-avisos-sw.js", { scope: AV_AVISOS_ESCOPO });
        if (!reg) return null;
        if (!reg.active) {
            const w = reg.installing || reg.waiting;
            if (w && w.state !== "activated") {
                await new Promise(function (pronto) {
                    const relogio = setTimeout(pronto, 10000);
                    w.addEventListener("statechange", function () {
                        if (w.state === "activated" || w.state === "redundant") { clearTimeout(relogio); pronto(); }
                    });
                });
            }
        }
        return reg.active ? reg : null;
    }

    async function avAvisosInscricaoAtual(criar) {
        const reg = await avAvisosRegistro(criar);
        let sub = reg ? await reg.pushManager.getSubscription() : null;
        if (sub && !avAvisosMesmaChave(sub)) {
            try { await sub.unsubscribe(); } catch (e) {}
            sub = null;
        }
        return { reg: reg, sub: sub };
    }

    function avAvisosRecado(texto, tom) {
        const r = document.getElementById("av-avisos-recado");
        if (!r) return;
        r.textContent = texto || "";
        r.setAttribute("data-tom", tom || "");
    }

    function avAvisosMostrar(estado, extra) {
        const caixa = document.getElementById("av-avisos");
        if (!caixa) return;
        const e = extra || {};
        let texto = "";
        let botoes = "";
        if (estado === "carregando") {
            texto = "Conferindo este aparelho…";
        } else if (estado === "iphone") {
            texto = "No iPhone, o aviso só funciona com o CRM na tela de início. Toque em Compartilhar, depois em “Adicionar à Tela de Início”. Abra o CRM por esse ícone e ligue o aviso aqui.";
        } else if (estado === "iphone-antigo") {
            texto = "Este iPhone precisa do iOS 16.4 ou mais novo para receber o aviso. Atualize em Ajustes, Geral, Atualização de Software.";
        } else if (estado === "sem-suporte") {
            texto = "Este navegador não mostra notificações. No celular Android, abra o CRM pelo Chrome; no iPhone, pela tela de início.";
        } else if (estado === "bloqueado") {
            texto = avAvisosComoLiberar();
        } else if (estado === "ligado") {
            const outros = Math.max(0, Number(e.outros) || 0);
            texto = "Cada pedido novo do site chega neste aparelho como notificação, mesmo com o CRM fechado." +
                (outros === 1 ? " Também está ligado em mais 1 aparelho." : outros > 1 ? " Também está ligado em mais " + outros + " aparelhos." : "");
            botoes = '<button class="secondary" type="button" id="av-avisos-testar">Mandar um aviso de teste</button>' +
                '<button class="secondary" type="button" id="av-avisos-desligar">Desligar neste aparelho</button>';
        } else {
            texto = "Receba uma notificação a cada pedido novo do site, mesmo com o CRM fechado.";
            botoes = '<button class="primary" type="button" id="av-avisos-ligar">Ligar o aviso neste aparelho</button>';
        }
        caixa.setAttribute("data-estado", estado);
        caixa.innerHTML =
            '<div class="av-a-cab"><h3 id="av-avisos-titulo">Aviso no celular</h3>' +
              (estado === "ligado" ? '<span class="av-a-selo">Ligado</span>' : "") + "</div>" +
            '<p class="av-a-texto">' + escapeHTML(texto) + "</p>" +
            (botoes ? '<div class="av-a-botoes">' + botoes + "</div>" : "") +
            '<p class="av-a-recado" id="av-avisos-recado" role="status" aria-live="polite"></p>';
        if (e.recado) avAvisosRecado(e.recado, e.tom);
        const ligar = document.getElementById("av-avisos-ligar");
        if (ligar) ligar.addEventListener("click", avAvisosLigar);
        const testar = document.getElementById("av-avisos-testar");
        if (testar) testar.addEventListener("click", avAvisosTestar);
        const desligar = document.getElementById("av-avisos-desligar");
        if (desligar) desligar.addEventListener("click", avAvisosDesligar);
    }

    function avAvisosBotoes(ligados) {
        document.querySelectorAll("#av-avisos .av-a-botoes button").forEach(function (b) { b.disabled = !ligados; });
    }

    async function avAvisosPreparar() {
        if (!document.getElementById("av-avisos")) return;
        /* Se a abertura do CRM ainda esta ligando o aviso sozinha, espera,
           para nao guardar o mesmo aparelho duas vezes. */
        if (avAvisosAutoPromessa) {
            avAvisosMostrar("carregando");
            try { await avAvisosAutoPromessa; } catch (e) {}
        }
        if (!avAvisosSuporte()) {
            const iphone = avAvisosEhIphone();
            avAvisosMostrar(iphone && !avAvisosNaTelaDeInicio() ? "iphone" : iphone ? "iphone-antigo" : "sem-suporte");
            return;
        }
        if (Notification.permission === "denied") { avAvisosMostrar("bloqueado"); return; }
        avAvisosMostrar("carregando");
        try {
            const atual = await avAvisosInscricaoAtual(true);
            const sub = Notification.permission === "granted" ? atual.sub : null;
            let r = await api("avisos_estado", { endpoint: sub ? sub.endpoint : "" });
            /* O aparelho tem a inscricao mas o CRM nao (foi tirada da lista):
               guarda de novo, sem perguntar nada. */
            if (sub && !r.este_aparelho) r = await api("avisos_ligar", { inscricao: avAvisosInscricao(sub), aparelho: avAvisosAparelho() });
            if (sub) avAvisosMostrar("ligado", { outros: Number(r.aparelhos || 0) - 1 });
            else avAvisosMostrar("desligado");
        } catch (erro) {
            avAvisosMostrar("desligado", { recado: "Não consegui conferir o aviso agora. " + (erro && erro.message ? erro.message : ""), tom: "erro" });
        }
    }

    /* Pede a permissao, inscreve e guarda no CRM. Tem que ser chamada direto
       do toque: a pergunta do aparelho precisa ser o primeiro passo. */
    async function avAvisosAtivar() {
        let permissao = Notification.permission;
        if (permissao !== "granted") permissao = await Notification.requestPermission();
        if (permissao === "denied") return { estado: "bloqueado" };
        if (permissao !== "granted") return { estado: "desligado", recado: "Para ligar, toque em Permitir quando o aparelho perguntar." };
        let sub = null;
        try {
            const atual = await avAvisosInscricaoAtual(true);
            if (!atual.reg) throw new Error("sem registro");
            sub = atual.sub || await atual.reg.pushManager.subscribe({
                userVisibleOnly: true, applicationServerKey: avAvisosBytes(AV_AVISOS_CHAVE)
            });
        } catch (e) {
            return {
                estado: "desligado", tom: "erro",
                recado: e && e.name === "NotAllowedError"
                    ? "O aparelho não deu permissão para notificações."
                    : "O serviço de notificações do aparelho não respondeu. Tente de novo em instantes."
            };
        }
        const r = await api("avisos_ligar", { inscricao: avAvisosInscricao(sub), aparelho: avAvisosAparelho() });
        avAvisosGuardar(AV_AVISOS_DESLIGOU, "");
        avAvisosGuardar(AV_AVISOS_ADIADO, "");
        return { estado: "ligado", outros: Number(r.aparelhos || 0) - 1 };
    }

    async function avAvisosLigar() {
        if (avAvisosOcupado) return;
        avAvisosOcupado = true;
        avAvisosBotoes(false);
        avAvisosRecado("Ligando…");
        try {
            const x = await avAvisosAtivar();
            if (x.estado === "ligado") {
                avAvisosMostrar("ligado", {
                    outros: x.outros,
                    recado: "Pronto, aviso ligado. Mande um teste para ver como chega.", tom: "ok"
                });
                avAvisosCartaoFechar();
            } else {
                avAvisosMostrar(x.estado, x);
            }
        } catch (erro) {
            avAvisosMostrar("desligado", { recado: "Não deu para ligar agora. " + (erro && erro.message ? erro.message : ""), tom: "erro" });
        } finally {
            avAvisosOcupado = false;
            avAvisosBotoes(true);
        }
    }

    const AV_AVISOS_ERROS = {
        ESPERE: "Acabei de mandar um. Espere uns segundos para pedir outro.",
        NAO_AUTORIZADO: "A sessão expirou. Entre no CRM de novo.",
        SESSAO_INVALIDA: "A sessão expirou. Entre no CRM de novo.",
        ENTREGA_RECUSADA: "O serviço de notificações recusou o aviso. Desligue e ligue de novo neste aparelho."
    };

    async function avAvisosTestar() {
        if (avAvisosOcupado) return;
        avAvisosOcupado = true;
        avAvisosBotoes(false);
        avAvisosRecado("Mandando…");
        try {
            const atual = await avAvisosInscricaoAtual(false);
            if (!atual.sub) { avAvisosMostrar("desligado", { recado: "O aviso não está ligado neste aparelho." }); return; }
            const resposta = await fetch("/av-avisos-teste", {
                method: "POST", cache: "no-store", credentials: "same-origin", redirect: "error",
                headers: { "Content-Type": "application/json", "Authorization": "Bearer " + tenantToken },
                body: JSON.stringify({ empresa_id: empresaId, endpoint: atual.sub.endpoint })
            });
            const d = await resposta.json().catch(function () { return null; });
            if (d && d.ok === true) {
                avAvisosRecado("Mandei. O aviso aparece em alguns segundos.", "ok");
            } else if (d && (d.erro === "APARELHO_SUMIU" || d.erro === "APARELHO_DESLIGADO")) {
                try { await atual.sub.unsubscribe(); } catch (e) {}
                avAvisosMostrar("desligado", { recado: "Este aparelho parou de receber. Ligue o aviso de novo.", tom: "erro" });
            } else {
                avAvisosRecado(AV_AVISOS_ERROS[d && d.erro] || "Não consegui mandar o teste agora. Tente de novo em instantes.", "erro");
            }
        } catch (erro) {
            avAvisosRecado("Não consegui mandar o teste agora. Tente de novo em instantes.", "erro");
        } finally {
            avAvisosOcupado = false;
            avAvisosBotoes(true);
        }
    }

    async function avAvisosDesligar() {
        if (avAvisosOcupado) return;
        avAvisosOcupado = true;
        avAvisosBotoes(false);
        avAvisosRecado("Desligando…");
        try {
            const atual = await avAvisosInscricaoAtual(false);
            const endpoint = atual.sub ? atual.sub.endpoint : "";
            await api("avisos_desligar", { endpoint: endpoint });
            avAvisosGuardar(AV_AVISOS_DESLIGOU, "1");
            if (atual.sub) { try { await atual.sub.unsubscribe(); } catch (e) {} }
            avAvisosMostrar("desligado", { recado: "Aviso desligado neste aparelho.", tom: "ok" });
        } catch (erro) {
            avAvisosRecado("Não deu para desligar agora. " + (erro && erro.message ? erro.message : ""), "erro");
        } finally {
            avAvisosOcupado = false;
            avAvisosBotoes(true);
        }
    }

    /* Ao abrir o CRM. Com a permissao ja dada neste aparelho, o aviso liga
       sozinho, sem perguntar nada. No celular sem a permissao, o aviso se
       oferece num cartao no alto da pagina: um toque em Ativar e o aparelho
       pergunta uma vez (Apple e Google nao deixam ligar sem esse toque). */
    function avAvisosAutomatico() {
        if (!avAvisosAutoPromessa) avAvisosAutoPromessa = avAvisosAutoRodar().catch(function () {});
        return avAvisosAutoPromessa;
    }

    async function avAvisosAutoRodar() {
        if (!empresaId || !tenantToken) return;
        const celular = avAvisosEhCelular();
        if (!avAvisosSuporte()) {
            if (celular && avAvisosEhIphone() && !avAvisosNaTelaDeInicio() && !avAvisosAdiado()) avAvisosCartao("iphone");
            return;
        }
        if (avAvisosGuardado(AV_AVISOS_DESLIGOU)) return;
        const permissao = Notification.permission;
        if (permissao === "denied") {
            if (celular && !avAvisosAdiado()) avAvisosCartao("bloqueado");
            return;
        }
        if (permissao !== "granted") {
            if (celular && !avAvisosAdiado()) avAvisosCartao("perguntar");
            return;
        }
        const atual = await avAvisosInscricaoAtual(true);
        let sub = atual.sub;
        if (!sub) {
            try {
                if (!atual.reg) throw new Error("sem registro");
                sub = await atual.reg.pushManager.subscribe({
                    userVisibleOnly: true, applicationServerKey: avAvisosBytes(AV_AVISOS_CHAVE)
                });
            } catch (e) {
                /* O iPhone so inscreve depois de um toque. */
                if (celular && !avAvisosAdiado()) avAvisosCartao("perguntar");
                return;
            }
        }
        const r = await api("avisos_estado", { endpoint: sub.endpoint });
        if (!r.este_aparelho) await api("avisos_ligar", { inscricao: avAvisosInscricao(sub), aparelho: avAvisosAparelho() });
    }

    function avAvisosCartaoEstilo() {
        if (document.getElementById("av-avisos-cartao-estilo")) return;
        const s = document.createElement("style");
        s.id = "av-avisos-cartao-estilo";
        s.textContent =
            "#av-avisos-cartao{box-sizing:border-box;max-width:100%;border:1px solid #d9e2f3;border-radius:10px;background:#f5f8fe;padding:12px 14px;margin:0 0 16px;display:flex;flex-direction:column;gap:8px}" +
            "#av-avisos-cartao[data-estado=ligado]{border-color:#bfe0cb;background:#eef8f2}" +
            "#av-avisos-cartao h2{margin:0;font-size:15px!important;font-weight:700!important;line-height:1.3;color:#20201e}" +
            "#av-avisos-cartao p{margin:0;font-size:13px;line-height:1.45;color:#4a4943;overflow-wrap:anywhere}" +
            "#av-avisos-cartao .av-ac-botoes{display:flex;flex-wrap:wrap;gap:8px}" +
            "#av-avisos-cartao .av-ac-recado:empty{display:none}" +
            "#av-avisos-cartao .av-ac-recado[data-tom=erro]{color:#a1321f}";
        document.head.appendChild(s);
    }

    function avAvisosCartaoFechar() {
        clearTimeout(avAvisosCartaoRelogio);
        const c = document.getElementById("av-avisos-cartao");
        if (c) c.remove();
    }

    function avAvisosCartaoAdiar() {
        avAvisosGuardar(AV_AVISOS_ADIADO, String(Date.now()));
        avAvisosCartaoFechar();
    }

    function avAvisosCartao(estado, extra) {
        const e = extra || {};
        let c = document.getElementById("av-avisos-cartao");
        if (!c) {
            const cabeca = document.querySelector(".content .page-head");
            if (!cabeca || !cabeca.parentNode) return;
            avAvisosCartaoEstilo();
            c = document.createElement("section");
            c.id = "av-avisos-cartao";
            c.setAttribute("aria-labelledby", "av-avisos-cartao-titulo");
            cabeca.parentNode.insertBefore(c, cabeca.nextSibling);
        }
        clearTimeout(avAvisosCartaoRelogio);
        let titulo = "Aviso de pedido no celular";
        let texto = "";
        let botoes = "";
        if (estado === "iphone") {
            titulo = "Aviso de pedido no iPhone";
            texto = "Para o iPhone avisar a cada pedido novo do site, o CRM precisa estar na tela de início. Toque em Compartilhar, depois em “Adicionar à Tela de Início”, e abra o CRM pelo ícone da AV.";
            botoes = '<button class="secondary" type="button" data-av-ac="adiar">Entendi</button>';
        } else if (estado === "bloqueado") {
            texto = avAvisosComoLiberar();
            botoes = '<button class="secondary" type="button" data-av-ac="adiar">Agora não</button>';
        } else if (estado === "ligado") {
            titulo = "Aviso ligado neste celular";
            texto = "Cada pedido novo do site chega aqui como notificação, mesmo com o CRM fechado.";
        } else {
            texto = "Receba uma notificação a cada pedido novo do site, mesmo com o CRM fechado. Toque em Ativar e depois em Permitir.";
            botoes = '<button class="primary" type="button" data-av-ac="ativar">Ativar aviso</button>' +
                '<button class="secondary" type="button" data-av-ac="adiar">Agora não</button>';
        }
        c.setAttribute("data-estado", estado);
        c.innerHTML =
            '<h2 id="av-avisos-cartao-titulo">' + escapeHTML(titulo) + "</h2>" +
            "<p>" + escapeHTML(texto) + "</p>" +
            (botoes ? '<div class="av-ac-botoes">' + botoes + "</div>" : "") +
            '<p class="av-ac-recado" role="status" aria-live="polite"></p>';
        const recado = c.querySelector(".av-ac-recado");
        recado.textContent = e.recado || "";
        recado.setAttribute("data-tom", e.tom || "");
        c.querySelectorAll("[data-av-ac]").forEach(function (b) {
            b.addEventListener("click", b.getAttribute("data-av-ac") === "ativar" ? avAvisosCartaoAtivar : avAvisosCartaoAdiar);
        });
        if (estado === "ligado") avAvisosCartaoRelogio = setTimeout(avAvisosCartaoFechar, 6000);
    }

    async function avAvisosCartaoAtivar() {
        if (avAvisosOcupado) return;
        avAvisosOcupado = true;
        const c = document.getElementById("av-avisos-cartao");
        if (c) {
            c.querySelectorAll("button").forEach(function (b) { b.disabled = true; });
            const r = c.querySelector(".av-ac-recado");
            if (r) { r.textContent = "Ligando…"; r.setAttribute("data-tom", ""); }
        }
        try {
            const x = await avAvisosAtivar();
            if (x.estado === "ligado" || x.estado === "bloqueado") avAvisosCartao(x.estado);
            else avAvisosCartao("perguntar", { recado: x.recado, tom: x.tom });
        } catch (erro) {
            avAvisosCartao("perguntar", { recado: "Não deu para ligar agora. " + (erro && erro.message ? erro.message : ""), tom: "erro" });
        } finally {
            avAvisosOcupado = false;
        }
    }

    /* ---------- foto de cada cor ----------
       Embaixo de cada foto aparece "Esta foto é da cor:" quando o produto
       tem duas cores ou mais. A escolha vai em catalogo.fotos_cor, no formato
       { "<marca da foto>": "<cor>" }. A marca e o tamanho do texto da foto e
       os ultimos 32 caracteres dele, a mesma conta do banco
       (crm_catalogo_marca_da_foto): assim a cor acompanha a foto quando ela
       muda de lugar ou outra foto e apagada. */
    let avCorFotos = {};
    let avCorFotosLigado = false;

    function avMarcaFoto(src) {
        const t = String(src || "");
        return t.length + ":" + t.slice(-32);
    }
    function avCorChave(c) {
        return String(c == null ? "" : c).trim().slice(0, 50).toLowerCase();
    }
    function avCorFotosValidas(m) {
        const saida = {};
        if (m && typeof m === "object" && !Array.isArray(m)) {
            Object.keys(m).forEach((k) => {
                const c = String(m[k] == null ? "" : m[k]).trim().slice(0, 50);
                if (c && k.length <= 64) saida[k] = c;
            });
        }
        return saida;
    }
    function avCoresDe(variacoes) {
        const vistas = new Map();
        (variacoes || []).forEach((v) => {
            const c = String((v && v.cor) || "").trim().slice(0, 50);
            const k = avCorChave(c);
            if (c && !vistas.has(k)) vistas.set(k, c);
        });
        return Array.from(vistas.values());
    }
    function avCorFotosLer(produto) {
        avCorFotos = avCorFotosValidas(produto && produto.fotos_cor);
        avCorFotosLigar();
    }
    /* O que vai para o banco: so as fotos que estao no cadastro e so as cores
       que o produto ainda tem, escritas como estao nas variacoes. */
    function avCorFotosEscrever(imagens, variacoes) {
        const cores = new Map(avCoresDe(variacoes).map((c) => [avCorChave(c), c]));
        const saida = {};
        (imagens || []).forEach((src) => {
            const k = avMarcaFoto(src);
            const c = avCorFotos[k];
            if (c && cores.has(avCorChave(c))) saida[k] = cores.get(avCorChave(c));
        });
        return saida;
    }
    /* Quem salva sem abrir o cadastro (promocao rapida, importacao) leva a
       marcacao que ja estava gravada, para nao apagar. */
    function avCorFotosGuardadas(produto) {
        return avCorFotosValidas(produto && produto.fotos_cor);
    }
    function avCorFotosEstilo() {
        if (document.getElementById("av-cor-foto-estilo")) return;
        const s = document.createElement("style");
        s.id = "av-cor-foto-estilo";
        s.textContent =
            ".av-cor-foto{display:flex;flex-direction:column;gap:6px;min-width:0}" +
            ".av-cor-foto-campo{display:flex;flex-direction:column;gap:4px;margin:0;font-size:12.5px;font-weight:600;color:#4a4943;text-transform:none;letter-spacing:normal}" +
            ".av-cor-foto-campo select{width:100%;box-sizing:border-box;min-height:40px;margin:0;padding:7px 9px;border:1px solid #d6d4cc;border-radius:8px;background:#fff;font:inherit;font-size:14px;font-weight:500;color:#1c2a38;cursor:pointer}" +
            ".av-cor-foto-campo select.av-marcada{border-color:#2b6e93;box-shadow:0 0 0 1px #2b6e93}" +
            ".av-cor-foto-campo select:focus-visible{outline:2px solid #2b6e93;outline-offset:1px}" +
            /* o tema do CRM poe 42px de folga para a setinha; aqui cabe menos, para "Todas as cores" caber inteiro */
            "html body #photo-preview-grid:not(#av-cor-1):not(#av-cor-2) .av-cor-foto-campo select{padding-left:10px!important;padding-right:30px!important;background-position:right 8px center!important}" +
            ".av-cor-foto-dica{grid-column:1/-1;margin:2px 0 0;font-size:12.5px;line-height:1.45;color:#5b5a55}" +
            /* dentro de cada cor em "Cores e tamanhos": a foto daquela cor */
            ".av-cor-linha-foto{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:12px 14px;min-width:0;margin:0;padding-top:12px;border-top:1px dashed #dfe5ea}" +
            /* o tema do CRM pinta toda borda de botao com !important e dois ids; aqui vai com mais */
            "html body #variant-list .av-cor-quadro:not(#av-q1):not(#av-q2):not(#av-q3){flex:0 0 auto;box-sizing:border-box;width:120px!important;height:120px!important;min-height:0!important;max-width:none!important;margin:0!important;padding:8px!important;display:flex!important;flex-direction:column;align-items:center;justify-content:center;gap:5px;border:2px dashed #2B5BD7!important;border-radius:14px!important;background:#EDF3FF!important;color:#1F3F94!important;font:inherit;font-size:13.5px!important;font-weight:700!important;line-height:1.2!important;text-align:center;cursor:pointer;box-shadow:none!important;overflow:hidden;transition:background .15s,border-color .15s}" +
            "html body #variant-list .av-cor-quadro:not(#av-q1):not(#av-q2):not(#av-q3):hover{background:#DCE8FF!important;border-style:solid!important}" +
            "html body #variant-list .av-cor-quadro:not(#av-q1):not(#av-q2):not(#av-q3):focus-visible{outline:3px solid #2B5BD7!important;outline-offset:2px}" +
            "html body #variant-list .av-cor-quadro.av-com-foto:not(#av-q1):not(#av-q2):not(#av-q3){padding:0!important;border:2px solid #2B5BD7!important;background:#fff!important}" +
            "html body #variant-list .av-cor-quadro:not(#av-q1):not(#av-q2):not(#av-q3):disabled{border-color:#B8C3D1!important;background:#F4F6F9!important;color:#6B7A8C!important;cursor:default;opacity:1!important}" +
            ".av-cor-quadro img{display:block;width:100%;height:100%;object-fit:cover}" +
            ".av-cor-quadro svg{flex:0 0 auto}" +
            ".av-cor-quadro-cor{max-width:100%;font-size:12px;font-weight:500;color:#3D536F;overflow-wrap:anywhere}" +
            ".av-cor-linha-acoes{display:flex;flex-direction:column;align-items:flex-start;gap:8px;min-width:0}" +
            ".av-cor-linha-botoes{display:flex;flex-wrap:wrap;gap:8px}" +
            ".av-cor-linha-texto{font-size:13px;font-weight:600;color:#4a4943}" +
            ".av-cor-linha-nota{font-size:12.5px;line-height:1.4;color:#6b6a63}" +
            /* com cor, "Fotos do item" fica so com as fotos que ja existem */
            ".av-fotos-por-cor .photo-controls{display:none!important}" +
            ".av-fotos-por-cor .photo-area-multiple{grid-template-columns:minmax(0,1fr)!important}" +
            ".av-fotos-por-cor.av-fotos-vazias .photo-area{display:none!important}";
        document.head.appendChild(s);
    }
    /* Com cor, a foto entra pelo quadrado de cada cor em "Cores e tamanhos":
       some o envio de "Fotos do item" (o botao de escolher arquivos e o
       Remover todas). As fotos que ja existem continuam ali, com o x para
       tirar; sem foto nenhuma, fica so o titulo com o recado. Sem cor, ou
       servico, fica como sempre foi. */
    const AV_FOTOS_TEXTO_COR = "A foto de cada cor entra pelo quadrado dela, em Cores e tamanhos. A primeira foto é a principal.";
    function avCorEnvioPintar() {
        const entrada = elements.photo;
        const bloco = entrada && entrada.closest ? entrada.closest(".full") : null;
        if (!bloco) return;
        avCorFotosEstilo();
        const servico = elements.type && elements.type.value === "Serviço";
        const comCor = !servico && avCoresDe(draftVariants).length > 0;
        bloco.classList.toggle("av-fotos-por-cor", comCor);
        bloco.classList.toggle("av-fotos-vazias", comCor && !draftImages.length);
        const nota = bloco.querySelector(".field-title-row small");
        if (nota) {
            if (!nota.hasAttribute("data-av-texto")) nota.setAttribute("data-av-texto", nota.textContent);
            const texto = comCor ? AV_FOTOS_TEXTO_COR : nota.getAttribute("data-av-texto");
            if (nota.textContent !== texto) nota.textContent = texto;
        }
    }
    function avCorFotosPintar() {
        const grade = elements.photoPreviewGrid;
        if (!grade) return;
        avCorFotosEstilo();
        const servico = elements.type && elements.type.value === "Serviço";
        const cores = servico ? [] : avCoresDe(draftVariants);
        const mostrar = cores.length >= 2;
        const itens = Array.prototype.slice.call(grade.querySelectorAll(".photo-preview-item"));
        itens.forEach((item, i) => {
            let caixa = item.parentNode;
            if (!caixa.classList.contains("av-cor-foto")) {
                caixa = document.createElement("div");
                caixa.className = "av-cor-foto";
                item.parentNode.insertBefore(caixa, item);
                caixa.appendChild(item);
            }
            let campo = caixa.querySelector(".av-cor-foto-campo");
            if (!mostrar) {
                if (campo) campo.remove();
                return;
            }
            if (!campo) {
                campo = document.createElement("label");
                campo.className = "av-cor-foto-campo";
                campo.innerHTML = '<span>Esta foto é da cor:</span><select data-av-cor-foto=""></select>';
                caixa.appendChild(campo);
            }
            const sel = campo.querySelector("select");
            sel.setAttribute("data-av-cor-foto", String(i));
            sel.setAttribute("aria-label", "Cor da foto " + (i + 1));
            const marcada = avCorChave(avCorFotos[avMarcaFoto(draftImages[i])]);
            sel.innerHTML = '<option value="">Todas as cores</option>' + cores.map((c) =>
                '<option value="' + escapeHTML(c) + '"' + (avCorChave(c) === marcada ? " selected" : "") + ">" +
                escapeHTML(c) + "</option>").join("");
            sel.classList.toggle("av-marcada", Boolean(sel.value));
        });
        /* Com duas cores ou mais, explica o campo. Com uma cor so, o botao
           de foto fica dentro da cor, em "Cores e tamanhos". */
        const texto = itens.length && mostrar
            ? 'No site, quando o cliente toca numa cor, aparece a foto marcada com ela. Foto em "Todas as cores" serve para qualquer cor.'
            : "";
        let dica = grade.querySelector(".av-cor-foto-dica");
        if (texto) {
            if (!dica) {
                dica = document.createElement("p");
                dica.className = "av-cor-foto-dica";
                grade.appendChild(dica);
            }
            dica.textContent = texto;
        } else if (dica) {
            dica.remove();
        }
        avCorLinhasPintar();
    }
    /* Em "Cores e tamanhos", dentro de cada cor, um quadrado destacado para
       por a foto dela. A foto entra junto das outras ja marcada com a cor. Se
       a cor ja tem foto, o quadrado mostra a foto, com Trocar e Remover. Linha repetida da
       mesma cor (Azul 33, Azul 34) usa a foto da primeira. */
    const AV_COR_CAMERA = '<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.8l1.4-2h6.6l1.4 2h1.8A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><circle cx="12" cy="13" r="3.6"/></svg>';
    let avCorNomes = [];
    function avCorNomesGuardar() {
        avCorNomes = draftVariants.map((v) => String((v && v.cor) || "").trim().slice(0, 50));
    }
    function avCorFotoDaCor(chave) {
        if (!chave) return -1;
        for (let i = 0; i < draftImages.length; i++) {
            if (avCorChave(avCorFotos[avMarcaFoto(draftImages[i])]) === chave) return i;
        }
        return -1;
    }
    function avCorLinhasPintar() {
        try { avCorEnvioPintar(); } catch (e) {}
        const lista = elements.variantList;
        if (!lista) return;
        avCorFotosEstilo();
        avCorFotosLigar();
        const vistas = new Set();
        lista.querySelectorAll(".variant-row[data-variant-index]").forEach((linha) => {
            const idx = Number(linha.getAttribute("data-variant-index"));
            const v = draftVariants[idx];
            if (!v) return;
            const nome = String(v.cor || "").trim().slice(0, 50);
            const chave = avCorChave(nome);
            const nomeH = escapeHTML(nome);
            let estado, html;
            if (!chave) {
                estado = "sem-nome";
                html = '<button type="button" class="av-cor-quadro" disabled>' + AV_COR_CAMERA + '<span>Escreva o nome da cor</span></button>';
            } else if (vistas.has(chave)) {
                estado = "repete:" + nome;
                html = '<span class="av-cor-linha-nota">Usa a mesma foto da primeira linha ' + nomeH + '.</span>';
            } else {
                vistas.add(chave);
                const p = avCorFotoDaCor(chave);
                const arquivo = '<input type="file" accept="image/jpeg,image/png,image/webp" hidden data-av-cor-arquivo="' + idx + '">';
                if (p < 0) {
                    estado = "sem-foto:" + idx + ":" + nome;
                    html = '<button type="button" class="av-cor-quadro" data-av-cor-escolher="' + idx + '" aria-label="Adicionar foto da cor ' + nomeH + '">' +
                        AV_COR_CAMERA + '<span>Adicionar foto</span><span class="av-cor-quadro-cor">' + nomeH + '</span></button>' + arquivo;
                } else {
                    estado = "foto:" + idx + ":" + nome + ":" + avMarcaFoto(draftImages[p]);
                    html = '<button type="button" class="av-cor-quadro av-com-foto" data-av-cor-escolher="' + idx + '" aria-label="Trocar a foto da cor ' + nomeH + '">' +
                        '<img src="' + escapeHTML(draftImages[p]) + '" alt="Foto da cor ' + nomeH + '" decoding="async"></button>' +
                        '<div class="av-cor-linha-acoes"><span class="av-cor-linha-texto">Foto do ' + nomeH + '</span><div class="av-cor-linha-botoes">' +
                        '<button type="button" class="secondary av-cor-linha-botao" data-av-cor-escolher="' + idx + '" aria-label="Trocar a foto da cor ' + nomeH + '">Trocar foto</button>' +
                        '<button type="button" class="secondary av-cor-linha-botao" data-av-cor-remover="' + idx + '" aria-label="Remover a foto da cor ' + nomeH + '">Remover foto</button>' +
                        '</div></div>' + arquivo;
                }
            }
            let caixa = linha.querySelector(".av-cor-linha-foto");
            if (!caixa) {
                caixa = document.createElement("div");
                caixa.className = "av-cor-linha-foto";
                linha.appendChild(caixa);
            }
            /* so redesenha o que mudou, para a miniatura nao piscar a cada letra */
            if (caixa.getAttribute("data-av-estado") !== estado) {
                caixa.setAttribute("data-av-estado", estado);
                caixa.innerHTML = html;
            }
        });
    }
    async function avCorFotoArquivo(entrada) {
        const idx = Number(entrada.getAttribute("data-av-cor-arquivo"));
        const arquivo = entrada.files && entrada.files[0];
        const v = draftVariants[idx];
        if (!arquivo || !v) return;
        const nome = String(v.cor || "").trim().slice(0, 50);
        const chave = avCorChave(nome);
        if (!chave) return;
        if (!["image/jpeg", "image/png", "image/webp"].includes(arquivo.type)) {
            showToast("Escolha somente imagens JPG, PNG ou WEBP.");
            entrada.value = "";
            return;
        }
        if (avCorFotoDaCor(chave) < 0 && draftImages.length >= MAX_IMAGES) {
            showToast("Já tem " + MAX_IMAGES + " fotos, que é o limite. Remova uma em Fotos do item para pôr a desta cor.");
            entrada.value = "";
            return;
        }
        try {
            elements.saveProduct.disabled = true;
            elements.saveProduct.textContent = "Processando fotos...";
            const foto = await resizeImage(arquivo);
            /* a cor pode ter mudado enquanto a foto era preparada */
            const agora = avCorFotoDaCor(chave);
            const igual = draftImages.indexOf(foto);
            if (agora >= 0) {
                delete avCorFotos[avMarcaFoto(draftImages[agora])];
                if (igual >= 0 && igual !== agora) draftImages.splice(agora, 1);
                else draftImages[agora] = foto;
            } else if (igual < 0) {
                if (draftImages.length >= MAX_IMAGES) {
                    showToast("Já tem " + MAX_IMAGES + " fotos, que é o limite. Remova uma em Fotos do item para pôr a desta cor.");
                    return;
                }
                draftImages.push(foto);
            }
            avCorFotos[avMarcaFoto(foto)] = nome;
            renderPhotoPreviewGrid();
        } catch (erro) {
            console.error(erro);
            showToast("Não foi possível processar a foto.");
        } finally {
            elements.saveProduct.disabled = false;
            elements.saveProduct.textContent = "Salvar";
            entrada.value = "";
        }
    }
    function avCorFotoRemover(idx) {
        const v = draftVariants[idx];
        if (!v) return;
        const p = avCorFotoDaCor(avCorChave(v.cor));
        if (p < 0) return;
        delete avCorFotos[avMarcaFoto(draftImages[p])];
        draftImages.splice(p, 1);
        renderPhotoPreviewGrid();
    }
    /* Trocar o nome da cor leva a foto junto (Preto vira Preta, a foto
       continua dela; com duas linhas Preto, vai quando a ultima muda). Nao
       leva quando o nome novo e de outra cor que ja tem foto propria (nao
       mistura as duas); com o campo vazio, espera o nome novo. */
    function avCorRenomear(idx, valor) {
        if (!(idx >= 0)) return;
        const novoNome = String(valor || "").trim().slice(0, 50);
        const novo = avCorChave(novoNome);
        const velho = avCorChave(avCorNomes[idx]);
        if (!novo || novo === velho) {
            if (novo) avCorNomes[idx] = novoNome;
            return;
        }
        const outra = (k) => draftVariants.some((x, j) => j !== idx && avCorChave(x && x.cor) === k);
        if (outra(novo) && avCorFotoDaCor(novo) >= 0) return;
        if (velho && !outra(velho)) {
            Object.keys(avCorFotos).forEach((k) => {
                if (avCorChave(avCorFotos[k]) === velho) avCorFotos[k] = novoNome;
            });
        }
        avCorNomes[idx] = novoNome;
    }
    function avCorFotosLigar() {
        if (avCorFotosLigado) return;
        avCorFotosLigado = true;
        const repintar = () => { try { avCorFotosPintar(); } catch (e) {} };
        const grade = elements.photoPreviewGrid;
        if (grade) grade.addEventListener("change", (e) => {
            const sel = e.target && e.target.closest ? e.target.closest("select[data-av-cor-foto]") : null;
            if (!sel) return;
            const i = Number(sel.getAttribute("data-av-cor-foto"));
            if (!draftImages[i]) return;
            const k = avMarcaFoto(draftImages[i]);
            if (sel.value) avCorFotos[k] = sel.value;
            else delete avCorFotos[k];
            sel.classList.toggle("av-marcada", Boolean(sel.value));
        });
        if (elements.variantList) {
            elements.variantList.addEventListener("input", (e) => {
                const alvo = e.target;
                if (!alvo || !alvo.dataset || alvo.dataset.variantField !== "cor") return;
                const linha = alvo.closest("[data-variant-index]");
                try { avCorRenomear(linha ? Number(linha.getAttribute("data-variant-index")) : -1, alvo.value); } catch (x) {}
                repintar();
            });
            elements.variantList.addEventListener("click", (e) => {
                const alvo = e.target && e.target.closest ? e.target : null;
                if (!alvo) return;
                if (alvo.closest("[data-remove-variant]")) { repintar(); return; }
                const escolher = alvo.closest("[data-av-cor-escolher]");
                if (escolher) {
                    const caixa = escolher.closest(".av-cor-linha-foto");
                    const entrada = caixa ? caixa.querySelector("[data-av-cor-arquivo]") : null;
                    if (entrada) entrada.click();
                    return;
                }
                const remover = alvo.closest("[data-av-cor-remover]");
                if (remover) avCorFotoRemover(Number(remover.getAttribute("data-av-cor-remover")));
            });
            elements.variantList.addEventListener("change", (e) => {
                const entrada = e.target && e.target.closest ? e.target.closest("[data-av-cor-arquivo]") : null;
                if (entrada) avCorFotoArquivo(entrada);
            });
        }
        if (elements.type) elements.type.addEventListener("change", repintar);
    }


`;

export const REMENDOS = [
  /* 1. as funcoes novas, antes de quem as usa */
  ["    function openModal(product = null) {",
   AJUDANTES + "    function openModal(product = null) {"],

  /* 2. abrir o produto preenche a secao (a linha de cima entra na ancora
        porque "elements.photo.value" sozinho aparece 5 vezes no arquivo) */
  ['        elements.description.value = normalized?.descricao || "";\n        elements.photo.value = "";',
   '        elements.description.value = normalized?.descricao || "";\n        elements.photo.value = "";\n        avSiteLer(normalized);\n        avCorFotosLer(normalized);'],

  /* 3. salvar leva os ajustes do site junto */
  ["                variacoes: variants.map(v => ({cor:v.cor, tamanho:v.tamanho, hex:sanitizeHex(v.hex)}))\n            }",
   "                variacoes: variants.map(v => ({cor:v.cor, tamanho:v.tamanho, hex:sanitizeHex(v.hex)})),\n                site: avSiteEscrever(),\n                fotos_cor: avCorFotosEscrever(images, variants)\n            }"],

  /* 4. a importacao NAO pode apagar os ajustes de quem ja estava no site */
  ["imagens:getProductImages(candidate),variacoes:getProductVariants(candidate).map(v=>({cor:v.cor,tamanho:v.tamanho,hex:v.hex}))}",
   "imagens:getProductImages(candidate),variacoes:getProductVariants(candidate).map(v=>({cor:v.cor,tamanho:v.tamanho,hex:v.hex})),\n                            site:(existing && existing.site && typeof existing.site === \"object\") ? existing.site : {},\n                            fotos_cor:avCorFotosGuardadas(existing)}"],

  /* 5. a lista mostra quem esta no site */
  ['                    <span class="stock">${stockText}</span>\n                </div>',
   '                    <span class="stock">${stockText}</span>\n                </div>\n                ${avSiteSelo(product)}'],

  /* 6. os dois botoes de edicao rapida, junto dos outros do card */
  ['                    <button class="danger" type="button" data-action="excluir" data-id="${escapeHTML(product.id)}">Excluir</button>\n                </div>',
   '                    <button class="danger" type="button" data-action="excluir" data-id="${escapeHTML(product.id)}">Excluir</button>\n                    ${avRapidoBotoes(product)}\n                </div>'],

  /* 7. o que cada um faz ao ser clicado */
  ['        if (action === "edit") return openModal(product);',
   `        if (action === "av-promo") {
            const card = button.closest(".product-card");
            if (card) avRapidoAbrir(card, product);
            return;
        }
        if (action === "av-fora") {
            return showToast("Este item está fora do site. Abra o cadastro e marque \\"Mostrar este item no site\\".");
        }
        if (action === "edit") return openModal(product);`],

  /* 8. os botoes da loja e dos pedidos aparecem ao abrir a pagina */
  ['    try { avAtualizarBotaoDesfazer(); } catch (e) {}',
   '    try { avAtualizarBotaoDesfazer(); } catch (e) {}\n    try { avLojaBotao(); } catch (e) {}\n    try { avPedidosBotao(); } catch (e) {}\n    try { avAvisosAutomatico(); } catch (e) {}'],

  /* 9. depois de desenhar as fotos, o "Esta foto é da cor:" embaixo de cada uma */
  ['                    aria-label="Remover foto ${index + 1}"\n                >×</button>\n            </div>\n        `).join("");\n    }',
   '                    aria-label="Remover foto ${index + 1}"\n                >×</button>\n            </div>\n        `).join("");\n        try { avCorFotosPintar(); } catch (e) {}\n    }'],

  /* 10. depois de desenhar as cores, o botao de foto dentro de cada uma */
  ["        syncStockFromVariants();\n    }\n\n    function syncStockFromVariants() {",
   "        try { avCorNomesGuardar(); avCorLinhasPintar(); } catch (e) {}\n        syncStockFromVariants();\n    }\n\n    function syncStockFromVariants() {"],

  /* 11. sem foto nenhuma a grade sai antes do 9; a cor tambem precisa saber */
  ["            elements.photoPreviewGrid.innerHTML = `<div class=\"photo-empty\">Sem fotos</div>`;\n            return;",
   "            elements.photoPreviewGrid.innerHTML = `<div class=\"photo-empty\">Sem fotos</div>`;\n            try { avCorLinhasPintar(); } catch (e) {}\n            return;"],
];