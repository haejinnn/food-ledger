// 날짜 계산과 통계
import { meals, purchases, MEALS, TYPES, CATS, TYPE_TO_CAT } from './store.js';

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

export function mealsIn(month) {
  return meals().filter((m) => (m.date || '').startsWith(month));
}

// 가계부 지출 = 구매 내역 + (집밥이 아닌) 끼니 기록의 결제 금액
export function spendingEntries(month) {
  const out = [];
  for (const p of purchases()) {
    if (!(p.date || '').startsWith(month)) continue;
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
  const t = String(size || '').replace(/\s+/g, '').toLowerCase();
  if (!t) return null;
  const mul = t.match(/[x×*](\d+)(?:개|봉|팩)?$/);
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
  m = body.match(/(\d+)(개입|입|개|구|매|봉|팩|알|마리|장|단|인분)/);
  if (m) return { kind: 'ea', amount: Number(m[1]) * k, unit: m[2] === '개입' || m[2] === '입' ? '개' : m[2] };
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
      if (!seen.has(key)) seen.set(key, { name, size: it.size || '', price: Number(it.price) || 0, date: p.date, store: p.store || '' });
    }
  return [...seen.values()];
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
