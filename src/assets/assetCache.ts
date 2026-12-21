const CACHE_PREFIX = 'tibatiba-assets-';
const LEGACY_PREFIX = 'tibatiba-glb-';
export const ASSET_CACHE_NAME = `${CACHE_PREFIX}v3`;
const HASH_MAP_KEY = 'tibatiba_asset_hashes_v1';

interface AssetManifest {
  version: string;
  files: Record<string, string>;
}

let cachePromise: Promise<Cache | null> | null = null;
let manifestPromise: Promise<void> | null = null;
let manifestFiles: Record<string, string> | null = null;
let backgroundStarted = false;

function readStoredHashes(): Record<string, string> {
  try {
    const raw = localStorage.getItem(HASH_MAP_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, string>;
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

function writeStoredHashes(hashes: Record<string, string>): void {
  try {
    localStorage.setItem(HASH_MAP_KEY, JSON.stringify(hashes));
  } catch {
    // ignore storage errors
  }
}

function normalizeAssetUrl(url: string): { absUrl: string; pathname: string } {
  const parsed = new URL(url, window.location.href);
  return { absUrl: parsed.href, pathname: parsed.pathname };
}

function openAssetCache(): Promise<Cache | null> {
  if (cachePromise) return cachePromise;
  if (typeof caches === 'undefined') {
    cachePromise = Promise.resolve(null);
    return cachePromise;
  }

  cachePromise = caches
    .open(ASSET_CACHE_NAME)
    .then((cache) => {
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter(
                (k) =>
                  (k.startsWith(CACHE_PREFIX) || k.startsWith(LEGACY_PREFIX)) &&
                  k !== ASSET_CACHE_NAME
              )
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
 * Fetches /asset-manifest.json and evicts ONLY modified or removed assets from CacheStorage.
 * Unchanged assets remain cached permanently on local disk across visits.
 */
export function initAssetManifest(): Promise<void> {
  if (manifestPromise) return manifestPromise;

  manifestPromise = (async () => {
    const cache = await openAssetCache();
    let manifest: AssetManifest | null = null;
    try {
      const res = await fetch('/asset-manifest.json', { cache: 'no-store' });
      if (res.ok) {
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('text/html')) {
          manifest = (await res.json()) as AssetManifest;
        }
      }
    } catch {
      // Offline or unavailable: keep existing local cache intact
      return;
    }

    if (!manifest || !manifest.files || typeof manifest.files !== 'object') return;
    manifestFiles = manifest.files;

    const prevHashes = readStoredHashes();
    const nextHashes: Record<string, string> = {};
    const toEvict: string[] = [];

    for (const [pathname, prevHash] of Object.entries(prevHashes)) {
      const nextHash = manifest.files[pathname];
      if (!nextHash || nextHash !== prevHash) {
        toEvict.push(pathname);
      } else {
        nextHashes[pathname] = prevHash;
      }
    }

    if (cache && toEvict.length > 0) {
      await Promise.all(
        toEvict.map((pathname) => {
          const absUrl = new URL(pathname, window.location.origin).href;
          return cache.delete(absUrl).catch(() => false);
        })
      );
    }

    writeStoredHashes(nextHashes);
  })();

  return manifestPromise;
}

function recordAssetCached(pathname: string): void {
  const hash = manifestFiles?.[pathname];
  if (!hash) return;
  const hashes = readStoredHashes();
  if (hashes[pathname] === hash) return;
  hashes[pathname] = hash;
  writeStoredHashes(hashes);
}

/**
 * Fetches a binary asset (e.g. .glb, .mp3, .ogg) using delta-validated CacheStorage,
 * falling back to network fetch only when missing or updated in asset-manifest.json.
 */
export async function fetchCachedArrayBuffer(url: string): Promise<ArrayBuffer> {
  await initAssetManifest();
  const { absUrl, pathname } = normalizeAssetUrl(url);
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
  if (cache && res.status === 200 && !ct.includes('text/html')) {
    await cache.put(absUrl, res.clone()).catch(() => {});
    recordAssetCached(pathname);
  }

  return await res.arrayBuffer();
}

export async function countUncachedAssets(urls: readonly string[]): Promise<number> {
  await initAssetManifest();
  const cache = await openAssetCache();
  const unique = Array.from(new Set(urls));
  if (!cache) return unique.length;

  let missing = 0;
  await Promise.all(
    unique.map(async (url) => {
      try {
        const { absUrl } = normalizeAssetUrl(url);
        const hit = await cache.match(absUrl);
        if (!hit || !hit.ok) missing++;
      } catch {
        missing++;
      }
    })
  );
  return missing;
}

function waitIdle(ms = 120): Promise<void> {
  return new Promise((resolve) => {
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void })
      .requestIdleCallback;
    if (typeof ric === 'function') {
      ric(() => resolve(), { timeout: ms + 400 });
    } else {
      window.setTimeout(resolve, ms);
    }
  });
}

/**
 * Gently pre-caches remaining game assets in CacheStorage during idle/menu time
 * without interrupting active racing frames.
 */
export function precacheUrlsInBackground(
  urls: readonly string[],
  options?: { isPaused?: () => boolean; concurrency?: number }
): void {
  if (backgroundStarted || typeof caches === 'undefined') return;
  backgroundStarted = true;

  const unique = Array.from(new Set(urls));
  const concurrency = Math.max(1, Math.min(4, options?.concurrency ?? 2));

  void (async () => {
    await initAssetManifest();
    const cache = await openAssetCache();
    if (!cache || unique.length === 0) return;

    let idx = 0;
    const worker = async (): Promise<void> => {
      while (idx < unique.length) {
        while (options?.isPaused?.() || document.hidden) {
          await new Promise((r) => window.setTimeout(r, 800));
        }
        const url = unique[idx++];
        if (!url) continue;
        try {
          const { absUrl, pathname } = normalizeAssetUrl(url);
          const hit = await cache.match(absUrl);
          if (hit && hit.ok) continue;

          const res = await fetch(absUrl);
          const ct = res.headers.get('content-type') || '';
          if (res.ok && res.status === 200 && !ct.includes('text/html')) {
            await cache.put(absUrl, res).catch(() => {});
            recordAssetCached(pathname);
          }
        } catch {
          // Ignore optional background cache errors
        }
        await waitIdle(120);
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, unique.length) }, () => worker()));
  })();
}
