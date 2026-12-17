/* Cape Oreo — Service Worker v36 (FIXED)
Fixes in v12 vs v11:
- v9 used cache.addAll(SHELL) — if ONE asset 404'd (assets/ missing from zip), the whole install FAILED and offline broke. v10 caches each file individually with try/catch.
- v9 cached API responses / stale HTML (cache-first for everything). v10: network-first for HTML + never caches API, backend, market, owner/editor pages.
- v9 checked supabase/coingecko but NOT Render backend, Binance, Tronscan, Alternative.me, Frankfurter, Yahoo. v10 never caches any of those.
- v9 had no version bump path. v10 uses CACHE name v10.
*/
const CACHE = 'cape-oreo-v37-shell';
const SHELL = ['./', './index.html', './upgrades.js', './button-fix.js', './live-fix-v2.js', './quality-pass.js', './security-ui.js', './js/cape-inline-0.js', './js/cape-inline-1.js', './js/cape-inline-2.js', './js/cape-inline-3.js'];
const NEVER_CACHE = ['/api/', 'onrender.com', 'coingecko', 'binance', 'tronscan', 'alternative.me', 'frankfurter', 'yahoo', 'supabase.co', '/rest/', '/auth/', 'owner.html', 'owner.js', 'editor.html', 'editor.js'];
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const url of SHELL) {
      try { const res = await fetch(url, {cache:'no-store'}); if(res && res.ok) await cache.put(url, res.clone()); } catch(e) {}
    }
    // Do NOT fail install if hero images are missing — they are optional.
    for (const url of ['./assets/hero-1.webp','./assets/hero-2.webp','./assets/hero-3.webp']) {
      try { const res = await fetch(url, {cache:'no-store'}); if(res && res.ok) await cache.put(url, res.clone()); } catch(e) {}
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return; // never intercept cross-origin (backend, market APIs)
  if (NEVER_CACHE.some(s => event.request.url.includes(s) || url.pathname.includes(s))) {
    event.respondWith(fetch(event.request).catch(() => new Response(JSON.stringify({ok:false,error:'offline'}), {status:503, headers:{'Content-Type':'application/json'}})));
    return;
  }
  const isHTML = event.request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname === '/' || url.pathname === '';
  if (isHTML) {
    // Network-first for HTML — never serve stale index.html after a deploy
    event.respondWith(fetch(event.request).then((res) => {
      if(res && res.ok){ const c=res.clone(); caches.open(CACHE).then(cache=>cache.put(event.request, c)); }
      return res;
    }).catch(() => caches.match(event.request).then(cached => cached || caches.match('./index.html'))));
    return;
  }
  // Assets: cache-first, then network
  event.respondWith(caches.match(event.request).then((cached) => {
    const network = fetch(event.request).then((res) => {
      if(res && res.ok){ const clone=res.clone(); caches.open(CACHE).then(cache=>cache.put(event.request, clone)); }
      return res;
    }).catch(() => cached);
    return cached || network;
  }));
});
