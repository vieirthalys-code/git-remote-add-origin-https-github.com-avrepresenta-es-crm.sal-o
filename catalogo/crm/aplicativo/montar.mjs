/* Monta o bloco que entra no worker av-agenda-tema (o "aplicativo" do CRM e o
   aviso de teste) e as duas linhas que o chamam. Saida: pronto-agenda.json,
   que a publicacao usa, e pronto-agenda.js, so o bloco, para conferir.
   Uso: node montar.mjs (dentro de catalogo/crm/aplicativo). */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const ler = (nome) => readFileSync(new URL(nome, import.meta.url));
const ARQUIVOS = [
  ["/av-avisos-sw.js", "av-avisos-sw.js", "application/javascript; charset=utf-8", "no-cache"],
  ["/av-avisos-app.webmanifest", "av-avisos-app.webmanifest", "application/manifest+json; charset=utf-8", "public, max-age=3600"],
  ["/av-avisos-192.png", "av-avisos-192.png", "image/png", "public, max-age=86400"],
  ["/av-avisos-512.png", "av-avisos-512.png", "image/png", "public, max-age=86400"],
  ["/av-avisos-180.png", "av-avisos-180.png", "image/png", "public, max-age=86400"],
  ["/av-avisos-selo.png", "av-avisos-selo.png", "image/png", "public, max-age=86400"],
];

const entradas = ARQUIVOS.map(([caminho, arquivo, tipo, cache]) => {
  const dado = ler(arquivo);
  const conteudo = tipo === "image/png" ? { b64: dado.toString("base64") } : { texto: dado.toString("utf8") };
  return "  [" + JSON.stringify(caminho) + ", " + JSON.stringify({ tipo, cache, ...conteudo }) + "]";
});
const arquivos = "const AV_APP_ARQUIVOS = new Map([\n" + entradas.join(",\n") + "\n]);\n";
const bloco = ler("rotas.js").toString("utf8").replace("\nconst AV_AVISOS_PAGINA", "\n" + arquivos + "const AV_AVISOS_PAGINA");
if (!bloco.includes("const AV_APP_ARQUIVOS")) throw new Error("nao achei onde por os arquivos");
if (/[^\x09\x0a\x20-\x7e]/.test(bloco)) throw new Error("o bloco tem caractere fora do ASCII");

/* Onde cada parte entra no worker. Cada ancora precisa aparecer uma vez so. */
const pronto = {
  bloco,
  antesDe: "export default {",
  ancoraRota: "    const url = new URL(request.url);\n",
  linhaRota: "    const avAvisos = await avAvisosRota(request, env, url).catch(() => avAvisosJson({ ok: false, erro: \"INDISPONIVEL\" }, 500));\n    if (avAvisos) return avAvisos;\n",
  ancoraCabeca: "      rw = corrigirScripts(rw);\n",
  linhaCabeca: "      rw = avAvisosCabeca(rw, url);\n",
};
writeFileSync(new URL("pronto-agenda.js", import.meta.url), bloco);
writeFileSync(new URL("pronto-agenda.json", import.meta.url), JSON.stringify(pronto));
const sha = (t) => createHash("sha256").update(t).digest("hex");
console.log("bloco:", bloco.length, "caracteres | sha", sha(bloco));
console.log("acrescenta ao worker:", bloco.length + 1 + pronto.linhaRota.length + pronto.linhaCabeca.length, "caracteres");
