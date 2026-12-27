// MicDrop Party Karaoke: service worker for /play/ only. It keeps the app's own files so it opens
// fast and survives an update mid-party. Everything else (YouTube, rooms, search, the site) is untouched.
const CACHE = 'mpk-play-9d622b3675'
const FILES = ["/play/","/play/assets/PlayApp-B4Qln89_.css","/play/assets/PlayApp-jhzZ9sSs.js","/play/assets/bebas-neue-latin-400-normal-9mHNbWWO.woff2","/play/assets/dist-1zhK-TRt.js","/play/assets/play-CfTxR_HD.js","/play/assets/play-hu4kigI1.css","/play/assets/supabaseLink-D7CWpqyX.js","/play/assets/web-6Oky2Fhw.js","/play/assets/web-BfdArh-6.js","/play/assets/web-Bl1EI3vZ.js","/play/assets/web-DR38biZx.js","/play/assets/web-n06_TQHR.js"]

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
