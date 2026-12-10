import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { photos, settle } from './setup.js';
import { meal } from './helpers.js';
import * as S from '../js/store.js';
import * as Sync from '../js/sync.js';

// ---- 가짜 GitHub 저장소 (contents API만) ----
const PREFIX = 'https://api.github.com/repos/me/data';
let repo; // path → { text?: string, bytes?: Uint8Array, sha }
let log;
let hooks; // { beforePut(path), status }
let shaN = 0;
const b64 = (bytes) => Buffer.from(bytes).toString('base64');
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

globalThis.fetch = async (url, opt = {}) => {
  const method = opt.method || 'GET';
  const u = new URL(String(url));
  const path = decodeURIComponent(u.pathname.replace('/repos/me/data/contents/', ''));
  log.push(`${method} ${u.pathname === '/repos/me/data' ? '(repo)' : path}`);
  if (hooks.status) return json({ message: 'nope' }, hooks.status);
  if (u.pathname === '/repos/me/data') return json({ private: true, permissions: { push: true }, full_name: 'me/data' });
  const f = repo.get(path);
  if (method === 'GET') {
    if (!f) {
      // 폴더면 안에 든 파일 목록
      const kids = [...repo.keys()].filter((k) => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes('/'));
      if (kids.length) return json(kids.map((k) => ({ type: 'file', name: k.slice(path.length + 1), path: k, sha: repo.get(k).sha })));
      return json({ message: 'Not Found' }, 404);
    }
    return json({ sha: f.sha, encoding: 'base64', content: b64(f.bytes) });
  }
  const body = JSON.parse(opt.body);
  if (method === 'PUT') {
    if (hooks.beforePut) await hooks.beforePut(path);
    const cur = repo.get(path);
    if (cur && body.sha !== cur.sha) return json({ message: 'sha mismatch' }, 409);
    if (!cur && body.sha) return json({ message: 'gone' }, 409);
    if (cur && !body.sha) return json({ message: 'exists' }, 422);
    repo.set(path, { bytes: Buffer.from(body.content, 'base64'), sha: `s${++shaN}` });
    return json({ content: { sha: `s${shaN}` } }, 201);
  }
  if (method === 'DELETE') {
    if (!f) return json({ message: 'Not Found' }, 404);
    repo.delete(path);
    return json({});
  }
  return json({}, 500);
};
assert.ok(PREFIX);

const putText = (path, obj) => repo.set(path, { bytes: Buffer.from(JSON.stringify(obj)), sha: `s${++shaN}` });
const readText = (path) => JSON.parse(Buffer.from(repo.get(path).bytes).toString());

beforeEach(() => {
  repo = new Map();
  log = [];
  hooks = {};
  // 처음 사용자('main')로, 비어 있는 기록에서 시작해요
  S.switchProfile('main');
  S.removeAll();
  S.setSettings({ gh: { owner: 'me', repo: 'data', token: 'test-token' }, photoTrash: [], photoSynced: [] });
});

test('처음 동기화하면 이 기기 기록을 저장소에 올려요', async () => {
  const m = meal({ menu: '올릴 끼니' });
  await Sync.sync();
  const remote = readText('data/ledger.json');
  assert.ok(remote.meals.some((x) => x.id === m.id && x.menu === '올릴 끼니'));
  assert.equal(Sync.getStatus().state, 'ok');
});

test('두 기기의 기록이 합쳐지고, 합친 결과가 저장소에 올라가요', async () => {
  const mine = meal({ menu: '이 기기' });
  putText('data/ledger.json', { meals: [{ id: 'phone1', date: '2026-12-01', meal: '아침', type: 'home', menu: '휴대폰', createdAt: 1, updatedAt: 1 }] });
  await Sync.sync();
  assert.deepEqual(S.meals().map((x) => x.menu).sort(), ['이 기기', '휴대폰']);
  assert.deepEqual(readText('data/ledger.json').meals.filter((x) => !x.deleted).map((x) => x.id).sort(), [mine.id, 'phone1'].sort());
});

test('올리는 사이 다른 기기가 먼저 저장했으면 다시 받아 합친 뒤 올려요', async () => {
  meal({ menu: '이 기기' });
  putText('data/ledger.json', { meals: [] });
  let first = true;
  hooks.beforePut = async (path) => {
    if (path !== 'data/ledger.json' || !first) return;
    first = false;
    putText('data/ledger.json', { meals: [{ id: 'late', date: '2026-12-02', meal: '점심', type: 'home', menu: '늦게 온 기록', createdAt: 2, updatedAt: 2 }] });
  };
  await Sync.sync();
  const menus = readText('data/ledger.json').meals.filter((x) => !x.deleted).map((x) => x.menu).sort();
  assert.deepEqual(menus, ['늦게 온 기록', '이 기기']);
  assert.ok(S.meals().some((x) => x.id === 'late'));
});

test('바뀐 게 없으면 저장소에 다시 올리지 않아요 (커밋이 쌓이지 않게)', async () => {
  meal({ menu: 'A' });
  await Sync.sync();
  log = [];
  await Sync.sync();
  assert.equal(log.filter((l) => l.startsWith('PUT data/ledger.json')).length, 0);
});

test('사진은 한 번만 올려요', async () => {
  photos.set('ph1', new Blob(['jpeg']));
  meal({ photo: 'ph1' });
  await Sync.sync();
  assert.ok(repo.has('data/photos/ph1.jpg'));
  log = [];
  await Sync.sync();
  assert.equal(log.filter((l) => l.includes('photos/')).length, 0);
});

test('이 기기에서 지운 사진은 저장소에서도 지워요. 되살린 끼니가 쓰는 사진은 남겨요', async () => {
  repo.set('data/photos/old.jpg', { bytes: Buffer.from('x'), sha: 'a1' });
  repo.set('data/photos/back.jpg', { bytes: Buffer.from('y'), sha: 'a2' });
  photos.set('back', new Blob(['y']));
  meal({ photo: 'back' });
  S.setSettings({ photoTrash: [{ pid: 'main', id: 'old' }, { pid: 'main', id: 'back' }, { pid: '../x', id: 'bad' }], photoSynced: ['back'] });
  await Sync.sync();
  assert.equal(repo.has('data/photos/old.jpg'), false);
  assert.equal(repo.has('data/photos/back.jpg'), true);
  assert.deepEqual(S.getSettings().photoTrash, []);
});

test('지울 사진 삭제가 실패하면 목록에 남겨 두고 다음에 다시 해요', async () => {
  repo.set('data/photos/later.jpg', { bytes: Buffer.from('x'), sha: 'a1' });
  S.setSettings({ photoTrash: [{ pid: 'main', id: 'later' }] });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opt = {}) => ((opt.method || 'GET') === 'DELETE' ? json({ message: 'server' }, 500) : realFetch(url, opt));
  try {
    await assert.rejects(Sync.sync());
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.deepEqual(S.getSettings().photoTrash, [{ pid: 'main', id: 'later' }]);
  await Sync.sync();
  assert.equal(repo.has('data/photos/later.jpg'), false);
  assert.deepEqual(S.getSettings().photoTrash, []);
});

test('다른 기기에서 지운 끼니는 이 기기에서도 지워지고 사진도 정리돼요', async () => {
  photos.set('shared', new Blob(['z']));
  const m = meal({ photo: 'shared' });
  putText('data/ledger.json', { meals: [{ id: m.id, deleted: true, createdAt: m.createdAt, updatedAt: m.updatedAt + 1000 }] });
  await Sync.sync();
  await settle();
  assert.equal(S.getMeal(m.id), undefined);
  assert.equal(photos.has('shared'), false);
});

test('토큰이 틀리면 알아볼 수 있는 말로 실패를 알려요', async () => {
  hooks.status = 401;
  await assert.rejects(Sync.sync(), /토큰이 올바르지 않거나 만료됐어요/);
  assert.equal(Sync.getStatus().state, 'error');
});

test('연결 확인: 비공개 여부와 쓰기 권한', async () => {
  assert.deepEqual(await Sync.testConnection(), { private: true, canWrite: true, fullName: 'me/data' });
});

test('동기화를 연결하지 않았으면 아무 요청도 보내지 않아요', async () => {
  S.setSettings({ gh: {} });
  assert.equal(await Sync.sync(), false);
  assert.deepEqual(log, []);
});

test('올리는 중에 고친 기록도 끝난 뒤 이어서 올려요', async () => {
  meal({ menu: '먼저' });
  let late = null;
  hooks.beforePut = async (path) => {
    if (path !== 'data/ledger.json' || late) return;
    late = meal({ menu: '올리는 중에 적은 것' });
    Sync.sync(); // 이미 도는 중이면 끝난 뒤 한 번 더 돌아요
  };
  await Sync.sync();
  const menus = readText('data/ledger.json').meals.filter((x) => !x.deleted).map((x) => x.menu).sort();
  assert.deepEqual(menus, ['먼저', '올리는 중에 적은 것']);
});

test('아이폰 단축어가 올린 걸음 수를 가져와 기록에 넣고, 파일은 지워요', async () => {
  repo.set('data/inbox/steps-2026-12-10-1500.json', { bytes: Buffer.from('6,120 걸음'), sha: `s${++shaN}` });
  repo.set('data/inbox/steps-2026-12-10-2000.json', { bytes: Buffer.from(JSON.stringify({ date: '2026-12-10', steps: 9876 })), sha: `s${++shaN}` });
  repo.set('data/inbox/memo.txt', { bytes: Buffer.from('모르는 파일'), sha: `s${++shaN}` });
  await Sync.sync();
  const st = S.steps().find((r) => r.date === '2026-12-10');
  assert.equal(st.steps, 9876); // 같은 날은 더 큰(나중) 수
  assert.equal(st.src, 'shortcut');
  assert.ok(!repo.has('data/inbox/steps-2026-12-10-1500.json'));
  assert.ok(!repo.has('data/inbox/steps-2026-12-10-2000.json'));
  assert.ok(repo.has('data/inbox/memo.txt')); // 모르는 파일은 건드리지 않아요
  assert.ok(readText('data/ledger.json').steps.some((r) => r.date === '2026-12-10' && r.steps === 9876)); // 함께 올라가요
  // 직접 더 큰 수를 적어 둔 날은 그대로
  S.upsert('steps', { id: S.stepsId('2026-12-11'), date: '2026-12-11', steps: 12000, src: 'manual' });
  repo.set('data/inbox/steps-2026-12-11-1500.json', { bytes: Buffer.from('5000'), sha: `s${++shaN}` });
  await Sync.sync();
  assert.equal(S.steps().find((r) => r.date === '2026-12-11').steps, 12000);
});

test('단축어 파일 읽기: 숫자만, 단위 붙은 글, JSON', () => {
  assert.deepEqual(Sync.parseStepFile('steps-2026-12-10-1500.json', '8423'), { date: '2026-12-10', steps: 8423 });
  assert.deepEqual(Sync.parseStepFile('steps-2026-12-10.txt', '8,423.0 걸음'), { date: '2026-12-10', steps: 8423 });
  assert.deepEqual(Sync.parseStepFile('steps-2026-12-10-2000.json', '{"date":"2026-12-09","steps":"7,001"}'), { date: '2026-12-09', steps: 7001 });
  assert.equal(Sync.parseStepFile('photo.jpg', '1'), null);
  assert.equal(Sync.parseStepFile('steps-2026-12-10.json', '없음'), null);
});
