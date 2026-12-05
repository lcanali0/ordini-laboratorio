// Fa aprire l'app anche con connessione debole: prima prova la rete, poi la copia salvata.
const CACHE = "ordini-v17";
const BASE = ["./", "index.html", "stile.css", "app.js", "stampa.js", "novita.js", "config.js", "manifest.webmanifest", "icona-192.png"];

self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASE.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    // no-cache: chiede sempre al sito se c'è una versione nuova, così le modifiche arrivano subito
    fetch(e.request, { cache: "no-cache" }).catch(() => fetch(e.request)).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request).then(r => r || caches.match("index.html")))
  );
});
// promemoria delle 18 e delle 7, mandati anche con l'app chiusa
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { testo: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.titolo || "Ordini del laboratorio", {
    body: d.testo || "", tag: d.tag || "promemoria", icon: "icona-192.png", badge: "icona-192.png", data: { url: d.url || "./" },
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  const vedi = new URL(url, self.registration.scope).searchParams.get("vedi");
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(ws => {
    if (!ws.length) return self.clients.openWindow(url);
    if (vedi) ws[0].postMessage({ vedi });
    return ws[0].focus();
  }));
});
