// 영양(칼로리·탄단지)과 운동 계산
// 집밥은 재료와 쓴 양으로, 대량 조리는 한 끼 몫으로, 배달·외식은 고른 음식(1인분 기준)으로 추정합니다.
import { INGREDIENTS, DISHES } from './foods.js';
import { foods, getBatch, prefs, workouts } from './store.js';
import { parseSize, sum, mealsOn, mealsIn, addDays, daysInMonth, parse } from './stats.js';

const norm = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();
const r1 = (v) => Math.round((Number(v) || 0) * 10) / 10;

export const ZERO = () => ({ kcal: 0, c: 0, p: 0, f: 0 });
export const addN = (a, b, k = 1) => ({
  kcal: (a.kcal || 0) + (Number(b.kcal) || 0) * k,
  c: (a.c || 0) + (Number(b.c) || 0) * k,
  p: (a.p || 0) + (Number(b.p) || 0) * k,
  f: (a.f || 0) + (Number(b.f) || 0) * k,
});
export const roundN = (n) => (n ? { kcal: Math.round(n.kcal || 0), c: r1(n.c), p: r1(n.p), f: r1(n.f) } : null);
export const g = (v) => `${Math.round(Number(v) || 0)}g`;
export const kcalText = (v) => `${Math.round(Number(v) || 0).toLocaleString('ko-KR')}kcal`;
/** '약 520kcal · 탄 60 · 단 25 · 지 18' */
export const nutrText = (n, approx = true) =>
  n ? `${approx ? '약 ' : ''}${kcalText(n.kcal)} · 탄 ${Math.round(n.c)} · 단 ${Math.round(n.p)} · 지 ${Math.round(n.f)}` : '';

// ---- 음식 찾기 ----
// 이름이 같거나, 상품명 안에 표의 이름이 들어 있으면 가장 긴 것을 고릅니다 ('국산 깐마늘' → 마늘).
// 한 글자 이름(무, 파, 배…)은 끝에 붙은 경우만 인정해요 ('제주무' → 무, '파프리카' ≠ 파).
function matchIn(list, q) {
  for (const r of list) if (norm(r.name) === q || r.alias.some((a) => norm(a) === q)) return r;
  let best = null;
  let len = 0;
  for (const r of list)
    for (const n of [r.name, ...r.alias]) {
      const k = norm(n);
      if (k.length <= len) continue;
      if (k.length >= 2 ? q.includes(k) : q.endsWith(k)) {
        best = r;
        len = k.length;
      }
    }
  return best;
}

/** 재료 이름 → 영양 정보 (내가 적어 둔 것이 먼저) */
export function findFood(name) {
  const q = norm(name);
  if (!q) return null;
  const mine = foods().find((x) => norm(x.name) === q);
  if (mine) return { ...mine, kind: 'custom' };
  return matchIn(INGREDIENTS, q);
}

export const getDish = (name) => DISHES.find((d) => d.name === name) || null;

/** 메뉴 이름으로 음식 추천: '김치찌개 백반' → 김치찌개, 공기밥 … */
export function suggestDishes(menu, limit = 4) {
  const q = norm(menu);
  if (!q) return [];
  const scored = [];
  for (const d of DISHES) {
    let s = 0;
    for (const n of [d.name, ...d.alias]) {
      const k = norm(n);
      if (k === q) s = Math.max(s, 100);
      else if (k.length >= 2 && q.includes(k)) s = Math.max(s, 50 + k.length);
      else if (q.length >= 2 && k.includes(q)) s = Math.max(s, 20 - k.length / 10);
    }
    if (s) scored.push([s, d]);
  }
  return scored
    .sort((a, b) => b[0] - a[0])
    .slice(0, limit)
    .map((x) => x[1]);
}

export function searchDishes(text, limit = 8) {
  const q = norm(text);
  if (!q) return [];
  return DISHES.filter((d) => [d.name, ...d.alias].some((n) => norm(n).includes(q))).slice(0, limit);
}

// ---- 재료 · 끼니 영양 ----
/** 재료 한 줄의 영양. 양을 알 수 없거나 표에 없으면 null */
export function ingNutr(it) {
  const food = findFood(it.name);
  if (!food) return null;
  const s = parseSize(it.size);
  if (!s) return null;
  const used = Number(it.used) || 0;
  const portion = Number(it.portion) || 1;
  const amount = used > 0 ? used : s.amount * portion;
  if (food.kind === 'custom') {
    if (food.per === 'ea') return s.kind === 'ea' ? addN(ZERO(), food, amount) : null;
    return s.kind === 'ea' ? null : addN(ZERO(), food, amount / 100);
  }
  if (s.kind === 'ea') return food.ea ? addN(ZERO(), food, (amount * food.ea) / 100) : null;
  return addN(ZERO(), food, amount / 100);
}

/** 재료 목록 합계와, 계산하지 못한 재료 이름들 */
export function ingredientsNutr(list) {
  let n = null;
  const unknown = [];
  for (const it of list || []) {
    const name = (it.name || '').trim();
    if (!name) continue;
    const x = ingNutr(it);
    if (x) n = addN(n || ZERO(), x);
    else unknown.push({ name, size: it.size || '', why: findFood(name) ? 'qty' : 'food' });
  }
  return { n: roundN(n), unknown };
}

/**
 * 끼니 한 번의 영양: 직접 적은 값 > (대량 조리 한 끼 몫 또는 재료 합계) + 고른 음식
 * @returns {{n: object|null, src: string, unknown: Array}}
 */
export function mealNutr(d) {
  const m = d.nutrManual;
  if (m && Number(m.kcal) > 0) return { n: roundN(m), src: 'manual', unknown: [] };
  let n = null;
  let unknown = [];
  let src = '';
  if (d.batchId) {
    const b = getBatch(d.batchId);
    if (b && b.nutr) {
      n = addN(ZERO(), b.nutr, 1 / Math.max(1, Number(b.servings) || 1));
      src = 'batch';
    }
  } else if (d.type === 'home') {
    const r = ingredientsNutr(d.ingredients);
    unknown = r.unknown;
    if (r.n) {
      n = r.n;
      src = 'ing';
    }
  }
  for (const x of d.dishes || []) {
    const dish = getDish(x.name);
    if (!dish) continue;
    n = addN(n || ZERO(), dish, Number(x.amt) || 1);
    src = src || 'dish';
  }
  return { n: roundN(n), src, unknown };
}

// ---- 몸 · 목표 ----
export const ACTIVITY = [
  [1.2, '거의 앉아 있어요'],
  [1.375, '가볍게 (주 1~3회 운동)'],
  [1.55, '보통 (주 3~5회)'],
  [1.725, '많이 (거의 매일)'],
];
export const RATIOS = [
  ['50:20:30', '균형'],
  ['40:30:30', '고단백'],
  ['30:30:40', '저탄수'],
];
export const GOAL_MODES = [
  ['keep', '유지', 0],
  ['lose', '감량', -400],
  ['gain', '증량', 300],
];

export const body = () => prefs().body || {};
export const targetPref = () => prefs().target || {};

/** 몸무게·키·나이로 하루 권장 열량을 추정합니다 (Mifflin-St Jeor × 활동량) */
export function suggestKcal(b = body(), mode = targetPref().mode) {
  const w = Number(b.weight);
  const h = Number(b.height);
  const a = Number(b.age);
  if (!w || !h || !a) return 0;
  const bmr = 10 * w + 6.25 * h - 5 * a + (b.sex === 'm' ? 5 : b.sex === 'f' ? -161 : -78);
  const add = (GOAL_MODES.find((x) => x[0] === mode) || GOAL_MODES[0])[2];
  return Math.round((bmr * (Number(b.activity) || 1.375) + add) / 50) * 50;
}

/** 하루 목표 (열량과 탄단지 g). 정하지 않았으면 null */
export function target() {
  const t = targetPref();
  const kcal = Number(t.kcal) || suggestKcal();
  if (!kcal) return null;
  const ratio = (t.ratio || RATIOS[0][0]).split(':').map(Number);
  return { kcal, c: (kcal * ratio[0]) / 400, p: (kcal * ratio[1]) / 400, f: (kcal * ratio[2]) / 900, ratio, auto: !Number(t.kcal) };
}

// ---- 운동 ----
// 강도별 MET (가볍게 · 보통 · 힘들게). 소모 열량 = MET × 몸무게(kg) × 시간(h)
export const WORKOUTS = [
  ['걷기', [2.8, 3.5, 5], true],
  ['러닝', [7, 9.8, 11.5], true],
  ['헬스', [3.5, 5, 6]],
  ['자전거', [4, 6.8, 10], true],
  ['수영', [5.8, 8.3, 10]],
  ['요가·필라테스', [2.5, 3, 4]],
  ['홈트', [3.5, 5, 8]],
  ['등산', [5.3, 6.5, 8], true],
  ['줄넘기', [8.8, 11.8, 12.3]],
  ['기타', [3, 4.5, 6.5]],
];
export const LEVELS = ['가볍게', '보통', '힘들게'];
export const hasDistance = (kind) => !!(WORKOUTS.find((x) => x[0] === kind) || [])[2];
export const workoutName = (w) => (w.kind === '기타' ? (w.name || '').trim() || '운동' : w.kind);

export function workoutKcal(w, weight = Number(body().weight)) {
  if (!weight) return 0;
  const k = WORKOUTS.find((x) => x[0] === w.kind) || WORKOUTS[WORKOUTS.length - 1];
  const met = k[1][Math.min(2, Math.max(0, (Number(w.level) || 2) - 1))];
  return Math.round((met * weight * (Number(w.min) || 0)) / 60);
}
/** 직접 적은 값이 있으면 그것, 아니면 지금 몸무게로 계산 */
export const burned = (w) => (w.kcalManual ? Number(w.kcal) || 0 : workoutKcal(w) || Number(w.kcal) || 0);

export const workoutsOn = (date) => workouts().filter((w) => w.date === date).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
export const workoutsIn = (month) => workouts().filter((w) => (w.date || '').startsWith(month));

/** 페이스: 30분 5km → 6'00"/km */
export function pace(w) {
  const km = Number(w.km);
  const min = Number(w.min);
  if (!km || !min || !['러닝', '걷기'].includes(w.kind)) return '';
  // 초까지 반올림한 뒤 분·초로 나눠요 (5분 59.9초가 5'60"이 되지 않게)
  const sec = Math.round((min / km) * 60);
  return `${Math.floor(sec / 60)}'${String(sec % 60).padStart(2, '0')}"/km`;
}

// ---- 하루 · 한 주 · 한 달 ----
export function dayNutr(date) {
  const list = mealsOn(date);
  let n = ZERO();
  let known = 0;
  for (const m of list)
    if (m.nutr) {
      n = addN(n, m.nutr);
      known++;
    }
  const ws = workoutsOn(date);
  return { n: roundN(n), known, missing: list.length - known, count: list.length, burn: sum(ws, burned), workouts: ws };
}

function weeksOf(month) {
  const weeks = [];
  const dim = daysInMonth(month);
  for (let day = 1; day <= dim; day++) {
    const date = `${month}-${String(day).padStart(2, '0')}`;
    if (day === 1 || parse(date).getDay() === 1) weeks.push({ label: `${weeks.length + 1}주`, start: date, min: 0, kcal: 0, n: 0 });
    weeks[weeks.length - 1].end = date;
  }
  return weeks;
}

const GROUPS = [
  ['home', '집밥', (m) => m.type === 'home'],
  ['delivery', '배달', (m) => m.type === 'delivery'],
  ['dineout', '외식', (m) => m.type === 'dineout'],
  ['etc', '편의점·카페', (m) => m.type === 'store' || m.type === 'cafe'],
];

export function monthNutr(month) {
  const list = mealsIn(month);
  const byDay = new Map();
  for (const m of list) {
    if (!m.nutr) continue;
    byDay.set(m.date, addN(byDay.get(m.date) || ZERO(), m.nutr));
  }
  const days = [...byDay.values()];
  const tot = days.reduce((a, x) => addN(a, x), ZERO());
  const nd = days.length;
  const avg = nd ? roundN({ kcal: tot.kcal / nd, c: tot.c / nd, p: tot.p / nd, f: tot.f / nd }) : null;
  const energy = tot.c * 4 + tot.p * 4 + tot.f * 9;
  const share = energy ? [(tot.c * 4) / energy, (tot.p * 4) / energy, (tot.f * 9) / energy].map((x) => Math.round(x * 100)) : null;
  const t = target();
  const proteinDays = t ? days.filter((x) => x.p >= t.p * 0.9).length : 0;
  const cost = GROUPS.map(([k, label, fn]) => {
    const ms = list.filter((m) => fn(m) && m.nutr && Number(m.cost) > 0);
    const c = sum(ms, (m) => m.cost);
    const p = sum(ms, (m) => m.nutr.p);
    const kcal = sum(ms, (m) => m.nutr.kcal);
    return { k, label, n: ms.length, per10p: p ? (c / p) * 10 : 0, per1000: kcal ? (c / kcal) * 1000 : 0 };
  }).filter((x) => x.n);
  return { days: nd, avg, share, proteinDays, known: list.filter((m) => m.nutr).length, count: list.length, cost, target: t };
}

export function monthWorkouts(month) {
  const list = workoutsIn(month);
  const weeks = weeksOf(month);
  const kinds = {};
  for (const w of list) {
    const wk = weeks.find((x) => w.date >= x.start && w.date <= x.end);
    if (wk) {
      wk.min += Number(w.min) || 0;
      wk.kcal += burned(w);
      wk.n++;
    }
    const name = workoutName(w);
    kinds[name] = (kinds[name] || 0) + 1;
  }
  return {
    count: list.length,
    days: new Set(list.map((w) => w.date)).size,
    min: sum(list, (w) => w.min),
    kcal: sum(list, burned),
    km: sum(list, (w) => w.km),
    weeks,
    kinds: Object.entries(kinds).sort((a, b) => b[1] - a[1]),
  };
}

/** 인스타 카드용 한 주 요약 */
export function weekHealth(ws) {
  let tot = ZERO();
  let days = 0;
  let min = 0;
  let count = 0;
  for (let i = 0; i < 7; i++) {
    const date = addDays(ws, i);
    const ms = mealsOn(date).filter((m) => m.inCard !== false && m.nutr);
    if (ms.length) {
      days++;
      for (const m of ms) tot = addN(tot, m.nutr);
    }
    for (const w of workoutsOn(date)) {
      min += Number(w.min) || 0;
      count++;
    }
  }
  return { kcal: days ? tot.kcal / days : 0, p: days ? tot.p / days : 0, days, min, count };
}

/** 기간 요약 (홈 화면용): 기록한 날 기준 하루 평균 영양, 운동 시간·횟수·소모 열량 */
export function rangeHealth(start, end) {
  let tot = ZERO();
  const days = new Set();
  let min = 0;
  let count = 0;
  let kcal = 0;
  for (let date = start; date <= end; date = addDays(date, 1)) {
    for (const m of mealsOn(date))
      if (m.nutr) {
        tot = addN(tot, m.nutr);
        days.add(date);
      }
    for (const w of workoutsOn(date)) {
      min += Number(w.min) || 0;
      kcal += burned(w);
      count++;
    }
  }
  const n = days.size;
  return { avg: n ? roundN({ kcal: tot.kcal / n, c: tot.c / n, p: tot.p / n, f: tot.f / n }) : null, days: n, min, count, kcal };
}
