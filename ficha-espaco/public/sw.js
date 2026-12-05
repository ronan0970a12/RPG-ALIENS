// Service worker: guarda o "esqueleto" do app para abrir offline (a ficha em cache fica só para leitura).
const VERSION = 'ficha-espaco-v10';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/banner.jpg', '/space-poster.jpg', '/icons/icon-192.png', '/icons/favicon-32.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Nunca guardar chamadas ao Supabase (dados sempre frescos)
  if (url.origin !== self.location.origin) return;
  // Navegação: rede primeiro, cai para o index em cache
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('/index.html')));
    return;
  }
  // Arquivos estáticos: cache primeiro, atualiza em segundo plano
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res.ok && res.type === 'basic' && !req.url.endsWith('.mp4')) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    }),
  );
});
