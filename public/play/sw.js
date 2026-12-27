// MicDrop Party Karaoke: service worker for /play/ only. It keeps the app's own files so it opens
// fast and survives an update mid-party. Everything else (YouTube, rooms, search, the site) is untouched.
const CACHE = 'mpk-play-fddf7d8fd8'
const FILES = ["/play/","/play/assets/PlayApp-B4Qln89_.css","/play/assets/PlayApp-Cb2yDIT7.js","/play/assets/bebas-neue-latin-400-normal-9mHNbWWO.woff2","/play/assets/dist-1zhK-TRt.js","/play/assets/open-CwIdi9gF.js","/play/assets/open-y-7VsOGA.css","/play/assets/play-BBSqSHzp.js","/play/assets/play-hu4kigI1.css","/play/assets/supabaseLink-ZxHoKRxh.js","/play/assets/web-C-UPYEpL.js","/play/assets/web-CEUO-5n0.js","/play/assets/web-DGLakR4D.js","/play/assets/web-Jr4EL8qq.js","/play/assets/web-eewe5vmJ.js"]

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
