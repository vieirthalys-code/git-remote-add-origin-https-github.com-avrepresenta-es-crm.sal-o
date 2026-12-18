/* CRM Vendas 360: aviso de pedido novo do site.
   So mostra a notificacao e, ao tocar, abre o pedido com as fotos. Mora num
   escopo proprio (/av-avisos/) e nao intercepta nenhuma pagina do CRM. */
self.addEventListener("install", function () { self.skipWaiting(); });

function linkSeguro(link) {
  link = String(link || "");
  if (/^https:[/][/]([a-z0-9-]+[.])*avtecnologias[.]com[.]br([/?#]|$)/i.test(link)) return link;
  return "/catalogo.html";
}

self.addEventListener("push", function (evento) {
  var d = {};
  try { d = evento.data ? evento.data.json() : {}; } catch (e) { d = {}; }
  var titulo = String(d.titulo || "Pedido novo no site").slice(0, 80);
  var opcoes = {
    body: String(d.texto || "").slice(0, 400),
    tag: String(d.marca || "av-pedido").slice(0, 64),
    icon: "/av-avisos-192.png?v=2",
    badge: "/av-avisos-selo.png?v=2",
    lang: "pt-BR",
    data: { link: linkSeguro(d.link) }
  };
  if (d.imagem && /^https:[/][/]/.test(String(d.imagem))) opcoes.image = String(d.imagem);
  evento.waitUntil(self.registration.showNotification(titulo, opcoes));
});

self.addEventListener("notificationclick", function (evento) {
  evento.notification.close();
  var link = linkSeguro(evento.notification.data && evento.notification.data.link);
  evento.waitUntil(self.clients.openWindow(link));
});
