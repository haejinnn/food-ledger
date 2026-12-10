// 오프라인에서도 앱 화면이 열리도록 앱 파일을 저장해 둡니다.
// 새 버전을 올리면 CACHE 이름의 숫자를 올려 주세요.
const CACHE = 'food-ledger-v74';
const ASSETS = [
  './',
  './index.html',
  './css/app.css',
  './js/app.js',
  './js/ui.js',
  './js/home.js',
  './js/todo.js',
  './js/orders.js',
  './js/pantry.js',
  './js/report.js',
  './js/settings.js',
  './js/forms.js',
  './js/store.js',
  './js/stats.js',
  './js/sync.js',
  './js/card.js',
  './js/ocr.js',
  './js/foods.js',
  './js/nutrition.js',
  './js/plan.js',
  './js/sample.js',
  './js/design.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

// 다른 사이트에서 받는 파일: 글꼴, 영수증 글자 인식 도구(버전이 고정돼 있어요).
// 처음 받을 때 저장해 두고 그다음부터는 저장한 것을 써요. 앱 버전을 올려도 지우지 않습니다.
// (글자 인식용 한글 데이터는 인식 도구가 따로 브라우저에 저장해요.)
const EXT = 'food-ledger-ext-v1';
const isExt = (url) =>
  url.hostname === 'fonts.gstatic.com' ||
  url.hostname === 'fonts.googleapis.com' ||
  (url.hostname === 'cdn.jsdelivr.net' && url.pathname.startsWith('/npm/tesseract'));

// GitHub Pages는 파일을 10분 동안 브라우저 캐시에서 쓰라고 알려 줘요. 그대로 받으면 새 버전을 올린 뒤에도
// 한동안 예전 파일이 와서, 앱 파일은 늘 서버에 새 버전인지 물어봐요(바뀌지 않았으면 짧은 '그대로' 응답만 와요).
const fresh = (req) =>
  // 페이지 이동 요청은 옵션을 붙여 다시 만들 수 없어서 주소로 새로 만들어요
  req.mode === 'navigate' ? new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(req, { cache: 'no-cache' });

self.addEventListener('install', (e) => {
  // 설치할 때도 브라우저 캐시를 건너뛰고 서버에서 새로 받아 저장해요
  const reqs = ASSETS.map((u) => new Request(new URL(u, self.location), { cache: 'reload' }));
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(reqs)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== EXT).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// 글꼴 목록(CSS)은 브라우저마다 내용이 달라서 네트워크를 먼저 쓰고, 나머지는 저장한 것을 먼저 써요.
function extResponse(req, url) {
  return caches.open(EXT).then((c) => {
    const fromNet = () =>
      fetch(req).then((res) => {
        if (res.ok || res.type === 'opaque') c.put(req, res.clone());
        return res;
      });
    if (url.hostname === 'fonts.googleapis.com') return fromNet().catch(() => c.match(req).then((r) => r || Response.error()));
    return c.match(req).then((hit) => hit || fromNet());
  });
}

// 앱 파일: 네트워크를 먼저 쓰고, 연결이 없으면 저장된 파일을 씁니다.
// GitHub API(동기화) 요청은 건드리지 않습니다.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (isExt(url)) return e.respondWith(extResponse(e.request, url));
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(fresh(e.request))
      .then((res) => {
        const copy = res.clone();
        if (res.ok) caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))),
  );
});
