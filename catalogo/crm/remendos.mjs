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


`;

export const REMENDOS = [
  /* 1. as funcoes novas, antes de quem as usa */
  ["    function openModal(product = null) {",
   AJUDANTES + "    function openModal(product = null) {"],

  /* 2. abrir o produto preenche a secao (a linha de cima entra na ancora
        porque "elements.photo.value" sozinho aparece 5 vezes no arquivo) */
  ['        elements.description.value = normalized?.descricao || "";\n        elements.photo.value = "";',
   '        elements.description.value = normalized?.descricao || "";\n        elements.photo.value = "";\n        avSiteLer(normalized);'],

  /* 3. salvar leva os ajustes do site junto */
  ["                variacoes: variants.map(v => ({cor:v.cor, tamanho:v.tamanho, hex:sanitizeHex(v.hex)}))\n            }",
   "                variacoes: variants.map(v => ({cor:v.cor, tamanho:v.tamanho, hex:sanitizeHex(v.hex)})),\n                site: avSiteEscrever()\n            }"],

  /* 4. a importacao NAO pode apagar os ajustes de quem ja estava no site */
  ["imagens:getProductImages(candidate),variacoes:getProductVariants(candidate).map(v=>({cor:v.cor,tamanho:v.tamanho,hex:v.hex}))}",
   "imagens:getProductImages(candidate),variacoes:getProductVariants(candidate).map(v=>({cor:v.cor,tamanho:v.tamanho,hex:v.hex})),\n                            site:(existing && existing.site && typeof existing.site === \"object\") ? existing.site : {}}"],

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
        if (action === "edit") return openModal(product);`]
];
