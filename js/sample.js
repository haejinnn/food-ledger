// 로컬에서 볼 때 쓰는 예시 기록
// - 주소가 localhost(127.0.0.1)일 때만, GitHub 동기화를 연결하지 않았을 때만 채워요
// - 하루에 한 번 오늘 날짜 기준으로 다시 깔아서, 홈·내역·냉장고·할 일·리포트가 늘 채워져 있어요
//   (그날 고치거나 지운 예시는 그날은 그대로, 다음 날 처음 열 때 다시 처음 모양으로)
// - 예시 기록의 id는 'sample-'로 시작하고, 동기화·백업 파일에는 넣지 않아요
import * as S from './store.js';
import * as T from './stats.js';
import * as N from './nutrition.js';

const KINDS = ['meals', 'purchases', 'batches', 'workouts', 'todos', 'water', 'steps'];

export const isLocalDev = (host = globalThis.location ? location.hostname : '') =>
  host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.localhost');
// 예시: id가 'sample-'로 시작하거나, 하루 한 줄 기록(물·걸음)처럼 id가 정해진 것은 sample 표시가 있는 것
export const isSample = (r) => !!r && ((typeof r.id === 'string' && r.id.startsWith('sample-')) || r.sample === true);

/** 동기화·백업에 넣을 기록: 예시 기록을 뺀 복사본 */
export function stripSamples(data) {
  if (!data) return data;
  const out = { ...data };
  for (const k of KINDS) if (Array.isArray(out[k])) out[k] = out[k].filter((r) => !isSample(r));
  return out;
}

const ing = (name, size, price, used) => ({ name, size, price, used });
const costOf = (list) => Math.round(T.sum(list, T.ingCost));

/**
 * 오늘 날짜 기준 예시 기록 한 벌 (지난 7일).
 * 끼니는 메뉴 이름으로 고른 음식·재료로 영양을 채워요. 만들어 둔 음식 끼니는 두 번째 단계에서(대량 조리가 들어간 뒤) 계산해요.
 */
export function buildSamples(today) {
  const day = (k) => T.addDays(today, -k);
  const at = (k, hm) => new Date(`${day(k)}T${hm}:00`).getTime();

  // 장보기 두 번: 5일 전 동네 마트, 4일 전 온라인
  const mart = [ing('양파', '1.5kg', 4980), ing('계란', '30구', 8900), ing('두부', '300g', 1500), ing('우유', '900ml', 2980), ing('대파', '1단', 2980), ing('바나나', '1송이', 3980)];
  const online = [ing('닭가슴살', '1kg', 12900), ing('감자', '1kg', 3980), ing('당근', '500g', 1980), ing('아보카도', '2개', 5980), ing('그릭요거트', '450g', 6900), ing('아몬드브리즈 프로틴', '190ml×24', 21700), ing('식빵', '1봉', 3500), ing('카레가루', '200g', 3200), ing('쌀', '4kg', 15900)];
  const purchases = [
    { id: 'sample-p-mart', date: day(5), category: 'grocery', store: '동네 마트', title: '', items: mart, amount: T.sum(mart, (x) => x.price) },
    { id: 'sample-p-online', date: day(4), category: 'grocery', store: '온라인 장보기', title: '', items: online, amount: T.sum(online, (x) => x.price) },
  ];

  // 만들어 둔 음식: 4일 전 닭가슴살 카레 6끼 (3끼 먹음)
  const curryIngs = [ing('닭가슴살', '1kg', 12900, 500), ing('감자', '1kg', 3980, 400), ing('당근', '500g', 1980, 200), ing('양파', '1.5kg', 4980, 300), ing('카레가루', '200g', 3200, 200), ing('쌀', '4kg', 15900, 600)];
  const curry = { id: 'sample-b-curry', date: day(4), menu: '닭가슴살 카레', kind: 'prep', ingredients: curryIngs, cost: costOf(curryIngs), servings: 6, storage: 'fridge', memo: '', closed: false };
  const cn = N.ingredientsNutr(curryIngs);
  if (cn.n) curry.nutr = cn.n;

  const meals = [];
  const meal = (k, slot, hm, o) => {
    const m = { id: `sample-m-${k}-${slot}`, date: day(k), meal: slot, time: hm, type: 'home', menu: '', cost: 0, createdAt: at(k, hm), ...o };
    if (!m.batchId && !(m.ingredients || []).length) {
      const dishes = N.autoDishes(m.menu);
      if (dishes.length) m.dishes = dishes;
    }
    meals.push(m);
  };
  const breakfasts = ['그릭요거트 1컵, 바나나 1개', '아몬드브리즈 프로틴 1팩, 바나나 1개', '계란 2개, 식빵 1개'];
  const outLunch = {
    1: { type: 'delivery', menu: '제육덮밥', cost: 9500, store: '동네 분식' },
    3: { type: 'dineout', menu: '김치찌개 백반', cost: 9000, store: '회사 앞 식당' },
    5: { type: 'store', menu: '참치김밥 2줄', cost: 7000, store: '편의점' },
    6: { type: 'delivery', menu: '마라탕', cost: 14000, store: '마라탕 가게' },
  };
  for (let k = 0; k <= 6; k++) {
    meal(k, '아침', '08:10', { menu: breakfasts[k % 3] });
    if (k <= 4 && k % 2 === 0) meal(k, '점심', '12:30', { menu: curry.menu, batchId: curry.id, cost: Math.round(curry.cost / curry.servings) });
    else if (outLunch[k]) meal(k, '점심', '12:40', outLunch[k]);
    if (k === 0) continue; // 오늘 저녁은 아직
    const dinner =
      k % 2
        ? { menu: '두부 계란 부침', ingredients: [ing('두부', '300g', 1500, 150), ing('계란', '30구', 8900, 2)] }
        : { menu: '닭가슴살 아보카도 샐러드', ingredients: [ing('닭가슴살', '1kg', 12900, 120), ing('아보카도', '2개', 5980, 0.5)] };
    if (k >= 5) dinner.ingredients = []; // 장보기 전날은 재료 없이
    meal(k, '저녁', '19:10', { ...dinner, cost: costOf(dinner.ingredients) });
    if (k === 2) meal(k, '간식', '15:20', { type: 'cafe', menu: '아이스 아메리카노', cost: 4500, store: '카페' });
  }

  const workouts = [
    { id: 'sample-w-0', date: day(0), kind: '걷기', min: 30, km: 2.4, level: 2 },
    { id: 'sample-w-1', date: day(1), kind: '헬스', min: 50, km: '', level: 2 },
    { id: 'sample-w-3', date: day(3), kind: '러닝', min: 30, km: 5, level: 3 },
  ].map((w) => ({ ...w, kcal: N.workoutKcal(w) }));

  const todos = [
    { id: 'sample-t-shop', kind: 'shop', title: '장보기', date: today, when: '', items: [{ name: '우유', done: false }, { name: '계란', done: true }, { name: '대파', done: false }, { name: '방울토마토', done: false }] },
    { id: 'sample-t-ready', kind: 'ready', title: '브로콜리 데치기', date: today, when: 'pm', items: [] },
    { id: 'sample-t-prep', kind: 'prep', title: '소고기 볶음밥 만들어 두기', date: T.addDays(today, 2), when: '', servings: 4, items: [{ name: '소고기 다짐육', done: false }, { name: '양파', done: false }, { name: '당근', done: false }] },
    { id: 'sample-t-etc', kind: 'etc', title: '냉장고 정리', date: '', when: '', items: [] },
    { id: 'sample-t-done', kind: 'ready', title: '양파 손질', date: day(1), when: 'pm', items: [], done: true, doneAt: at(1, '20:30') },
  ].map((t) => ({ createdAt: at(1, '09:00'), ...t }));

  // 물(250ml 잔)과 걸음: 하루 한 줄, 오늘은 하루 중간쯤
  const cupsByDay = [4, 7, 8, 6, 9, 5, 7];
  const stepsByDay = [5320, 11240, 7810, 9630, 12870, 4410, 8020];
  const water = cupsByDay.map((n, k) => ({ id: S.waterId(day(k)), date: day(k), ml: n * 250, sample: true }));
  const steps = stepsByDay.map((n, k) => ({ id: S.stepsId(day(k)), date: day(k), steps: n, src: k % 2 ? 'shortcut' : 'manual', sample: true }));

  return { purchases, batches: [curry], meals, workouts, todos, water, steps };
}

/** 하루에 한 번 예시 기록을 오늘 기준으로 다시 깔아요. 깐 기록 수(안 깔았으면 0) */
export function ensureSamples({ configured = false, host } = {}) {
  if (!isLocalDev(host) || configured) return 0;
  const st = S.getSettings();
  const today = T.today();
  if (st.samples === false || st.sampleDay === today) return 0;
  const set = buildSamples(today);
  const now = Date.now();
  const stamp = (r) => ({ createdAt: now, ...r, updatedAt: now });
  // 어제까지의 예시 중 오늘 한 벌에 없는 건 지워요
  const keep = new Set(KINDS.flatMap((k) => set[k].map((r) => r.id)));
  const gone = {};
  for (const k of KINDS) gone[k] = S.getData()[k].filter((r) => isSample(r) && !r.deleted && !keep.has(r.id)).map((r) => ({ id: r.id, deleted: true, updatedAt: now }));
  const prefs = S.getData().prefs;
  // 1) 장보기·만들어 둔 음식·운동·할 일 먼저, 2) 끼니(만들어 둔 음식의 영양을 쓰려고)
  // 물·걸음은 그날 진짜 기록(예시 표시 없음)이 있으면 건드리지 않아요
  const free = (kind) => set[kind].filter((r) => !S.getData()[kind].some((x) => x.id === r.id && !x.deleted && !isSample(x))).map(stamp);
  S.merge({ prefs, purchases: [...set.purchases.map(stamp), ...gone.purchases], batches: [...set.batches.map(stamp), ...gone.batches], workouts: [...set.workouts.map(stamp), ...gone.workouts], todos: [...set.todos.map(stamp), ...gone.todos], water: [...free('water'), ...gone.water], steps: [...free('steps'), ...gone.steps], meals: gone.meals }, 'silent');
  const meals = set.meals.map((m) => {
    const r = N.mealNutr(m);
    return stamp(r.n ? { ...m, nutr: r.n, nutrSrc: r.src } : m);
  });
  S.merge({ prefs, meals }, 'silent');
  S.setSettings({ sampleDay: today });
  return KINDS.reduce((n, k) => n + set[k].length, 0);
}
