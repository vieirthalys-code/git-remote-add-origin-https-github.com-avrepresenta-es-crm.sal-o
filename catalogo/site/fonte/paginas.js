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

/* Foto de cada cor. No CRM a loja marca "esta foto é da cor Preto"; o banco
   devolve fotos_cor, uma lista do mesmo tamanho das fotos, com a cor de cada
   uma ("" quando a foto vale para todas). A mesma conta existe no navegador
   (navegador.js), e as duas precisam dar o mesmo resultado. */
export function chaveDaCor(cor) {
  return String(cor == null ? "" : cor).trim().slice(0, 50).toLowerCase();
}

export function indiceDaCor(fotosCor, total, cor) {
  const n = Math.max(0, Number(total) || 0);
  const marcas = Array.isArray(fotosCor) ? fotosCor : [];
  const quero = chaveDaCor(cor);
  if (!quero || !n) return 0;
  for (let i = 0; i < n; i++) if (chaveDaCor(marcas[i]) === quero) return i;
  for (let i = 0; i < n; i++) if (!chaveDaCor(marcas[i])) return i;
  return 0;
}

/* Endereço da foto da cor escolhida. Sem cor, a primeira foto, como sempre. */
export function urlFotoDaCor(base, produtoId, cor) {
  const c = chaveDaCor(cor);
  return c ? `${base}/imagem/${produtoId}/cor/${encodeURIComponent(c)}` : urlFoto(base, produtoId, 0);
}

/* Quantas peças tem. O banco só manda o número quando a loja ligou "Mostrar
   quantas peças tem" no CRM (ou o próprio produto pediu); fora disso vem null
   e o site não mostra nada. Com cor e tamanho, soma as variações que combinam
   com o que o cliente já escolheu. A mesma conta existe no navegador
   (navegador.js), e as duas precisam dar o mesmo resultado. */
function contarPecas(q) {
  if (q == null || q === "") return null;
  const n = Number(q);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
}

export function pecasDisponiveis(p, escolha) {
  const variacoes = (p && p.variacoes) || [];
  if (!variacoes.length) return contarPecas(p && p.quantidade_disponivel);
  const cor = (escolha && escolha.cor) || "";
  const tamanho = (escolha && escolha.tamanho) || "";
  const juntas = variacoes.filter((v) => (!cor || v.cor === cor) && (!tamanho || v.tamanho === tamanho));
  if (!juntas.length) return null;
  let soma = 0;
  for (const v of juntas) {
    const n = contarPecas(v.quantidade_disponivel);
    if (n == null) return null;
    soma += n;
  }
  return soma;
}

export function textoDasPecas(n, escolha) {
  if (n == null) return "";
  const cor = (escolha && escolha.cor) || "";
  const tamanho = (escolha && escolha.tamanho) || "";
  const quanto = n <= 0 ? "esgotado" : n === 1 ? "1 peça disponível" : `${n} peças disponíveis`;
  const qual = [cor, tamanho ? (cor ? "tamanho " : "Tamanho ") + tamanho : ""].filter(Boolean).join(", ");
  if (!qual) return n <= 0 ? "" : quanto;
  return `${qual}: ${quanto}`;
}

function cabecalhoDaLoja(loja, base, titulo, descricao, canonica, imagemSocial, foraDaBusca) {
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
${foraDaBusca ? `<meta name="robots" content="noindex, nofollow">` : ""}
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

const ICONE_BUSCA = `<svg class="icone" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.4 15.4 4.1 4.1"/></svg>`;

const ICONE_WHATS = `<svg class="icone-aviso" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M12 2.2a9.75 9.75 0 0 0-8.3 14.86L2.3 21.8l4.86-1.36A9.75 9.75 0 1 0 12 2.2Zm0 1.8a7.95 7.95 0 1 1-4.1 14.76l-.3-.18-2.6.73.74-2.54-.2-.31A7.95 7.95 0 0 1 12 4Zm-3.3 3.6c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1s.9 2.44 1.03 2.6c.13.18 1.76 2.8 4.33 3.82 2.14.84 2.58.68 3.04.63.46-.04 1.49-.6 1.7-1.19.21-.59.21-1.09.15-1.2-.06-.1-.23-.16-.48-.29-.25-.12-1.49-.73-1.72-.81-.23-.09-.4-.13-.56.12-.17.25-.65.8-.79.97-.15.17-.29.19-.54.06-.25-.12-1.06-.39-2.02-1.24-.75-.66-1.25-1.48-1.4-1.73-.14-.25-.01-.38.11-.5.11-.12.25-.3.37-.44.13-.15.17-.25.25-.42.09-.17.04-.31-.02-.44-.06-.12-.55-1.37-.76-1.87-.2-.49-.4-.42-.55-.43h-.47Z"/></svg>`;

function semAcento(t) {
  return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

/* Os topicos do menu. Comeca sempre no Inicio. Se a loja tem uma lista fixa
   (MENU_DAS_LOJAS no painel da Cloudflare), ela manda, mesmo que um topico
   ainda nao tenha peca; senao entram as categorias dos produtos publicados.
   "Ofertas" e especial: mostra as pecas com preco promocional valendo. */
export function itensDoMenu(categorias, menuFixo) {
  const lista = Array.isArray(menuFixo) && menuFixo.length ? menuFixo : (categorias || []);
  const vistos = new Set();
  const itens = [{ rotulo: "Início", categoria: "", ofertas: false }];
  for (const bruto of lista) {
    const rotulo = String(bruto || "").trim().slice(0, 40);
    const chave = semAcento(rotulo);
    if (!rotulo || vistos.has(chave) || chave === "inicio" || chave === "tudo") continue;
    vistos.add(chave);
    itens.push(chave === "ofertas"
      ? { rotulo: "Ofertas", categoria: "", ofertas: true }
      : { rotulo, categoria: rotulo, ofertas: false });
  }
  return itens;
}

function enderecoDoItem(base, item) {
  if (item.ofertas) return `${inicio(base)}?ofertas=1`;
  return item.categoria ? `${inicio(base)}?categoria=${encodeURIComponent(item.categoria)}` : inicio(base);
}

function itemLigado(item, atual) {
  const a = atual || {};
  if (item.ofertas || a.ofertas) return !!(item.ofertas && a.ofertas);
  return semAcento(item.categoria) === semAcento(a.categoria);
}

/* Na vitrine os topicos sao botoes, porque o filtro acontece ali mesmo, sem
   recarregar; nas outras telas sao links que levam de volta para a vitrine
   ja filtrada. A classe "chip" fica nos dois casos, porque e por ela que o
   navegador.js reconhece o filtro. */
function menuDaLoja(base, itens, atual, naVitrine) {
  if (!itens || itens.length < 2) return "";
  const html = itens.map((item) => {
    if (naVitrine) {
      return `<button type="button" class="chip" data-categoria="${escapar(item.categoria)}"${item.ofertas ? ` data-ofertas="1"` : ""} aria-pressed="${itemLigado(item, atual) ? "true" : "false"}">${escapar(item.rotulo)}</button>`;
    }
    return `<a class="chip" href="${escapar(enderecoDoItem(base, item))}">${escapar(item.rotulo)}</a>`;
  }).join("");
  return `<nav class="menu" aria-label="Categorias">${html}</nav>`;
}

/* O cabecalho tem tres andares: o recado de como se compra aqui, que rola
   junto com a pagina; a barra com a marca, o menu e a sacola, que fica
   grudada no alto; e a gaveta da busca, que so abre quando a pessoa pede. */
function topo(loja, base, opcoes) {
  const o = opcoes || {};
  const logo = marcaDaLoja(loja, base, "logo");
  const menu = menuDaLoja(base, o.menu, o.atual, !!o.vitrine);
  const busca = o.vitrine
    ? `<input type="search" name="busca" placeholder="Buscar produto" value="${escapar(o.busca || "")}" data-busca autocomplete="off">`
    : `<input type="search" name="busca" placeholder="Buscar produto" data-busca-link data-base="${escapar(inicio(base))}" autocomplete="off">`;
  const aberta = !!(o.vitrine && o.busca);
  return `${loja.whatsapp ? `<div class="aviso-topo"><p class="faixa">${ICONE_WHATS}<span>Escolha suas peças e finalize pelo WhatsApp</span></p></div>` : ""}
<header class="topo">
  <div class="faixa topo-grade">
    <a class="marca" href="${escapar(inicio(base))}">
      ${logo ? `<img class="logo-topo" src="${escapar(logo)}" alt="" loading="eager" decoding="async">` : ""}<span class="marca-nome">${escapar(loja.titulo)}</span>
    </a>
    ${menu}
    <button type="button" class="botao-icone" data-abre-busca aria-expanded="${aberta ? "true" : "false"}" aria-controls="gaveta-busca">
      ${ICONE_BUSCA}<span class="so-leitor">Buscar produto</span>
    </button>
    <a class="botao-sacola" href="${escapar(base)}/sacola" data-ir-sacola>
      ${ICONE_SACOLA}<span>Sacola</span>
      <span class="conta-sacola" data-conta-sacola hidden>0</span>
    </a>
  </div>
  <div class="gaveta" id="gaveta-busca"${aberta ? "" : " hidden"}>
    <div class="faixa">
      <label class="busca">
        ${ICONE_BUSCA}<span class="so-leitor">Buscar produto</span>
        ${busca}
      </label>
    </div>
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

/* O rodape tem quatro colunas: a marca com a frase da loja, os atalhos para as
   categorias, como se compra aqui e o contato. Embaixo de tudo, os direitos e
   quem fez o site. O que a loja ainda nao preencheu simplesmente nao aparece. */
const ICONE_SACOLA_GRANDE = `<svg class="icone-grande" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5.6 7.6h12.8l-1.1 12.1a1.6 1.6 0 0 1-1.6 1.4H8.3a1.6 1.6 0 0 1-1.6-1.4Z"/><path d="M8.9 10.2V6.9a3.1 3.1 0 0 1 6.2 0v3.3"/></svg>`;

function rodape(loja, base, menu) {
  const logo = marcaDaLoja(loja, base, "logo");
  const colunas = [];

  colunas.push(`<div class="rodape-loja">
      ${logo
        ? `<div class="rodape-marca"><a href="${escapar(inicio(base))}" aria-label="${escapar(loja.titulo)}"><img src="${escapar(logo)}" alt="" loading="lazy" decoding="async"></a></div>`
        : `<p class="rodape-nome"><a href="${escapar(inicio(base))}">${escapar(loja.titulo)}</a></p>`}
      ${loja.chamada ? `<p class="rodape-frase">${escapar(loja.chamada)}</p>` : ""}
    </div>`);

  const atalhos = (menu && menu.length ? menu : [{ rotulo: "Início", categoria: "", ofertas: false }]).map((item) =>
    `<li><a href="${escapar(enderecoDoItem(base, item))}">${escapar(item.rotulo)}</a></li>`);
  colunas.push(`<nav class="rodape-bloco rodape-explore" aria-labelledby="rodape-explore"><h2 id="rodape-explore">Explore</h2><ul>${atalhos.join("")}</ul></nav>`);

  colunas.push(`<div class="rodape-bloco"><h2>Como comprar</h2><p class="rodape-passo">${ICONE_SACOLA_GRANDE}<span>${loja.whatsapp
    ? "Escolha suas peças, adicione à sacola e finalize seu pedido pelo WhatsApp."
    : "Escolha suas peças e monte a sacola. Ela fica guardada neste aparelho."}</span></p></div>`);

  const contato = [];
  if (loja.whatsapp) {
    const so = String(loja.whatsapp).replace(/\D/g, "");
    contato.push(`<p class="rodape-fone">${ICONE_WHATS.replace('class="icone-aviso" width="16" height="16"', 'class="icone-grande" width="34" height="34"')}<span>${escapar(telefoneBonito(loja.whatsapp))}</span></p>`);
    contato.push(`<a class="botao-zap" href="https://wa.me/${escapar(so)}">Falar pelo WhatsApp</a>`);
  }
  if (loja.endereco) contato.push(`<p>${escapar(loja.endereco)}</p>`);
  if (loja.horarios) contato.push(`<p>${escapar(loja.horarios)}</p>`);
  if (contato.length) colunas.push(`<div class="rodape-bloco rodape-contato"><h2>Fale com a gente</h2>${contato.join("")}</div>`);

  const mais = [];
  if (loja.descricao) mais.push(`<div><h2>A loja</h2><p>${escapar(loja.descricao)}</p></div>`);
  if (loja.politica_trocas) mais.push(`<div><h2>Trocas</h2><p>${escapar(loja.politica_trocas)}</p></div>`);
  if (loja.pagamentos) mais.push(`<div><h2>Formas de pagamento</h2><p>${escapar(loja.pagamentos)}</p></div>`);

  return `<footer class="rodape">
  <div class="faixa rodape-grade">${colunas.join("")}</div>
  ${mais.length ? `<div class="faixa rodape-mais">${mais.join("")}</div>` : ""}
  <div class="faixa creditos"><span>© ${new Date().getFullYear()} ${escapar(loja.titulo)}. Todos os direitos reservados.</span><span>Desenvolvido por AV Representações e Tecnologias</span></div>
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
  const pecas = pecasDisponiveis(p);
  return `<li class="cartao">
    <a class="foto" href="${escapar(base)}/produto/${escapar(p.id)}" tabindex="-1" aria-hidden="true">${foto}${selos(p)}</a>
    <div class="cartao-texto">
      <h2><a href="${escapar(base)}/produto/${escapar(p.id)}">${escapar(p.nome)}</a></h2>
      ${p.categoria ? `<p class="categoria">${escapar(p.categoria)}</p>` : ""}
      ${precos(p)}
      ${pecas != null && pecas > 0 ? `<p class="cartao-pecas">${escapar(textoDasPecas(pecas))}</p>` : ""}
    </div>
  </li>`;
}

/* O miolo da vitrine. Fica numa funcao propria porque a busca e as categorias
   pedem so este pedaco de volta, sem a pagina inteira. */
export function blocoVitrine({ produtos, total, filtros, base }) {
  const verTudo = `<p><a class="botao vazado" href="${escapar(inicio(base))}">Ver todas as peças</a></p>`;
  if (!produtos.length) {
    if (filtros.busca) {
      return `<div class="vazio"><h2>Nada encontrado para \u201c${escapar(filtros.busca)}\u201d</h2><p>Tente outra palavra ou veja todas as peças da loja.</p>${verTudo}</div>`;
    }
    if (filtros.promocao) {
      return `<div class="vazio"><h2>Nenhuma peça em oferta agora</h2><p>Quando uma peça entrar em promoção, ela aparece aqui.</p>${verTudo}</div>`;
    }
    if (filtros.categoria) {
      return `<div class="vazio"><h2>Ainda não tem peças em ${escapar(filtros.categoria)}</h2><p>Logo chegam novidades. Enquanto isso, veja o que já está na loja.</p>${verTudo}</div>`;
    }
    return `<div class="vazio"><h2>Nada por aqui ainda</h2><p>A loja ainda n\u00e3o publicou produtos. Volte daqui a pouco.</p></div>`;
  }
  return `<p class="contagem" data-contagem>${total} ${total === 1 ? "produto" : "produtos"}` +
    `${filtros.promocao ? " em oferta" : filtros.categoria ? ` em ${escapar(filtros.categoria)}` : ""}` +
    `${filtros.busca ? ` para \u201c${escapar(filtros.busca)}\u201d` : ""}</p>` +
    `<ul class="grade" data-grade>${produtos.map((p) => cartao(p, base)).join("")}</ul>`;
}

export function paginaLoja(dados) {
  const { loja, produtos, categorias, menuFixo, total, pagina, limite, filtros, base, canonica, origem } = dados;
  const menu = itensDoMenu(categorias, menuFixo);
  const titulo = filtros.categoria
    ? `${filtros.categoria} — ${loja.titulo}`
    : `${loja.titulo}${loja.chamada ? " — " + loja.chamada : ""}`;
  const descricao = loja.descricao || loja.chamada || `Catálogo de ${loja.titulo}.`;
  const primeiraFoto = produtos.find((p) => p.imagens && p.imagens.length);
  const bannerSocial = marcaDaLoja(loja, base, "banner");
  const imagemSocial = primeiraFoto
    ? origem + urlFoto(base, primeiraFoto.id, 0)
    : (bannerSocial ? (/^https:/i.test(bannerSocial) ? bannerSocial : origem + bannerSocial) : "");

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

  const corpo = blocoVitrine({ produtos, total, filtros, base });

  const paginas = Math.max(1, Math.ceil(total / limite));
  const navPaginas = paginas > 1
    ? `<nav class="faixa paginacao" aria-label="Páginas">
        ${Array.from({ length: paginas }, (_, i) => i + 1).map((n) =>
          `<a class="chip" aria-pressed="${n === pagina ? "true" : "false"}" href="${escapar(inicio(base))}?pagina=${n}${filtros.categoria ? "&categoria=" + encodeURIComponent(filtros.categoria) : ""}${filtros.promocao ? "&ofertas=1" : ""}${filtros.busca ? "&busca=" + encodeURIComponent(filtros.busca) : ""}">${n}</a>`).join("")}
       </nav>`
    : "";

  /* Com banner, o nome e a frase da loja vao por cima da foto, de ponta a
     ponta da tela. Sem banner, ficam como sempre ficaram. A foto vem pelo
     endereco proprio, nunca dentro da pagina: uma foto de 1400 px colada no
     HTML pesaria em toda visita. */
  /* Como no modelo, a frase da loja e o que aparece grande sobre a foto; o
     nome ja esta no cabecalho. Quem usa leitor de tela ouve os dois. Sem
     frase, aparece o nome. */
  const banner = marcaDaLoja(loja, base, "banner");
  const logoCapa = marcaDaLoja(loja, base, "logo");
  const capa = banner
    ? `<section class="capa-foto">
        <div class="capa-imagem"><img src="${escapar(banner)}" alt="" loading="eager" decoding="async" fetchpriority="high"></div>
        <div class="faixa capa-texto">
          ${logoCapa ? `<img class="capa-logo" src="${escapar(logoCapa)}" alt="" loading="eager" decoding="async">` : ""}
          ${loja.chamada
            ? `<h1><span class="so-leitor">${escapar(loja.titulo)}: </span>${escapar(loja.chamada)}</h1>`
            : `<h1>${escapar(loja.titulo)}</h1>`}
        </div>
      </section>`
    : `<section class="faixa capa">
        <h1>${escapar(loja.titulo)}</h1>
        ${loja.chamada ? `<p>${escapar(loja.chamada)}</p>` : ""}
      </section>`;

  return cabecalhoDaLoja(loja, base, titulo, descricao, canonica, imagemSocial) +
    topo(loja, base, { vitrine: true, menu, atual: { categoria: filtros.categoria || "", ofertas: !!filtros.promocao }, busca: filtros.busca || "" }) +
    `<main id="conteudo">
      ${capa}
      <div class="faixa" data-resultado>${corpo}</div>
      ${navPaginas}
    </main>` +
    rodape(loja, base, menu) +
    carrinho(base) +
    `<script type="application/ld+json">${JSON.stringify(listaJson).replace(/</g, "\\u003c")}</script>` +
    fim({ pagina: "loja", loja: { slug: loja.slug, titulo: loja.titulo, whatsapp: loja.whatsapp }, base });
}

export function paginaProduto(dados) {
  const { loja, produto: p, base, canonica, origem, categorias, menuFixo } = dados;
  const menu = itensDoMenu(categorias, menuFixo);
  const titulo = `${p.nome} — ${loja.titulo}`;
  const descricao = (p.descricao || `${p.nome}${p.categoria ? " · " + p.categoria : ""} no catálogo de ${loja.titulo}.`).slice(0, 300);
  const temFoto = p.imagens && p.imagens.length;
  const imagemSocial = temFoto ? origem + urlFoto(base, p.id, 0) : "";

  const galeria = temFoto
    ? `<div class="galeria">
        <div class="principal"><img src="${urlFoto(base, p.id, 0)}" alt="${escapar(p.nome)}" width="800" height="1000" data-foto-principal decoding="async"></div>
        ${p.imagens.length > 1 ? `<ul class="miniaturas">${p.imagens.map((_, i) =>
          `<li><button type="button" data-ver-foto="${i}" data-cor-da-foto="${escapar(chaveDaCor((p.fotos_cor || [])[i]))}" aria-current="${i === 0 ? "true" : "false"}"><img src="${urlFoto(base, p.id, i)}" alt="Foto ${i + 1} de ${escapar(p.nome)}" width="68" height="68" loading="lazy" decoding="async"></button></li>`).join("")}</ul>` : ""}
       </div>`
    : `<div class="galeria"><div class="principal"><span class="sem-foto">Foto em breve</span></div></div>`;

  const cores = [...new Set((p.variacoes || []).map((v) => v.cor).filter(Boolean))];
  const tamanhos = [...new Set((p.variacoes || []).map((v) => v.tamanho).filter(Boolean))];
  const pecas = pecasDisponiveis(p);
  const textoPecas = textoDasPecas(pecas, {});

  const tintas = [];
  const blocoCores = cores.length
    ? `<fieldset class="escolha"><legend>Cor</legend><div class="opcoes" data-grupo="cor">${cores.map((c, i) => {
        const hex = String((p.variacoes.find((v) => v.cor === c) || {}).hex || "").trim();
        const valida = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex);
        if (valida) tintas.push(`.bolinha[data-tinta="${i}"]{background:${hex}}`);
        return `<button type="button" class="opcao" data-valor="${escapar(c)}" aria-pressed="false">${valida ? `<span class="bolinha" data-tinta="${i}"></span>` : ""}${escapar(c)}</button>`;
      }).join("")}</div></fieldset>${tintas.length ? `<style>${tintas.join("")}</style>` : ""}`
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
    topo(loja, base, { menu }) +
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
        ${pecas != null ? `<p class="estoque" data-estoque aria-live="polite"${textoPecas ? "" : " hidden"}>${escapar(textoPecas)}</p>` : ""}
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
      </div>
    </main>` +
    rodape(loja, base, menu) +
    carrinho(base) +
    `<script type="application/ld+json">${JSON.stringify(produtoJson).replace(/</g, "\\u003c")}</script>` +
    fim({ pagina: "produto", loja: { slug: loja.slug, titulo: loja.titulo, whatsapp: loja.whatsapp }, base,
      produto: { id: p.id, nome: p.nome, variacoes: p.variacoes || [],
        quantidade_disponivel: p.quantidade_disponivel == null ? null : p.quantidade_disponivel,
        fotos: (p.imagens || []).length,
        fotos_cor: (p.imagens || []).map((_, i) => chaveDaCor((p.fotos_cor || [])[i])) } });
}

export function paginaSacola(dados) {
  const { loja, base, canonica, categorias, menuFixo } = dados;
  const menu = itensDoMenu(categorias, menuFixo);
  const semWhatsapp = !loja.whatsapp;
  return cabecalhoDaLoja(loja, base, `Sacola — ${loja.titulo}`, `Confira os itens e finalize pelo WhatsApp.`, canonica, "") +
    `<meta name="robots" content="noindex">` +
    topo(loja, base, { menu }) +
    `<main id="conteudo" class="faixa sacola">
      <p class="volta"><a href="${escapar(inicio(base))}">Continuar escolhendo</a></p>
      <section>
        <h1 class="sacola-titulo">Sua sacola</h1>
        <ul class="itens" data-itens aria-busy="true">${esqueletoDaSacola()}</ul>
        <div class="vazio vazio-sacola" data-sacola-vazia hidden>
          ${ICONE_SACOLA_GRANDE}
          <h2>Sua sacola está vazia</h2>
          <p>Escolha uma peça, toque em "Adicionar à sacola" e ela aparece aqui.</p>
          <p><a class="botao" href="${escapar(inicio(base))}">Ver as peças</a></p>
          ${menu.length > 1 ? `<nav class="atalhos" aria-label="Ir direto para"><span>Ou vá direto para</span>${menu.slice(1).map((item) =>
            `<a class="chip" href="${escapar(enderecoDoItem(base, item))}">${escapar(item.rotulo)}</a>`).join("")}</nav>` : ""}
        </div>
      </section>
      <aside class="resumo" data-resumo hidden>
        <h2>Resumo</h2>
        <dl>
          <dt>Itens</dt><dd data-soma-itens>0</dd>
          <dt class="total">Total</dt><dd data-soma-total>R$ 0,00</dd>
        </dl>
        <button type="button" class="botao" data-finalizar ${semWhatsapp ? "disabled" : ""}>Finalizar pedido</button>
        <p class="recado" data-recado hidden></p>
        ${semWhatsapp
          ? `<p class="obs">Esta loja ainda não está recebendo pedidos por aqui. Sua sacola fica guardada, então é só voltar mais tarde para finalizar.</p>`
          : ""}
      </aside>
    </main>` +
    rodape(loja, base, menu) +
    fim({ pagina: "sacola", loja: { slug: loja.slug, titulo: loja.titulo, whatsapp: loja.whatsapp }, base });
}

/* ---------- o pedido aberto pelo link do WhatsApp ----------
   Quem abre e a loja, para separar as pecas, ou o proprio cliente. Cada peca
   vem com a foto grande, a cor, o tamanho e a quantidade bem a vista. Nada de
   numero de pedido nem codigo: so o que serve para separar e entregar. */

const FUSO_DA_LOJA = "America/Fortaleza";

function quandoFoiFeito(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const partes = {};
  for (const p of new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO_DA_LOJA, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(d)) partes[p.type] = p.value;
  return `${partes.day}/${partes.month}/${partes.year} às ${partes.hour}:${partes.minute}`;
}

function quantidadeBonita(q) {
  const n = Number(q);
  if (!isFinite(n)) return "";
  return Number.isInteger(n) ? String(n) : String(n).replace(".", ",");
}

function pecas(n) {
  return n === 1 ? "1 peça" : `${quantidadeBonita(n)} peças`;
}

function itemDoPedido(i, base) {
  const nome = escapar(i.nome);
  const qtd = Number(i.quantidade) || 0;
  const unitario = Number(i.preco_unitario) || 0;
  const subtotal = Number(i.subtotal) || 0;
  const foto = i.tem_foto
    ? `<img src="${escapar(urlFotoDaCor(base, i.produto_id, i.cor))}" alt="${nome}" loading="lazy" decoding="async">`
    : `<span class="sem-foto">${ICONE_SACOLA_GRANDE}<span>Sem foto</span></span>`;
  const moldura = i.no_catalogo
    ? `<a class="pedido-foto" href="${escapar(base)}/produto/${escapar(i.produto_id)}" aria-label="Ver ${nome} no catálogo">${foto}</a>`
    : `<div class="pedido-foto">${foto}</div>`;
  const ficha = [];
  if (i.cor) ficha.push(`<div><dt>Cor</dt><dd>${escapar(i.cor)}</dd></div>`);
  if (i.tamanho) ficha.push(`<div><dt>Tamanho</dt><dd>${escapar(i.tamanho)}</dd></div>`);
  ficha.push(`<div><dt>Quantidade</dt><dd>${quantidadeBonita(qtd)}</dd></div>`);
  const valor = subtotal > 0
    ? `<p class="pedido-valor">${qtd > 1 ? `<span>${quantidadeBonita(qtd)} × ${dinheiro(unitario)}</span> ` : ""}<strong>${dinheiro(subtotal)}</strong></p>`
    : "";
  return `<li class="pedido-item">
      ${moldura}
      <div class="pedido-info">
        <h2>${nome}</h2>
        <dl class="pedido-ficha">${ficha.join("")}</dl>
        ${valor}
      </div>
    </li>`;
}

export function paginaPedido(dados) {
  const { loja, pedido, base, canonica, origem } = dados;
  const itens = Array.isArray(pedido.itens) ? pedido.itens : [];
  const total = Number(pedido.total) || 0;
  const somaPecas = itens.reduce((s, i) => s + (Number(i.quantidade) || 0), 0);
  const quando = quandoFoiFeito(pedido.criado_em);
  const logo = marcaDaLoja(loja, base, "logo");

  const titulo = `Pedido com ${pecas(somaPecas)} — ${loja.titulo}`;
  const resumoCurto = itens.slice(0, 3).map((i) => {
    const detalhe = [i.cor, i.tamanho].filter(Boolean).join(", ");
    return `${quantidadeBonita(i.quantidade)}x ${i.nome}${detalhe ? ` (${detalhe})` : ""}`;
  }).join(" · ") + (itens.length > 3 ? ` e mais ${itens.length - 3}` : "");
  const descricao = (resumoCurto + (total > 0 ? `. Total ${dinheiro(total)}` : "")).slice(0, 190);
  const comFoto = itens.find((i) => i.tem_foto);
  const imagemSocial = comFoto ? origem + urlFotoDaCor(base, comFoto.produto_id, comFoto.cor) : "";

  return cabecalhoDaLoja(loja, base, titulo, descricao, canonica, imagemSocial, true) +
    `<header class="topo topo-pedido">
  <div class="faixa topo-grade">
    <a class="marca" href="${escapar(inicio(base))}">
      ${logo ? `<img class="logo-topo" src="${escapar(logo)}" alt="" loading="eager" decoding="async">` : ""}<span class="marca-nome">${escapar(loja.titulo)}</span>
    </a>
  </div>
</header>
<main id="conteudo" class="faixa pedido">
  <div class="pedido-cabeca">
    ${quando ? `<p class="pedido-quando">Pedido feito em ${escapar(quando)}</p>` : ""}
    <h1>Pedido com ${pecas(somaPecas)}</h1>
  </div>
  <ul class="pedido-itens">
    ${itens.map((i) => itemDoPedido(i, base)).join("")}
  </ul>
  ${total > 0 ? `<p class="pedido-total"><span>Total</span> <strong>${dinheiro(total)}</strong></p>` : ""}
  <p class="pedido-volta"><a href="${escapar(inicio(base))}">Ver o catálogo da loja</a></p>
</main>
<footer class="rodape rodape-pedido">
  <div class="faixa creditos"><span>© ${new Date().getFullYear()} ${escapar(loja.titulo)}. Todos os direitos reservados.</span><span>Desenvolvido por AV Representações e Tecnologias</span></div>
</footer>
</body>
</html>`;
}

function esqueletoDaSacola() {
  const linha = `<li class="item esqueleto-item" aria-hidden="true"><div class="foto esqueleto"></div><div><span class="esqueleto esq-linha"></span><span class="esqueleto esq-linha curta"></span><span class="esqueleto esq-linha botoes"></span></div></li>`;
  return linha + linha;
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
