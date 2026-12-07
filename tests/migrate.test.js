// 예전 버전(기록을 localStorage에 저장)에서 새 버전으로 바뀔 때
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { records } from './setup.js';

const old = (menu) => JSON.stringify({ meals: [{ id: `m-${menu}`, date: '2026-12-01', meal: '점심', type: 'home', menu, createdAt: 1, updatedAt: 1 }], prefs: { budget: 123000, updatedAt: 1 } });
localStorage.setItem('fl.profiles.v1', JSON.stringify({ list: [{ id: 'main', name: '나' }, { id: 'u2', name: '가족' }], active: 'main' }));
localStorage.setItem('fl.data.v1', old('예전 기록'));
localStorage.setItem('fl.data.v1.u2', old('가족 기록'));
// 이미 옮겨 둔 사용자는 IndexedDB 쪽이 최신이에요 (localStorage에 남은 건 옮기기 전 비상용)
records.set('fl.data.v1', JSON.parse(old('옮긴 뒤 고친 기록')));

const S = await import('../js/store.js');

test('IndexedDB에 이미 있는 기록을 쓰고, 예전 localStorage 기록으로 덮어쓰지 않아요', () => {
  assert.equal(S.storageMode(), 'idb');
  assert.deepEqual(S.meals().map((m) => m.menu), ['옮긴 뒤 고친 기록']);
});

test('아직 옮기지 않은 사용자의 기록은 처음 열 때 IndexedDB로 옮겨요', () => {
  assert.equal(records.get('fl.data.v1.u2').meals[0].menu, '가족 기록');
  S.switchProfile('u2');
  assert.deepEqual(S.meals().map((m) => m.menu), ['가족 기록']);
  assert.equal(S.prefs().budget, 123000);
});

test('예전 localStorage 기록은 비상용으로 그대로 남겨요', () => {
  assert.equal(JSON.parse(localStorage.getItem('fl.data.v1.u2')).meals[0].menu, '가족 기록');
});
