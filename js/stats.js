// 날짜 계산과 통계
import { meals, purchases, batches, MEALS, TYPES, CATS, TYPE_TO_CAT } from './store.js';

export const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const pad = (n) => String(n).padStart(2, '0');

export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d || 1);
};
export const today = () => ymd(new Date());
export const addDays = (s, n) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
export const weekStart = (s) => {
  const d = parse(s);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return ymd(d);
};
export const addMonths = (month, n) => {
  const d = parse(month + '-01');
  d.setMonth(d.getMonth() + n);
  return ymd(d).slice(0, 7);
};
export const daysInMonth = (month) => {
  const d = parse(month + '-01');
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
};
export const monthLabel = (month) => `${Number(month.slice(5, 7))}월`;
export const monthLongLabel = (month) => `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`;
export const dayLabel = (s) => {
  const d = parse(s);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일`;
};
export const shortDay = (s) => {
  const d = parse(s);
  return `${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${DOW[d.getDay()]}`;
};
export function isoWeek(s) {
  const d = parse(s);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const jan4 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d - jan4) / 86400000 - 3 + ((jan4.getDay() + 6) % 7)) / 7);
}

export const won = (n) => '₩' + Math.round(n || 0).toLocaleString('ko-KR');
export const sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);

const mealOrder = (m) => {
  const i = MEALS.indexOf(m.meal);
  return i < 0 ? 9 : i;
};

export function mealsOn(date) {
  return meals()
    .filter((m) => m.date === date)
    .sort((a, b) => mealOrder(a) - mealOrder(b) || (a.createdAt || 0) - (b.createdAt || 0));
}

/** 먹은 시간(HH:MM)으로 끼니 짐작: 10:30 전 아침 · 14:30 전 점심 · 17:00 전 간식 · 21:00 전 저녁 · 그 밖은 간식 */
export function mealFromTime(hm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hm || '');
  if (!m) return '';
  const t = Number(m[1]) * 60 + Number(m[2]);
  if (t < 5 * 60) return '간식';
  if (t < 10 * 60 + 30) return '아침';
  if (t < 14 * 60 + 30) return '점심';
  if (t < 17 * 60) return '간식';
  if (t < 21 * 60) return '저녁';
  return '간식';
}

/** 적어 둔 먹은 시간 (없으면 '') */
export const mealClock = (m) => (/^\d{2}:\d{2}$/.test((m && m.time) || '') ? m.time : '');

/**
 * 하루 끼니를 아침 · 점심 · 저녁 · 간식으로 묶어요. 묶음 안은 먹은 시간 순 (시간이 없으면 기록한 순).
 * always에 넣은 끼니는 비어 있어도 묶음을 만들어요.
 * @returns {Array<{meal: string, items: Array, kcal: number, cost: number}>}
 */
export function mealSlots(list, { always = [] } = {}) {
  const ORDER = ['아침', '점심', '저녁', '간식'];
  const slotOf = (m) => (ORDER.includes(m.meal) ? m.meal : '간식');
  return ORDER.map((meal) => {
    const items = list
      .filter((m) => slotOf(m) === meal)
      .sort((a, b) => {
        const ta = mealClock(a);
        const tb = mealClock(b);
        if (ta && tb && ta !== tb) return ta < tb ? -1 : 1;
        return (a.createdAt || 0) - (b.createdAt || 0);
      });
    return { meal, items, kcal: Math.round(sum(items, (m) => (m.nutr ? m.nutr.kcal : 0))), cost: sum(items, (m) => Number(m.cost) || 0) };
  }).filter((g) => g.items.length || always.includes(g.meal));
}

/**
 * 그 끼니(아침·점심·저녁·간식)에 자주 먹은 메뉴: 최근 days일 동안 limit번 이상, 많이 먹은 순(같으면 최근 순).
 * 메뉴와 종류가 같으면 하나로 보고, 만들어 둔 음식으로 먹은 끼니는 빼요. 가장 최근 기록에 count를 붙여 돌려줘요.
 */
export function slotFavorites(all, meal, { today: t, days = 60, min = 2, limit = 3 } = {}) {
  const from = addDays(t, -days);
  const groups = new Map();
  for (const m of all) {
    if (m.deleted || m.batchId || m.meal !== meal || !(m.menu || '').trim() || m.date < from || m.date > t) continue;
    const key = `${m.menu.trim()}|${m.type}`;
    const g = groups.get(key) || { n: 0, last: null };
    g.n++;
    if (!g.last || m.date > g.last.date || (m.date === g.last.date && (m.createdAt || 0) > (g.last.createdAt || 0))) g.last = m;
    groups.set(key, g);
  }
  return [...groups.values()]
    .filter((g) => g.n >= min)
    .sort((a, b) => b.n - a.n || (a.last.date < b.last.date ? 1 : -1))
    .slice(0, limit)
    .map((g) => ({ ...g.last, count: g.n }));
}

const SLOT_ORDER = ['아침', '점심', '저녁', '간식'];
const OUTSIDE = new Set(['delivery', 'dineout', 'store', 'cafe']);
const toMin = (hm) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
const toHm = (v) => `${String(Math.floor(v / 60) % 24).padStart(2, '0')}:${String(Math.round(v % 60)).padStart(2, '0')}`;
const menuKey = (m) => String(m || '').replace(/\s+/g, '').toLowerCase();

/**
 * 한 달(또는 아무 기간) 끼니 패턴: 끼니별 횟수·평균 시간·금액·밖에서 쓴 돈, 아침 거른 날, 밤 9시 이후 먹은 횟수.
 * 아침 거른 날은 점심이나 저녁을 기록한 날 중 아침 기록이 없는 날로 세요 (기록을 안 한 날은 빼요).
 */
export function mealPattern(list) {
  const ms = list.filter((m) => !m.deleted);
  const total = sum(ms, (m) => m.cost);
  const slots = SLOT_ORDER.map((meal) => {
    const its = ms.filter((m) => (SLOT_ORDER.includes(m.meal) ? m.meal : '간식') === meal);
    const times = its.map(mealClock).filter(Boolean).map(toMin);
    const cost = sum(its, (m) => m.cost);
    const outside = sum(its.filter((m) => OUTSIDE.has(m.type)), (m) => m.cost);
    return {
      meal,
      n: its.length,
      cost,
      avg: its.length ? cost / its.length : 0,
      share: total ? cost / total : 0,
      outside,
      avgTime: times.length ? toHm(times.reduce((a, b) => a + b, 0) / times.length) : '',
      timed: times.length,
    };
  });
  const days = new Map();
  for (const m of ms) {
    const d = days.get(m.date) || new Set();
    d.add(m.meal);
    days.set(m.date, d);
  }
  const loggedDays = [...days.values()].filter((d) => d.has('점심') || d.has('저녁'));
  const skipBreakfast = loggedDays.filter((d) => !d.has('아침')).length;
  const late = ms.filter((m) => {
    const t = mealClock(m);
    return t && (t >= '21:00' || t < '05:00');
  }).length;
  const timed = ms.filter((m) => mealClock(m)).length;
  const top = [...slots].sort((a, b) => b.outside - a.outside)[0];
  return { total, slots, skipBreakfast, loggedDays: loggedDays.length, late, timed, topOutside: top && top.outside ? top : null };
}

/**
 * 최근 days일(오늘 포함) 중 min일 이상 먹은 같은 메뉴 (카페 음료는 빼요). 많이 먹은 순.
 * 만들어 둔 음식으로 먹은 끼니도 세요.
 */
export function repeatMenus(all, t, { days = 4, min = 3 } = {}) {
  const from = addDays(t, -(days - 1));
  const groups = new Map();
  for (const m of all) {
    if (m.deleted || m.type === 'cafe' || m.date < from || m.date > t) continue;
    const key = menuKey(m.menu);
    if (key.length < 2) continue;
    const g = groups.get(key) || { menu: m.menu.trim(), dates: new Set() };
    g.dates.add(m.date);
    groups.set(key, g);
  }
  return [...groups.values()]
    .filter((g) => g.dates.size >= min)
    .map((g) => ({ menu: g.menu, days: g.dates.size }))
    .sort((a, b) => b.days - a.days || a.menu.localeCompare(b.menu, 'ko'));
}

/** 자주 먹었지만(최근 days일 동안 min번 이상) 요즘(recent일) 안 먹은 메뉴. 카페·만들어 둔 음식은 빼요. */
export function missedFavorites(all, t, { recent = 4, days = 60, min = 2, limit = 3, except = [] } = {}) {
  const from = addDays(t, -days);
  const since = addDays(t, -(recent - 1));
  const skip = new Set(except.map(menuKey));
  const groups = new Map();
  for (const m of all) {
    if (m.deleted || m.batchId || m.type === 'cafe' || m.date < from || m.date > t) continue;
    const key = menuKey(m.menu);
    if (key.length < 2 || skip.has(key)) continue;
    const g = groups.get(key) || { n: 0, last: null };
    g.n++;
    if (!g.last || m.date > g.last.date) g.last = m;
    groups.set(key, g);
  }
  return [...groups.values()]
    .filter((g) => g.n >= min && g.last.date < since)
    .sort((a, b) => b.n - a.n || (a.last.date < b.last.date ? 1 : -1))
    .slice(0, limit)
    .map((g) => ({ ...g.last, count: g.n }));
}

export function mealsIn(month) {
  return meals().filter((m) => (m.date || '').startsWith(month));
}

// 가계부 지출 = 구매 내역 + (집밥이 아닌) 끼니 기록의 결제 금액
export function spendingEntries(month) {
  const out = [];
  for (const p of purchases()) {
    if (p.stock || !(p.date || '').startsWith(month)) continue; // 원래 있던 재료는 지출이 아니에요
    out.push({ kind: 'purchase', id: p.id, date: p.date, cat: CATS[p.category] ? p.category : 'etc', amount: Number(p.amount) || 0, rec: p });
  }
  for (const m of meals()) {
    if (!(m.date || '').startsWith(month) || m.type === 'home') continue;
    const amount = Number(m.cost) || 0;
    if (!amount) continue;
    out.push({ kind: 'meal', id: m.id, date: m.date, cat: TYPE_TO_CAT[m.type] || 'etc', amount, rec: m });
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.rec.createdAt || 0) - (a.rec.createdAt || 0)));
}

export function monthSpending(month) {
  const entries = spendingEntries(month);
  const byCat = Object.fromEntries(Object.keys(CATS).map((k) => [k, 0]));
  for (const e of entries) byCat[e.cat] += e.amount;
  return { entries, byCat, total: sum(entries, (e) => e.amount), count: entries.length };
}

/**
 * 오늘의 한 줄 요약에 쓸 값: 끼니 수, 쓴 돈, '배달 = 집밥 몇 끼', 하루 예산
 * - 하루 예산 = (한 달 예산 − 어제까지 쓴 돈) ÷ 오늘 포함 남은 날
 * - 배달 비교는 이번 달 집밥 1끼 평균 원가(homeAvg)로 나눠요
 * @returns {{ kind: 'none'|'delivery'|'home'|'mixed', count, home, delivery, delivCost, ratio, spend, perDay }}
 */
export function dayLine(date, { homeAvg = 0, budget = 0 } = {}) {
  const list = mealsOn(date);
  const month = date.slice(0, 7);
  const entries = spendingEntries(month);
  const spend = sum(entries.filter((e) => e.date === date), (e) => e.amount);
  const before = sum(entries.filter((e) => e.date < date), (e) => e.amount);
  const left = daysInMonth(month) - Number(date.slice(8)) + 1;
  const perDay = budget ? Math.max(0, budget - before) / left : 0;
  const deliv = list.filter((m) => m.type === 'delivery');
  const delivCost = sum(deliv, (m) => m.cost);
  const home = list.filter((m) => m.type === 'home').length;
  const ratio = homeAvg > 0 && delivCost > 0 ? delivCost / homeAvg : 0;
  const kind = !list.length && !spend ? 'none' : ratio ? 'delivery' : list.length && home === list.length ? 'home' : 'mixed';
  return { kind, count: list.length, home, delivery: deliv.length, delivCost, ratio, spend, perDay };
}

// 월간 리포트: 주(월요일 시작)별 지출
export function weeklySpending(month) {
  const entries = spendingEntries(month);
  const dim = daysInMonth(month);
  const weeks = [];
  for (let day = 1; day <= dim; day++) {
    const date = `${month}-${pad(day)}`;
    if (day === 1 || parse(date).getDay() === 1) weeks.push({ label: `${weeks.length + 1}주`, start: date, total: 0 });
    weeks[weeks.length - 1].end = date;
  }
  for (const e of entries) {
    const w = weeks.find((w) => e.date >= w.start && e.date <= w.end);
    if (w) w.total += e.amount;
  }
  return weeks;
}

export function mealStats(list) {
  const count = list.length;
  const total = sum(list, (m) => m.cost);
  const home = list.filter((m) => m.type === 'home');
  const delivery = list.filter((m) => m.type === 'delivery');
  const priced = list.filter((m) => Number(m.cost) > 0).sort((a, b) => a.cost - b.cost);
  return {
    count,
    total,
    avg: count ? total / count : 0,
    homeCount: home.length,
    homeAvg: home.length ? sum(home, (m) => m.cost) / home.length : 0,
    homeRatio: count ? home.length / count : 0,
    deliveryCount: delivery.length,
    deliveryAvg: delivery.length ? sum(delivery, (m) => m.cost) / delivery.length : 0,
    cheapest: priced[0] || null,
    priciest: priced[priced.length - 1] || null,
  };
}

// 인스타 주간 영수증 카드 데이터
export function weekCard(ws) {
  const typeOrder = ['home', 'dineout', 'delivery', 'cafe', 'store'];
  const days = [];
  let all = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(ws, i);
    const list = mealsOn(date).filter((m) => m.inCard !== false);
    all = all.concat(list);
    const counts = {};
    for (const m of list) counts[m.type] = (counts[m.type] || 0) + 1;
    days.push({
      date,
      label: shortDay(date),
      detail: typeOrder.filter((t) => counts[t]).map((t) => `${TYPES[t].label} ${counts[t]}`).join(' · '),
      total: sum(list, (m) => m.cost),
      hasDelivery: !!counts.delivery,
      count: list.length,
    });
  }
  return { start: ws, end: addDays(ws, 6), week: isoWeek(ws), days, ...mealStats(all) };
}

// 용량·개수 글자(500g, 1.5kg, 1L×2, 6입, 10개)를 해석합니다.
export function parseSize(size) {
  const t = String(size || '').replace(/\s+/g, '').replace(/,/g, '').toLowerCase();
  if (!t) return null;
  // '355ml×24입', '500ml*6캔', '1.5L x 2병', '10개입x2'처럼 뒤에 붙은 묶음 수
  const mul = t.match(/[x×*](\d+)[^\d]{0,3}$/);
  const k = mul ? Number(mul[1]) || 1 : 1;
  const body = mul ? t.slice(0, mul.index) : t;
  let m = body.match(/(\d+(?:\.\d+)?)(kg|g|ml|l)/);
  if (m) {
    const v = parseFloat(m[1]);
    if (m[2] === 'kg') return { kind: 'g', amount: v * 1000 * k };
    if (m[2] === 'g') return { kind: 'g', amount: v * k };
    if (m[2] === 'l') return { kind: 'ml', amount: v * 1000 * k };
    return { kind: 'ml', amount: v * k };
  }
  // 0.5개, 1/2개 같은 소수·분수도 읽어요
  m = body.match(/(\d+(?:\.\d+)?(?:\/\d+)?)(개입|입|개|구|매|봉|팩|알|마리|장|단|인분|캔|병|묶음|컵|포|통|모|송이|줄|망)/);
  if (m) {
    const [a, b] = m[1].split('/');
    const n = b ? Number(a) / Number(b) : Number(a);
    if (!(n > 0)) return null;
    return { kind: 'ea', amount: n * k, unit: ['개입', '입', '구', '알'].includes(m[2]) ? '개' : m[2] };
  }
  return null;
}

/** 가격과 용량으로 '100g당 399원' 같은 단가 글자를 만듭니다 */
export function unitPrice(price, size) {
  const s = parseSize(size);
  const p = Number(price) || 0;
  if (!s || !s.amount || !p) return '';
  if (s.kind === 'g') return `100g당 ${won((p / s.amount) * 100)}`;
  if (s.kind === 'ml') return `100ml당 ${won((p / s.amount) * 100)}`;
  return `${s.unit}당 ${won(p / s.amount)}`;
}

/** 재료 한 줄의 원가: 쓴 양(g·ml·개)을 적었으면 단가로, 아니면 산 가격 × 비율로 */
export function ingCost(it) {
  const price = Number(it.price) || 0;
  const s = parseSize(it.size);
  const used = Number(it.used) || 0;
  if (s && s.amount && used > 0) return (price * used) / s.amount;
  return price * (Number(it.portion) || 1);
}

/** 구매 기록에 적힌 품목들 (최근 산 것부터, 같은 이름·용량은 한 번만) */
export function purchasedItems() {
  const seen = new Map();
  const list = [...purchases()].sort((a, b) => (a.date === b.date ? (b.updatedAt || 0) - (a.updatedAt || 0) : a.date < b.date ? 1 : -1));
  for (const p of list)
    for (const it of p.items || []) {
      const name = (it.name || '').trim();
      if (!name) continue;
      const key = `${name}|${it.size || ''}`;
      const price = Number(it.price) || 0;
      // 가격 없이 등록한 '원래 있던 재료'가 실제로 산 가격을 가리지 않게, 가격이 있는 기록을 먼저 써요
      const prev = seen.get(key);
      if (!prev || (!prev.price && price)) seen.set(key, { name, size: it.size || '', price, date: p.date, store: p.store || '' });
    }
  return [...seen.values()];
}

/**
 * 재료 고르기 목록: 냉장고에 남은 재료를 먼저(오래된 순, 남은 양과 함께), 그다음 산 적 있는 다른 품목.
 * 같은 이름·용량을 여러 번 샀으면 남은 양을 합쳐요. exceptId: 지금 고치는 기록 (그 기록이 쓴 양은 남은 양에서 빼지 않아요)
 * @returns {{ name, size, price, date, store, left?, amount?, kind?, unit?, age?, partial? }[]} partial: 일부를 쓰고 남았을 때
 */
export function pickableItems({ exceptId = null } = {}) {
  const stock = new Map();
  for (const l of pantryAll({ exceptId })) {
    if (!(l.left > l.amount * 0.001)) continue;
    const key = `${l.name}|${l.size}`;
    const cur = stock.get(key) || { left: 0, amount: 0, age: 0, kind: l.kind, unit: l.unit };
    cur.left += l.left;
    cur.amount += l.amount;
    cur.age = Math.max(cur.age, l.age);
    stock.set(key, cur);
  }
  const have = [];
  const rest = [];
  for (const x of purchasedItems()) {
    const s = stock.get(`${x.name}|${x.size}`);
    if (!s) rest.push(x);
    else have.push({ ...x, ...s, partial: s.kind !== 'pt' && s.left < s.amount * 0.999 });
  }
  return [...have.sort((a, b) => b.age - a.age || a.name.localeCompare(b.name, 'ko')), ...rest];
}

// 단가 숫자: g·ml는 100당, 개수는 1개당
function unitValue(price, size) {
  const s = parseSize(size);
  const p = Number(price) || 0;
  if (!s || !s.amount || !p) return null;
  return { kind: s.kind === 'ea' ? `ea:${s.unit}` : s.kind, v: s.kind === 'ea' ? p / s.amount : (p / s.amount) * 100, unit: s.kind === 'g' ? '100g' : s.kind === 'ml' ? '100ml' : s.unit };
}

/** 품목별 가격 비교: 같은 이름끼리 묶어 구매처·시기별 단가를 봅니다 */
export function priceBook() {
  const groups = new Map();
  for (const p of purchases().filter((x) => !x.stock))
    for (const [i, it] of (p.items || []).entries()) {
      const name = (it.name || '').trim();
      if (!name || !Number(it.price)) continue;
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push({ date: p.date, store: (p.store || '').trim() || '구매처 없음', size: it.size || '', price: Number(it.price), u: unitValue(it.price, it.size), pid: p.id, i });
    }
  const out = [];
  for (const [name, list] of groups) {
    list.sort((a, b) => (a.date < b.date ? 1 : -1));
    // 가장 많이 쓴 단위끼리만 비교해요 (g와 개는 비교할 수 없으니까)
    const kinds = {};
    for (const e of list) if (e.u) kinds[e.u.kind] = (kinds[e.u.kind] || 0) + 1;
    const kind = Object.keys(kinds).sort((a, b) => kinds[b] - kinds[a])[0] || null;
    const comp = kind ? list.filter((e) => e.u && e.u.kind === kind) : [];
    const min = comp.length ? comp.reduce((a, b) => (b.u.v < a.u.v ? b : a)) : null;
    const byStore = {};
    for (const e of comp) {
      const s = (byStore[e.store] = byStore[e.store] || { store: e.store, n: 0, total: 0, min: Infinity });
      s.n++;
      s.total += e.u.v;
      s.min = Math.min(s.min, e.u.v);
    }
    const stores = Object.values(byStore)
      .map((s) => ({ ...s, avg: s.total / s.n }))
      .sort((a, b) => a.avg - b.avg);
    out.push({ name, list, latest: list[0], min, stores, unit: comp[0] ? comp[0].u.unit : '', count: list.length });
  }
  return out.sort((a, b) => b.count - a.count || (a.latest.date < b.latest.date ? 1 : -1));
}

/** 냉장고: 장본 품목에서 끼니에 쓴 양을 빼고 남은 재료 (먼저 산 것부터 씁니다) */
export const pantry = () => pantryAll().filter((l) => l.left > l.amount * 0.001);

/** 다 쓴 것까지 모든 재료: 쓴 양(used)과 어디에 썼는지(uses)도 함께. exceptId: 이 기록이 쓴 양은 빼지 않아요(그 기록을 고칠 때) */
export function pantryAll({ exceptId = null } = {}) {
  const lots = [];
  const list = purchases()
    .filter((p) => p.category === 'grocery')
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt || 0) - (b.createdAt || 0)));
  for (const p of list)
    for (const [i, it] of (p.items || []).entries()) {
      const name = (it.name || '').trim();
      if (!name) continue;
      const s = parseSize(it.size);
      const amount = s ? s.amount : 1;
      lots.push({ name, kind: s ? s.kind : 'pt', unit: s && s.kind === 'ea' ? s.unit : '', amount, left: it.done && !it.doneAt ? 0 : amount, used: 0, uses: [], done: !!it.done, doneAt: it.doneAt || '', loc: it.loc || '', exp: it.exp || '', cat: it.cat || '', price: Number(it.price) || 0, stock: !!p.stock, date: p.date, store: p.store || '', size: it.size || '', pid: p.id, i });
    }
  // 집밥 재료와 대량 조리 재료를 날짜순으로 빼요 (대량 조리로 먹은 끼니는 재료가 없어서 두 번 빠지지 않아요)
  const bset = new Set(batches().map((b) => b.id));
  const ms = [...meals().filter((m) => m.type === 'home'), ...batches()].sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const m of ms) {
    if (exceptId && m.id === exceptId) continue;
    for (const g of m.ingredients || []) {
      const name = (g.name || '').trim();
      if (!name) continue;
      const s = parseSize(g.size);
      // 용량 없이 쓴 양만 g으로 적었으면 g 단위 재료에서 빼요
      const kind = s ? s.kind : Number(g.used) > 0 ? 'g' : 'pt';
      let need = Number(g.used) > 0 ? Number(g.used) : (Number(g.portion) || 1) * (s ? s.amount : 1);
      for (const lot of lots) {
        if (need <= 0) break;
        if (lot.name !== name || lot.kind !== kind || lot.left <= 0 || lot.date > m.date) continue;
        // '다 썼어요'를 누른 재료는 누른 날까지의 끼니만 이 재료에서 빼요 (그 뒤 끼니는 다음 재료에서)
        if (lot.done && !(lot.doneAt && m.date <= lot.doneAt)) continue;
        const take = Math.min(lot.left, need);
        lot.left -= take;
        lot.used += take;
        lot.uses.push({ id: m.id, batch: bset.has(m.id), date: m.date, menu: m.menu || '', meal: m.meal || '', take });
        need -= take;
      }
    }
  }
  for (const l of lots) if (l.done) l.left = 0;
  const t = today();
  return lots
    .map((l) => ({ ...l, age: Math.round((parse(t) - parse(l.date)) / 86400000) }))
    .sort((a, b) => b.age - a.age);
}

/** 재료 한 줄(구매 기록 pid의 i번째 품목)의 남은 양·쓴 기록. 다 쓴 것도 돌려줘요 */
export function pantryLot(pid, i) {
  return pantryAll().find((l) => l.pid === pid && l.i === Number(i)) || null;
}

// 냉장고 재료 거르기·정렬하기
export const PANTRY_FILTERS = [
  ['all', '전체'],
  ['old', '오래된 것'],
  ['low', '거의 다 씀'],
];
export const PANTRY_SORTS = [
  ['old', '오래된 순'],
  ['new', '최근 산 순'],
  ['name', '이름순'],
  ['left', '남은 양 적은 순'],
  ['used', '많이 쓴 순'],
  ['group', '종류별'],
];
const leftRatio = (l) => (l.amount ? l.left / l.amount : 1);
/** 오래된 것 = 산 지 7일 이상, 거의 다 씀 = 20% 이하 남음 */
export function pantryView(lots, { filter = 'all', sort = 'old' } = {}) {
  const f = filter === 'old' ? lots.filter((l) => l.age >= 7) : filter === 'low' ? lots.filter((l) => leftRatio(l) <= 0.2) : [...lots];
  const by = {
    old: (a, b) => b.age - a.age || a.name.localeCompare(b.name, 'ko'),
    new: (a, b) => a.age - b.age || a.name.localeCompare(b.name, 'ko'),
    name: (a, b) => a.name.localeCompare(b.name, 'ko') || b.age - a.age,
    left: (a, b) => leftRatio(a) - leftRatio(b) || b.age - a.age,
    used: (a, b) => (b.used || 0) / (b.amount || 1) - (a.used || 0) / (a.amount || 1) || b.age - a.age,
    // 종류별: 화면에서 붙인 종류 순서(fgi)대로, 같은 종류 안에서는 오래된 순
    group: (a, b) => (a.fgi ?? 9) - (b.fgi ?? 9) || b.age - a.age || a.name.localeCompare(b.name, 'ko'),
  };
  return f.sort(by[sort] || by.old);
}

// ---- 대량 조리 ----
// 열려 있는 동안은 '계획한 끼니 수'로 나누고, 끝나면 '실제로 먹은 끼니 수'로 다시 나눠요.
// 남은 끼니를 정리할 때 다른 사람이 먹었거나(other) 기록 없이 내가 먹은(me) 끼니도 먹은 것으로 치고,
// 버린 끼니(waste)만 빼고 나눠요. 예전에 '버렸어요'로 끝낸 기록(leftover 없음)은 남은 걸 모두 버린 것으로 봐요.
// 일부만 정리하고 나머지는 냉장고에 남겨 둘 수도 있어요: 그동안은 열려 있고, 정리한 끼니만큼 남은 끼니가 줄어요.
export const LEFTOVER_KINDS = [
  ['other', '다른 사람이 먹었어요', '가족 몫 · 내 한 끼 값은 그대로'],
  ['me', '기록 없이 내가 먹었어요', '먹은 끼니로 쳐요'],
  ['waste', '버렸어요', '버린 만큼 한 끼 값이 올라요'],
];
export function batchLeftover(b) {
  const lo = (b && b.leftover) || {};
  return { other: Math.max(0, Number(lo.other) || 0), me: Math.max(0, Number(lo.me) || 0), waste: Math.max(0, Number(lo.waste) || 0) };
}
export function batchInfo(b) {
  const eaten = meals().filter((m) => m.batchId === b.id).length;
  const servings = Math.max(1, Number(b.servings) || 1);
  const cost = Number(b.cost) || 0;
  const lo = batchLeftover(b);
  const left = b.closed ? 0 : Math.max(0, servings - eaten - lo.other - lo.me - lo.waste);
  const used = eaten + lo.other + lo.me; // 실제로 누군가 먹은 끼니
  // 끝났으면 먹은 끼니로, 아직 열려 있으면 버린 끼니만 빼고 계획한 끼니로 나눠요
  const per = b.closed ? (used ? cost / used : cost / servings) : cost / Math.max(1, servings - lo.waste);
  const age = Math.round((parse(today()) - parse(b.date)) / 86400000);
  const limit = b.storage === 'freezer' ? 30 : 4;
  return { eaten, servings, left, per, age, limit, old: !b.closed && age >= limit, ...lo };
}
/** 정리한 남은 끼니 글자: '2끼 다른 사람 · 1끼 버림' (예전 '버렸어요' 기록은 '남은 건 버림') */
export function leftoverText(b) {
  if (!b) return '';
  if (!b.leftover) return b.closed === 'discarded' ? '남은 건 버림' : '';
  const lo = batchLeftover(b);
  return [lo.other && `${lo.other}끼 다른 사람`, lo.me && `${lo.me}끼 기록 없이 먹음`, lo.waste && `${lo.waste}끼 버림`].filter(Boolean).join(' · ');
}
/** 이 음식에서 버린 끼니가 있었는지 (리포트의 '남겨서 버림') */
export const batchWasted = (b) => !!b && (b.leftover ? batchLeftover(b).waste > 0 : b.closed === 'discarded');

export const BATCH_SORTS = [
  ['old', '오래된 순'],
  ['new', '최근 만든 순'],
  ['name', '이름순'],
  ['left', '남은 끼니 적은 순'],
];
/** 만들어 둔 음식 정렬 (남은 재료와 같은 방식) */
export function sortBatches(bs, sort = 'old') {
  const name = (a, b) => String(a.menu).localeCompare(String(b.menu), 'ko');
  const by = {
    old: (a, b) => b.info.age - a.info.age || name(a, b),
    new: (a, b) => a.info.age - b.info.age || name(a, b),
    name: (a, b) => name(a, b) || b.info.age - a.info.age,
    left: (a, b) => a.info.left / a.info.servings - b.info.left / b.info.servings || b.info.age - a.info.age,
  };
  return [...bs].sort(by[sort] || by.old);
}

export const openBatches = () =>
  batches()
    .filter((b) => !b.closed)
    .map((b) => ({ ...b, info: batchInfo(b) }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));

/** 남은 양 글자: 1250g → 1.25kg, 비율 → 약 50% */
export function amountText(v, kind, unit) {
  if (kind === 'g') return v >= 1000 ? `${+(v / 1000).toFixed(2)}kg` : `${Math.round(v)}g`;
  if (kind === 'ml') return v >= 1000 ? `${+(v / 1000).toFixed(2)}L` : `${Math.round(v)}ml`;
  if (kind === 'ea') return `${+v.toFixed(1)}${unit}`;
  return `약 ${Math.round(v * 100)}%`;
}

// 재료 원가 입력을 돕기 위한 최근 장보기 품목 목록 (이름 → 가격)
export function groceryItems() {
  const map = new Map();
  const list = purchases()
    .filter((p) => p.category === 'grocery')
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const p of list) for (const it of p.items || []) if (it.name) map.set(it.name.trim(), Number(it.price) || 0);
  return map;
}

export function recentValues(list, key, limit = 30) {
  const seen = new Set();
  const out = [];
  for (const r of [...list].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))) {
    const v = (r[key] || '').trim();
    if (v && !seen.has(v)) {
      seen.add(v);
      out.push(v);
      if (out.length >= limit) break;
    }
  }
  return out;
}
