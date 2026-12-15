import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshUser, meal, purchase } from './helpers.js';
import * as S from '../js/store.js';
import * as T from '../js/stats.js';

test('날짜 계산: 달·해 넘기기, 월요일 시작 주, 윤년', () => {
  assert.equal(T.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(T.addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(T.weekStart('2026-12-06'), '2026-11-30'); // 일요일 → 그 주 월요일
  assert.equal(T.weekStart('2026-12-07'), '2026-12-07'); // 월요일은 그대로
  assert.equal(T.addMonths('2026-12', 1), '2027-01');
  assert.equal(T.addMonths('2026-01', -1), '2025-12');
  assert.equal(T.daysInMonth('2028-02'), 29);
  assert.equal(T.daysInMonth('2026-02'), 28);
  assert.equal(T.dayLabel('2026-12-07'), '12월 7일 월요일');
});

test('용량 글자 해석', () => {
  assert.deepEqual(T.parseSize('500g'), { kind: 'g', amount: 500 });
  assert.deepEqual(T.parseSize('1.5kg'), { kind: 'g', amount: 1500 });
  assert.deepEqual(T.parseSize('1L×2'), { kind: 'ml', amount: 2000 });
  assert.deepEqual(T.parseSize('200ml x 3'), { kind: 'ml', amount: 600 });
  assert.deepEqual(T.parseSize('30구'), { kind: 'ea', amount: 30, unit: '개' });
  assert.deepEqual(T.parseSize('6입'), { kind: 'ea', amount: 6, unit: '개' });
  assert.deepEqual(T.parseSize('2봉'), { kind: 'ea', amount: 2, unit: '봉' });
  assert.equal(T.parseSize(''), null);
  assert.equal(T.parseSize('한 봉지'), null);
});

test('단가와 재료 원가', () => {
  assert.equal(T.unitPrice(3990, '500g'), '100g당 ₩798');
  assert.equal(T.unitPrice(8900, '30구'), '개당 ₩297');
  assert.equal(T.unitPrice(0, '500g'), '');
  // 쓴 양을 적으면 단가로, 아니면 산 가격 × 비율
  assert.equal(T.ingCost({ price: 8900, size: '30구', used: 3 }), 890);
  assert.equal(T.ingCost({ price: 3000, portion: 1 / 3 }), 1000);
  assert.equal(T.ingCost({ price: 3000 }), 3000);
});

test('월 지출: 집밥은 빼고, 배달·외식·구매는 분류별로 더해요', () => {
  freshUser();
  meal({ type: 'home', cost: 2000 });
  meal({ type: 'delivery', cost: 18000 });
  meal({ type: 'cafe', cost: 4500 });
  meal({ type: 'dineout', cost: 0 }); // 금액 없음 → 빠짐
  meal({ type: 'delivery', cost: 9999, date: '2026-11-30' }); // 다른 달
  purchase({ amount: 30000 });
  purchase({ category: '없는분류', amount: 1000 });
  const gone = purchase({ amount: 50000 });
  S.remove('purchases', gone.id);
  const sp = T.monthSpending('2026-12');
  assert.equal(sp.total, 18000 + 4500 + 30000 + 1000);
  assert.equal(sp.count, 4);
  assert.equal(sp.byCat.delivery, 18000);
  assert.equal(sp.byCat.cafe, 4500);
  assert.equal(sp.byCat.grocery, 30000);
  assert.equal(sp.byCat.etc, 1000);
});

test('주별 지출: 1일부터, 그다음은 월요일마다 끊어요', () => {
  freshUser();
  meal({ type: 'delivery', cost: 10000, date: '2026-12-06' }); // 1주(1~6일)
  meal({ type: 'delivery', cost: 7000, date: '2026-12-07' }); // 2주 시작
  const w = T.weeklySpending('2026-12');
  assert.deepEqual(
    w.map((x) => [x.start, x.end, x.total]),
    [
      ['2026-12-01', '2026-12-06', 10000],
      ['2026-12-07', '2026-12-13', 7000],
      ['2026-12-14', '2026-12-20', 0],
      ['2026-12-21', '2026-12-27', 0],
      ['2026-12-28', '2026-12-31', 0],
    ],
  );
});

test('끼니 통계: 평균, 집밥 비율, 가장 싼·비싼 끼니', () => {
  const list = [
    { type: 'home', cost: 2000 },
    { type: 'home', cost: 4000 },
    { type: 'delivery', cost: 18000 },
    { type: 'cafe', cost: 0 },
  ];
  const s = T.mealStats(list);
  assert.equal(s.count, 4);
  assert.equal(s.avg, 6000);
  assert.equal(s.homeAvg, 3000);
  assert.equal(s.homeRatio, 0.5);
  assert.equal(s.deliveryAvg, 18000);
  assert.equal(s.cheapest.cost, 2000);
  assert.equal(s.priciest.cost, 18000);
  assert.equal(T.mealStats([]).avg, 0);
});

test('대량 조리: 열려 있으면 계획한 끼니 수로, 끝나면 실제로 먹은 수로 나눠요', () => {
  freshUser();
  const b = S.upsert('batches', { date: T.today(), menu: '카레', cost: 12000, servings: 4, closed: false });
  meal({ batchId: b.id });
  let info = T.batchInfo(S.getBatch(b.id));
  assert.equal(info.per, 3000);
  assert.equal(info.left, 3);
  meal({ batchId: b.id });
  info = T.batchInfo({ ...S.getBatch(b.id), closed: 'discard' });
  assert.equal(info.per, 6000); // 두 끼만 먹고 버림
  assert.equal(info.left, 0);
});

test('만들어 둔 음식 남은 끼니 정리: 다른 사람·기록 없이 먹은 끼니는 먹은 것으로, 버린 끼니만 빼고 나눠요', () => {
  freshUser();
  const b = S.upsert('batches', { date: T.today(), menu: '카레', cost: 12000, servings: 6, closed: false });
  meal({ batchId: b.id });
  meal({ batchId: b.id });
  // 남은 4끼를 모두 가족이 먹음 → 계획대로 6끼로 나눠요 (내 한 끼 값 그대로)
  let x = { ...S.getBatch(b.id), closed: 'settled', leftover: { other: 4, me: 0, waste: 0 } };
  assert.equal(T.batchInfo(x).per, 2000);
  assert.equal(T.leftoverText(x), '4끼 다른 사람');
  assert.equal(T.batchWasted(x), false);
  // 가족 2끼, 기록 없이 1끼, 버림 1끼 → 먹은 5끼로 나눠요
  x = { ...x, leftover: { other: 2, me: 1, waste: 1 } };
  assert.equal(T.batchInfo(x).per, 2400);
  assert.equal(T.leftoverText(x), '2끼 다른 사람 · 1끼 기록 없이 먹음 · 1끼 버림');
  assert.equal(T.batchWasted(x), true);
  // 예전 '버렸어요' 기록(정리 내용 없음)은 그대로 먹은 끼니로만 나눠요
  x = { ...S.getBatch(b.id), closed: 'discarded' };
  assert.equal(T.batchInfo(x).per, 6000);
  assert.equal(T.leftoverText(x), '남은 건 버림');
  assert.equal(T.batchWasted(x), true);
  // 다 먹어서 끝난 건 정리 글자 없음
  assert.equal(T.leftoverText({ ...S.getBatch(b.id), closed: 'eaten' }), '');
});

test('남은 끼니 일부만 정리: 나머지는 열린 채로 남고, 남은 끼니 수가 줄어요', () => {
  freshUser();
  const b = S.upsert('batches', { date: T.today(), menu: '카레', cost: 12000, servings: 6, closed: false });
  meal({ batchId: b.id });
  meal({ batchId: b.id });
  // 남은 4끼 중 가족 1끼, 버림 1끼만 정리하고 2끼는 남겨 둠
  const x = { ...S.getBatch(b.id), leftover: { other: 1, me: 0, waste: 1 } };
  const i = T.batchInfo(x);
  assert.equal(i.left, 2);
  assert.equal(i.per, 2400); // 열려 있는 동안은 버린 1끼만 빼고 5끼로 나눠요
  assert.equal(T.leftoverText(x), '1끼 다른 사람 · 1끼 버림');
  assert.equal(T.batchWasted(x), true);
  // 정리한 게 없으면 그대로
  assert.equal(T.batchInfo(S.getBatch(b.id)).left, 4);
  assert.equal(T.leftoverText(S.getBatch(b.id)), '');
});

test('냉장고: 장본 양에서 그 뒤 집밥에 쓴 양을 빼요', () => {
  freshUser();
  purchase({ date: '2026-12-01', items: [{ name: '계란', size: '30구', price: 8900 }] });
  meal({ date: '2026-12-02', type: 'home', ingredients: [{ name: '계란', size: '30구', used: 4, price: 8900 }] });
  meal({ date: '2026-11-25', type: 'home', ingredients: [{ name: '계란', size: '30구', used: 10, price: 8900 }] }); // 사기 전 → 안 빠짐
  const lot = T.pantry().find((l) => l.name === '계란');
  assert.equal(lot.left, 26);
  assert.equal(T.amountText(lot.left, lot.kind, lot.unit), '26개');
});

test('가격 비교: 같은 품목을 단가로 비교해 가장 싼 곳을 찾아요', () => {
  freshUser();
  purchase({ date: '2026-12-01', store: '마트', items: [{ name: '우유', size: '1L', price: 2900 }] });
  purchase({ date: '2026-12-02', store: '쿠팡', items: [{ name: '우유', size: '900ml×2', price: 4500 }] });
  const milk = T.priceBook().find((x) => x.name === '우유');
  assert.equal(milk.count, 2);
  assert.equal(milk.min.store, '쿠팡');
  assert.equal(milk.unit, '100ml');
  assert.deepEqual(milk.stores.map((s) => s.store), ['쿠팡', '마트']);
});

test('남은 재료 거르기·정렬', () => {
  const lots = [
    { name: '우유', age: 2, left: 100, amount: 1000 },
    { name: '계란', age: 9, left: 20, amount: 30 },
    { name: '양파', age: 9, left: 900, amount: 1000 },
    { name: '두부', age: 0, left: 300, amount: 300 },
  ];
  const names = (o) => T.pantryView(lots, o).map((l) => l.name);
  assert.deepEqual(names({}), ['계란', '양파', '우유', '두부']);
  assert.deepEqual(names({ sort: 'new' }), ['두부', '우유', '계란', '양파']);
  assert.deepEqual(names({ sort: 'name' }), ['계란', '두부', '양파', '우유']);
  assert.deepEqual(names({ sort: 'left' }), ['우유', '계란', '양파', '두부']);
  const withUse = lots.map((l, i) => ({ ...l, used: [900, 10, 100, 0][i] }));
  assert.deepEqual(T.pantryView(withUse, { sort: 'used' }).map((l) => l.name), ['우유', '계란', '양파', '두부']);
  assert.deepEqual(names({ filter: 'old' }), ['계란', '양파']);
  assert.deepEqual(names({ filter: 'low' }), ['우유']);
  assert.equal(lots[0].name, '우유'); // 원래 목록은 그대로
});

test('냉장고: 재료마다 얼마나, 어디에 썼는지 기록해요', () => {
  freshUser();
  const p = purchase({ date: '2026-12-01', items: [{ name: '양파', size: '1kg', price: 3000 }] });
  meal({ date: '2026-12-02', menu: '카레', type: 'home', ingredients: [{ name: '양파', size: '1kg', used: 200 }] });
  S.upsert('batches', { date: '2026-12-03', menu: '볶음밥', servings: 3, ingredients: [{ name: '양파', size: '1kg', used: 300 }] });
  const lot = T.pantryLot(p.id, 0);
  assert.equal(lot.used, 500);
  assert.equal(lot.left, 500);
  assert.deepEqual(lot.uses.map((u) => [u.menu, u.take, u.batch]), [['카레', 200, false], ['볶음밥', 300, true]]);
});

test('냉장고: 다 쓴 재료는 목록에서 빠지지만 자세히 보기로는 찾을 수 있어요', () => {
  freshUser();
  const p = purchase({ items: [{ name: '두부', size: '300g', price: 1500, done: true }] });
  assert.equal(T.pantry().length, 0);
  const lot = T.pantryLot(p.id, 0);
  assert.equal(lot.done, true);
  assert.equal(lot.left, 0);
});

test('원래 있던 재료: 냉장고에는 들어가고, 지출·가격 비교에는 안 들어가요', () => {
  freshUser();
  S.upsert('purchases', { date: '2026-12-02', category: 'grocery', stock: true, title: '원래 있던 재료', amount: 0, items: [{ name: '감자', size: '1kg', price: 2000 }] });
  purchase({ date: '2026-12-03', amount: 5000, items: [{ name: '감자', size: '1kg', price: 5000 }] });
  assert.equal(T.pantry().filter((l) => l.name === '감자').length, 2);
  assert.ok(T.pantry().some((l) => l.stock));
  const sp = T.monthSpending('2026-12');
  assert.equal(sp.total, 5000);
  assert.equal(sp.count, 1);
  assert.equal(T.priceBook().find((x) => x.name === '감자').count, 1);
});

test('냉장고: 용량 없이 쓴 양만 g으로 적은 재료도 g 단위 재료에서 빼요', () => {
  freshUser();
  const p = purchase({ date: '2026-12-01', items: [{ name: '닭가슴살', size: '1kg', price: 12000 }] });
  meal({ date: '2026-12-02', type: 'home', ingredients: [{ name: '닭가슴살', used: 150, price: 0 }] });
  assert.equal(T.pantryLot(p.id, 0).used, 150);
});

test('냉장고: 먼저 산 재료를 다 썼다고 표시해도, 그 전에 쓴 기록은 그 재료에 남아요', () => {
  freshUser();
  const a = purchase({ date: '2026-12-01', items: [{ name: '계란', size: '10구', price: 3000 }] });
  const b = purchase({ date: '2026-12-02', items: [{ name: '계란', size: '10구', price: 3000 }] });
  meal({ date: '2026-12-03', type: 'home', ingredients: [{ name: '계란', size: '10구', used: 4 }] });
  // 12/4에 첫 번째 계란을 다 썼다고 표시
  S.upsert('purchases', { ...S.getPurchase(a.id), items: [{ name: '계란', size: '10구', price: 3000, done: true, doneAt: '2026-12-04' }] });
  meal({ date: '2026-12-05', type: 'home', ingredients: [{ name: '계란', size: '10구', used: 2 }] });
  const la = T.pantryLot(a.id, 0);
  const lb = T.pantryLot(b.id, 0);
  assert.deepEqual([la.used, la.left], [4, 0]);
  assert.deepEqual([lb.used, lb.left], [2, 8]);
});

test('재료 고르기: 가격 없이 등록한 있던 재료가 산 가격을 가리지 않아요', () => {
  freshUser();
  purchase({ date: '2026-12-01', items: [{ name: '계란', size: '10구', price: 5000 }] });
  S.upsert('purchases', { date: '2026-12-05', category: 'grocery', stock: true, title: '원래 있던 재료', amount: 0, items: [{ name: '계란', size: '10구', price: 0 }] });
  assert.equal(T.purchasedItems().find((x) => x.name === '계란').price, 5000);
});

test('용량 글자 해석: 묶음 수, 캔·병·묶음, 소수·분수', () => {
  assert.deepEqual(T.parseSize('355ml×24입'), { kind: 'ml', amount: 8520 });
  assert.deepEqual(T.parseSize('500ml*6캔'), { kind: 'ml', amount: 3000 });
  assert.deepEqual(T.parseSize('1.5L x 2병'), { kind: 'ml', amount: 3000 });
  assert.deepEqual(T.parseSize('10개입x2'), { kind: 'ea', amount: 20, unit: '개' });
  assert.deepEqual(T.parseSize('6캔'), { kind: 'ea', amount: 6, unit: '캔' });
  assert.deepEqual(T.parseSize('2묶음'), { kind: 'ea', amount: 2, unit: '묶음' });
  assert.deepEqual(T.parseSize('0.5개'), { kind: 'ea', amount: 0.5, unit: '개' });
  assert.deepEqual(T.parseSize('1/2개'), { kind: 'ea', amount: 0.5, unit: '개' });
  assert.deepEqual(T.parseSize('1,000g'), { kind: 'g', amount: 1000 });
});

test('오늘의 한 줄 요약: 배달 = 집밥 몇 끼, 집밥만, 하루 예산', () => {
  freshUser();
  const d = '2026-12-10';
  assert.equal(T.dayLine(d).kind, 'none');
  meal({ date: d, meal: '아침', type: 'home', cost: 3000 });
  let L = T.dayLine(d, { homeAvg: 4000 });
  assert.equal(L.kind, 'home');
  assert.equal(L.count, 1);
  meal({ date: d, meal: '저녁', type: 'delivery', cost: 20000 });
  L = T.dayLine(d, { homeAvg: 4000, budget: 310000 });
  assert.equal(L.kind, 'delivery');
  assert.equal(L.ratio, 5); // 20,000 ÷ 4,000
  assert.equal(L.spend, 20000); // 집밥 원가는 지출이 아니에요
  // 어제까지 쓴 돈 10,000원: (310,000 − 10,000) ÷ 남은 22일(10~31일)
  purchase({ date: '2026-12-03', amount: 10000 });
  assert.equal(Math.round(T.dayLine(d, { budget: 310000 }).perDay), Math.round(300000 / 22));
  // 집밥 원가를 모르면 배달 비교 없이 끼니·쓴 돈으로
  assert.equal(T.dayLine(d).kind, 'mixed');
});

test('만들어 둔 음식 정렬: 오래된 순 · 최근 순 · 이름순 · 남은 끼니 적은 순', () => {
  const bs = [
    { id: 'a', menu: '카레', info: { age: 1, left: 3, servings: 4 } },
    { id: 'b', menu: '닭가슴살', info: { age: 4, left: 1, servings: 4 } },
    { id: 'c', menu: '어묵볶음', info: { age: 2, left: 2, servings: 2 } },
  ];
  const ids = (s) => T.sortBatches(bs, s).map((b) => b.id).join('');
  assert.equal(ids('old'), 'bca');
  assert.equal(ids('new'), 'acb');
  assert.equal(ids('name'), 'bca');
  assert.equal(ids('left'), 'bac');
  assert.equal(ids('?'), 'bca');
  assert.equal(bs[0].id, 'a'); // 원래 목록은 그대로
});

test('먹은 시간으로 끼니 짐작', () => {
  assert.equal(T.mealFromTime('07:40'), '아침');
  assert.equal(T.mealFromTime('10:29'), '아침');
  assert.equal(T.mealFromTime('12:10'), '점심');
  assert.equal(T.mealFromTime('15:30'), '간식');
  assert.equal(T.mealFromTime('19:00'), '저녁');
  assert.equal(T.mealFromTime('23:10'), '간식');
  assert.equal(T.mealFromTime('02:00'), '간식');
  assert.equal(T.mealFromTime(''), '');
  assert.equal(T.mealFromTime('7시'), '');
});

test('하루 끼니를 아침·점심·저녁·간식으로 묶고 먹은 시간 순으로', () => {
  const list = [
    { id: 'a', meal: '점심', time: '13:00', cost: 8000, nutr: { kcal: 600 } },
    { id: 'b', meal: '점심', time: '12:10', cost: 0 },
    { id: 'c', meal: '저녁', createdAt: 2, cost: 5000 },
    { id: 'd', meal: '저녁', createdAt: 1, cost: 0, nutr: { kcal: 300.4 } },
    { id: 'e', meal: '야식', time: '23:00', cost: 3000 },
  ];
  const g = T.mealSlots(list);
  assert.deepEqual(g.map((x) => x.meal), ['점심', '저녁', '간식']);
  assert.deepEqual(g[0].items.map((m) => m.id), ['b', 'a']);
  assert.deepEqual(g[1].items.map((m) => m.id), ['d', 'c']);
  assert.equal(g[0].cost, 8000);
  assert.equal(g[1].kcal, 300);
  // 오늘은 비어 있는 아침도 자리를 만들어요
  const t = T.mealSlots(list, { always: ['아침', '점심', '저녁'] });
  assert.deepEqual(t.map((x) => [x.meal, x.items.length]), [['아침', 0], ['점심', 2], ['저녁', 2], ['간식', 1]]);
  assert.equal(T.mealClock({ time: '08:05' }), '08:05');
  assert.equal(T.mealClock({ time: '' }), '');
  assert.equal(T.mealClock({}), '');
});

test('끼니별로 자주 먹은 메뉴: 두 번 이상, 많이 먹은 순, 만든 음식·지운 것·오래된 것은 빼요', () => {
  const M = (id, meal, menu, date, extra = {}) => ({ id, meal, menu, date, type: 'home', ...extra });
  const all = [
    M('1', '저녁', '연어 덮밥', '2026-12-01'),
    M('2', '저녁', '연어 덮밥', '2026-12-05', { cost: 7000 }),
    M('3', '저녁', '연어 덮밥', '2026-12-03'),
    M('4', '저녁', '된장찌개', '2026-12-02'),
    M('5', '저녁', '된장찌개', '2026-12-08'),
    M('6', '저녁', '라면', '2026-12-04'), // 한 번뿐
    M('7', '점심', '연어 덮밥', '2026-12-06'), // 다른 끼니
    M('8', '저녁', '카레', '2026-12-06', { batchId: 'b1' }),
    M('9', '저녁', '카레', '2026-12-07', { batchId: 'b1' }),
    M('10', '저녁', '피자', '2026-12-06', { deleted: true }),
    M('11', '저녁', '피자', '2026-12-07', { deleted: true }),
    M('12', '저녁', '김밥', '2026-09-01'),
    M('13', '저녁', '김밥', '2026-09-02'), // 60일보다 전
    M('14', '저녁', '된장찌개', '2026-12-10'), // 오늘 이후
  ];
  const r = T.slotFavorites(all, '저녁', { today: '2026-12-09' });
  assert.deepEqual(r.map((m) => [m.menu, m.count]), [['연어 덮밥', 3], ['된장찌개', 2]]);
  assert.equal(r[0].id, '2'); // 가장 최근 기록 (가격·재료를 그대로 써요)
  assert.deepEqual(T.slotFavorites(all, '아침', { today: '2026-12-09' }), []);
});

test('끼니 패턴: 끼니별 횟수·평균 시간·밖에서 쓴 돈, 아침 거른 날, 밤 9시 이후', () => {
  const M = (meal, date, extra = {}) => ({ meal, date, type: 'home', cost: 0, ...extra });
  const list = [
    M('아침', '2026-12-01', { time: '08:00', cost: 1000 }),
    M('아침', '2026-12-02', { time: '08:30', cost: 1000 }),
    M('점심', '2026-12-01', { time: '12:00', type: 'dineout', cost: 9000 }),
    M('점심', '2026-12-03', { type: 'delivery', cost: 11000 }),
    M('저녁', '2026-12-03', { time: '21:30', cost: 3000 }),
    M('저녁', '2026-12-04', { cost: 3000 }),
    M('간식', '2026-12-04', { time: '00:30', type: 'store', cost: 2000 }),
    M('간식', '2026-12-05', { cost: 0 }), // 점심·저녁이 없는 날은 아침 거른 날로 세지 않아요
    M('저녁', '2026-12-06', { cost: 100, deleted: true }),
  ];
  const p = T.mealPattern(list);
  const by = Object.fromEntries(p.slots.map((s) => [s.meal, s]));
  assert.equal(p.total, 30000);
  assert.equal(by['아침'].avgTime, '08:15');
  assert.equal(by['점심'].n, 2);
  assert.equal(by['점심'].outside, 20000);
  assert.equal(by['점심'].avgTime, '12:00');
  assert.equal(by['저녁'].avgTime, '21:30');
  assert.equal(by['간식'].outside, 2000);
  assert.equal(p.loggedDays, 3); // 1일, 3일, 4일
  assert.equal(p.skipBreakfast, 2); // 3일, 4일
  assert.equal(p.late, 2);
  assert.equal(p.timed, 5);
  assert.equal(p.topOutside.meal, '점심');
  assert.equal(T.mealPattern([]).topOutside, null);
});

test('같은 메뉴 반복과 요즘 안 먹은 메뉴', () => {
  const M = (menu, date, extra = {}) => ({ menu, date, meal: '저녁', type: 'home', ...extra });
  const all = [
    M('카레', '2026-12-09', { batchId: 'b' }),
    M('카레', '2026-12-08', { batchId: 'b' }),
    M('카 레', '2026-12-06'),
    M('카레', '2026-12-05'), // 4일 밖
    M('아메리카노', '2026-12-07', { type: 'cafe' }),
    M('아메리카노', '2026-12-08', { type: 'cafe' }),
    M('아메리카노', '2026-12-09', { type: 'cafe' }),
    M('된장찌개', '2026-12-08'),
    M('된장찌개', '2026-12-09'),
    M('연어 덮밥', '2026-11-20'),
    M('연어 덮밥', '2026-11-28'),
    M('연어 덮밥', '2026-12-01'),
    M('김밥', '2026-11-25'),
    M('김밥', '2026-11-26'),
    M('김치볶음밥', '2026-11-10'),
  ];
  assert.deepEqual(T.repeatMenus(all, '2026-12-09'), [{ menu: '카레', days: 3 }]);
  assert.deepEqual(T.repeatMenus(all, '2026-12-09', { min: 2 }).map((x) => x.menu), ['카레', '된장찌개']);
  const miss = T.missedFavorites(all, '2026-12-09');
  assert.deepEqual(miss.map((m) => [m.menu, m.count]), [['연어 덮밥', 3], ['김밥', 2]]);
  assert.deepEqual(T.missedFavorites(all, '2026-12-09', { except: ['연어덮밥'] }).map((m) => m.menu), ['김밥']);
});

test('재료 고르기: 냉장고에 남은 재료를 남은 양과 함께 먼저, 고치는 기록이 쓴 양은 남은 양에서 빼지 않아요', () => {
  freshUser();
  purchase({ date: '2026-12-01', items: [{ name: '닭가슴살', size: '1kg', price: 12000 }, { name: '양파', size: '1.5kg', price: 4500 }, { name: '두부', size: '300g', price: 1500 }] });
  const curry = meal({ date: '2026-12-02', type: 'home', ingredients: [{ name: '닭가슴살', size: '1kg', price: 12000, used: 400 }, { name: '두부', size: '300g', price: 1500, used: 300 }] });
  const by = (list, name) => list.find((x) => x.name === name);
  let list = T.pickableItems();
  // 닭가슴살 600g 남음(일부 사용), 양파는 안 썼으니 그대로, 두부는 다 써서 냉장고에서 빠지고 아래쪽으로
  assert.equal(by(list, '닭가슴살').left, 600);
  assert.equal(by(list, '닭가슴살').partial, true);
  assert.equal(by(list, '양파').partial, false);
  assert.equal(by(list, '두부').left, undefined);
  assert.ok(list.findIndex((x) => x.name === '두부') > list.findIndex((x) => x.name === '양파'));
  // 그 끼니를 고치는 중이면 그 끼니가 쓴 400g은 아직 남아 있는 것으로 봐요
  list = T.pickableItems({ exceptId: curry.id });
  assert.equal(by(list, '닭가슴살').left, 1000);
  assert.equal(by(list, '닭가슴살').partial, false);
  assert.equal(by(list, '두부').left, 300);
  // 같은 이름·용량을 또 사면 남은 양을 합쳐요
  purchase({ date: '2026-12-05', items: [{ name: '닭가슴살', size: '1kg', price: 11000 }] });
  assert.equal(by(T.pickableItems(), '닭가슴살').left, 1600);
});

test('구매 품목마다 쓴 양·남은 양: 어느 구매의 몇 번째 품목인지로 찾아요', () => {
  freshUser();
  const p = purchase({ date: '2026-12-01', items: [{ name: '감자', size: '1kg', price: 4000 }, { name: '당근', size: '500g', price: 2000 }] });
  meal({ date: '2026-12-02', type: 'home', ingredients: [{ name: '감자', size: '1kg', price: 4000, used: 400 }] });
  const lots = T.pantryAll().filter((l) => l.pid === p.id);
  const by = (i) => lots.find((l) => l.i === i);
  assert.equal(by(0).used, 400);
  assert.equal(by(0).left, 600);
  assert.equal(by(1).used, 0);
  assert.equal(by(1).left, 500);
});
