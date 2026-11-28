// Finance Planner service worker: caches the app so it opens offline
// (Airplane Mode) once it has been loaded online at least once.
//
// The whole app is one file (index.html, JS + CSS inlined), so the shell is
// just that page, the manifest and the icons. Your plan data is NOT here: it
// lives in the browser's localStorage and never leaves the device.
//
// Releasing a new version: bump CACHE_VERSION, upload, and the next online
// launch installs the new copy and removes the old cache.

const CACHE_VERSION = 'v1'
const SHELL_CACHE = `finance-planner-shell-${CACHE_VERSION}`
const FONT_CACHE = 'finance-planner-fonts'

// Relative to this file, so it works at https://<user>.github.io/<repo>/.
const SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      // cache: 'reload' skips the HTTP cache so a fresh copy is stored.
      .then((cache) => cache.addAll(SHELL_FILES.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('finance-planner-shell-') && key !== SHELL_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)

  // Optional Inter web font: cache it when seen; the app falls back to the
  // system font if it was never downloaded.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then((cache) =>
        cache.match(req).then(
          (hit) =>
            hit ||
            fetch(req)
              .then((res) => {
                if (res.ok || res.type === 'opaque') cache.put(req, res.clone())
                return res
              })
              .catch(() => new Response('', { status: 504 })),
        ),
      ),
    )
    return
  }

  if (url.origin !== self.location.origin) return

  // Page loads: try the network first so updates show up when online, and
  // fall back to the cached app when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(SHELL_CACHE).then((cache) => cache.put('./index.html', copy))
          }
          return res
        })
        .catch(() =>
          caches.match('./index.html', { ignoreSearch: true }).then((hit) => hit || caches.match('./')),
        ),
    )
    return
  }

  // Everything else from this site (manifest, icons): cache first.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy))
          }
          return res
        }),
    ),
  )
})
