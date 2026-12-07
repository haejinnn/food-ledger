import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshUser, meal, purchase } from './helpers.js';
import * as S from '../js/store.js';
import * as DS from '../js/design.js';

test('디자인 시안 고르기: 모르는 값은 기본', () => {
  S.setSettings({ design: 'b' });
  assert.equal(DS.design(), 'b');
  S.setSettings({ design: 'zzz' });
  assert.equal(DS.design(), '');
  S.setSettings({ design: undefined });
});

test('A: 이번 달 지금까지와 지난달 같은 날까지 비교, 최근 달 합계, 분류별 차이', () => {
  freshUser();
  meal({ date: '2026-11-03', type: 'delivery', cost: 20000 });
  meal({ date: '2026-11-20', type: 'delivery', cost: 9000 }); // 같은 날(7일) 뒤라 비교에서 빠져요
  meal({ date: '2026-12-05', type: 'delivery', cost: 8000 });
  meal({ date: '2026-12-06', type: 'dineout', cost: 18000 });
  const c = DS.monthCompare('2026-12-07');
  assert.deepEqual([c.cur, c.before, c.diff], [26000, 20000, 6000]);
  assert.deepEqual(DS.monthTotals('2026-12', 3).map((x) => [x.month, x.total]), [['2026-10', 0], ['2026-11', 29000], ['2026-12', 26000]]);
  assert.deepEqual(DS.catDeltas('2026-12-07').map((x) => [x.cat, x.diff]), [['dineout', 18000], ['delivery', -12000]]);
});

test('B: 먹은 시간은 적어 둔 시간 → 그날 만든 시각 → 끼니별 보통 시간', () => {
  assert.equal(DS.mealTime({ time: '07:45', meal: '아침', date: '2026-12-07' }), '07:45');
  const made = new Date(2026, 11, 7, 13, 5).getTime();
  assert.equal(DS.mealTime({ meal: '점심', date: '2026-12-07', createdAt: made }), '13:05');
  assert.equal(DS.mealTime({ meal: '저녁', date: '2026-12-01', createdAt: made }), '18:30'); // 다른 날 만든 기록
});

test('B: 빠른 기록 후보는 최근 60일에 자주 먹은 메뉴, 만들어 둔 음식은 빼요', () => {
  freshUser();
  meal({ date: '2026-12-01', type: 'delivery', menu: '짜장면', cost: 8000 });
  meal({ date: '2026-12-03', type: 'delivery', menu: '짜장면', cost: 8500 });
  meal({ date: '2026-12-04', type: 'cafe', menu: '아메리카노', cost: 4500 });
  meal({ date: '2026-09-01', type: 'delivery', menu: '피자', cost: 20000 }); // 60일 지남
  meal({ date: '2026-12-05', type: 'home', menu: '카레', batchId: 'b1' });
  const q = DS.quickMeals('2026-12-07');
  assert.deepEqual(q.map((m) => [m.menu, m.count]), [['짜장면', 2], ['아메리카노', 1]]);
  assert.equal(q[0].cost, 8500); // 가장 최근 값으로
});

test('C: 보관 장소 짐작과 유통기한', () => {
  assert.equal(DS.guessLoc('냉동만두'), 'freezer');
  assert.equal(DS.guessLoc('양파'), 'room');
  assert.equal(DS.guessLoc('계란'), 'fridge');
  assert.equal(DS.shelfDays('닭가슴살', 'fridge'), 3);
  assert.equal(DS.shelfDays('닭가슴살', 'freezer'), 90);
  assert.equal(DS.shelfDays('계란', 'fridge'), 21);
  const k = DS.lotKeep({ name: '두부', date: '2026-12-01' }, '2026-12-07');
  assert.deepEqual([k.loc, k.exp, k.dleft, k.guessed], ['fridge', '2026-12-06', -1, true]);
  const k2 = DS.lotKeep({ name: '두부', date: '2026-12-01', loc: 'freezer', exp: '2027-01-01' }, '2026-12-07');
  assert.deepEqual([k2.loc, k2.dleft, k2.guessed], ['freezer', 25, false]);
  assert.equal(DS.foodEmoji('국산 깐마늘'), '🧄');
  assert.equal(DS.foodEmoji('모르는것'), '🥫');
});

test('C: 냉장고 재료에 적어 둔 보관 장소·유통기한이 실려요', async () => {
  freshUser();
  const T = await import('../js/stats.js');
  const p = purchase({ items: [{ name: '우유', size: '1L', price: 2900, loc: 'fridge', exp: '2026-12-10' }] });
  const lot = T.pantryLot(p.id, 0);
  assert.deepEqual([lot.loc, lot.exp], ['fridge', '2026-12-10']);
});
