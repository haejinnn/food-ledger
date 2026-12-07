// 서비스 워커(sw.js): 어떤 요청을 저장해 두고, 연결이 없을 때 무엇을 돌려주는지
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

let caches;
let online;
let netLog;
let handlers;
let modes;
let installModes;

function makeCaches() {
  const store = new Map(); // 캐시 이름 → Map(url → Response)
  const open = async (name) => {
    if (!store.has(name)) store.set(name, new Map());
    const m = store.get(name);
    return {
      match: async (req) => m.get(typeof req === 'string' ? new URL(req, 'http://app.test/').href : req.url)?.clone(),
      put: async (req, res) => m.set(typeof req === 'string' ? req : req.url, res),
      addAll: async (list) => list.forEach((u) => m.set(new URL(typeof u === 'string' ? u : u.url, 'http://app.test/').href, new Response('asset'))),
    };
  };
  return {
    store,
    open,
    keys: async () => [...store.keys()],
    delete: async (k) => store.delete(k),
    match: async (req) => {
      for (const name of store.keys()) {
        const r = await (await open(name)).match(req);
        if (r) return r;
      }
    },
  };
}

beforeEach(() => {
  caches = makeCaches();
  online = true;
  netLog = [];
  modes = [];
  installModes = [];
  handlers = {};
  const self = {
    location: new URL('http://app.test/'),
    addEventListener: (type, fn) => (handlers[type] = fn),
    skipWaiting: () => {},
    clients: { claim: async () => {} },
  };
  const fetch = async (req) => {
    netLog.push(req.url);
    modes.push(req.cache);
    if (!online) throw new TypeError('offline');
    return new Response(`net:${req.url}`);
  };
  const open = caches.open;
  caches.open = async (name) => {
    const c = await open(name);
    const addAll = c.addAll;
    c.addAll = async (list) => {
      installModes.push(...list.map((r) => r.cache));
      return addAll(list);
    };
    return c;
  };
  vm.runInNewContext(code, { self, caches, fetch, URL, Request, Response, Promise });
});

async function request(url) {
  let p;
  handlers.fetch({ request: new Request(url), respondWith: (x) => (p = x) });
  if (!p) return null; // 서비스 워커가 건드리지 않음
  const res = await p;
  await new Promise((r) => setTimeout(r, 0));
  return res.type === 'error' ? 'error' : res.text();
}

test('글자 인식 도구는 한 번 받으면 다음부터 연결 없이도 써요', async () => {
  const url = 'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.0/tesseract-core-simd-lstm.wasm.js';
  assert.equal(await request(url), `net:${url}`);
  online = false;
  assert.equal(await request(url), `net:${url}`);
  assert.equal(netLog.length, 1); // 두 번째는 저장해 둔 것
});

test('글꼴 목록은 네트워크를 먼저 쓰고, 연결이 없으면 저장해 둔 것을 써요', async () => {
  const url = 'https://fonts.googleapis.com/css2?family=Noto+Sans+KR';
  await request(url);
  await request(url);
  assert.equal(netLog.length, 2);
  online = false;
  assert.equal(await request(url), `net:${url}`);
});

test('GitHub 동기화나 다른 사이트 요청은 건드리지 않아요', async () => {
  assert.equal(await request('https://api.github.com/repos/me/data'), null);
  assert.equal(await request('https://cdn.jsdelivr.net/npm/other-lib/x.js'), null);
});

test('앱 파일은 연결이 없을 때 저장해 둔 것을 써요', async () => {
  await handlers.install({ waitUntil: (p) => p });
  online = false;
  assert.equal(await request('http://app.test/js/app.js'), 'asset');
});

test('새 버전이 켜지면 예전 앱 캐시는 지우고, 받아 둔 외부 파일은 남겨요', async () => {
  await (await caches.open('food-ledger-v1')).put('http://app.test/old', new Response('old'));
  await request('https://fonts.gstatic.com/s/notosanskr/v1/a.woff2');
  let done;
  handlers.activate({ waitUntil: (p) => (done = p) });
  await done;
  const names = await caches.keys();
  assert.ok(!names.includes('food-ledger-v1'));
  assert.ok(names.includes('food-ledger-ext-v1'));
});

test('앱 파일은 브라우저 캐시를 믿지 않고 늘 서버에 새 버전인지 물어봐요', async () => {
  assert.equal(await request('http://app.test/js/app.js'), 'net:http://app.test/js/app.js');
  assert.deepEqual(modes, ['no-cache']);
  let done;
  handlers.install({ waitUntil: (p) => (done = p) });
  await done;
  assert.ok(installModes.length > 0 && installModes.every((m) => m === 'reload'));
});
