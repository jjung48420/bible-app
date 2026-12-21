/**
 * Offline download manager. Fetches every content URL into the same Cache
 * Storage bucket the service worker reads (bs-data), skipping what is already
 * there — so an interrupted download simply resumes.
 */
export const DATA_CACHE = 'bs-data';

export interface DownloadProgress {
  done: number;
  total: number;
  failed: number;
}

export async function cachedCount(urls: string[]): Promise<number> {
  if (!('caches' in self)) return 0;
  const cache = await caches.open(DATA_CACHE);
  let n = 0;
  for (const u of urls) if (await cache.match(new URL(u, location.href).href)) n++;
  return n;
}

export async function downloadAll(urls: string[], onProgress: (p: DownloadProgress) => void, signal?: AbortSignal, concurrency = 6) {
  if (!('caches' in self)) throw new Error('Cache Storage is not available');
  const cache = await caches.open(DATA_CACHE);
  const p: DownloadProgress = { done: 0, total: urls.length, failed: 0 };
  let i = 0;
  const worker = async () => {
    while (i < urls.length) {
      if (signal?.aborted) return;
      const url = new URL(urls[i++], location.href).href;
      try {
        if (!(await cache.match(url))) {
          const r = await fetch(url, { signal });
          // missing optional files (e.g. chapters without notes) are fine
          if (r.ok) await cache.put(url, r);
          else if (r.status !== 404) p.failed++;
        }
      } catch {
        if (signal?.aborted) return;
        p.failed++;
      }
      p.done++;
      if (p.done % 25 === 0 || p.done === p.total) onProgress({ ...p });
    }
  };
  await Promise.all(Array.from({ length: concurrency }, worker));
  onProgress({ ...p });
  return p;
}

/** Ask the browser not to evict our storage under pressure (best effort). */
export async function requestPersistence() {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
