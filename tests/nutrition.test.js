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

test('채울 음식: 냉장고(재료·만들어 둔 음식)에서 그 영양소가 풍부한 것 2개 + 다른 음식 1개', () => {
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
    ['idea', '두부', '반 모'], // 냉장고에 있는 닭가슴살·계란은 다시 권하지 않아요
  ]);
  assert.equal(r[0].add, Math.round(23 * 0.8));
  // 냉장고 재료가 없으면 만들어 둔 음식이 들어가요
  const b = N.gapFoods(gap, { lots: [], batches: [{ id: 'b1', menu: '제육볶음', servings: 4, nutr: { kcal: 2400, c: 120, p: 140, f: 140 }, info: { left: 2, age: 1 } }] });
  assert.deepEqual(b.map((x) => x.src), ['batch', 'idea', 'idea']);
  assert.equal(b[0].id, 'b1');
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

test('만들어 둔 음식 한 끼에 곁들인 재료와 고른 음식도 더해요', () => {
  freshUser();
  const b = S.upsert('batches', { date: '2026-12-01', menu: '카레', servings: 4, nutr: { kcal: 2000, c: 200, p: 80, f: 60 } });
  const r = N.mealNutr({ batchId: b.id, type: 'home', ingredients: [{ name: '계란', size: '30구', used: 1 }, { name: '모르는것', size: '1개' }], dishes: [{ name: '김치찌개', amt: 1 }] });
  assert.equal(r.src, 'batch');
  assert.equal(r.n.kcal, Math.round(500 + 136 * 0.55 + 250));
  assert.deepEqual(r.unknown.map((u) => u.name), ['모르는것']);
});

test('찾기: 음식·재료·가공식품을 함께, 다른 이름으로 찾으면 그 이름으로', () => {
  freshUser();
  const names = (q) => N.searchFoods(q).map((x) => `${x.kind}:${x.name}`);
  assert.deepEqual(names('올리브'), ['ing:올리브', 'ing:올리브유']); // 열매가 먼저, 그다음 기름
  assert.ok(names('아몬드 브리즈').includes('ing:아몬드브리즈'));
  assert.equal(N.searchFoods('아몬드브리즈')[0].product, true);
  assert.equal(names('라면')[0], 'dish:라면');
  S.upsert('foods', { name: '우리집 그래놀라', per: '100g', kcal: 450, c: 60, p: 10, f: 18 });
  assert.ok(N.searchFoods('그래놀라').some((x) => x.custom && x.name === '우리집 그래놀라'));
  assert.deepEqual(N.searchFoods(''), []);
});

test('재료를 음식처럼 더하기: 처음 양, 양 바꾸기, 영양 계산', () => {
  freshUser();
  assert.deepEqual(N.defaultPortion(N.findFood('올리브유')), { g: 10 });
  assert.deepEqual(N.defaultPortion(N.findFood('아몬드브리즈')), { g: 190 });
  assert.deepEqual(N.defaultPortion(N.findFood('두부')), { g: 100 });
  assert.equal(N.extraAmount({ name: '계란', ing: true, g: 110 }), '2개');
  assert.equal(N.stepExtra({ name: '계란', ing: true, g: 55 }, 1).g, 110);
  assert.equal(N.stepExtra({ name: '올리브유', ing: true, g: 10 }, -1).g, 5);
  assert.equal(N.stepExtra({ name: '올리브유', ing: true, g: 5 }, -1).g, 5);
  assert.equal(N.stepExtra({ name: '두부', ing: true, g: 100 }, 1).g, 150);
  const r = N.mealNutr({ type: 'delivery', dishes: [{ name: '짜장면', amt: 1 }, { name: '올리브유', ing: true, g: 10 }, { name: '아몬드브리즈', ing: true, g: 190 }] });
  assert.equal(r.n.kcal, Math.round(693 + 92.1 + 26 * 1.9));
});

test('온라인 찾기: Open Food Facts 결과를 100g당 값으로 바꿔요', async () => {
  const real = globalThis.fetch;
  let asked = '';
  globalThis.fetch = async (url) => {
    asked = String(url);
    return new Response(JSON.stringify({ hits: [
      { product_name: 'Almond breeze', brands: ['xx:blue-diamond-almonds'], nutriments: { 'energy-kcal_100g': 15, carbohydrates_100g: 0.9, proteins_100g: 0.5, fat_100g: 0.9 } },
      { product_name: '', nutriments: { 'energy-kcal_100g': 10 } },
      { product_name: 'No energy', nutriments: {} },
    ] }), { status: 200 });
  };
  try {
    const r = await N.searchOnline('almond breeze');
    assert.match(asked, /search\.openfoodfacts\.org\/search\?q=almond%20breeze/);
    assert.deepEqual(r, [{ name: 'Almond breeze', brand: 'blue diamond almonds', quantity: '', kcal: 15, c: 0.9, p: 0.5, f: 0.9 }]);
    globalThis.fetch = async () => new Response('', { status: 503 });
    await assert.rejects(N.searchOnline('x'), /503/);
    assert.deepEqual(await N.searchOnline('  '), []);
  } finally {
    globalThis.fetch = real;
  }
});

test('산 용량을 몰라도 쓴 양을 g으로 적으면 영양을 계산해요', () => {
  freshUser();
  assert.equal(N.ingNutr({ name: '닭가슴살', used: 150 }).kcal, 106 * 1.5);
  assert.equal(N.ingNutr({ name: '닭가슴살' }), null);
});

test('끼니 영양을 음식·재료별로 나눠 보여 줘요', () => {
  freshUser();
  const b = S.upsert('batches', { date: '2026-12-01', menu: '카레', servings: 4, nutr: { kcal: 2000, c: 200, p: 80, f: 60 } });
  const rows = N.mealBreakdown({
    batchId: b.id,
    type: 'home',
    ingredients: [{ name: '계란', size: '30구', used: 2 }, { name: '닭가슴살', used: 100 }, { name: '모르는것', size: '1개' }, { name: '쌀' }],
    dishes: [{ name: '김치찌개', amt: 0.5 }, { name: '올리브유', ing: true, g: 10 }],
  });
  assert.deepEqual(rows.map((x) => [x.src, x.name, x.amount, x.n ? x.n.kcal : x.why]), [
    ['batch', '카레', '1끼', 500],
    ['ing', '계란', '2개', Math.round(136 * 1.1)],
    ['ing', '닭가슴살', '100g', 106],
    ['ing', '모르는것', '1개 전부', 'food'],
    ['ing', '쌀', '', 'qty'],
    ['dish', '김치찌개', '0.5그릇', 125],
    ['extra', '올리브유', '10g', 92],
  ]);
});

test('메뉴 이름으로 음식 고르기: 통째로 들어 있을 때만, 양·세트·줄임말·브랜드', () => {
  freshUser();
  const pick = (m) => N.autoDishes(m).map((x) => (x.amt === 1 ? x.name : `${x.name}×${x.amt}`)).join('+');
  assert.equal(pick('짜장면'), '짜장면');
  assert.equal(pick('짜장면 곱빼기'), '짜장면×1.5');
  assert.equal(pick('참치김밥 2줄'), '참치김밥×2');
  assert.equal(pick('김치찌개 백반'), '김치찌개+공기밥');
  assert.equal(pick('제육덮밥 정식'), '제육덮밥'); // 밥이 이미 들어간 음식이면 공기밥은 빼요
  assert.equal(pick('순대국밥'), '국밥'); // 긴 이름을 먼저 (순대는 따로 안 더해요)
  assert.equal(pick('김밥 라면'), '김밥+라면');
  assert.equal(pick('스타벅스 아이스 아메리카노'), '아메리카노');
  assert.equal(pick('아아'), '아메리카노');
  assert.equal(pick('교촌 허니콤보'), '후라이드치킨');
  assert.equal(pick('BBQ 황금올리브 양념'), '양념치킨');
  assert.equal(pick('맥도날드 빅맥 세트'), '햄버거세트');
  assert.equal(pick('치킨 1마리'), '후라이드치킨×2'); // 치킨 1인분은 반 마리
  assert.equal(pick('닭가슴살 덮밥'), ''); // 확실하지 않으면 고르지 않아요
  assert.equal(pick('짜'), '');
  assert.equal(pick(''), '');
});

test('메뉴의 양 읽기', () => {
  assert.equal(N.menuQuantity('라면 반 그릇'), 0.5);
  assert.equal(N.menuQuantity('아메리카노 2잔'), 2);
  assert.equal(N.menuQuantity('마라탕 2단계'), 1); // 단계는 양이 아니에요
  assert.equal(N.menuQuantity('반미'), 1);
  assert.equal(N.menuQuantity('김밥 30줄'), 10); // 너무 많으면 10까지
  assert.equal(N.menuQuantity('비빔밥 1/2그릇'), 0.5); // 분수도 읽어요
});

test('메뉴 이름이 재료 + 양이면 재료로 넣어요 (아보카도 1/3컵)', () => {
  freshUser();
  const pick = (m) => N.autoDishes(m).map((x) => `${x.name}${x.ing ? ':' + (x.g ? x.g + 'g' : x.n + '개') : ''}`).join('+');
  assert.equal(pick('아보카도 1/3컵'), '아보카도:50g'); // 한 컵 150g(썬 과일)의 1/3
  assert.equal(pick('아보카도 반개'), '아보카도:75g'); // 1개 150g
  assert.equal(pick('아보카도'), '아보카도:150g'); // 양이 없으면 1개
  assert.equal(pick('닭가슴살 150g'), '닭가슴살:150g');
  assert.equal(pick('바나나 1개, 우유 200ml'), `바나나:${N.findFood('바나나').ea}g+우유:200g`);
  assert.equal(pick('땅콩버터 1큰술'), '땅콩버터:15g');
  assert.equal(pick('닭가슴살 덮밥'), ''); // 다른 말이 붙으면 여전히 고르지 않아요
  assert.equal(pick('아보카도 토스트'), '아보카도토스트'); // 음식이 있으면 음식이 먼저
  const n = N.mealNutr({ menu: '아보카도 1/3컵', dishes: N.autoDishes('아보카도 1/3컵') }).n;
  assert.equal(n.kcal, 80);
});

test('재료 찾기: 뒤에 붙은 중심 낱말을 먼저, 중간에 든 짧은 이름은 고르지 않아요', () => {
  freshUser();
  const name = (q) => (N.findFood(q) || {}).name || null;
  assert.equal(name('김치만두'), '만두');
  assert.equal(name('새우만두'), '만두');
  assert.equal(name('마늘빵'), '빵');
  assert.equal(name('오리지널치즈'), '치즈');
  assert.equal(name('바나나우유'), '우유');
  assert.equal(name('돈등심'), '돼지등심');
  assert.equal(name('한돈 등심'), '돼지등심');
  assert.equal(name('콜라겐'), null);
  assert.equal(name('고추기름'), null);
  assert.equal(name('햇양파1.5kg'), '양파');
  assert.equal(name('양파볶음'), '양파');
  assert.equal(name('두부 부침용'), '두부');
  assert.equal(name('삼겹살구이'), '삼겹살');
  assert.equal(name('무항생제 신선 닭가슴살 1kg'), '닭가슴살');
});

test('잔여 칼로리: 먹은 열량 − (기초대사 × 활동량 + 운동)', () => {
  freshUser();
  const b = { weight: 60, height: 165, age: 30, sex: 'f', activity: 1.375 };
  // 기초대사 10×60 + 6.25×165 − 5×30 − 161 = 1320.25
  const r = N.energyBalance(1500, 200, b);
  assert.equal(r.bmr, 1320);
  assert.equal(r.spent, Math.round(1320.25 * 1.375) + 200);
  assert.equal(r.rest, 1500 - r.spent);
  assert.equal(N.energyBalance(1500, 0, {}), null);
});

test('예전 끼니 다시 보기: 음식 목록에 새로 생긴 음식이면 영양을 채워요', () => {
  freshUser();
  const base = { date: '2026-12-01', meal: '아침', type: 'out', menu: '아이스아메리카노', cost: 4500, dishes: [] };
  // 영양이 비어 있던 끼니 → 메뉴에서 음식을 찾아 채워요
  const p = N.refreshMealNutr(base);
  assert.deepEqual(p.dishes.map((x) => x.name), ['아메리카노']);
  assert.equal(p.nutr.kcal, 10);
  assert.equal(p.nutrSrc, 'dish');
  // 이미 같은 값이면 바꾸지 않아요
  assert.equal(N.refreshMealNutr({ ...base, ...p }), null);
  // 직접 적은 영양, 자동 음식을 끈 끼니, 찾을 수 없는 메뉴는 그대로
  assert.equal(N.refreshMealNutr({ ...base, nutrManual: { kcal: 50 }, nutr: { kcal: 50 }, nutrSrc: 'manual' }), null);
  assert.equal(N.refreshMealNutr({ ...base, noAuto: true }), null);
  assert.equal(N.refreshMealNutr({ ...base, menu: '알 수 없는 메뉴' }), null);
  // 재료로 적은 집밥은 메뉴 이름으로 음식을 더하지 않아요
  assert.equal(N.refreshMealNutr({ ...base, type: 'home', menu: '마녀스프', ingredients: [{ name: '알수없는재료', size: '100g' }] }), null);
});

test('예전 끼니 다시 보기: 다 계산할 수 있으면 지금 표로 고치고, 모르는 게 있으면 늘 때만', () => {
  freshUser();
  const m = { date: '2026-12-01', meal: '점심', type: 'home', menu: '닭가슴살', ingredients: [{ name: '닭가슴살', size: '1kg', price: 9000, portion: 5 }], dishes: [] };
  const fresh = N.mealNutr(m).n;
  assert.ok(fresh.kcal > 0);
  // 그때는 일부만 알아서 적게 잡혔던 끼니 → 채워요
  assert.equal(N.refreshMealNutr({ ...m, nutr: { ...fresh, kcal: 10 }, nutrSrc: 'ing' }).nutr.kcal, fresh.kcal);
  // 예전 표에서 엉뚱한 재료로 많이 잡혔던 끼니 → 지금 표로 줄여요
  const down = N.refreshMealNutr({ ...m, nutr: { ...fresh, kcal: fresh.kcal + 100 }, nutrSrc: 'ing' });
  assert.equal(down.nutr.kcal, fresh.kcal);
  assert.equal(down.nutrDb, N.DB_VERSION);
  // 모르는 재료가 섞여 있으면(내 음식을 지웠을 때 등) 줄이지 않아요
  const part = { ...m, ingredients: [...m.ingredients, { name: '지운내음식', size: '100g' }] };
  assert.equal(N.refreshMealNutr({ ...part, nutr: { ...fresh, kcal: fresh.kcal + 100 }, nutrSrc: 'ing' }), null);
  // 더 새 음식 표로 계산한 끼니는 옛 표의 앱이 건드리지 않아요
  assert.equal(N.refreshMealNutr({ ...m, nutr: { ...fresh, kcal: 10 }, nutrSrc: 'ing', nutrDb: N.DB_VERSION + 1 }), null);
});

test('아몬드브리즈 프로틴을 프로틴 파우더로 잘못 잡아 722kcal가 된 끼니를 65kcal로 고쳐요', () => {
  freshUser();
  const m = { date: '2026-12-08', meal: '간식', type: 'home', menu: '아몬드브리즈 프로틴', ingredients: [], dishes: [{ name: '아몬드브리즈프로틴', ing: true, g: 190 }], nutr: { kcal: 722, c: 19, p: 142.5, f: 9.5 }, nutrSrc: 'dish' };
  const p = N.refreshMealNutr(m);
  assert.equal(p.nutr.kcal, 65);
  assert.equal(N.refreshMealNutr({ ...m, ...p }), null);
});

test('표에 없는 상품: 앞 낱말의 진한 재료나 프로틴 파우더로 잡지 않아요', () => {
  freshUser();
  const name = (q) => (N.findFood(q) || {}).name || null;
  assert.equal(name('매일두유 프로틴 190ml'), '매일두유');
  assert.equal(name('두유 프로틴'), '두유');
  assert.equal(name('그릭요거트 프로틴'), '그릭요거트');
  assert.equal(name('셀렉스 프로틴 음료'), '단백질음료');
  assert.equal(name('하이뮨 프로틴 밸런스'), '단백질음료');
  assert.equal(name('현미 프로틴 바'), '프로틴바');
  assert.equal(name('버터 쿠키'), null);
  assert.equal(name('오트 라떼'), null);
  // 파우더는 그대로
  assert.equal(name('마이프로틴 웨이 프로틴 1kg'), '프로틴');
  assert.equal(name('프로틴 파우더 초코'), '프로틴');
  assert.equal(name('프로틴'), '프로틴');
});

test('고른 음식 양은 0.2씩 바뀌고 소수 한 자리로 맞춰요', () => {
  assert.equal(N.stepDishAmt(1, 1), 1.2);
  assert.equal(N.stepDishAmt(1, -1), 0.8);
  assert.equal(N.stepDishAmt(0.4, -1), 0.2);
  assert.equal(N.stepDishAmt(0.2, -1), 0.2);
  assert.equal(N.stepDishAmt(0.5, 1), 0.7);
  assert.equal(N.stepDishAmt(10, 1), 10);
  let a = 1;
  for (let i = 0; i < 7; i++) a = N.stepDishAmt(a, 1);
  assert.equal(a, 2.4);
});

test('냉장고 재료 종류: 이름으로 짐작하고, 적어 둔 값이 먼저예요', () => {
  const cases = {
    양파: 'veg', 대파: 'veg', '무 1kg': 'veg', 사과: 'veg', 배추김치: 'veg', '새송이버섯': 'veg',
    '하림 닭가슴살 1kg': 'meat', 삼겹살: 'meat', 계란: 'meat', 고등어: 'meat', 새우: 'meat',
    '서울우유 1L': 'dairy', 두부: 'dairy', 체다치즈: 'dairy', 아몬드브리즈: 'dairy',
    쌀: 'grain', 식빵: 'grain', 소면: 'grain', 밀가루: 'grain', 떡: 'grain',
    '참치캔': 'proc', '부산어묵': 'proc', 신라면: 'proc', 스팸: 'proc', 간장: 'proc', 카레가루: 'proc', 떡갈비: 'proc', 올리브유: 'proc',
  };
  for (const [name, want] of Object.entries(cases)) assert.equal(N.foodGroup(name), want, name);
  assert.equal(N.foodGroup('양파', 'proc'), 'proc'); // 고쳐 둔 종류가 먼저
  assert.equal(N.groupLabel('meat'), '고기·생선·달걀');
});

test('탄단지 표시: 많이 든 영양소가 꽤 많을 때만', () => {
  assert.equal(N.macroTag('닭가슴살'), 'p');
  assert.equal(N.macroTag('계란'), 'p');
  assert.equal(N.macroTag('두부'), 'p');
  assert.equal(N.macroTag('쌀'), 'c');
  assert.equal(N.macroTag('올리브유'), 'f');
  assert.equal(N.macroTag('양파'), ''); // 채소는 어느 것도 많지 않아요
  assert.equal(N.macroTag('알 수 없는 것'), '');
});

test('채소처럼 적게 든 영양소도 알려 줘요 (연한 표시)', () => {
  const m = N.macroInfo('양파');
  assert.equal(m.k, 'c');
  assert.equal(m.strong, false);
  assert.ok(m.g > 1 && m.g < 15);
  assert.equal(N.macroInfo('닭가슴살').strong, true);
  assert.equal(N.macroInfo('알 수 없는 것'), null);
});

test('소스·양념·음료는 채소·고기 이름이 들어 있어도 가공식품이에요', () => {
  for (const n of ['고추장', '토마토케첩', '딸기잼', '사과주스', '사과식초', '치킨스톡', '닭육수', '새우젓', '멸치액젓', '고춧가루', '카레가루', '벌꿀'])
    assert.equal(N.foodGroup(n), 'proc', n);
  // 반대로 재료는 그대로
  for (const [n, k] of [['꿀고구마', 'veg'], ['밀가루', 'grain'], ['청양고추', 'veg'], ['닭가슴살', 'meat'], ['새우', 'meat'], ['멸치', 'meat']]) assert.equal(N.foodGroup(n), k, n);
});

test('아보카도: 재료와 아보카도 음식이 메뉴 이름으로 잡혀요', () => {
  freshUser();
  assert.equal(N.findFood('하스 아보카도').name, '아보카도');
  assert.equal(N.findFood('냉동 아보카도 다이스 500g').name, '아보카도');
  const pick = (m) => N.autoDishes(m).map((x) => x.name).join(',');
  assert.equal(pick('연어 아보카도 덮밥'), '연어아보카도덮밥');
  assert.equal(pick('아보카도 명란 비빔밥'), '명란아보카도비빔밥');
  assert.equal(pick('아보카도 토스트'), '아보카도토스트');
  assert.equal(pick('과카몰리'), '과카몰리');
  assert.equal(pick('연어덮밥'), '연어덮밥'); // 원래 있던 음식은 그대로
});

test('아몬드브리즈 뉴트리플러스 프로틴: 상품명에 용량·브랜드가 붙어도 프로틴 파우더가 아니라 이 음료로', () => {
  freshUser();
  for (const q of ['아몬드브리즈 뉴트리플러스 프로틴', '아몬드브리즈 프로틴 190ml x 24팩', '매일유업 아몬드브리즈 뉴트리플러스 프로틴 190ml 48팩', '아몬드 브리즈 프로틴'])
    assert.equal(N.findFood(q).name, '아몬드브리즈프로틴', q);
  assert.equal(N.findFood('아몬드브리즈 오리지널 190ml').name, '아몬드브리즈');
  assert.equal(N.findFood('마이프로틴 웨이 프로틴 1kg').name, '프로틴');
  // 한 팩(190ml) 65kcal · 단백질 4.2g
  const n = N.extraNutr({ name: '아몬드브리즈프로틴', ing: true, g: 190 });
  assert.equal(Math.round(n.kcal), 65);
  assert.equal(Math.round(n.p * 10) / 10, 4.2);
  assert.equal(N.foodGroup('아몬드브리즈 프로틴'), 'dairy');
});

test('재료를 안 적은 만들어 둔 음식은 이름으로 음식 표 1인분을 써요', () => {
  freshUser();
  const b = S.upsert('batches', { date: '2026-12-08', menu: '콩자반', ingredients: [], cost: 0, servings: 4 });
  assert.equal(N.batchServing(b).kcal, 120);
  const r = N.mealNutr({ type: 'home', batchId: b.id, ingredients: [] });
  assert.equal(r.n.kcal, 120);
  assert.equal(r.src, 'batch');
  // 예전에 영양 없이 남은 끼니도 다시 계산하면 채워져요
  const m = S.upsert('meals', { date: '2026-12-09', meal: '저녁', type: 'home', menu: '콩자반', batchId: b.id, ingredients: [], cost: 0 });
  assert.equal(N.refreshMealNutr(m).nutr.kcal, 120);
  // 재료로 계산한 값이 있으면 그게 먼저
  const b2 = S.upsert('batches', { date: '2026-12-08', menu: '콩자반', ingredients: [], servings: 2, nutr: { kcal: 300, c: 0, p: 0, f: 0 } });
  assert.equal(N.batchServing(b2).kcal, 150);
  assert.equal(N.batchServing({ menu: '처음보는요리' }), null);
});

test('기록에서 찾은 음식 이름: 오코노미야끼, 김치국, 브레드스틱', () => {
  freshUser();
  assert.equal(N.autoDishes('오코노미야끼')[0].name, '오코노미야키');
  assert.equal(N.autoDishes('김치국')[0].name, '김칫국');
  assert.equal(N.autoDishes('콘베이컨치즈 브레드스틱')[0].name, '브레드스틱');
  assert.equal(N.autoDishes('치즈스틱')[0].name, '치즈스틱');
});

test('메뉴에 음식을 여러 개 적으면 모두 잡아요 (음식 + 재료가 섞여도)', () => {
  freshUser();
  const pick = (m) => N.autoDishes(m).map((x) => (x.ing ? `${x.name}:${x.g}g` : x.amt === 1 ? x.name : `${x.name}×${x.amt}`)).join('+');
  // '요거트'는 음식 표, '바나나'는 재료 표에만 있어요. 전에는 음식을 찾으면 재료는 안 봐서 바나나가 빠졌어요
  assert.equal(pick('그릭요거트 1컵, 바나나 1개'), `요거트+바나나:${N.findFood('바나나').ea}g`);
  assert.equal(pick('그릭요거트 바나나 1개'), `요거트+바나나:${N.findFood('바나나').ea}g`); // 쉼표 없이도
  assert.equal(pick('참치김밥 2줄, 라면'), '참치김밥×2+라면'); // 조각마다 양
  assert.match(pick('토스트랑 커피'), /^토스트\+/); // 붙여 쓴 '랑'으로도 나눠요
  assert.equal(pick('아보카도 1/3컵'), '아보카도:50g'); // 분수는 나누지 않아요
  assert.equal(pick('사과 1개'), `사과:${N.findFood('사과').ea}g`); // '사과'의 '과'로 나누지 않아요
  assert.equal(pick('순대국밥'), '국밥'); // 음식 이름에 들어간 낱말은 따로 안 더해요
  assert.equal(pick('김치찌개 백반'), '김치찌개+공기밥');
  // 예전에 하나만 잡혀 저장된 끼니도 다시 열면 채워요
  const old = { id: 'x', date: '2026-12-01', meal: '아침', type: 'home', menu: '그릭요거트 1컵, 바나나 1개', dishes: [{ name: '요거트', amt: 1, auto: true }], nutr: { kcal: 150, c: 15, p: 10, f: 5 } };
  const patch = N.refreshMealNutr(old);
  assert.equal(patch.dishes.length, 2);
  assert.ok(patch.nutr.kcal > 150);
});

test('물·걸음: 한 잔 크기·목표, 기준을 넘은 걸음만 열량에, 걷기 운동과 겹치면 참고만', () => {
  freshUser();
  S.setPref('body', { weight: 70 });
  assert.deepEqual(N.dailyPref(), { cup: 250, goal: 8, stepBase: 5000 });
  assert.equal(N.waterSuggest({ weight: 70 }, 250), 8); // 70kg × 30ml = 2.1L ≈ 8잔
  assert.equal(N.stepKcal(10000, 70, 5000), 175); // 5,000보 넘은 만큼 × 70kg × 0.0005
  assert.equal(N.stepKcal(4000, 70, 5000), 0);
  const d = '2026-12-10';
  S.upsert('water', { id: S.waterId(d), date: d, ml: 1500 });
  S.upsert('steps', { id: S.stepsId(d), date: d, steps: 10000 });
  let x = N.dayNutr(d);
  assert.equal(x.water, 1500);
  assert.equal(x.burn, 175);
  assert.equal(x.steps.counted, true);
  S.upsert('workouts', { date: d, kind: '걷기', min: 40, km: 3, level: 2 });
  x = N.dayNutr(d);
  assert.equal(x.steps.counted, false); // 걷기 기록과 겹쳐요
  assert.equal(x.burn, N.burned(S.workouts()[0]));
  const r = N.rangeDaily('2026-12-01', '2026-12-31');
  assert.equal(r.waterDays, 1);
  assert.equal(r.waterGoalDays, 0); // 2L 목표에 못 미쳐요
  assert.equal(r.step10k, 1);
});

test('모자란 영양소 채우기: 냉장고 재료 추천에 남은 양을 함께 줘요', () => {
  freshUser();
  const lots = [{ name: '닭가슴살', kind: 'g', unit: '', left: 600, amount: 1000, age: 3 }];
  const out = N.gapFoods({ k: 'p', label: '단백질', need: 40, have: 0.1, want: 0.3 }, { lots, batches: [] });
  const f = out.find((x) => x.src === 'fridge');
  assert.ok(f, '냉장고 닭가슴살이 추천돼야 해요');
  assert.equal(f.left, '600g');
});
