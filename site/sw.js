/* Cape Oreo — Service Worker v79
Fixes:
- Bump the shell cache so existing clients install a fresh shell after this release.
- Use network-first for HTML and JavaScript so deployed frontend changes are not hidden by an old cache.
- Keep a cached fallback only when the network is unavailable.
- Never cache API, backend, market, owner/editor pages.
*/
const CACHE = 'cape-oreo-v79-shell';
const SHELL = ['./', './index.html', './upgrades.js', './button-fix.js', './button-fix.js?v=20261227-tier-duration-v1', './live-fix-v2.js', './quality-pass.js', './security-ui.js', './mobile-layout.css', './mobile-layout.css?v=20261225-home-images-v7', './js/cape-inline-0.js', './js/cape-inline-1.js', './js/cape-inline-1.js?v=20261229-remove-highlighted-copy-v1', './js/cape-inline-2.js', './js/cape-inline-3.js', './js/plan-publishing.js?v=20261227-plan-copy-editable-v2'];
const NEVER_CACHE = ['/api/', 'onrender.com', 'coingecko', 'binance', 'tronscan', 'alternative.me', 'frankfurter', 'yahoo', 'supabase.co', '/rest/', '/auth/', 'owner.html', 'owner.js', 'editor.html', 'editor.js'];
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const url of SHELL) {
      try { const res = await fetch(url, {cache:'no-store'}); if(res && res.ok) await cache.put(url, res.clone()); } catch(e) {}
    }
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
  if (url.origin !== self.location.origin) return;
  if (NEVER_CACHE.some(s => event.request.url.includes(s) || url.pathname.includes(s))) {
    event.respondWith(fetch(event.request).catch(() => new Response(JSON.stringify({ok:false,error:'offline'}), {status:503, headers:{'Content-Type':'application/json'}})));
    return;
  }
  const isHTML = event.request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname === '/' || url.pathname === '';
  const isScript = url.pathname.endsWith('.js');
  if (isHTML || isScript) {
    // Network-first prevents stale HTML and JavaScript from masking a production release.
    event.respondWith(fetch(event.request, {cache:'no-store'}).then((res) => {
      if(res && res.ok){ const c=res.clone(); caches.open(CACHE).then(cache=>cache.put(event.request, c)); }
      return res;
    }).catch(() => caches.match(event.request).then(cached => cached || (isHTML ? caches.match('./index.html') : Response.error()))));
    return;
  }
  // Non-code assets: cache-first, then network.
  event.respondWith(caches.match(event.request).then((cached) => {
    const network = fetch(event.request).then((res) => {
      if(res && res.ok){ const clone=res.clone(); caches.open(CACHE).then(cache=>cache.put(event.request, clone)); }
      return res;
    }).catch(() => cached);
    return cached || network;
  }));
});
