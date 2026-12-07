// IndexedDB로 옮긴 뒤 IndexedDB가 안 열린 날: 예전 기록임을 알리고, 그날 적은 기록은 다음에 합쳐요
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup.js';

const savedIdb = globalThis.indexedDB;
localStorage.setItem('fl.inIdb.v1', '1');
localStorage.setItem('fl.data.v1', JSON.stringify({ meals: [{ id: 'old', date: '2026-12-01', meal: '점심', type: 'home', menu: '예전', createdAt: 1, updatedAt: 1 }] }));
globalThis.indexedDB = { open() { return {}; } }; // 영영 열리지 않음
globalThis.__flIdbWait = [30, 30];
const S = await import('../js/store.js');

test('IndexedDB가 안 열리면 예전 기록이라고 알리고, 적은 기록을 표시해 둬요', async () => {
  assert.equal(S.storageMode(), 'local');
  assert.equal(S.storageStale(), true);
  S.upsert('meals', { date: '2026-12-07', meal: '저녁', type: 'home', menu: '오늘 적은 기록' });
  await S.saved();
  assert.deepEqual(JSON.parse(localStorage.getItem('fl.staleWrites.v1')), ['main']);
  globalThis.indexedDB = savedIdb;
});
