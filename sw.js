/* 핑키오피스 · AI 중계 보드 service worker (PWA · v13)
   - 캐시 키 pinky-board-v13: 보드 파일만 캐시하고, 구버전 pinky-board-* 캐시는 자동 삭제
   - HTML·JS·CSS·매니페스트는 네트워크 우선(실패 시 캐시), 이미지·아이콘은 캐시 우선(없으면 네트워크)
   - scope 이 /Pinky_office/ 전체이므로, 보드 파일이 아닌 요청(핑키오피스 본체 index.html·app.js·styles.css …)은
     가로채지 않고 브라우저 기본 동작에 맡긴다. */
const CACHE = 'pinky-board-v13';
const SCOPE_PATH = new URL(self.registration.scope).pathname; // 예: '/Pinky_office/'
const BOARD_FILES = [
  'board.html',
  'board.css',
  'board.js',
  'board-manifest.webmanifest',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/clay-muse.webp',
  'assets/clay-pickle.webp',
  'assets/clay-instinct.webp'
];
const CORE = [
  './board.html',
  './board.css?v=13',
  './board.css',
  './board.js?v=13',
  './board.js',
  './board-manifest.webmanifest',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/clay-muse.webp?v=13',
  './assets/clay-pickle.webp?v=13',
  './assets/clay-instinct.webp?v=13',
  './assets/clay-muse.webp',
  './assets/clay-pickle.webp',
  './assets/clay-instinct.webp'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(CORE.map((u) => cache.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.indexOf('pinky-board-') === 0 && k !== CACHE).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

function boardRelPath(pathname) {
  if (pathname.indexOf(SCOPE_PATH) !== 0) return null;
  return pathname.slice(SCOPE_PATH.length);
}

function isFreshFirst(req, rel) {
  if (req.mode === 'navigate') return true;
  if (/\.(html|js|css|webmanifest)$/.test(rel)) return true;
  return false;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Apps Script 등 외부 요청은 건드리지 않음
  const rel = boardRelPath(url.pathname);
  if (!rel || BOARD_FILES.indexOf(rel) < 0) return; // 보드 파일이 아니면 브라우저 기본 동작

  // HTML · JS · CSS · 매니페스트: 네트워크 우선 → 성공 시 캐시 갱신, 실패 시 캐시 폴백
  if (isFreshFirst(req, rel)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true })
          .then((hit) => hit || caches.match('./board.html')))
    );
    return;
  }

  // 이미지·아이콘 등 정적 자산: 캐시 우선 → 없으면 네트워크 후 캐시
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
