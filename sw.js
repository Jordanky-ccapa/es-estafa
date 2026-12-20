/* sw.js — Service worker: hace que la app abra sin internet (PWA). */
const VERSION = "es-estafa-v2.2.0";
const ESENCIALES = [
  "./", "index.html", "js/motor.js", "js/app.js", "datos/mensajes.json", "datos/reglas.json",
  "lib/jsQR.js", "lib/tesseract.min.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
  "fonts/plus-jakarta-sans-latin-400-normal.woff2", "fonts/plus-jakarta-sans-latin-600-normal.woff2", "fonts/plus-jakarta-sans-latin-800-normal.woff2"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ESENCIALES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Primero la caché; si no está, la red, y se guarda para la próxima vez (así el OCR también queda offline tras usarlo una vez).
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request).then(enCache => enCache || fetch(e.request).then(resp => {
    if (resp.ok) { const copia = resp.clone(); caches.open(VERSION).then(c => c.put(e.request, copia)); }
    return resp;
  })));
});
