import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshUser } from './helpers.js';
import * as S from '../js/store.js';
import * as N from '../js/nutrition.js';

test('재료 찾기: 상품명 안의 가장 긴 이름, 한 글자 이름은 끝에 붙을 때만', () => {
  freshUser();
  assert.equal(N.findFood('국산 깐마늘 1kg').name, '마늘');
  assert.equal(N.findFood('제주무').name, '무');
  assert.equal(N.findFood('파프리카').name, '파프리카');
  assert.equal(N.findFood('특란 30구').name, '계란');
  assert.equal(N.findFood('없는재료이름'), null);
});

test('내가 적은 영양 정보가 표보다 먼저예요', () => {
  freshUser();
  S.upsert('foods', { name: '계란', per: 'ea', kcal: 70, c: 0, p: 6, f: 5 });
  const f = N.findFood('계란');
  assert.equal(f.kind, 'custom');
  assert.equal(N.ingNutr({ name: '계란', size: '30구', used: 2 }).kcal, 140);
});

test('재료 영양: 무게로, 개수로(1개 무게), 양을 모르면 계산하지 않아요', () => {
  freshUser();
  assert.equal(N.ingNutr({ name: '쌀', size: '1kg', used: 100 }).kcal, 366);
  const egg = N.ingNutr({ name: '계란', size: '30구', used: 2 }); // 1개 55g
  assert.equal(Math.round(egg.kcal), Math.round(136 * 1.1));
  assert.equal(N.ingNutr({ name: '쌀' }), null);
  const r = N.ingredientsNutr([{ name: '쌀', size: '100g' }, { name: '이상한것', size: '1개' }, { name: '쌀' }]);
  assert.equal(r.n.kcal, 366);
  assert.deepEqual(r.unknown.map((u) => [u.name, u.why]), [['이상한것', 'food'], ['쌀', 'qty']]);
});

test('끼니 영양: 직접 적은 값 > 재료 합계, 고른 음식은 더해요', () => {
  freshUser();
  assert.equal(N.mealNutr({ nutrManual: { kcal: 500, c: 1, p: 2, f: 3 }, dishes: [{ name: '짜장면' }] }).src, 'manual');
  const r = N.mealNutr({ type: 'delivery', dishes: [{ name: '짜장면', amt: 0.5 }, { name: '없는 음식' }] });
  assert.equal(r.n.kcal, Math.round(693 / 2));
  assert.equal(r.src, 'dish');
  const home = N.mealNutr({ type: 'home', ingredients: [{ name: '쌀', size: '100g' }], dishes: [{ name: '김치찌개' }] });
  assert.equal(home.n.kcal, 366 + 250);
  assert.equal(home.src, 'ing');
});

test('대량 조리 끼니는 한 끼 몫만큼', () => {
  freshUser();
  const b = S.upsert('batches', { date: '2026-12-01', menu: '카레', servings: 4, nutr: { kcal: 2000, c: 200, p: 80, f: 60 } });
  assert.deepEqual(N.mealNutr({ batchId: b.id }).n, { kcal: 500, c: 50, p: 20, f: 15 });
});

test('권장 열량과 목표 탄단지', () => {
  freshUser();
  const b = { weight: 60, height: 165, age: 30, sex: 'f', activity: 1.375 };
  assert.equal(N.suggestKcal(b, 'keep'), 1800);
  assert.equal(N.suggestKcal(b, 'lose'), 1400);
  assert.equal(N.suggestKcal({ weight: 60 }), 0);
  S.setPref('target', { kcal: 1800, ratio: '50:20:30' });
  const t = N.target();
  assert.deepEqual([t.kcal, t.c, t.p, t.f], [1800, 225, 90, 60]);
});

test('운동 소모 열량: MET × 몸무게 × 시간, 직접 적은 값이 우선', () => {
  freshUser();
  assert.equal(N.workoutKcal({ kind: '러닝', level: 2, min: 30 }, 60), 294);
  assert.equal(N.workoutKcal({ kind: '러닝', level: 2, min: 30 }, 0), 0);
  assert.equal(N.burned({ kind: '러닝', min: 30, kcal: 123, kcalManual: true }), 123);
});

test('페이스', () => {
  assert.equal(N.pace({ kind: '러닝', km: 5, min: 30 }), `6'00"/km`);
  assert.equal(N.pace({ kind: '러닝', km: 4, min: 25 }), `6'15"/km`);
  assert.equal(N.pace({ kind: '헬스', km: 5, min: 30 }), '');
});

test('페이스: 초가 60으로 올림되면 다음 분으로 넘겨요', () => {
  // 18분 3.001km → 5.998분/km → 5분 59.88초 → 6'00"이어야 해요 (5'60"이 아니라)
  assert.equal(N.pace({ kind: '러닝', km: 3.001, min: 18 }), `6'00"/km`);
});

const T1800 = { kcal: 1800, c: 225, p: 90, f: 60, ratio: [50, 20, 30] };

test('모자란 영양소: 목표 비율보다 5%p 넘게 낮은 것만, 많이 모자란 순', () => {
  const g = N.macroGaps({ kcal: 900, c: 160, p: 20, f: 20 }, T1800);
  assert.deepEqual(g.map((x) => x.k), ['p', 'f']);
  assert.equal(g[0].need, 70);
  // 비율이 맞으면 없음
  assert.deepEqual(N.macroGaps({ kcal: 900, c: 112, p: 45, f: 30 }, T1800), []);
  // 목표량을 이미 채웠으면 비율이 낮아도 권하지 않아요
  assert.deepEqual(N.macroGaps({ kcal: 3000, c: 500, p: 95, f: 61 }, T1800).map((x) => x.k), []);
  assert.deepEqual(N.macroGaps(null, T1800), []);
  assert.deepEqual(N.macroGaps({ kcal: 900, c: 160, p: 20, f: 20 }, null), []);
});

test('채울 음식: 만들어 둔 음식·냉장고 재료에서 그 영양소가 풍부한 것만', () => {
  freshUser();
  const gap = { k: 'p', want: 0.2, have: 0.09, need: 70 };
  const r = N.gapFoods(gap, {
    lots: [
      { name: '계란', kind: 'ea', left: 10, amount: 30, age: 3 },
      { name: '양배추', kind: 'g', left: 500, amount: 1000, age: 1 }, // 단백질이 거의 없어 빠짐
      { name: '닭가슴살', kind: 'g', left: 80, amount: 500, age: 2 }, // 남은 80g까지만
      { name: '모르는재료', kind: 'g', left: 100, amount: 100, age: 9 },
    ],
    batches: [
      { id: 'b1', menu: '제육볶음', servings: 4, nutr: { kcal: 2400, c: 120, p: 140, f: 140 }, info: { left: 2, age: 1 } },
      { id: 'b2', menu: '떡볶이', servings: 2, nutr: { kcal: 1200, c: 240, p: 20, f: 10 }, info: { left: 1, age: 0 } }, // 탄수화물 위주라 빠짐
    ],
  });
  assert.deepEqual(r.map((x) => [x.src, x.name, x.amount]), [
    ['fridge', '닭가슴살', '80g'],
    ['fridge', '계란', '3개'],
    ['batch', '제육볶음', '1끼'],
  ]);
  assert.equal(r[0].add, Math.round(23 * 0.8));
  assert.equal(r[2].id, 'b1');
});

test('냉장고에 알맞은 게 없으면 일반 음식을 권해요', () => {
  freshUser();
  const r = N.gapFoods({ k: 'f', want: 0.3, have: 0.1, need: 30 }, { lots: [{ name: '양배추', kind: 'g', left: 500, amount: 1000, age: 1 }] });
  assert.ok(r.length > 0 && r.every((x) => x.src === 'idea'));
  assert.equal(r[0].name, '견과');
  assert.equal(N.gapFoods({ k: 'c', want: 0.5, have: 0.2, need: 100 }, {})[0].name, '밥');
});

test('권하는 양은 한 번에 300kcal 안쪽, 개수는 3개까지', () => {
  freshUser();
  const r = N.gapFoods({ k: 'f', want: 0.3, have: 0.1, need: 200 }, { lots: [{ name: '아몬드', kind: 'g', left: 1000, amount: 1000, age: 1 }] });
  assert.ok(r[0].kcal <= 300, `${r[0].kcal}kcal`);
  const e = N.gapFoods({ k: 'p', want: 0.2, have: 0.05, need: 200 }, { lots: [{ name: '계란', kind: 'ea', left: 30, amount: 30, age: 1 }] });
  assert.equal(e[0].amount, '3개');
});
