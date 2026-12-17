/* Recupera o av-fix-catalogo.js original a partir do que a produção devolve.

   O worker remenda o arquivo antes de entregar, então baixar de
   crmvendas.avtecnologias.com.br traz a versão JÁ remendada, e o aplicar.mjs
   não encontra mais as âncoras. Este script desfaz os remendos, trocando cada
   troca pelo texto de origem, e confere que aplicar de novo devolve
   exatamente o arquivo baixado. Se não devolver, para e não escreve nada.

   ATENÇÃO: para desfazer, valem os remendos que ESTÃO NO AR, que são os do
   git, não os que você acabou de escrever. Por isso dá para apontar outro
   arquivo de remendos no primeiro argumento.

   Como rodar:
     curl -s https://crmvendas.avtecnologias.com.br/av-fix-catalogo.js -o av-fix-servido.js
     git show HEAD:catalogo/crm/remendos.mjs > remendos-no-ar.mjs
     node tirar-remendos.mjs ./remendos-no-ar.mjs   # escreve av-fix-catalogo.js (o original)
     node aplicar.mjs                               # agora casa 1 vez em cada âncora
*/
import { readFileSync, writeFileSync } from "node:fs";
const DE = process.argv[2] || "./remendos.mjs";
const { REMENDOS } = await import(DE);
console.log("desfazendo com os remendos de " + DE);

const servido = readFileSync("av-fix-servido.js", "utf8");

let original = servido;
let erro = "";
for (let i = REMENDOS.length - 1; i >= 0; i--) {
  const [antes, depois] = REMENDOS[i];
  const n = original.split(depois).length - 1;
  console.log(`remendo ${i + 1}: o texto trocado aparece ${n} vez(es)` + (n === 1 ? " ok" : "  <<< PROBLEMA"));
  if (n !== 1) { erro = `remendo${i + 1}x${n}`; break; }
  original = original.split(depois).join(antes);
}
if (erro) {
  console.log("\nPARADO EM " + erro + " — nao escrevi nada.");
  console.log("Isso quer dizer que o arquivo do sistema mudou e o remendo precisa ser reescrito.");
  process.exit(1);
}

/* a prova: remendar de novo tem de dar exatamente o que a producao devolve */
let devolta = original;
for (const [antes, depois] of REMENDOS) {
  if (devolta.split(antes).length - 1 !== 1) {
    console.log("\nPARADO: ao remendar de volta, uma ancora nao casou 1 vez. Nao escrevi nada.");
    process.exit(1);
  }
  devolta = devolta.split(antes).join(depois);
}
if (devolta !== servido) {
  console.log("\nPARADO: remendar de volta nao deu o mesmo arquivo. Nao escrevi nada.");
  process.exit(1);
}

writeFileSync("av-fix-catalogo.js", original);
console.log(`\nservido ${servido.length} bytes -> original ${original.length} bytes (-${servido.length - original.length})`);
console.log("conferido: remendar o original devolve byte a byte o que a producao serve.");
