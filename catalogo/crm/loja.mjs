/* Confere a tela "Minha loja no site": o que ela mostra, o que ela recusa e o
   que ela manda para o servidor. Roda contra a copia dublada do montar-teste.mjs,
   servida em 127.0.0.1:8799. */
import { createRequire } from "node:module";
import { writeFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
const { chromium } = createRequire("/opt/node-tools/").call(null, "playwright");

/* Um PNG de 8 por 8 com o miolo rosa e a borda transparente. Fica escrito aqui
   em vez de virar arquivo no projeto, para o teste nao depender de nada solto.
   Serve para provar que logo com fundo transparente continua transparente. */
const PNG_TRANSPARENTE =
  "iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAAJElEQVR4nGNgoBQwwhg/V1z5jyzBHqHDyMDAwMBEyATKFVAOAOpEBAgszRG/AAAAAElFTkSuQmCC";
const PASTA = mkdtempSync(join(tmpdir(), "logo-"));
const CAMINHO_PNG = join(PASTA, "logo-transparente.png");
writeFileSync(CAMINHO_PNG, Buffer.from(PNG_TRANSPARENTE, "base64"));

const B = "http://127.0.0.1:8799/teste.html";
let ok = 0, falhou = 0;
const vale = (nome, cond, visto) => {
  if (cond) { ok++; console.log("  ok   " + nome); }
  else { falhou++; console.log("  FALHOU " + nome + (visto !== undefined ? "   -> vi: " + JSON.stringify(visto) : "")); }
};

const nav = await chromium.launch();
const ctx = await nav.newContext({ timezoneId: "America/Sao_Paulo" });
const pag = await ctx.newPage();
const erros = [];
pag.on("pageerror", (e) => erros.push(String(e)));
pag.on("console", (m) => { if (m.type() === "error") erros.push("console: " + m.text()); });

const aberto = () => pag.locator("#av-loja-modal").evaluate((e) => e.classList.contains("open"));
const campo = (id) => pag.locator("#av-loja-" + id);
const ultimo = (acao) => pag.evaluate((a) => window.__envios.filter((e) => e.acao === a).pop(), acao);

await pag.goto(B, { waitUntil: "networkidle" });
await pag.waitForSelector("#product-list .product-card", { timeout: 8000 });
await pag.waitForTimeout(300);

console.log("\n== o botao na barra de cima ==");
vale("nenhum erro de JavaScript", erros.length === 0, erros);
const botao = pag.locator("#av-loja-abrir");
vale("o botão 'Minha loja no site' apareceu", (await botao.count()) === 1);
vale("ele fica junto dos outros da barra", await botao.evaluate((b) => b.parentElement.classList.contains("topbar-actions")));
vale("a tela começa fechada", (await pag.locator("#av-loja-modal").count()) === 0);

console.log("\n== abrir com a loja que ja existe ==");
await botao.click();
await pag.waitForTimeout(500);
vale("a tela abriu", await aberto());
vale("o nome veio preenchido", (await campo("titulo").inputValue()) === "Loja de Teste");
vale("a frase de abertura veio", (await campo("chamada").inputValue()) === "Escolha e finalize pelo WhatsApp.");
vale("o texto sobre a loja veio", (await campo("descricao").inputValue()) === "Somos uma loja de bairro.");
vale("o texto de trocas veio", (await campo("politica_trocas").inputValue()) === "Troca em 7 dias.");
vale("'mostrar no site' veio marcado", await campo("publicado").isChecked());
vale("'mostrar quantas peças' veio desmarcado, como está na loja", !(await campo("exibir_quantidade").isChecked()));
const textoQtd = await pag.locator("label:has(#av-loja-exibir_quantidade)").innerText();
vale("a caixa diz o que faz", /quantas peças tem de cada cor e tamanho/.test(textoQtd), textoQtd);
vale("e mostra um exemplo do que a cliente vê", /tamanho 34: 4 peças disponíveis/.test(await pag.locator("#av-loja-corpo").innerText()));
vale("as três cores vieram", (await campo("tinta").inputValue()) === "#20201e"
  && (await campo("fundo").inputValue()) === "#f6f5f2"
  && (await campo("destaque").inputValue()) === "#2b6e93");
vale("o endereço da loja veio", (await campo("endereco").inputValue()) === "loja-de-teste");
vale("o endereço não pode ser mudado depois", await campo("endereco").evaluate((e) => e.readOnly));
vale("e a tela explica por quê", /não muda/.test(await pag.locator("#av-loja-endereco-recado").innerText()));
vale("o botão diz Salvar", (await pag.locator("#av-loja-salvar").innerText()) === "Salvar");

console.log("\n== o WhatsApp nao se digita aqui ==");
const zap = await pag.locator("#av-loja-whatsapp").innerText();
vale("diz que o número vem da Central", /Central de Atendimento/.test(zap), zap);
vale("não há campo de WhatsApp para digitar", (await pag.locator("#av-loja-whatsapp-campo, input[id*='whatsapp']").count()) === 0);

console.log("\n== o ensaio das cores ==");
await campo("fundo").evaluate((e) => { e.value = "#ffe9d6"; e.dispatchEvent(new Event("input", { bubbles: true })); });
await pag.waitForTimeout(200);
const fundoEnsaio = await pag.locator("#av-loja-ensaio").evaluate((e) => getComputedStyle(e).backgroundColor);
vale("o ensaio acompanha a cor de fundo", fundoEnsaio === "rgb(255, 233, 214)", fundoEnsaio);
await campo("titulo").fill("Loja Nova de Teste");
await pag.waitForTimeout(200);
vale("o ensaio acompanha o nome", /Loja Nova de Teste/.test(await pag.locator("#av-loja-ensaio").innerText()));

console.log("\n== as imagens ==");
vale("sem logo, 'Tirar' fica travado", await pag.locator("#av-loja-logo-tirar").isDisabled());
await pag.locator("#av-loja-logo-arquivo").setInputFiles("../site/teste/foto-a.jpg");
await pag.waitForTimeout(900);
const fundoLogo = await pag.locator("#av-loja-logo-mostra").evaluate((e) => e.style.backgroundImage);
vale("a logo escolhida aparece na prévia", /^url\("data:image\/jpeg;base64,/.test(fundoLogo), fundoLogo.slice(0, 40));
vale("com logo, 'Tirar' libera", !(await pag.locator("#av-loja-logo-tirar").isDisabled()));

/* Logo de loja costuma vir em PNG com fundo transparente, para encaixar em
   qualquer cor. Se virar JPEG, o fundo vira um quadrado branco, que aparece
   no rodape bege do site. */
await pag.locator("#av-loja-logo-arquivo").setInputFiles(CAMINHO_PNG);
await pag.waitForTimeout(900);
const fundoPng = await pag.locator("#av-loja-logo-mostra").evaluate((e) => e.style.backgroundImage);
vale("logo PNG transparente continua PNG, nao vira JPEG",
  /^url\("data:image\/png;base64,/.test(fundoPng), fundoPng.slice(0, 40));
const temAlfa = await pag.evaluate((uri) => new Promise((pronto) => {
  const i = new Image();
  i.onload = () => {
    const c = document.createElement("canvas");
    c.width = i.naturalWidth; c.height = i.naturalHeight;
    const x = c.getContext("2d");
    x.drawImage(i, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let transparentes = 0;
    for (let k = 3; k < d.length; k += 4) if (d[k] < 250) transparentes++;
    pronto({ largura: i.naturalWidth, altura: i.naturalHeight, transparentes });
  };
  i.onerror = () => pronto(null);
  i.src = uri;
}), (fundoPng.match(/url\("([^"]+)"\)/) || [])[1] || "");
vale("o fundo transparente sobreviveu", temAlfa && temAlfa.transparentes > 0, temAlfa);

/* e a foto comum continua JPEG, que e bem mais leve */
await pag.locator("#av-loja-logo-arquivo").setInputFiles("../site/teste/foto-a.jpg");
await pag.waitForTimeout(900);
const voltouJpeg = await pag.locator("#av-loja-logo-mostra").evaluate((e) => e.style.backgroundImage);
vale("foto sem transparencia continua JPEG, que e mais leve",
  /^url\("data:image\/jpeg;base64,/.test(voltouJpeg), voltouJpeg.slice(0, 40));

console.log("\n== salvar ==");
await campo("exibir_quantidade").check();
await pag.evaluate(() => { window.__envios.length = 0; });
await pag.locator("#av-loja-salvar").click();
await pag.waitForTimeout(700);
const env = await ultimo("loja_salvar");
vale("o pedido saiu", Boolean(env));
if (env) {
  vale("leva o nome mudado", env.titulo === "Loja Nova de Teste", env.titulo);
  vale("leva a frase de abertura", env.chamada === "Escolha e finalize pelo WhatsApp.", env.chamada);
  vale("leva o texto sobre a loja", env.descricao === "Somos uma loja de bairro.", env.descricao);
  vale("leva o texto de trocas", env.politica_trocas === "Troca em 7 dias.", env.politica_trocas);
  vale("leva 'mostrar no site'", env.publicado === true, env.publicado);
  vale("leva 'mostrar quantas peças' ligado", env.exibir_quantidade === true, env.exibir_quantidade);
  vale("leva a cor de fundo mudada", env.cores && env.cores.fundo === "#ffe9d6", env.cores);
  vale("leva a logo como imagem embutida", /^data:image\/jpeg;base64,/.test(env.logo || ""), (env.logo || "").slice(0, 30));
  vale("em loja que já existe, NÃO manda endereço", !("slug" in env), Object.keys(env));
  vale("não manda WhatsApp", !("whatsapp" in env), Object.keys(env));
}
vale("a tela fecha depois de salvar", (await pag.locator("#av-loja-modal.open").count()) === 0);
vale("e avisa que salvou", /salvos/.test(await pag.locator("#toast").innerText()));

console.log("\n== o que foi salvo volta ao reabrir ==");
await pag.locator("#av-loja-abrir").click();
await pag.waitForTimeout(500);
vale("o nome novo ficou", (await campo("titulo").inputValue()) === "Loja Nova de Teste");
vale("a cor nova ficou", (await campo("fundo").inputValue()) === "#ffe9d6");
vale("'mostrar quantas peças' ficou marcado", await campo("exibir_quantidade").isChecked());

console.log("\n== desligar a quantidade ==");
await campo("exibir_quantidade").uncheck();
await pag.evaluate(() => { window.__envios.length = 0; });
await pag.locator("#av-loja-salvar").click();
await pag.waitForTimeout(700);
const envQtd = await ultimo("loja_salvar");
vale("desmarcada, manda desligado", Boolean(envQtd) && envQtd.exibir_quantidade === false, envQtd && envQtd.exibir_quantidade);
vale("e não mexe em 'mostrar no site'", Boolean(envQtd) && envQtd.publicado === true, envQtd && envQtd.publicado);
await pag.locator("#av-loja-abrir").click();
await pag.waitForTimeout(500);
vale("ao reabrir, continua desmarcada", !(await campo("exibir_quantidade").isChecked()));

console.log("\n== recusa salvar sem nome ==");
await campo("titulo").fill("   ");
await pag.evaluate(() => { window.__envios.length = 0; });
await pag.locator("#av-loja-salvar").click();
await pag.waitForTimeout(400);
vale("nada foi mandado", (await pag.evaluate(() => window.__envios.filter((e) => e.acao === "loja_salvar").length)) === 0);
vale("e diz o motivo", /nome à loja/.test(await pag.locator("#toast").innerText()));
await pag.locator("#av-loja-cancelar").click();
await pag.waitForTimeout(250);
vale("Cancelar fecha a tela", (await pag.locator("#av-loja-modal.open").count()) === 0);

console.log("\n== loja que ainda nao existe ==");
const pag2 = await ctx.newPage();
const erros2 = [];
pag2.on("pageerror", (e) => erros2.push(String(e)));
await pag2.goto(B + "?loja=nova", { waitUntil: "networkidle" });
await pag2.waitForSelector("#product-list .product-card", { timeout: 8000 });
await pag2.locator("#av-loja-abrir").click();
await pag2.waitForTimeout(500);
vale("o endereço pode ser escolhido", !(await pag2.locator("#av-loja-endereco").evaluate((e) => e.readOnly)));
vale("o botão diz 'Criar a loja'", (await pag2.locator("#av-loja-salvar").innerText()) === "Criar a loja");
vale("o aviso fala em escolher com calma", /com calma/.test(await pag2.locator("#av-loja-endereco-recado").innerText()));
vale("'mostrar no site' começa desmarcado", !(await pag2.locator("#av-loja-publicado").isChecked()));
await pag2.locator("#av-loja-titulo").fill("Loja Novinha");
await pag2.locator("#av-loja-endereco").fill("Loja Com Espaço");
await pag2.evaluate(() => { window.__envios.length = 0; });
await pag2.locator("#av-loja-salvar").click();
await pag2.waitForTimeout(400);
vale("endereço torto não é mandado", (await pag2.evaluate(() => window.__envios.filter((e) => e.acao === "loja_salvar").length)) === 0);
vale("e a tela explica o formato", /minúsculas/.test(await pag2.locator("#toast").innerText()));
await pag2.locator("#av-loja-endereco").fill("loja-novinha");
await pag2.locator("#av-loja-publicado").check();
await pag2.locator("#av-loja-salvar").click();
await pag2.waitForTimeout(700);
const env2 = await pag2.evaluate(() => window.__envios.filter((e) => e.acao === "loja_salvar").pop());
vale("agora o pedido sai", Boolean(env2));
if (env2) {
  vale("com o endereço escolhido", env2.slug === "loja-novinha", env2.slug);
  vale("e com 'mostrar no site' ligado", env2.publicado === true, env2.publicado);
  vale("loja nova começa sem mostrar quantidade", env2.exibir_quantidade === false, env2.exibir_quantidade);
}
vale("sem erro de JavaScript nessa tela", erros2.length === 0, erros2);

console.log("\n== quem nao e administrador ==");
const pag3 = await ctx.newPage();
const erros3 = [];
pag3.on("pageerror", (e) => erros3.push(String(e)));
await pag3.addInitScript(() => { window.__podeEditar = false; });
await pag3.goto(B, { waitUntil: "networkidle" });
await pag3.waitForSelector("#product-list .product-card", { timeout: 8000 });
await pag3.locator("#av-loja-abrir").click();
await pag3.waitForTimeout(500);
vale("os campos ficam travados", await pag3.locator("#av-loja-titulo").isDisabled());
vale("a caixa da quantidade também", await pag3.locator("#av-loja-exibir_quantidade").isDisabled());
vale("o botão Salvar fica travado", await pag3.locator("#av-loja-salvar").isDisabled());
vale("e a tela diz por quê", /Somente o administrador/.test(await pag3.locator("#av-loja-corpo").innerText()));
vale("sem erro de JavaScript nessa tela", erros3.length === 0, erros3);

vale("continua sem erro de JavaScript no fim", erros.length === 0, erros);
await nav.close();
console.log(`\n===== ${ok} passaram, ${falhou} falharam =====`);
process.exit(falhou ? 1 : 0);
