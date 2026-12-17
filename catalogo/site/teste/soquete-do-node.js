/* Faz o papel de "cloudflare:sockets" aqui no Node, para o mesmo codigo que
   vai para o ar ser testado contra um Postgres de verdade. */
import net from "node:net";

export function connect(endereco, opcoes) {
  const texto = typeof endereco === "string" ? endereco : (endereco.hostname + ":" + endereco.port);
  const [maquina, porta] = texto.split(":");
  const soquete = net.connect({ host: maquina, port: Number(porta) });
  soquete.setNoDelay(true);

  let avisarFechado, avisarErroNoFecho;
  const closed = new Promise((ok, falha) => { avisarFechado = ok; avisarErroNoFecho = falha; });
  const opened = new Promise((ok, falha) => {
    soquete.once("connect", () => ok({ remoteAddress: maquina }));
    soquete.once("error", falha);
  });
  soquete.on("close", () => avisarFechado());
  soquete.on("error", (e) => avisarErroNoFecho(e));

  const readable = new ReadableStream({
    start(controle) {
      soquete.on("data", (d) => { try { controle.enqueue(new Uint8Array(d)); } catch (e) {} });
      soquete.on("end", () => { try { controle.close(); } catch (e) {} });
      soquete.on("error", (e) => { try { controle.error(e); } catch (x) {} });
    },
    cancel() { soquete.destroy(); }
  });

  const writable = new WritableStream({
    write(pedaco) {
      return new Promise((ok, falha) => soquete.write(Buffer.from(pedaco), (e) => (e ? falha(e) : ok())));
    },
    close() { soquete.end(); },
    abort() { soquete.destroy(); }
  });

  return { readable, writable, closed, opened, close: async () => { soquete.destroy(); }, startTls: () => { throw new Error("sem TLS no teste"); } };
}
export default { connect };
