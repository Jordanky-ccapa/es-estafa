/* sw.js — Service worker: hace que la app abra sin internet (PWA) y se actualice sola.
 *  - Código y datos (html, js, json): primero la red, para tener siempre la última versión; si no hay internet, la copia guardada.
 *  - Archivos pesados que no cambian (lib/, lang/, fonts/, icons/): primero la copia guardada.
 */
const VERSION = "es-estafa-v3.1.0";
const ESENCIALES = [
  "./", "index.html", "js/motor.js", "js/app.js", "js/prueba.js", "js/llm.js", "js/asistente.js", "js/respuesta.js", "datos/evaluacion.json", "datos/mensajes.json", "datos/reglas.json",
  "lib/jsQR.js", "lib/tesseract.min.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
  "fonts/plus-jakarta-sans-latin-400-normal.woff2", "fonts/plus-jakarta-sans-latin-600-normal.woff2", "fonts/plus-jakarta-sans-latin-800-normal.woff2"
];

self.addEventListener("install", e => {
  // cache: "reload" evita copiar archivos viejos que el navegador tenga en su caché HTTP
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(ESENCIALES.map(u => new Request(u, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const PESADOS = /\/(lib|lang|fonts|icons)\//;

self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;

  if (PESADOS.test(url.pathname)) {
    e.respondWith(caches.match(e.request).then(enCache => enCache || fetch(e.request).then(resp => {
      if (resp.ok) { const copia = resp.clone(); caches.open(VERSION).then(c => c.put(e.request, copia)); }
      return resp;
    })));
    return;
  }
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(resp => {
    if (resp.ok) { const copia = resp.clone(); caches.open(VERSION).then(c => c.put(e.request, copia)); }
    return resp;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("index.html"))));
});
