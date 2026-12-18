const CACHE_PREFIX = 'tibatiba-glb-';
const CACHE_NAME = `${CACHE_PREFIX}v3`;

let cachePromise: Promise<Cache | null> | null = null;

function openAssetCache(): Promise<Cache | null> {
  if (cachePromise) return cachePromise;
  if (typeof caches === 'undefined') {
    cachePromise = Promise.resolve(null);
    return cachePromise;
  }

  cachePromise = caches
    .open(CACHE_NAME)
    .then((cache) => {
      // Clean up older cache versions in the background
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
              .map((k) => caches.delete(k))
          )
        )
        .catch(() => {});
      return cache;
    })
    .catch(() => null);

  return cachePromise;
}

/**
 * Fetches a binary asset (e.g. .glb) using persistent CacheStorage when available,
 * falling back to network fetch and storing valid non-HTML responses for repeat visits.
 */
export async function fetchCachedArrayBuffer(url: string): Promise<ArrayBuffer> {
  const absUrl = new URL(url, window.location.href).href;
  const cache = await openAssetCache();

  if (cache) {
    try {
      const hit = await cache.match(absUrl);
      if (hit && hit.ok) {
        return await hit.arrayBuffer();
      }
    } catch {
      // Ignore cache read failures and fall through to network
    }
  }

  const res = await fetch(absUrl);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url} (${res.status})`);
  }

  const ct = res.headers.get('content-type') || '';
  if (cache && !ct.includes('text/html')) {
    cache.put(absUrl, res.clone()).catch(() => {});
  }

  return await res.arrayBuffer();
}
