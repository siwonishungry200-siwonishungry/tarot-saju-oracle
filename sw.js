/* 달빛 오라클 서비스워커 — 오프라인에서도 앱이 열리도록 앱 껍데기를 캐시한다.
   · 첫 방문: 모든 파일을 캐시에 저장
   · 이후: 캐시에서 먼저 응답하고(빠름·오프라인 OK), 페이지는 뒤에서 최신본으로 조용히 갱신
   · 버전을 올리고 싶으면 CACHE 이름의 v1을 v2로 바꾸면 된다. */
const CACHE = 'dalbit-oracle-v1';
const SCOPE = new URL('./', self.location.href).href;
const ASSETS = [
  '', 'index.html', 'manifest.webmanifest', 'privacy.html',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'
].map((p) => SCOPE + p);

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

  // 페이지 열기(내비게이션): 캐시본을 먼저 주고, 뒤에서 최신본을 받아 캐시를 갱신
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.match(SCOPE + 'index.html').then((cached) => {
        const fresh = fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(SCOPE + 'index.html', copy));
          }
          return res;
        }).catch(() => cached);
        return cached || fresh;
      })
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
