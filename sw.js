// Service worker: offline support for the portfolio.
// Bump VERSION whenever SHELL changes so visitors drop the old caches on activate.
//
// Strategies (same origin):
// - Pages, scripts and styles: network first, so a deploy shows up at once; the cached copy offline.
// - Data (data.json, generated/*.json): stale-while-revalidate. The saved copy answers at once and the network
//   copy replaces it in the background; when it differs, open pages are told ("content-updated") and redraw.
// - Fonts, icons and images: cache first (their file names change when they change).
// - CV PDFs: saved on request from the page (js/offline.js, "cache-docs") in their own cache, so the CV can be
//   downloaded offline; still network first while online.
const VERSION = 'v20';
const CACHE_NAME = `portfolio-${VERSION}`;
const DYNAMIC_CACHE = `portfolio-dynamic-${VERSION}`;
const DOCS_CACHE = `portfolio-docs-${VERSION}`;
const DYNAMIC_MAX_ENTRIES = 60;
const OFFLINE_PAGE = './offline.html';

// App shell, precached on install (relative to the worker scope, so it works under /CV/).
const SHELL = [
  './',
  './index.html',
  './offline.html',
  './script.js',
  './data.json',
  './manifest.json',
  './assets/css/tailwind.css',
  './assets/img/avatar.svg',
  './assets/vendor/aos.js',
  './assets/icons/favicon.svg',
  './assets/icons/icon-192.png',
  './js/early.js',
  './js/storage.js',
  './js/analytics.js',
  './js/state.js',
  './js/utils.js',
  './js/i18n.js',
  './js/router.js',
  './js/render.js',
  './js/modal.js',
  './js/ui.js',
  './js/actions.js',
  './js/color.js',
  './js/fonts.js',
  './js/pages.js',
  './js/markdown.js',
  './js/timeline.js',
  './js/timeline-data.js',
  './js/scrollbar.js',
  './js/cursor.js',
  './js/lang-hint.js',
  './js/vitals.js',
  './js/post-kinds.js',
  './js/strings.js',
  './js/motion.js',
  './js/lexicon.js',
  './js/matcher.js',
  './js/job-match.js',
  './js/assistant.js',
  './js/chat.js',
  './js/diagrams.js',
  './js/subnet.js',
  './js/net-tools.js',
  './js/evidence.js',
  './js/skill-evidence.js',
  './js/cover-letter.js',
  './js/tailored-cv.js',
  './js/cli-sim.js',
  './js/cli-term.js',
  './js/offline.js',
  './js/credential.js'
];

const SWR_PATHS = ['data.json', 'generated/github.json', 'generated/status.json'];
const CACHE_FIRST_PREFIXES = ['assets/fonts/', 'assets/icons/', 'assets/img/', 'images/'];

// Third-party host whose files are versioned/immutable: cache first.
const CACHE_FIRST_HOSTS = ['cdn.jsdelivr.net'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => ![CACHE_NAME, DYNAMIC_CACHE, DOCS_CACHE].includes(key)).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    const path = scopePath(url);
    if (request.mode === 'navigate') event.respondWith(handleNavigation(event));
    else if (SWR_PATHS.includes(path)) event.respondWith(staleWhileRevalidate(event, path));
    else if (CACHE_FIRST_PREFIXES.some((prefix) => path.startsWith(prefix))) event.respondWith(cacheFirst(event));
    else event.respondWith(networkFirst(event));
  } else if (CACHE_FIRST_HOSTS.includes(url.hostname)) {
    event.respondWith(cacheFirst(event));
  }
  // Everything else (analytics, GitHub API, external images) goes straight to the network.
  // Fonts under ./assets/fonts/ are same-origin and cached at runtime by networkFirst().
});

self.addEventListener('message', (event) => {
  // Only this site's own pages can message its worker; checked anyway (CodeQL js/missing-origin-check)
  if (event.origin !== self.location.origin) return;
  if (event.data && event.data.action === 'skipWaiting') self.skipWaiting();
  // The page asks for the CV files to be kept for offline downloads; the list comes from data.json, not the message
  if (event.data && event.data.action === 'cache-docs') event.waitUntil(cacheDocs());
});

// Path relative to the worker scope, e.g. "data.json" for /CV/data.json
function scopePath(url) {
  const base = new URL(self.registration.scope).pathname;
  return url.pathname.startsWith(base) ? url.pathname.slice(base.length) : url.pathname;
}

// CV files in this repo listed in data.json (profile.cv, cvVersions[].file): PDFs only, no "..", at most 10
const LOCAL_PDF = /^(?!.*\.\.)[\w-]+(?:\/[\w.-]+)*\.pdf$/i;
async function cacheDocs() {
  let data;
  try {
    const res = (await matchFreshest(new Request('./data.json'))) || (await fetch('./data.json'));
    data = await res.json();
  } catch { return; }   // no copy and no network: next time
  const files = [data?.profile?.cv, ...(Array.isArray(data?.cvVersions) ? data.cvVersions.map((v) => v?.file) : [])]
    .filter((f) => typeof f === 'string' && LOCAL_PDF.test(f));
  const wanted = [...new Set(files.map((f) => new URL(f, self.registration.scope).href))].slice(0, 10);
  const cache = await caches.open(DOCS_CACHE);
  const keep = new Set(wanted);
  for (const key of await cache.keys()) if (!keep.has(key.url)) await cache.delete(key);   // files no longer listed
  await Promise.all(wanted.map(async (href) => {
    if (await cache.match(href)) return;
    try { const res = await fetch(href); if (res.ok) await cache.put(href, res); } catch { /* offline now: next time */ }
  }));
}

async function notifyClients(path) {
  const clients = await self.clients.matchAll({ type: 'window' });
  clients.forEach((client) => client.postMessage({ type: 'content-updated', path }));
}

// Saved copy now, fresh copy in the background; open pages redraw when the fresh copy differs
async function staleWhileRevalidate(event, path) {
  const { request } = event;
  const cached = await matchFreshest(request);
  const before = cached ? cached.clone() : null;
  const update = fetch(request).then(async (response) => {
    if (response.ok) {
      await putInCache(request, response.clone());
      if (before) {
        const [oldText, newText] = await Promise.all([before.text(), response.clone().text()]);
        if (oldText !== newText) await notifyClients(path);
      }
    }
    return response;
  });
  if (cached) {
    event.waitUntil(update.catch(() => {}));
    return cached;
  }
  try { return await update; } catch {
    return new Response('Not available offline', { status: 503, statusText: 'Service Unavailable', headers: { 'Content-Type': 'text/plain' } });
  }
}

// Keeps the worker alive until the copy is written (otherwise it can be stopped mid-write).
function saveCopy(event, response) {
  if (response.ok) event.waitUntil(putInCache(event.request, response.clone()));
}

// The runtime cache holds the latest network copies, so it is checked before the install-time
// precache (caches.match() alone would always prefer the older precached copy).
async function matchFreshest(request) {
  const options = { ignoreSearch: true };
  return (await (await caches.open(DYNAMIC_CACHE)).match(request, options)) || caches.match(request, options);
}

async function putInCache(request, response) {
  const cache = await caches.open(DYNAMIC_CACHE);
  await cache.put(request, response);
  const keys = await cache.keys();
  if (keys.length > DYNAMIC_MAX_ENTRIES) {
    await Promise.all(keys.slice(0, keys.length - DYNAMIC_MAX_ENTRIES).map((key) => cache.delete(key)));
  }
}

// Online: always fresh from the network (so deploys show up immediately). Offline: cached copy.
async function networkFirst(event) {
  const { request } = event;
  try {
    // Ask the server every time (a 304 when nothing changed): GitHub Pages lets the browser keep files for
    // 10 minutes, so right after a deploy the old code could still be served from the HTTP cache
    const response = await fetch(new Request(request, { cache: 'no-cache' }));
    saveCopy(event, response);
    return response;
  } catch {
    const cached = await matchFreshest(request);
    if (cached) return cached;
    if (request.destination === 'image') {
      return new Response(
        '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect width="200" height="200" fill="#f0f0f0"/><text x="100" y="100" text-anchor="middle" fill="#666" font-family="sans-serif">Image</text></svg>',
        { headers: { 'Content-Type': 'image/svg+xml' } }
      );
    }
    return new Response('Not available offline', { status: 503, statusText: 'Service Unavailable', headers: { 'Content-Type': 'text/plain' } });
  }
}

// Pages: network first; offline, the app itself for its own URLs and offline.html for anything else.
async function handleNavigation(event) {
  const { request } = event;
  try {
    const response = await fetch(request);
    saveCopy(event, response);
    return response;
  } catch {
    const cached = await matchFreshest(request);
    if (cached) return cached;
    const scope = new URL(self.registration.scope);
    const path = new URL(request.url).pathname;
    if (path === scope.pathname || path === `${scope.pathname}index.html`) {
      const shell = await matchFreshest(new Request('./index.html'));
      if (shell) return shell;
    }
    return (await caches.match(OFFLINE_PAGE)) || Response.error();
  }
}

async function cacheFirst(event) {
  const cached = await caches.match(event.request);
  if (cached) return cached;
  try {
    const response = await fetch(event.request);
    saveCopy(event, response);
    return response;
  } catch {
    return networkFirst(event);   // offline and never saved: the same fallbacks as other files
  }
}
