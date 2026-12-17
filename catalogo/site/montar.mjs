/* Junta tudo num arquivo so para subir no Cloudflare. */
import { build } from "esbuild";
import { readFileSync, mkdirSync } from "node:fs";

mkdirSync("pronto", { recursive: true });
const r = await build({
  entryPoints: ["fonte/worker.js"],
  outfile: "pronto/worker.js",
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  conditions: ["workerd", "worker", "browser", "import", "default"],
  mainFields: ["module", "main"],
  external: ["cloudflare:sockets", "node:*"],
  minify: false,
  legalComments: "none",
  logLevel: "info"
});
const tamanho = readFileSync("pronto/worker.js").length;
console.log("pronto/worker.js:", tamanho, "bytes");
if (r.errors.length) process.exit(1);
