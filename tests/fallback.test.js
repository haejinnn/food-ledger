// IndexedDB를 쓸 수 없는 브라우저에서는 예전처럼 localStorage에 저장해요
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup.js';

delete globalThis.indexedDB;
localStorage.setItem('fl.data.v1', JSON.stringify({ meals: [{ id: 'a', date: '2026-12-01', meal: '점심', type: 'home', menu: '있던 기록', createdAt: 1, updatedAt: 1 }] }));
const S = await import('../js/store.js');

test('localStorage에서 읽고 씁니다', async () => {
  assert.equal(S.storageMode(), 'local');
  assert.deepEqual(S.meals().map((m) => m.menu), ['있던 기록']);
  S.upsert('meals', { date: '2026-12-02', meal: '저녁', type: 'home', menu: '새 기록' });
  await S.saved();
  assert.equal(JSON.parse(localStorage.getItem('fl.data.v1')).meals.length, 2);
});

test('localStorage가 가득 차면 알리고, 기록은 화면에 남아요', async () => {
  const seen = [];
  S.onChange((r) => seen.push(r));
  localStorage.failWrites = true;
  try {
    S.upsert('meals', { date: '2026-12-03', meal: '저녁', type: 'home', menu: '못 남긴 기록' });
    await S.saved();
  } finally {
    localStorage.failWrites = false;
  }
  assert.equal(S.storageFull(), true);
  assert.ok(seen.includes('storage-full'));
  assert.ok(S.meals().some((m) => m.menu === '못 남긴 기록'));
});

test('사진 기능은 IndexedDB가 없어도 앱을 멈추지 않아요', async () => {
  assert.equal(await S.getPhoto('none'), null);
  await S.deletePhoto('none');
});
