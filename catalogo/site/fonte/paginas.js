/* Monta o HTML do catálogo público. Tudo é desenhado no servidor para que a
   primeira tela apareça pronta e para que o Google leia os produtos. O
   JavaScript do navegador só cuida da sacola e dos filtros. */

import { ESTILO } from "./estilo.js";
import { NAVEGADOR } from "./navegador.js";

/* O visual e o comportamento ficam guardados no navegador por um ano, para a
   loja abrir rapido. So que, com um numero de versao escrito na mao, quem ja
   visitou continuava um ano com o visual antigo. Entao a versao sai do proprio
   conteudo dos dois arquivos: mudou uma virgula, o endereco muda junto e o
   navegador baixa o novo na hora, sem ninguem precisar limpar nada. */
export const VERSAO = assinatura(ESTILO + NAVEGADOR);

export function escapar(texto) {
  return String(texto == null ? "" : texto)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/* Mostra o numero do jeito que a gente le, nao do jeito que o banco guarda. */
export function telefoneBonito(bruto) {
  const so = String(bruto || "").replace(/\D/g, "");
  if (so.length === 13 && so.startsWith("55")) return `(${so.slice(2, 4)}) ${so.slice(4, 9)}-${so.slice(9)}`;
  if (so.length === 12 && so.startsWith("55")) return `(${so.slice(2, 4)}) ${so.slice(4, 8)}-${so.slice(8)}`;
  if (so.length === 11) return `(${so.slice(0, 2)}) ${so.slice(2, 7)}-${so.slice(7)}`;
  if (so.length === 10) return `(${so.slice(0, 2)}) ${so.slice(2, 6)}-${so.slice(6)}`;
  return String(bruto || "");
}

export function dinheiro(valor) {
  const n = Number(valor);
  if (!isFinite(n)) return "";
  return "R$ " + n.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function urlFoto(base, produtoId, indice) {
  return `${base}/imagem/${produtoId}/${indice}`;
}

function cabecalhoDaLoja(loja, base, titulo, descricao, canonica, imagemSocial) {
  const corDestaque = (loja && loja.cores && loja.cores.destaque) || "#2b6e93";
  const corFundo = (loja && loja.cores && loja.cores.fundo) || "#f6f5f2";
  const corTinta = (loja && loja.cores && loja.cores.tinta) || "#20201e";
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${escapar(titulo)}</title>
<meta name="description" content="${escapar(descricao)}">
<link rel="canonical" href="${escapar(canonica)}">
<meta name="theme-color" content="${escapar(corFundo)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${escapar(loja.titulo)}">
<meta property="og:title" content="${escapar(titulo)}">
<meta property="og:description" content="${escapar(descricao)}">
<meta property="og:url" content="${escapar(canonica)}">
<meta property="og:locale" content="pt_BR">
${imagemSocial ? `<meta property="og:image" content="${escapar(imagemSocial)}">` : ""}
<meta name="twitter:card" content="${imagemSocial ? "summary_large_image" : "summary"}">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500&display=swap">
<link rel="stylesheet" href="/assets/estilo.css?v=${VERSAO}">
<style>:root{--superficie:${escapar(corFundo)};--tinta:${escapar(corTinta)};--foco:${escapar(corDestaque)}}</style>
</head>
<body data-loja="${escapar(loja.slug)}" data-base="${escapar(base)}">
<a class="pular" href="#conteudo">Ir direto para os produtos</a>`;
}

/* O logo e o banner ficam guardados no banco como um texto comprido. Mandar
   esse texto dentro de cada pagina pesaria em toda visita, entao a pagina so
   aponta para /marca/logo e o navegador guarda a imagem. O "v" muda sozinho
   quando a loja troca o logo, para o novo aparecer na hora. */
function assinatura(texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36) + texto.length.toString(36);
}

/* Quando a loja tem dominio proprio, o "base" e vazio. Um href vazio nao leva
   a lugar nenhum: o navegador so recarrega a pagina em que a pessoa esta. Por
   isso todo link para a tela inicial passa por aqui. */
function inicio(base) {
  return base || "/";
}

export function marcaDaLoja(loja, base, qual) {
  const bruto = String((qual === "banner" ? loja.banner : loja.logo) || "").trim();
  if (!bruto) return "";
  if (/^https:\/\//i.test(bruto)) return bruto;
  if (!/^data:image\//i.test(bruto)) return "";
  return `${base}/marca/${qual}?v=${assinatura(bruto)}`;
}

const ICONE_SACOLA = `<svg class="icone" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5.6 7.6h12.8l-1.1 12.1a1.6 1.6 0 0 1-1.6 1.4H8.3a1.6 1.6 0 0 1-1.6-1.4Z"/><path d="M8.9 10.2V6.9a3.1 3.1 0 0 1 6.2 0v3.3"/></svg>`;

function topo(loja, base) {
  const logo = marcaDaLoja(loja, base, "logo");
  return `<header class="topo">
  <div class="faixa topo-grade">
    <a class="marca" href="${escapar(inicio(base))}">
      ${logo ? `<img class="logo-topo" src="${escapar(logo)}" alt="" loading="eager" decoding="async">` : ""}<span class="marca-nome">${escapar(loja.titulo)}</span>
    </a>
    <a class="botao-sacola" href="${escapar(base)}/sacola" data-ir-sacola>
      ${ICONE_SACOLA}<span>Sacola</span>
      <span class="conta-sacola" data-conta-sacola hidden>0</span>
    </a>
  </div>
</header>`;
}

/* O botao que acompanha a rolagem. So aparece depois que tem alguma coisa na
   sacola, e leva direto para fechar o pedido. */
function carrinho(base) {
  return `<a class="carrinho" href="${escapar(base)}/sacola" data-carrinho data-ir-sacola hidden>
    ${ICONE_SACOLA}<span>Ver a sacola</span>
    <span class="conta-sacola" data-conta-sacola hidden>0</span>
  </a>`;
}

function rodape(loja, base) {
  const logo = marcaDaLoja(loja, base, "logo");
  const contato = [];
  if (loja.whatsapp) {
    const so = String(loja.whatsapp).replace(/\D/g, "");
    contato.push(`<li><a href="https://wa.me/${escapar(so)}">WhatsApp ${escapar(telefoneBonito(loja.whatsapp))}</a></li>`);
  }
  if (loja.endereco) contato.push(`<li>${escapar(loja.endereco)}</li>`);
  if (loja.horarios) contato.push(`<li>${escapar(loja.horarios)}</li>`);
  const blocos = [];
  if (loja.descricao) {
    blocos.push(`<div><h2>A loja</h2><p>${escapar(loja.descricao)}</p></div>`);
  }
  if (contato.length) blocos.push(`<div><h2>Falar com a gente</h2><ul>${contato.join("")}</ul></div>`);
  if (loja.politica_trocas) {
    blocos.push(`<div><h2>Trocas</h2><p>${escapar(loja.politica_trocas)}</p></div>`);
  }
  if (loja.pagamentos) {
    blocos.push(`<div><h2>Formas de pagamento</h2><p>${escapar(loja.pagamentos)}</p></div>`);
  }
  return `<footer class="rodape">
  ${logo ? `<div class="faixa rodape-marca"><a href="${escapar(inicio(base))}" aria-label="${escapar(loja.titulo)}"><img src="${escapar(logo)}" alt="" loading="lazy" decoding="async"></a></div>` : ""}
  ${blocos.length ? `<div class="faixa rodape-grade">${blocos.join("")}</div>` : ""}
  <div class="faixa creditos">${escapar(loja.titulo)} — o pedido é fechado pelo WhatsApp, sem pagamento neste site.</div>
</footer>`;
}

function fim(dadosParaONavegador) {
  return `<script id="dados-do-catalogo" type="application/json">${JSON.stringify(dadosParaONavegador)
    .replace(/</g, "\\u003c")}</script>
<script src="/assets/catalogo.js?v=${VERSAO}" defer></script>
</body>
</html>`;
}

function selos(p) {
  const lista = [];
  if (!p.disponivel) lista.push(`<span class="selo esgotado">Esgotado</span>`);
  if (p.em_promocao && p.desconto_percentual) lista.push(`<span class="selo">-${Math.round(p.desconto_percentual)}%</span>`);
  if (p.novidade) lista.push(`<span class="selo claro">Novidade</span>`);
  return lista.length ? `<div class="selos">${lista.join("")}</div>` : "";
}

function precos(p) {
  if (!p.exibir_preco) return `<p class="precos"><span class="sob-consulta">Preço sob consulta</span></p>`;
  if (p.em_promocao) {
    return `<p class="precos">
      <span class="preco">${dinheiro(p.preco_atual)}</span>
      <span class="preco-antigo">${dinheiro(p.preco)}</span>
      ${p.desconto_percentual ? `<span class="desconto">${Math.round(p.desconto_percentual)}% off</span>` : ""}
    </p>`;
  }
  return `<p class="precos"><span class="preco">${dinheiro(p.preco_atual)}</span></p>`;
}

function cartao(p, base) {
  const foto = (p.imagens && p.imagens.length)
    ? `<img src="${urlFoto(base, p.id, 0)}" alt="${escapar(p.nome)}" loading="lazy" decoding="async" width="400" height="500">`
    : `<span class="sem-foto">Foto em breve</span>`;
  return `<li class="cartao">
    <a class="foto" href="${escapar(base)}/produto/${escapar(p.id)}" aria-label="${escapar(p.nome)}">${foto}${selos(p)}</a>
    <h2><a href="${escapar(base)}/produto/${escapar(p.id)}">${escapar(p.nome)}</a></h2>
    ${p.categoria ? `<p class="categoria">${escapar(p.categoria)}</p>` : ""}
    ${precos(p)}
  </li>`;
}

/* O miolo da vitrine. Fica numa funcao propria porque a busca e as categorias
   pedem so este pedaco de volta, sem a pagina inteira. */
export function blocoVitrine({ produtos, total, filtros, base }) {
  if (!produtos.length) {
    return `<div class="vazio"><h2>Nada por aqui ainda</h2><p>${filtros.busca || filtros.categoria
      ? "Nenhum produto com esse filtro. Tente limpar a busca ou escolher outra categoria."
      : "A loja ainda n\u00e3o publicou produtos. Volte daqui a pouco."}</p></div>`;
  }
  return `<p class="contagem" data-contagem>${total} ${total === 1 ? "produto" : "produtos"}` +
    `${filtros.busca ? ` para \u201c${escapar(filtros.busca)}\u201d` : ""}</p>` +
    `<ul class="grade" data-grade>${produtos.map((p) => cartao(p, base)).join("")}</ul>`;
}

export function paginaLoja(dados) {
  const { loja, produtos, categorias, total, pagina, limite, filtros, base, canonica, origem } = dados;
  const titulo = filtros.categoria
    ? `${filtros.categoria} — ${loja.titulo}`
    : `${loja.titulo}${loja.chamada ? " — " + loja.chamada : ""}`;
  const descricao = loja.descricao || loja.chamada || `Catálogo de ${loja.titulo}.`;
  const primeiraFoto = produtos.find((p) => p.imagens && p.imagens.length);
  const imagemSocial = primeiraFoto ? origem + urlFoto(base, primeiraFoto.id, 0) : (loja.banner || "");

  const listaJson = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: loja.titulo,
    numberOfItems: produtos.length,
    itemListElement: produtos.map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: origem + base + "/produto/" + p.id,
      name: p.nome
    }))
  };

  const chips = [
    `<button type="button" class="chip" data-categoria="" aria-pressed="${filtros.categoria ? "false" : "true"}">Tudo</button>`,
    ...categorias.map((c) => `<button type="button" class="chip" data-categoria="${escapar(c)}" aria-pressed="${filtros.categoria === c ? "true" : "false"}">${escapar(c)}</button>`)
  ].join("");

  const corpo = blocoVitrine({ produtos, total, filtros, base });

  const paginas = Math.max(1, Math.ceil(total / limite));
  const navPaginas = paginas > 1
    ? `<nav class="faixa" aria-label="Páginas" style="padding-bottom:var(--entre-blocos);display:flex;gap:.6rem;flex-wrap:wrap">
        ${Array.from({ length: paginas }, (_, i) => i + 1).map((n) =>
          `<a class="chip" aria-pressed="${n === pagina ? "true" : "false"}" href="${escapar(inicio(base))}?pagina=${n}${filtros.categoria ? "&categoria=" + encodeURIComponent(filtros.categoria) : ""}${filtros.busca ? "&busca=" + encodeURIComponent(filtros.busca) : ""}">${n}</a>`).join("")}
       </nav>`
    : "";

  return cabecalhoDaLoja(loja, base, titulo, descricao, canonica, imagemSocial) +
    topo(loja, base) +
    `<main id="conteudo">
      <div class="abertura">
        <section class="faixa capa">
          ${loja.banner ? `<div class="capa-banner"><img src="${escapar(loja.banner)}" alt="" loading="eager" decoding="async"></div>` : ""}
          <h1>${escapar(loja.titulo)}</h1>
          ${loja.chamada ? `<p>${escapar(loja.chamada)}</p>` : ""}
        </section>
        <div class="faixa filtros">
          <label class="busca">
            <span class="so-leitor">Buscar produto</span>
            <input type="search" name="busca" placeholder="Buscar produto" value="${escapar(filtros.busca || "")}" data-busca autocomplete="off">
          </label>
          ${categorias.length ? chips : ""}
        </div>
      </div>
      <div class="faixa" data-resultado>${corpo}</div>
      ${navPaginas}
    </main>` +
    rodape(loja, base) +
    carrinho(base) +
    `<script type="application/ld+json">${JSON.stringify(listaJson).replace(/</g, "\\u003c")}</script>` +
    fim({ pagina: "loja", loja: { slug: loja.slug, titulo: loja.titulo, whatsapp: loja.whatsapp }, base });
}

export function paginaProduto(dados) {
  const { loja, produto: p, base, canonica, origem } = dados;
  const titulo = `${p.nome} — ${loja.titulo}`;
  const descricao = (p.descricao || `${p.nome}${p.categoria ? " · " + p.categoria : ""} no catálogo de ${loja.titulo}.`).slice(0, 300);
  const temFoto = p.imagens && p.imagens.length;
  const imagemSocial = temFoto ? origem + urlFoto(base, p.id, 0) : "";

  const galeria = temFoto
    ? `<div class="galeria">
        <div class="principal"><img src="${urlFoto(base, p.id, 0)}" alt="${escapar(p.nome)}" width="800" height="1000" data-foto-principal decoding="async"></div>
        ${p.imagens.length > 1 ? `<ul class="miniaturas">${p.imagens.map((_, i) =>
          `<li><button type="button" data-ver-foto="${i}" aria-current="${i === 0 ? "true" : "false"}"><img src="${urlFoto(base, p.id, i)}" alt="Foto ${i + 1} de ${escapar(p.nome)}" width="68" height="68" loading="lazy" decoding="async"></button></li>`).join("")}</ul>` : ""}
       </div>`
    : `<div class="galeria"><div class="principal"><span class="sem-foto">Foto em breve</span></div></div>`;

  const cores = [...new Set((p.variacoes || []).map((v) => v.cor).filter(Boolean))];
  const tamanhos = [...new Set((p.variacoes || []).map((v) => v.tamanho).filter(Boolean))];

  const blocoCores = cores.length
    ? `<fieldset class="escolha"><legend>Cor</legend><div class="opcoes" data-grupo="cor">${cores.map((c) => {
        const hex = (p.variacoes.find((v) => v.cor === c) || {}).hex || "";
        return `<button type="button" class="opcao" data-valor="${escapar(c)}" aria-pressed="false">${hex ? `<span class="bolinha" style="background:${escapar(hex)}"></span>` : ""}${escapar(c)}</button>`;
      }).join("")}</div></fieldset>`
    : "";

  const blocoTamanhos = tamanhos.length
    ? `<fieldset class="escolha"><legend>Tamanho</legend><div class="opcoes" data-grupo="tamanho">${tamanhos.map((t) =>
        `<button type="button" class="opcao" data-valor="${escapar(t)}" aria-pressed="false">${escapar(t)}</button>`).join("")}</div></fieldset>`
    : "";

  const produtoJson = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: p.nome,
    description: p.descricao || undefined,
    category: p.categoria || undefined,
    brand: p.marca ? { "@type": "Brand", name: p.marca } : undefined,
    image: temFoto ? p.imagens.map((_, i) => origem + urlFoto(base, p.id, i)) : undefined,
    offers: p.exibir_preco ? {
      "@type": "Offer",
      price: Number(p.preco_atual).toFixed(2),
      priceCurrency: "BRL",
      availability: p.disponivel ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: origem + base + "/produto/" + p.id
    } : undefined
  };

  return cabecalhoDaLoja(loja, base, titulo, descricao, canonica, imagemSocial) +
    topo(loja, base) +
    `<main id="conteudo" class="faixa produto">
      <p class="volta"><a href="${escapar(inicio(base))}">Voltar ao catálogo</a></p>
      ${galeria}
      <div class="ficha">
        <h1>${escapar(p.nome)}</h1>
        ${p.categoria || p.marca ? `<p class="categoria">${escapar([p.marca, p.categoria].filter(Boolean).join(" · "))}</p>` : ""}
        ${precos(p)}
        ${p.em_promocao && p.promo_termina_em ? `<p class="recado">Preço promocional até ${escapar(new Date(p.promo_termina_em).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }))}.</p>` : ""}
        ${p.descricao ? `<p class="descricao">${escapar(p.descricao)}</p>` : ""}
        ${blocoCores}
        ${blocoTamanhos}
        <fieldset class="escolha"><legend>Quantidade</legend>
          <div class="quantidade">
            <button type="button" data-menos aria-label="Diminuir a quantidade">−</button>
            <input type="number" min="1" step="1" value="1" data-quantidade inputmode="numeric" aria-label="Quantidade">
            <button type="button" data-mais aria-label="Aumentar a quantidade">+</button>
          </div>
        </fieldset>
        <div class="acoes">
          <button type="button" class="botao" data-guardar ${p.disponivel ? "" : "disabled"}>${p.disponivel ? "Adicionar à sacola" : "Esgotado"}</button>
          <a class="botao vazado" href="${escapar(base)}/sacola">Ver a sacola</a>
        </div>
        <p class="recado" data-recado hidden></p>
        ${p.quantidade_disponivel != null && p.quantidade_disponivel > 0 && p.quantidade_disponivel <= 5
          ? `<p class="estoque">Últimas ${p.quantidade_disponivel} unidades.</p>` : ""}
      </div>
    </main>` +
    rodape(loja, base) +
    carrinho(base) +
    `<script type="application/ld+json">${JSON.stringify(produtoJson).replace(/</g, "\\u003c")}</script>` +
    fim({ pagina: "produto", loja: { slug: loja.slug, titulo: loja.titulo, whatsapp: loja.whatsapp }, base,
      produto: { id: p.id, variacoes: p.variacoes || [] } });
}

export function paginaSacola(dados) {
  const { loja, base, canonica } = dados;
  const semWhatsapp = !loja.whatsapp;
  return cabecalhoDaLoja(loja, base, `Sacola — ${loja.titulo}`, `Confira os itens e finalize pelo WhatsApp.`, canonica, "") +
    `<meta name="robots" content="noindex">` +
    topo(loja, base) +
    `<main id="conteudo" class="faixa sacola">
      <p class="volta"><a href="${escapar(inicio(base))}">Continuar escolhendo</a></p>
      <section>
        <h1 style="margin:0 0 1rem;font-size:clamp(1.4rem,3vw,1.9rem);font-weight:500;letter-spacing:-.02em">Sua sacola</h1>
        <ul class="itens" data-itens></ul>
        <div class="vazio" data-sacola-vazia hidden>
          <h2>A sacola está vazia</h2>
          <p>Escolha os produtos no catálogo e eles aparecem aqui.</p>
          <p><a class="botao" href="${escapar(inicio(base))}">Ver o catálogo</a></p>
        </div>
      </section>
      <aside class="resumo" data-resumo hidden>
        <h2>Resumo</h2>
        <dl>
          <dt>Itens</dt><dd data-soma-itens>0</dd>
          <dt class="total">Total</dt><dd data-soma-total>R$ 0,00</dd>
        </dl>
        <label class="campo"><span>Seu nome</span><input type="text" data-nome autocomplete="name" maxlength="80"></label>
        <label class="campo"><span>Observação para a loja (opcional)</span><textarea data-observacao maxlength="400" rows="3"></textarea></label>
        <button type="button" class="botao" data-finalizar ${semWhatsapp ? "disabled" : ""}>Finalizar pelo WhatsApp</button>
        <p class="recado" data-recado hidden></p>
        ${semWhatsapp
          ? `<p class="obs">Esta loja ainda não está recebendo pedidos por aqui. Sua sacola fica guardada, então é só voltar mais tarde para finalizar.</p>`
          : `<p class="obs">Nada é cobrado aqui. Ao finalizar, abrimos o WhatsApp da loja com o pedido escrito, e o combinado de pagamento e entrega é feito na conversa.</p>`}
      </aside>
    </main>` +
    rodape(loja, base) +
    fim({ pagina: "sacola", loja: { slug: loja.slug, titulo: loja.titulo, whatsapp: loja.whatsapp }, base });
}

export function paginaAviso({ titulo, texto, acao }) {
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapar(titulo)}</title>
<meta name="robots" content="noindex">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500&display=swap">
<link rel="stylesheet" href="/assets/estilo.css?v=${VERSAO}"></head>
<body><main class="aviso-pagina">
<h1>${escapar(titulo)}</h1>
<p>${escapar(texto)}</p>
${acao ? `<p><a class="botao" href="${escapar(acao.href)}">${escapar(acao.texto)}</a></p>` : ""}
</main></body></html>`;
}
