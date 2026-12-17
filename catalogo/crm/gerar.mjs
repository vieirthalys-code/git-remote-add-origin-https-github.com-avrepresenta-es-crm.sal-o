import { writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { REMENDOS } from "./remendos.mjs";

const ANCORA = 'if (action === \\"edit\\") return openModal(product);"]];';

for (const [a, b] of REMENDOS) {
  for (const t of [a, b]) {
    if (/[\u2028\u2029]/.test(t)) throw new Error("tem separador de linha invisivel, que quebra JS");
  }
}
const pares = REMENDOS.map((p) => "  " + JSON.stringify(p)).join(",\n");
const trecho = 'if (action === \\"edit\\") return openModal(product);"],\n' + pares + "\n];";

writeFileSync("ancora.txt", ANCORA);
writeFileSync("novo-trecho.txt", trecho);
const esperado = readFileSync("av-fix-catalogo-remendado.js");
console.log("ancora      :", ANCORA.length, "caracteres");
console.log("trecho novo :", Buffer.byteLength(trecho), "bytes");
console.log("sha do trecho:", createHash("sha256").update(trecho).digest("hex"));
console.log("sha do arquivo ja remendado (o que o site deve servir depois):");
console.log("             ", createHash("sha256").update(esperado).digest("hex"));
