/* Mesmo worker, mesmo driver, so trocando o soquete do Cloudflare pelo do Node. */
import { build } from "esbuild";
import { resolve } from "node:path";

const trocaSoquete = {
  name: "troca-soquete",
  setup(nucleo) {
    nucleo.onResolve({ filter: /^cloudflare:sockets$/ }, () => ({ path: resolve("teste/soquete-do-node.js") }));
  }
};

const r = await build({
  entryPoints: ["fonte/worker.js"],
  outfile: "pronto/worker-com-banco.js",
  bundle: true, format: "esm", platform: "neutral", target: "es2022",
  conditions: ["workerd", "worker", "browser", "import", "default"],
  external: ["node:*"],
  plugins: [trocaSoquete], logLevel: "info", legalComments: "none"
});
if (r.errors.length) process.exit(1);
