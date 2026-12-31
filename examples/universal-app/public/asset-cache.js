// The HTML must always discover the current release. Only Vite's immutable,
// fingerprinted assets under this app's scope can be reused across loads.
export function cacheable(request, scope) {
  const url = new URL(request.url);
  const assets = new URL('assets/', scope).href;
  return (
    request.method === 'GET' &&
    !url.search &&
    url.href.startsWith(assets) &&
    /^[^/]+-[\w-]{8,}\.(?:js|css|woff2?|wasm|ttf)$/u.test(
      url.href.slice(assets.length)
    )
  );
}

export async function cachedAsset(request, open, load) {
  const cache = await open().catch(() => undefined);
  const hit = await cache?.match(request).catch(() => undefined);
  if (hit) {
    return hit;
  }
  const response = await load(request);
  if (cache && response.status === 200 && !response.redirected) {
    // Private browsing and storage quota limits must not break startup.
    await cache.put(request, response.clone()).catch(() => undefined);
  }
  return response;
}

function install(worker) {
  const { scope } = worker.registration;
  const prefix = `ut-assets:${scope}:`;
  const name = prefix + new URL(worker.location.href).searchParams.get('v');
  const open = () => worker.caches.open(name);
  worker.addEventListener('activate', (event) => {
    event.waitUntil(
      (async () => {
        const keys = await worker.caches.keys().catch(() => []);
        await Promise.all(
          keys
            .filter((key) => key.startsWith(prefix) && key !== name)
            .map((key) => worker.caches.delete(key).catch(() => false))
        );
        await worker.clients.claim();
      })()
    );
  });
  worker.addEventListener('fetch', (event) => {
    if (cacheable(event.request, scope)) {
      event.respondWith(
        cachedAsset(event.request, open, (request) => worker.fetch(request))
      );
    }
  });
  // Reuse resources that reached the HTTP cache before the first install.
  // An absent entry must never start a second download.
  worker.addEventListener('message', (event) => {
    if (!Array.isArray(event.data?.assets)) {
      return;
    }
    const warm = async () => {
      for (const url of event.data.assets) {
        const request = new globalThis.Request(url, {
          cache: 'only-if-cached',
          mode: 'same-origin',
        });
        if (cacheable(request, scope)) {
          await cachedAsset(request, open, (entry) => worker.fetch(entry));
        }
      }
    };
    event.waitUntil(warm().catch(() => undefined));
  });
}

if (globalThis.registration) {
  install(globalThis);
}
