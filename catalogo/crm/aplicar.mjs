import { readFileSync, writeFileSync } from "node:fs";
import { REMENDOS } from "./remendos.mjs";

const original = readFileSync("av-fix-catalogo.js", "utf8");
let saida = original, erro = "";
REMENDOS.forEach((par, i) => {
  if (erro) return;
  const n = saida.split(par[0]).length - 1;
  console.log(`remendo ${i + 1}: a ancora casa ${n} vez(es)` + (n === 1 ? " ok" : "  <<< PROBLEMA"));
  if (n !== 1) { erro = `remendo${i + 1}x${n}`; return; }
  saida = saida.split(par[0]).join(par[1]);
});
if (erro) { console.log("\nPARADO EM " + erro + " — o worker devolveria o original intacto"); process.exit(1); }
writeFileSync("av-fix-catalogo-remendado.js", saida);
console.log(`\noriginal ${original.length} bytes -> remendado ${saida.length} bytes (+${saida.length - original.length})`);
