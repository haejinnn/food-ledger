// 디자인 시안(A·B·C)에서 쓰는 계산: 달 비교, 시간순 기록, 빠른 기록, 냉장고 보관 장소·유통기한
import { meals, getSettings } from './store.js';
import { spendingEntries, addDays, parse, addMonths, sum, today } from './stats.js';

/** 지금 고른 디자인: '' 기본, 'a' 차분한 대시보드, 'b' 빠른 기록 타임라인, 'c' 사진·아이콘 일기 */
export const DESIGNS = [
  ['', '기본', '지금 쓰는 디자인'],
  ['a', 'A. 차분한 대시보드', '숫자를 크게, 지난달 대비와 3개월 흐름'],
  ['b', 'B. 빠른 기록 타임라인', '하루를 시간순으로, 자주 먹는 것 한 번에 기록'],
  ['c', 'C. 사진·아이콘 일기', '사진 타일, 냉장고 보관 장소와 유통기한'],
];
export const design = () => {
  const d = getSettings().design || '';
  return DESIGNS.some(([k]) => k === d) ? d : '';
};

// ---- A: 달 비교 ----
/** 그 달 1일부터 day일까지 쓴 돈 (날짜가 그 달보다 짧으면 마지막 날까지) */
export function spentUntil(month, day) {
  const last = `${month}-${String(day).padStart(2, '0')}`;
  return sum(spendingEntries(month).filter((e) => e.date <= last), (e) => e.amount);
}

/** 이번 달 지금까지와 지난달 같은 날까지 비교 */
export function monthCompare(t = today()) {
  const month = t.slice(0, 7);
  const day = Number(t.slice(8));
  const prev = addMonths(month, -1);
  const cur = spentUntil(month, day);
  const before = spentUntil(prev, day);
  return { month, prev, cur, before, diff: cur - before };
}

/** 최근 n달 합계 (오래된 달부터) */
export function monthTotals(endMonth, n = 4) {
  return Array.from({ length: n }, (_, i) => {
    const m = addMonths(endMonth, i - n + 1);
    return { month: m, total: sum(spendingEntries(m), (e) => e.amount) };
  });
}

/** 분류별로 지난달 같은 날까지보다 얼마나 늘었는지 (많이 늘어난 순) */
export function catDeltas(t = today()) {
  const month = t.slice(0, 7);
  const day = String(Number(t.slice(8))).padStart(2, '0');
  const prev = addMonths(month, -1);
  const by = (m) => {
    const o = {};
    for (const e of spendingEntries(m)) if (e.date <= `${m}-${day}`) o[e.cat] = (o[e.cat] || 0) + e.amount;
    return o;
  };
  const a = by(month);
  const b = by(prev);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .map((cat) => ({ cat, cur: a[cat] || 0, before: b[cat] || 0, diff: (a[cat] || 0) - (b[cat] || 0) }))
    .filter((x) => x.diff)
    .sort((x, y) => y.diff - x.diff);
}

// ---- B: 시간순 기록 · 빠른 기록 ----
const MEAL_TIME = { 아침: '08:00', 점심: '12:30', 간식: '15:30', 저녁: '18:30' };
const hhmm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** 끼니를 먹은 시간: 적어 둔 시간 → 그날 만든 시각 → 끼니별 보통 시간 */
export function mealTime(m) {
  if (/^\d{2}:\d{2}$/.test(m.time || '')) return m.time;
  if (m.createdAt) {
    const c = new Date(m.createdAt);
    const ymd = `${c.getFullYear()}-${String(c.getMonth() + 1).padStart(2, '0')}-${String(c.getDate()).padStart(2, '0')}`;
    if (ymd === m.date) return hhmm(c);
  }
  return MEAL_TIME[m.meal] || '12:00';
}
export const nowTime = () => hhmm(new Date());

/**
 * 빠른 기록 후보: 최근 60일 동안 자주(같으면 최근에) 먹은 메뉴. 메뉴와 종류가 같으면 하나로 봐요.
 * 만들어 둔 음식으로 먹은 끼니는 빼요(그건 남은 끼니에서 골라요).
 */
export function quickMeals(t = today(), limit = 6) {
  const from = addDays(t, -60);
  const groups = new Map();
  for (const m of meals()) {
    if (m.batchId || !(m.menu || '').trim() || m.date < from || m.date > t) continue;
    const key = `${m.menu.trim()}|${m.type}`;
    const g = groups.get(key) || { key, n: 0, last: null };
    g.n++;
    if (!g.last || m.date > g.last.date || (m.date === g.last.date && (m.createdAt || 0) > (g.last.createdAt || 0))) g.last = m;
    groups.set(key, g);
  }
  return [...groups.values()]
    .sort((a, b) => b.n - a.n || (a.last.date < b.last.date ? 1 : -1))
    .slice(0, limit)
    .map((g) => ({ ...g.last, count: g.n }));
}

// ---- C: 냉장고 보관 장소 · 유통기한 ----
export const LOCS = [
  ['fridge', '냉장'],
  ['freezer', '냉동'],
  ['room', '실온'],
];
const ROOM = /쌀|현미|잡곡|찹쌀|귀리|오트|밀가루|부침가루|파스타|국수|소면|라면|당면|감자|고구마|양파|마늘|생강|단호박|바나나|설탕|소금|간장|고추장|된장|식초|식용유|올리브|참기름|들기름|케첩|굴소스|꿀|올리고당|고춧가루|카레|짜장|통조림|캔|스팸|참치|김$|미역|다시마|멸치|시리얼|과자|라면/;
const FREEZE = /냉동|만두|아이스|얼음|돈까스|너겟|떡갈비/;
/** 이름으로 보관 장소 짐작 */
export function guessLoc(name) {
  const n = String(name || '');
  if (FREEZE.test(n)) return 'freezer';
  if (ROOM.test(n)) return 'room';
  return 'fridge';
}

// 산 날부터 대략 며칠 먹을 수 있는지 (흔한 재료 기준 대략값, 직접 고칠 수 있어요)
const SHELF = [
  [/생선|고등어|연어|오징어|새우|조개|굴|회$/, 2],
  [/닭|돼지|소고기|쇠고기|삼겹|목살|다짐|불고기|고기/, 3],
  [/두부|숙주|콩나물|상추|깻잎|버섯|시금치|부추/, 5],
  [/우유|요거트|요구르트|생크림/, 7],
  [/계란|달걀/, 21],
  [/치즈|버터|김치|햄|소시지|베이컨/, 30],
];
export function shelfDays(name, loc) {
  if (loc === 'freezer') return 90;
  const hit = SHELF.find(([re]) => re.test(String(name || '')));
  if (hit) return hit[1];
  return loc === 'room' ? 60 : 7;
}

/** 재료 한 줄의 보관 장소와 유통기한(적어 둔 값이 있으면 그것, 없으면 짐작), 남은 날 */
export function lotKeep(lot, t = today()) {
  const loc = lot.loc || guessLoc(lot.name);
  const exp = lot.exp || addDays(lot.date, shelfDays(lot.name, loc));
  const dleft = Math.round((parse(exp) - parse(t)) / 86400000);
  return { loc, exp, dleft, guessed: !lot.exp };
}

const EMOJI = [
  [/계란|달걀|메추리알/, '🥚'], [/우유|두유/, '🥛'], [/치즈/, '🧀'], [/요거트|요구르트/, '🥣'], [/두부/, '⬜'],
  [/양파/, '🧅'], [/마늘/, '🧄'], [/감자/, '🥔'], [/고구마/, '🍠'], [/당근/, '🥕'], [/토마토/, '🍅'], [/오이/, '🥒'],
  [/양배추|배추|상추|시금치|깻잎|케일|샐러드|부추|파$|대파|쪽파/, '🥬'], [/브로콜리/, '🥦'], [/버섯/, '🍄'], [/고추|파프리카|피망/, '🌶️'], [/옥수수/, '🌽'], [/가지/, '🍆'], [/아보카도/, '🥑'],
  [/사과/, '🍎'], [/바나나/, '🍌'], [/귤|오렌지|한라봉|천혜향/, '🍊'], [/딸기/, '🍓'], [/포도|샤인/, '🍇'], [/수박/, '🍉'], [/레몬/, '🍋'], [/복숭아/, '🍑'], [/블루베리/, '🫐'],
  [/닭/, '🍗'], [/돼지|삼겹|목살|베이컨|햄|스팸/, '🥓'], [/소고기|쇠고기|불고기|갈비|스테이크/, '🥩'], [/소시지/, '🌭'],
  [/생선|고등어|연어|참치|갈치|삼치/, '🐟'], [/새우/, '🦐'], [/오징어|낙지|문어|주꾸미/, '🦑'], [/조개|홍합|굴|바지락/, '🦪'],
  [/쌀|밥/, '🍚'], [/빵|식빵|베이글/, '🍞'], [/국수|면|파스타|라면/, '🍜'], [/떡/, '🍡'], [/김치/, '🥢'], [/만두/, '🥟'],
  [/기름|오일/, '🫒'], [/소금|설탕|간장|고추장|된장|소스|케첩|마요/, '🧂'], [/커피/, '☕'], [/콜라|사이다|주스/, '🥤'],
];
export function foodEmoji(name) {
  const hit = EMOJI.find(([re]) => re.test(String(name || '')));
  return hit ? hit[1] : '🥫';
}
