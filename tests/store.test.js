import { test } from 'node:test';
import assert from 'node:assert/strict';
import { photos, records, idb, settle } from './setup.js';
import { freshUser, meal } from './helpers.js';
import * as S from '../js/store.js';

test('새 기록에는 id와 만든·고친 시각이 붙어요', () => {
  freshUser();
  const m = meal({ menu: '김밥' });
  assert.match(m.id, /^[a-z0-9]+$/);
  assert.ok(m.createdAt > 0 && m.updatedAt >= m.createdAt);
  assert.deepEqual(S.meals().map((x) => x.menu), ['김밥']);
});

test('지운 기록은 내용 없이 삭제 표시만 남아요', () => {
  freshUser();
  const m = meal({ menu: '라면', memo: '비밀 메모', photo: 'ph1' });
  S.remove('meals', m.id);
  assert.equal(S.meals().length, 0);
  const t = S.getData().meals.find((x) => x.id === m.id);
  assert.deepEqual(Object.keys(t).sort(), ['createdAt', 'deleted', 'id', 'updatedAt']);
  assert.equal(t.deleted, true);
});

test('합치기: 더 나중에 고친 쪽이 남아요', () => {
  freshUser();
  const m = meal({ menu: '원래' });
  assert.equal(S.merge({ meals: [{ ...m, menu: '예전 값', updatedAt: m.updatedAt - 1 }] }), false);
  assert.equal(S.getMeal(m.id).menu, '원래');
  assert.equal(S.merge({ meals: [{ ...m, menu: '다른 기기', updatedAt: m.updatedAt + 1 }] }), true);
  assert.equal(S.getMeal(m.id).menu, '다른 기기');
});

test('합치기: 다른 기기의 새 기록이 더해지고, 내 기록은 그대로예요', () => {
  freshUser();
  const mine = meal({ menu: '내 것' });
  S.merge({ meals: [{ id: 'other1', date: '2026-12-01', meal: '저녁', type: 'delivery', menu: '치킨', cost: 20000, createdAt: 1, updatedAt: 1 }] });
  assert.deepEqual(S.meals().map((x) => x.menu).sort(), ['내 것', '치킨']);
  assert.ok(S.getMeal(mine.id));
});

test('합치기: 나중에 지운 표시는 기록을 지우고, 지운 뒤 고친 기록은 살아남아요', () => {
  freshUser();
  const a = meal({ menu: 'A' });
  const b = meal({ menu: 'B' });
  S.merge({
    meals: [
      { id: a.id, deleted: true, updatedAt: a.updatedAt + 1 },
      { id: b.id, deleted: true, updatedAt: b.updatedAt - 1 },
    ],
  });
  assert.equal(S.getMeal(a.id), undefined);
  assert.equal(S.getMeal(b.id).menu, 'B');
});

test('합치기: 설정(예산 등)도 더 나중에 고친 쪽이 남아요', () => {
  freshUser();
  S.setPref('budget', 400000);
  const at = S.prefs().updatedAt;
  S.merge({ prefs: { budget: 1, updatedAt: at - 1 } });
  assert.equal(S.prefs().budget, 400000);
  S.merge({ prefs: { budget: 250000, updatedAt: at + 1 } });
  assert.equal(S.prefs().budget, 250000);
});

test('합치기: 다른 기기에서 지운 끼니의 사진은 이 기기에서도 지워요', async () => {
  freshUser();
  photos.set('p1', 'x');
  photos.set('p2', 'y');
  const a = meal({ menu: '사진 있음', photo: 'p1' });
  const b = meal({ menu: '사진 바뀜', photo: 'p2' });
  S.merge({
    meals: [
      { id: a.id, deleted: true, updatedAt: a.updatedAt + 1 },
      { ...b, photo: 'p3', updatedAt: b.updatedAt + 1 },
    ],
  });
  await settle();
  assert.equal(photos.has('p1'), false);
  assert.equal(photos.has('p2'), false);
});

test('합치기: 다른 끼니가 아직 쓰는 사진이나, 더 예전 삭제 표시면 사진을 남겨요', async () => {
  freshUser();
  photos.set('keep1', 'x');
  photos.set('keep2', 'y');
  const a = meal({ photo: 'keep1' });
  meal({ photo: 'keep1' }); // 같은 사진을 쓰는 다른 끼니
  const c = meal({ photo: 'keep2' });
  S.merge({
    meals: [
      { id: a.id, deleted: true, updatedAt: a.updatedAt + 1 },
      { id: c.id, deleted: true, updatedAt: c.updatedAt - 1 },
    ],
  });
  await settle();
  assert.equal(photos.has('keep1'), true);
  assert.equal(photos.has('keep2'), true);
});

test('기록은 IndexedDB에 저장되고, 고친 내용이 그대로 남아요', async () => {
  const id = freshUser();
  assert.equal(S.storageMode(), 'idb');
  const m = meal({ menu: '보관' });
  await S.saved();
  const key = `fl.data.v1.${id}`;
  assert.equal(records.get(key).meals.find((x) => x.id === m.id).menu, '보관');
  assert.equal(localStorage.getItem(key), null); // localStorage에는 쓰지 않아요
});

test('저장 공간이 가득 차도 멈추지 않고, 알리고, 기록은 화면에 남아요', async () => {
  freshUser();
  const seen = [];
  S.onChange((r) => seen.push(r));
  idb.failWrites = true;
  try {
    assert.doesNotThrow(() => meal({ menu: '저장 실패' }));
    await S.saved();
    assert.equal(S.storageFull(), true);
    assert.ok(seen.includes('storage-full'));
    assert.ok(S.meals().some((m) => m.menu === '저장 실패'));
  } finally {
    idb.failWrites = false;
  }
  meal({ menu: '다시 저장' });
  await S.saved();
  assert.equal(S.storageFull(), false);
});

test('기록 크기는 이 앱의 기록만 셉니다', () => {
  freshUser();
  const before = S.dataBytes();
  meal({ menu: '크기', memo: 'x'.repeat(1000) });
  assert.ok(S.dataBytes() >= before + 2000);
});

test('사진 지우기: 기기에서 지우고, 저장소에서 지울 목록에 한 번만 적어요', async () => {
  const pid = freshUser();
  photos.set('gone', 'x');
  S.setSettings({ photoTrash: [] });
  await S.discardPhoto('gone');
  await S.discardPhoto('gone');
  assert.equal(photos.has('gone'), false);
  assert.deepEqual(S.getSettings().photoTrash, [{ pid, id: 'gone' }]);
});

test('모든 기록 삭제는 끼니·구매·대량 조리·운동만 지우고 자주 먹는 메뉴는 남겨요', () => {
  freshUser();
  meal({ menu: 'A' });
  S.upsert('purchases', { date: '2026-12-01', category: 'grocery', amount: 1000 });
  S.upsert('workouts', { date: '2026-12-01', kind: '걷기', min: 30 });
  S.upsert('templates', { menu: '자주 먹는 것' });
  S.removeAll();
  assert.equal(S.meals().length + S.purchases().length + S.workouts().length, 0);
  assert.equal(S.templates().length, 1);
});

test('사용자 목록 합치기: 새 사용자가 더해지고, 지금 사용자가 빠지면 처음 사용자로 돌아가요', () => {
  const pid = freshUser();
  assert.equal(S.mergeProfiles([{ id: 'remote1', name: '가족', updatedAt: 5 }]), true);
  assert.ok(S.profiles().some((p) => p.id === 'remote1'));
  S.mergeProfiles([{ id: pid, name: 'x', deleted: true, updatedAt: Date.now() + 1000 }]);
  assert.equal(S.activeId(), 'main');
});

test('사용자마다 기록이 따로 저장돼요', () => {
  const a = freshUser();
  meal({ menu: 'A의 끼니' });
  const b = freshUser();
  assert.equal(S.meals().length, 0);
  S.switchProfile(a);
  assert.deepEqual(S.meals().map((m) => m.menu), ['A의 끼니']);
  assert.ok(b);
});

test('되돌리기를 기다리는 사진: 되돌리면 남기고, 시간이 지나면 지워요', async () => {
  const pid = freshUser();
  S.setSettings({ photoTrash: [], photoPending: [] });
  photos.set('wait1', 'x');
  photos.set('wait2', 'y');
  S.holdPhoto('wait1');
  S.holdPhoto('wait2');
  await S.releasePhoto('wait1', false); // 되돌림
  await S.releasePhoto('wait2', true); // 시간 지남
  assert.equal(photos.has('wait1'), true);
  assert.equal(photos.has('wait2'), false);
  assert.deepEqual(S.getSettings().photoPending, []);
  assert.deepEqual(S.getSettings().photoTrash, [{ pid, id: 'wait2' }]);
});

test('되돌리기 시간 안에 앱을 닫았으면 다음에 열 때 사진을 정리해요 (아직 쓰는 사진은 남겨요)', async () => {
  freshUser();
  S.setSettings({ photoTrash: [], photoPending: [] });
  photos.set('closed', 'x');
  photos.set('used', 'y');
  meal({ photo: 'used' });
  S.holdPhoto('closed');
  S.holdPhoto('used');
  await S.sweepPendingPhotos();
  assert.equal(photos.has('closed'), false);
  assert.equal(photos.has('used'), true);
  assert.deepEqual(S.getSettings().photoPending, []);
});

test('설정 합치기: 기기마다 다른 항목을 고쳐도 서로 덮어쓰지 않아요', () => {
  freshUser();
  S.setPref('budget', 400000);
  const mine = S.prefs();
  // 다른 기기는 예산은 안 건드리고 몸 정보만 더 나중에 고쳤어요
  const other = { budget: 300000, body: { weight: 60 }, _t: { budget: 1, body: mine._t.budget + 10 }, updatedAt: mine._t.budget + 10 };
  assert.equal(S.merge({ prefs: other }), true);
  assert.equal(S.prefs().budget, 400000);
  assert.deepEqual(S.prefs().body, { weight: 60 });
});

test('설정 합치기: 새 기기의 기본값이 저장소의 예전 설정을 덮지 않아요', () => {
  freshUser();
  S.setPref('handle', '@me'); // 새 기기에서 계정 이름만 적었어요
  // 저장소에는 항목별 시각이 없던 예전 형식의 설정이 있어요
  S.merge({ prefs: { budget: 500000, goal: '배달 0회', handle: '', updatedAt: 5 } });
  assert.equal(S.prefs().budget, 500000);
  assert.equal(S.prefs().goal, '배달 0회');
  assert.equal(S.prefs().handle, '@me');
});
