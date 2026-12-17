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
   '                    <span class="stock">${stockText}</span>\n                </div>\n                ${avSiteSelo(product)}']
];
