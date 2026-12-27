// MicDrop Party Karaoke: service worker for /play/ only. It keeps the app's own files so it opens
// fast and survives an update mid-party. Everything else (YouTube, rooms, search, the site) is untouched.
const CACHE = 'mpk-play-74f45049ed'
const FILES = ["/play/","/play/assets/PlayApp-YoIyL4km.css","/play/assets/PlayApp-oAYgPGbC.js","/play/assets/bebas-neue-latin-400-normal-9mHNbWWO.woff2","/play/assets/dist-1zhK-TRt.js","/play/assets/open-f_fjUy7j.js","/play/assets/open-ipGNYEN9.css","/play/assets/play-56G7y4H9.css","/play/assets/play-Cy6WLFx8.js","/play/assets/supabaseLink-OHao3j4C.js","/play/assets/web-B_x8rAVi.js","/play/assets/web-Bjv6PZH_.js","/play/assets/web-D2gLIQXj.js","/play/assets/web-DO2gHxk2.js","/play/assets/web-DvclxaDD.js"]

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
