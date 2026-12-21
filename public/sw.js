const ASSET_CACHE_NAME = 'tibatiba-assets-v3';
const CACHE_PREFIXES = ['tibatiba-assets-', 'tibatiba-glb-'];
const STATIC_ASSET_PREFIXES = ['/assets/', '/models/', '/draco/'];

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => CACHE_PREFIXES.some((p) => k.startsWith(p)) && k !== ASSET_CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.headers.has('range')) return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/asset-manifest.json' || url.pathname.startsWith('/api/')) return;
  if (!STATIC_ASSET_PREFIXES.some((p) => url.pathname.startsWith(p))) return;

  event.respondWith(
    caches.open(ASSET_CACHE_NAME).then(async (cache) => {
      const hit = await cache.match(req.url);
      if (hit && hit.ok) {
        return hit;
      }
      const res = await fetch(req);
      const ct = res.headers.get('content-type') || '';
      if (res.status === 200 && !ct.includes('text/html')) {
        cache.put(req.url, res.clone()).catch(() => {});
      }
      return res;
    })
  );
});
