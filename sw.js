/* 달빛 오라클 서비스워커 — 오프라인에서도 앱이 열리도록 앱 껍데기를 캐시한다.
   · 첫 방문: 모든 파일을 캐시에 저장
   · HTML 페이지(./ · index.html): network-first — 온라인이면 항상 최신본을 받고, 오프라인일 때만 캐시로 연다
   · 그 밖의 정적 파일: 캐시 우선, 없으면 네트워크 → 받은 것은 캐시에 저장
   · 버전을 올리고 싶으면 CACHE 이름의 v2.3를 바꾸면 된다. */
const CACHE = 'dalbit-oracle-v2.3';
const SCOPE = new URL('./', self.location.href).href;
const ASSETS = [
  '', 'index.html', 'manifest.webmanifest', 'privacy.html',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'
].map((p) => SCOPE + p);
const HTML_URLS = [SCOPE, SCOPE + 'index.html'];

function isHtmlRequest(req, url) {
  if (req.mode === 'navigate') return true;
  if (req.headers.get('accept') && req.headers.get('accept').indexOf('text/html') >= 0) return true;
  return HTML_URLS.indexOf(url.origin + url.pathname) >= 0;
}

function cachePut(key, res) {
  if (res && res.ok) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(key, copy));
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: 'no-cache' }))))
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

  // HTML 페이지(./ · index.html · 내비게이션): network-first — 온라인이면 최신본 즉시, 오프라인일 때만 캐시로 fallback
  if (isHtmlRequest(req, url)) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' }).then((res) => {
        if (res && res.ok) cachePut(SCOPE + 'index.html', res);
        return res;
      }).catch(() =>
        caches.match(SCOPE + 'index.html')
          .then((cached) => cached || caches.match(SCOPE))
          .then((cached) => cached || caches.match(req, { ignoreSearch: true }))
          .then((cached) => cached || Response.error())
      )
    );
    return;
  }

  // 그 밖의 파일: 캐시 우선, 없으면 네트워크 → 받은 것은 캐시에 저장
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(SCOPE + 'index.html'));
    })
  );
});
