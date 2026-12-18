/* Sobe o worker aqui dentro, num endereco local, para o teste poder abrir o
   site num navegador de verdade. */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const guardados = new Map();
globalThis.caches = {
  default: {
    async match(pedido) {
      const chave = typeof pedido === "string" ? pedido : pedido.url;
      const g = guardados.get(chave);
      return g ? g.clone() : undefined;
    },
    async put(pedido, resposta) {
      const chave = typeof pedido === "string" ? pedido : pedido.url;
      guardados.set(chave, resposta.clone());
    }
  }
};

globalThis.WHATSAPP_DE_TESTE = process.env.WHATSAPP_DE_TESTE || "";
globalThis.LOGO_DE_TESTE = process.env.LOGO_DE_TESTE || "";
/* A foto do banner e grande demais para caber numa variavel de ambiente, entao
   o teste passa o caminho de um arquivo com o texto da imagem. */
globalThis.BANNER_DE_TESTE = process.env.BANNER_DE_TESTE_ARQUIVO
  ? readFileSync(process.env.BANNER_DE_TESTE_ARQUIVO, "utf8").trim()
  : "";
globalThis.PRODUTO_COM_VARIACOES = process.env.PRODUTO_COM_VARIACOES === "1";
globalThis.FOTOS_POR_COR = process.env.FOTOS_POR_COR === "1";
globalThis.QUANTIDADE_NA_LOJA = process.env.QUANTIDADE_NA_LOJA === "1";

const QUAL = process.env.QUAL_WORKER || "../pronto/worker-de-teste.js";
const { default: worker } = await import(QUAL);
const ambiente = {
  LOJA_PADRAO: "av-representacoes",
  BANCO_URL: process.env.BANCO_URL || "finge://local",
  DOMINIOS_DAS_LOJAS: process.env.DOMINIOS_DAS_LOJAS || "",
  EMPRESAS_DAS_LOJAS: process.env.EMPRESAS_DAS_LOJAS || "",
  MENU_DAS_LOJAS: process.env.MENU_DAS_LOJAS || ""
};

const servidor = createServer(async (req, res) => {
  const url = "http://localhost:" + (process.env.PORTA || 8787) + req.url;
  const pedacos = [];
  for await (const p of req) pedacos.push(p);
  const corpo = pedacos.length ? Buffer.concat(pedacos) : undefined;
  const pedido = new Request(url, {
    method: req.method,
    headers: req.headers,
    body: (req.method === "GET" || req.method === "HEAD") ? undefined : corpo
  });
  const espera = [];
  try {
    const r = await worker.fetch(pedido, ambiente, { waitUntil: (p) => espera.push(p) });
    res.statusCode = r.status;
    r.headers.forEach((v, k) => res.setHeader(k, v));
    const bytes = Buffer.from(await r.arrayBuffer());
    res.end(bytes);
  } catch (e) {
    res.statusCode = 500;
    res.end("erro no teste: " + (e && e.stack || e));
  }
  await Promise.allSettled(espera);
});

servidor.listen(Number(process.env.PORTA || 8787), () => console.log("site de teste em http://localhost:" + (process.env.PORTA || 8787)));
