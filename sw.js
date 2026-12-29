/* SH 인력관리 — 홈 화면 설치(PWA)용 서비스 워커.
   화면(index.html)은 항상 네트워크에서 먼저 받고, 오프라인일 때만 마지막으로 받은 화면을 보여 준다.
   캐시 우선이 아니므로 배포한 새 화면이 바로 반영된다.
   Supabase(supabase.co) 요청은 캐시로 덮지 않고 그대로 네트워크로 보낸다 — 변경 저장은 앱의 오프라인 큐가 맡는다. */
const CACHE = 'sh-wf-v10';
const SHELL = [
  './',
  './index.html',
  './supabase-js.min.js',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './manifest.webmanifest'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function matchShell(req){
  return caches.match(req, { ignoreSearch: true })
    .then(hit => hit || caches.match('./index.html', { ignoreSearch: true }))
    .then(hit => hit || caches.match('./', { ignoreSearch: true }));
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  /* 다른 출처(Supabase API · CDN 라이브러리)는 캐시하지 않고 그대로 보낸다 */
  if (url.origin !== location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' })     /* 새로 배포한 화면이 바로 오도록 HTTP 캐시도 건너뛴다 */
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put('./index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => matchShell(req).then(hit => hit || Response.error()))
    );
    return;
  }

  /* 같은 출처 파일: 네트워크 우선(새 파일이면 캐시에도 저장), 실패하면 ?v=N 이 붙어도 찾을 수 있게 ignoreSearch 로 캐시에서 꺼낸다 */
  event.respondWith(
    fetch(req)
      .then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || Response.error()))
  );
});
