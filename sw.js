/* 핑키오피스 · AI 중계 보드 service worker (PWA)
   - 캐시 이름·파일 목록은 Pinky_office 하위 경로(/Pinky_office/board.html) 기준.
   - 이 워커는 보드 파일(offline 캐시)만 다룬다. 핑키오피스 본체(index.html·app.js·styles.css …)의
     요청은 가로채지 않는다. (워커의 scope 는 /Pinky_office/ 전체라서 본체는 손대지 않아야 최신 상태로 열린다.) */
const CACHE = 'pinky-board-v1';
const SCOPE_PATH = new URL(self.registration.scope).pathname; // 예: '/Pinky_office/'
const BOARD_FILES = [
  'board.html',
  'board.css',
  'board.js',
  'board-manifest.webmanifest',
  'apple-touch-icon.png',
  'assets/icon-192.png',
  'assets/icon-512.png'
];
const CORE = BOARD_FILES.map(function (f) { return './' + f; });

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(CORE.map((u) => cache.add(u).catch(() => {}))))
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

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Apps Script 등 외부 요청은 건드리지 않음
  const rel = boardRelPath(url.pathname);
  if (!rel || BOARD_FILES.indexOf(rel) < 0) return; // 보드 파일이 아니면 브라우저 기본 동작

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./board.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
