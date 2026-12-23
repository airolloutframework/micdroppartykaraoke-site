// MicDrop Party Karaoke: service worker for /play/ only. It keeps the app's own files so it opens
// fast and survives an update mid-party. Everything else (YouTube, rooms, search, the site) is untouched.
const CACHE = 'mpk-play-6c4d8201be'
const FILES = ["/play/","/play/assets/PlayApp-BZRK0u88.js","/play/assets/PlayApp-CtsBmya8.css","/play/assets/bebas-neue-latin-400-normal-9mHNbWWO.woff2","/play/assets/dist-1zhK-TRt.js","/play/assets/play-BqrXtmLa.css","/play/assets/play-_q5aeiv5.js","/play/assets/supabaseLink-DQTimHty.js","/play/assets/web-B_eX3j98.js","/play/assets/web-CELBb0IP.js","/play/assets/web-DS0Rb8kx.js","/play/assets/web-GS9tg9mK.js","/play/assets/web-qWIa2ghC.js"]

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mpk-play-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith('/play/')) return
  if (request.mode === 'navigate') {
    // Always the newest page when online; the saved one when not.
    event.respondWith(fetch(request).catch(() => caches.match('/play/')))
    return
  }
  if (!url.pathname.startsWith('/play/assets/')) return
  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ??
        fetch(request).then((response) => {
          if (response.status === 200) {
            const copy = response.clone()
            void caches.open(CACHE).then((cache) => cache.put(request, copy))
          }
          return response
        }),
    ),
  )
})
