/* Exam hub service worker — bump VERSION on every release */
const VERSION = 'exam-v10';
const CACHE = VERSION;

const ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './backend.js',
  './supabase.min.js',
  './manifest.webmanifest',
  './branches.json',
  './questions-hep.json',
  './questions-git.json',
  './questions-git-2.json',
  './questions-cardio.json',
  './exam-short.json',
  './icon-192.png',
  './icon-512.png'
];

const PRECACHED = new Set(ASSETS.map((a) => new URL(a, self.location.href).pathname));

function markCached(res) {
  try {
    const headers = new Headers(res.headers);
    headers.set('X-MCQ-Cache', CACHE);
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  } catch (e) { return res; }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      // One missing file must never break the offline copy. The ?v= tag keeps a
      // CDN or browser cache from handing the new worker an old copy of a file.
      await Promise.all(ASSETS.map((a) => {
        const url = a + (a.indexOf('?') >= 0 ? '&' : '?') + 'v=' + VERSION;
        return cache.add(url).catch(() => cache.add(a).catch(() => {}));
      }));
      await self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Data files: network first so a content update lands, cache as the offline fallback.
  if (/\.json$/.test(url.pathname) && url.pathname !== '/manifest.webmanifest') {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.status === 200) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }))
    );
    return;
  }

  if (PRECACHED.has(url.pathname)) {
    event.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit ? markCached(hit) : fetch(req)));
    return;
  }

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
