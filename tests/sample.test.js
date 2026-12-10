import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshUser } from './helpers.js';
import * as S from '../js/store.js';
import * as T from '../js/stats.js';
import * as SM from '../js/sample.js';

test('예시 기록: 로컬 주소에서만, 동기화를 연결하지 않았을 때만, 하루 한 번', () => {
  freshUser();
  S.setSettings({ sampleDay: '' });
  assert.equal(SM.isLocalDev('localhost'), true);
  assert.equal(SM.isLocalDev('127.0.0.1'), true);
  assert.equal(SM.isLocalDev('haejinnn.github.io'), false);
  assert.equal(SM.ensureSamples({ host: 'haejinnn.github.io' }), 0);
  assert.equal(S.meals().length, 0);
  assert.equal(SM.ensureSamples({ host: 'localhost', configured: true }), 0);
  assert.ok(SM.ensureSamples({ host: 'localhost' }) > 10);
  assert.equal(SM.ensureSamples({ host: 'localhost' }), 0); // 같은 날 두 번은 안 깔아요
  const today = T.today();
  assert.ok(S.meals().some((m) => m.date === today));
  assert.ok(S.meals().filter((m) => m.nutr).length >= S.meals().length - 2); // 거의 모든 끼니에 영양
  assert.ok(T.pantry().length > 0); // 냉장고에 재료
  assert.equal(T.openBatches().length, 1);
  assert.ok(S.todos().some((t) => t.kind === 'shop' && t.date === today));
  // 다음 날이면 다시 깔고, 어제 한 벌 중 오늘 없는 건 지워요
  S.setSettings({ sampleDay: '2000-01-01' });
  S.upsert('meals', { id: 'sample-m-old', date: '2000-01-01', meal: '점심', type: 'home', menu: '옛날 예시' });
  assert.ok(SM.ensureSamples({ host: 'localhost' }) > 0);
  assert.equal(S.getMeal('sample-m-old'), undefined);
});

test('예시 기록은 동기화·백업에서 빠져요', () => {
  freshUser();
  S.setSettings({ sampleDay: '' }); // 앞 테스트에서 오늘 깐 표시 지우기
  S.upsert('meals', { id: 'real-1', date: T.today(), meal: '점심', type: 'home', menu: '진짜' });
  SM.ensureSamples({ host: 'localhost' });
  const out = SM.stripSamples(S.getData());
  assert.deepEqual(out.meals.map((m) => m.id), ['real-1']);
  assert.equal(out.purchases.length, 0);
  assert.ok(S.getData().meals.length > 1); // 원래 기록은 그대로
});
