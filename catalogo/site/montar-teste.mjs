/* Monta o mesmo worker, so trocando o banco de verdade pelo de mentira. */
import { build } from "esbuild";
import { resolve } from "node:path";

const trocaBanco = {
  name: "troca-banco",
  setup(nucleo) {
    nucleo.onResolve({ filter: /^\.\/banco\.js$/ }, () => ({ path: resolve("teste/banco-falso.js") }));
  }
};

const r = await build({
  entryPoints: ["fonte/worker.js"],
  outfile: "pronto/worker-de-teste.js",
  bundle: true, format: "esm", platform: "neutral", target: "es2022",
  conditions: ["workerd", "worker", "browser", "import", "default"],
  external: ["cloudflare:sockets", "node:*"],
  plugins: [trocaBanco], logLevel: "info", legalComments: "none"
});
if (r.errors.length) process.exit(1);
