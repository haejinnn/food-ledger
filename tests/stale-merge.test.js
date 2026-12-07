// IndexedDB가 다시 열린 날: 안 열렸던 날 localStorage에 적어 둔 기록을 합쳐요
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { records } from './setup.js';

localStorage.setItem('fl.inIdb.v1', '1');
records.set('fl.data.v1', { meals: [{ id: 'a', date: '2026-12-01', meal: '점심', type: 'home', menu: 'IndexedDB 기록', createdAt: 1, updatedAt: 5 }] });
localStorage.setItem('fl.data.v1', JSON.stringify({ meals: [
  { id: 'a', date: '2026-12-01', meal: '점심', type: 'home', menu: '예전 값', createdAt: 1, updatedAt: 1 },
  { id: 'b', date: '2026-12-07', meal: '저녁', type: 'home', menu: '안 열린 날 적은 기록', createdAt: 9, updatedAt: 9 },
] }));
localStorage.setItem('fl.staleWrites.v1', JSON.stringify(['main']));
const S = await import('../js/store.js');

test('안 열린 날 적은 기록이 합쳐지고, 더 나중에 고친 값이 남아요', () => {
  assert.equal(S.storageStale(), false);
  assert.deepEqual(S.meals().map((m) => m.menu).sort(), ['IndexedDB 기록', '안 열린 날 적은 기록']);
  assert.equal(records.get('fl.data.v1').meals.length, 2);
  assert.equal(localStorage.getItem('fl.staleWrites.v1'), null);
});
