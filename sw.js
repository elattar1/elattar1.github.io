/* MCQ GIT service worker — bump VERSION on every release */
const VERSION = 'mcq-v2';
const CACHE = VERSION;

/* Everything listed here is downloaded once and then served from the cache,
   so it keeps working with no network. Add new quiz pages here. */
const ASSETS = [
  './',
  './index.html',
  './gerd',
  './git1',
  './git2',
  './git3',
  './git4',
  './git5',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png'
];

const PRECACHED = new Set(ASSETS.map((a) => new URL(a, self.location.href).pathname));

const VERSION = 'mcq-v3';
const CACHE = VERSION;

/* Everything listed here is downloaded once and then served from the cache,
   so it keeps working with no network. Add new quiz pages here. */
const ASSETS = [
  './',
  './index.html',
  './gerd',
  './git1',
  './git2',
  './git3',
  './git4',
  './git5',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png'
];

const PRECACHED = new Set(ASSETS.map((a) => new URL(a, self.location.href).pathname));

function markCached(res) {
  try {
    const headers = new Headers(res.headers);
    headers.set('X-MCQ-Cache', CACHE);
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  } catch (e) {
    return res;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Pre-cached study pages: cache first, so they open with no network.
  if (PRECACHED.has(url.pathname)) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((hit) => hit ? markCached(hit) : fetch(req))
    );
    return;
  }

  // Anything else (future pages): network first, cache as a fallback.
  event.respondWith(
    fetch(req).then((res) => {
      if (res && res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match('./')))
  );
});
