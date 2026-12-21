/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import {
  cleanupOutdatedCaches,
  matchPrecache,
  precacheAndRoute,
  type PrecacheEntry,
} from 'workbox-precaching';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<PrecacheEntry | string>;
};

const SKIP_WAITING_HANDLER = (event: ExtendableMessageEvent) => {
  const data = event.data as { action?: string; type?: string } | null;
  if (data?.action === 'skipWaiting' || data?.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
};

self.addEventListener('message', SKIP_WAITING_HANDLER);

// Scope isolation & fetch safety registered BEFORE Workbox routes
self.addEventListener('fetch', (event: FetchEvent) => {
  const { request } = event;

  // Ignore non-GET requests (e.g. POST /api/math-ocr)
  if (request.method !== 'GET') {
    event.stopImmediatePropagation();
    return;
  }

  let requestUrl: URL;
  try {
    requestUrl = new URL(request.url);
  } catch {
    event.stopImmediatePropagation();
    return;
  }

  // Ignore special URL schemes
  if (
    requestUrl.protocol === 'blob:' ||
    requestUrl.protocol === 'data:' ||
    requestUrl.protocol === 'chrome-extension:' ||
    (requestUrl.protocol !== 'http:' && requestUrl.protocol !== 'https:')
  ) {
    event.stopImmediatePropagation();
    return;
  }

  // Ignore same-origin requests outside this app's scope (e.g. other apps on GitHub Pages)
  if (
    requestUrl.origin === self.location.origin &&
    !request.url.startsWith(self.registration.scope)
  ) {
    event.stopImmediatePropagation();
    return;
  }

  // Never intercept or cache API requests
  const scopePath = new URL(self.registration.scope).pathname;
  if (
    requestUrl.origin === self.location.origin &&
    (requestUrl.pathname.startsWith('/api/') ||
      requestUrl.pathname.startsWith(`${scopePath}api/`))
  ) {
    event.stopImmediatePropagation();
    return;
  }

  // Navigation requests within scope: network-first with offline fallback to cached ./index.html
  if (request.mode === 'navigate') {
    event.stopImmediatePropagation();
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(request);
          return networkResponse;
        } catch {
          const cachedIndex =
            (await matchPrecache('index.html')) ||
            (await caches.match('./index.html', { ignoreSearch: true })) ||
            (await caches.match(new URL('./index.html', self.registration.scope).toString(), {
              ignoreSearch: true,
            })) ||
            (await caches.match(request, { ignoreSearch: true }));

          if (cachedIndex) return cachedIndex;
          throw new Error('Offline and no cached index.html available.');
        }
      })()
    );
  }
});

// Precache app shell, JS/CSS, pdf.worker (.mjs), KaTeX fonts, and icons
precacheAndRoute(self.__WB_MANIFEST, {
  ignoreURLParametersMatching: [/^forceUpdate$/],
});
cleanupOutdatedCaches();
clientsClaim();
