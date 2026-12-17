/* Confere o recado da sacola quando a loja esta sem numero de WhatsApp.
   Sobe o site duas vezes: uma com numero e outra sem, e compara.

   Como rodar:
     node montar-teste.mjs
     PORTA=8795 node teste/servidor.mjs &                              # loja sem numero
     WHATSAPP_DE_TESTE=5589981180154 PORTA=8796 node teste/servidor.mjs &   # loja com numero
     node teste/sem-whatsapp.mjs
*/
import { createRequire } from "node:module";
const exigir = createRequire(import.meta.url);
const { chromium } = exigir("playwright");

const SEM = process.env.SEM || "http://localhost:8795/av-representacoes";
const COM = process.env.COM || "http://localhost:8796/av-representacoes";
const PASTA = process.env.PASTA || "/tmp/claude-0/s/156281188367/scratchpad/catalogo";
const PRODUTO = "933787d3-1359-4426-b06d-a7825eab8b7b";

const resultados = [];
function marcar(nome, passou, detalhe) {
  resultados.push({ nome, passou, detalhe });
  console.log((passou ? "OK   " : "FALHA") + " | " + nome + (detalhe ? " | " + detalhe : ""));
}

/* palavras que o cliente nunca deveria ler numa pagina publica */
const PROIBIDAS = ["Produtos e servi", "cadastr", "CRM", "Central de Atendimento", "empresa_id", "slug"];

const navegador = await chromium.launch();

async function olhar(site, rotulo) {
  const ctx = await navegador.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  const erros = [];
  p.on("pageerror", (e) => erros.push(e.message));

  /* guarda um item igual um cliente faria */
  await p.goto(site + "/produto/" + PRODUTO, { waitUntil: "networkidle" });
  await p.fill("[data-quantidade]", "2");
  await p.click("[data-guardar]");
  await p.waitForTimeout(250);

  await p.goto(site + "/sacola", { waitUntil: "networkidle" });
  const visto = await p.evaluate(() => {
    const b = document.querySelector("[data-finalizar]");
    const obs = [...document.querySelectorAll(".resumo .obs")].map((e) => e.textContent.trim());
    return {
      travado: !!(b && b.disabled),
      obs: obs.join(" "),
      itens: document.querySelectorAll(".itens li").length,
      total: (document.querySelector("[data-soma-total]") || {}).textContent,
      temLinkZap: !!document.querySelector('.rodape a[href^="https://wa.me/"]'),
      texto: document.body.innerText,
      html: document.documentElement.innerHTML
    };
  });

  /* o que o servidor responde quando o cliente aperta Finalizar */
  const resposta = await p.evaluate(async (s) => {
    const sacola = JSON.parse(localStorage.getItem("av-sacola:av-representacoes") || "[]");
    const r = await fetch(s + "/api/finalizar", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ itens: sacola, nome: "Cliente de Teste", observacao: "" })
    });
    return { status: r.status, corpo: await r.json() };
  }, site);

  await p.screenshot({ path: PASTA + "-sacola-" + rotulo + ".png", fullPage: true });
  await ctx.close();
  return { ...visto, resposta, erros };
}

const sem = await olhar(SEM, "sem-whatsapp");
const com = await olhar(COM, "com-whatsapp");

/* ---------- loja sem numero ---------- */
marcar("sem numero: o botao de finalizar fica desligado", sem.travado, "travado=" + sem.travado);
marcar("sem numero: a sacola ainda mostra o item e o total",
  sem.itens === 1 && /R\$\s*\d/.test(sem.total || ""), sem.itens + " item, total " + sem.total);
marcar("sem numero: o recado novo aparece",
  sem.obs.includes("Esta loja ainda n\u00e3o est\u00e1 recebendo pedidos por aqui") && sem.obs.includes("Sua sacola fica guardada"),
  JSON.stringify(sem.obs));
marcar("sem numero: o recado antigo sumiu",
  !sem.html.includes("Assim que cadastrar") && !sem.html.includes("Produtos e servi"),
  "nenhum resto do texto antigo");
/* so o que o cliente le na tela; o JSON que o script usa nao conta */
const vazou = PROIBIDAS.filter((t) => sem.texto.includes(t));
marcar("sem numero: a pagina nao fala de tela nenhuma do sistema", vazou.length === 0, vazou.join(", ") || "nada vazou");
marcar("sem numero: o rodape nao oferece WhatsApp quebrado", !sem.temLinkZap, "link no rodape=" + sem.temLinkZap);
marcar("sem numero: o servidor recusa com o mesmo recado",
  sem.resposta.status === 409 && sem.resposta.corpo.ok === false &&
  sem.resposta.corpo.mensagem === "Esta loja ainda n\u00e3o est\u00e1 recebendo pedidos por aqui. Tente de novo mais tarde.",
  sem.resposta.status + " " + JSON.stringify(sem.resposta.corpo.mensagem));
marcar("sem numero: nenhum erro de JavaScript", sem.erros.length === 0, sem.erros.join(" | ") || "nenhum");

/* ---------- loja com numero: nada mudou ---------- */
marcar("com numero: o botao continua ligado", !com.travado, "travado=" + com.travado);
marcar("com numero: o recado de sempre continua",
  com.obs.includes("Nada \u00e9 cobrado aqui"), JSON.stringify(com.obs));
marcar("com numero: o recado da loja sem numero nao aparece",
  !com.obs.includes("recebendo pedidos por aqui"), "limpo");
marcar("com numero: finalizar devolve o link do WhatsApp",
  com.resposta.status === 200 && com.resposta.corpo.ok === true &&
  /^https:\/\/wa\.me\/\d{10,15}\?text=/.test(com.resposta.corpo.url_whatsapp || ""),
  com.resposta.status + " " + String(com.resposta.corpo.url_whatsapp || "").slice(0, 45));
marcar("com numero: nenhum erro de JavaScript", com.erros.length === 0, com.erros.join(" | ") || "nenhum");

await navegador.close();
const falhas = resultados.filter((r) => !r.passou).length;
console.log("\n" + (resultados.length - falhas) + " de " + resultados.length + " conferencias passaram");
process.exit(falhas ? 1 : 0);
