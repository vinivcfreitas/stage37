/* SPDX-License-Identifier: GPL-3.0-only */
/* Sem internet o site abre igual: tudo fica guardado no tablet. Com internet, busca a versao nova por tras e ela vale na proxima vez. */
const CACHE = 's37r-2';
const ARQ = ['./', 'index.html', 'estilo.css', 'fm1.js', 'demo.js', 'controles.js', 'editores.js', 'app.js', 'manifest.webmanifest', 'icone-192.png', 'icone-512.png', 'BarlowSemiCondensed-Medium.ttf', 'BarlowSemiCondensed-SemiBold.ttf', 'BarlowSemiCondensed-Bold.ttf'];
const baixa = async () => {                  /* a versao nova entra inteira ou nao entra */
  const r = await Promise.all(ARQ.map(async (a) => {      /* le cada um ate o fim: resposta parada segura a conexao e trava as outras */
    const x = await fetch(a, { cache: 'no-cache' });
    if (!x.ok) throw new Error('incompleto');
    return new Response(await x.arrayBuffer(), { headers: { 'content-type': x.headers.get('content-type') || 'application/octet-stream' } });
  }));
  const c = await caches.open(CACHE);
  await Promise.all(r.map((x, i) => c.put(ARQ[i], x)));
};
self.addEventListener('install', (e) => e.waitUntil(baixa().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('s37r-') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
  if (e.request.mode === 'navigate') e.waitUntil(baixa().catch(() => {}));
});
