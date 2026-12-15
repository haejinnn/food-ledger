// 준비할 일(밀프랩·손질·장보기)을 날짜별로 묶고, 미리 해 두면 좋은 일을 추천합니다.
import { todos, TODO_KINDS, batches, meals } from './store.js';
import { addDays, parse, pantry, openBatches, shortDay, parseSize, amountText, sum, DOW as DOW_NAMES } from './stats.js';

// 하루 안에서는 아침 → 언제든 → 저녁 순서
export const WHEN = [['', '언제든'], ['am', '아침'], ['pm', '저녁']];
/** 하루 안에서 보여 줄 순서 */
export const WHEN_ORDER = [['am', '아침'], ['', '언제든'], ['pm', '저녁']];
const WHEN_RANK = { am: 0, '': 1, pm: 2 };
const whenRank = (t) => WHEN_RANK[t.when || ''] ?? 1;
export const whenLabel = (w) => (w === 'am' ? '아침' : w === 'pm' ? '저녁' : '');
const KIND_ORDER = Object.keys(TODO_KINDS);
const kindRank = (t) => {
  const i = KIND_ORDER.indexOf(t.kind);
  return i < 0 ? KIND_ORDER.length : i;
};
const byDate = (a, b) =>
  (a.date || '9999') < (b.date || '9999')
    ? -1
    : (a.date || '9999') > (b.date || '9999')
      ? 1
      : whenRank(a) - whenRank(b) || kindRank(a) - kindRank(b) || (a.createdAt || 0) - (b.createdAt || 0);

/** 종류별 남은 할 일 수 (필터 칩에 보여 줘요) */
export function kindCounts(list = todos()) {
  const open = list.filter((t) => !t.done && !t.deleted);
  return KIND_ORDER.map((k) => ({ kind: k, label: TODO_KINDS[k].label, n: open.filter((t) => (TODO_KINDS[t.kind] ? t.kind : 'etc') === k).length }));
}

/** 하루 묶음을 아침 · 언제든 · 저녁으로 나눠요. 아침·저녁을 고른 일이 없으면 한 덩어리로 */
export function splitWhen(items) {
  if (!items.some((t) => t.when === 'am' || t.when === 'pm')) return [{ key: '', label: '', items }];
  return [
    ['am', '아침'],
    ['', '언제든'],
    ['pm', '저녁'],
  ]
    .map(([key, label]) => ({ key, label, items: items.filter((t) => (t.when === 'am' || t.when === 'pm' ? t.when : '') === key) }))
    .filter((g) => g.items.length);
}

/** 이번 주 토요일 (오늘이 토·일이면 오늘 또는 다음 날이 아닌, 그 주말의 토요일) */
export function weekendOf(today) {
  const dow = parse(today).getDay(); // 0 일요일
  if (dow === 6 || dow === 0) return today;
  return addDays(today, 6 - dow);
}

/** 할 일 목록 화면: 지난 일 · 오늘 · 내일 · 이번 주 · 나중에 · 날짜 없음, 그리고 끝낸 일 */
export function todoGroups(today, list = todos()) {
  const open = list.filter((t) => !t.done).sort(byDate);
  const tomorrow = addDays(today, 1);
  const week = addDays(today, 6);
  const groups = [
    ['overdue', '지난 일', (t) => t.date && t.date < today],
    ['today', '오늘', (t) => t.date === today],
    ['tomorrow', '내일', (t) => t.date === tomorrow],
    ['week', '이번 주', (t) => t.date > tomorrow && t.date <= week],
    ['later', '나중에', (t) => t.date > week],
    ['someday', '날짜 없음', (t) => !t.date],
  ].map(([key, label, fn]) => ({ key, label, items: open.filter(fn) }));
  const all = groups;
  const done = list
    .filter((t) => t.done)
    .sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0))
    .slice(0, 20);
  return { groups: groups.filter((g) => g.items.length), all, done, openCount: open.length };
}

/** 끌어다 놓을 수 있는 묶음 (지난 일·끝낸 일에는 놓을 수 없어요) */
export const DROP_KEYS = ['today', 'tomorrow', 'week', 'later', 'someday'];

/**
 * 할 일을 다른 묶음으로 옮길 때 새 날짜. 이미 그 묶음에 맞는 날짜면 그대로 둬요.
 * 이번 주 → 이번 주말(내일이 주말이면 모레), 나중에 → 다음 주 오늘, 날짜 없음 → ''
 * @returns {string|null} 놓을 수 없는 묶음이면 null
 */
export function groupDate(key, today, current = '') {
  const tomorrow = addDays(today, 1);
  const week = addDays(today, 6);
  if (key === 'today') return today;
  if (key === 'tomorrow') return tomorrow;
  if (key === 'week') {
    if (current > tomorrow && current <= week) return current;
    const w = weekendOf(today);
    return w > tomorrow ? w : addDays(today, 2);
  }
  if (key === 'later') return current > week ? current : addDays(today, 7);
  if (key === 'someday') return '';
  return null;
}

// ---- 끝낸 일: 언제 끝냈는지 ----
const hm = (ms) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const dayOf = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dayWord = (n, tail) => (n === 1 ? `하루 ${tail}` : n === 2 ? `이틀 ${tail}` : `${n}일 ${tail}`);

/**
 * 끝낸 시각과 예정일 비교: { when: '오늘 14:32' | '어제 18:20' | '12.05 토 14:32', diff: '하루 늦게' | '이틀 일찍' | '' }
 * 예정일에 끝냈거나 날짜 없는 일은 diff가 비어요.
 */
export function doneLabel(t, today) {
  if (!t || !t.doneAt) return { when: '', diff: '' };
  const day = dayOf(t.doneAt);
  const when = day === today ? `오늘 ${hm(t.doneAt)}` : day === addDays(today, -1) ? `어제 ${hm(t.doneAt)}` : `${shortDay(day)} ${hm(t.doneAt)}`;
  let diff = '';
  if (t.date) {
    const n = Math.round((parse(day) - parse(t.date)) / 86400000);
    if (n > 0) diff = dayWord(n, '늦게');
    else if (n < 0) diff = dayWord(-n, '일찍');
  }
  return { when, diff };
}

/** 끝낸 일을 오늘 · 어제 · 이번 주(지난 7일) · 그 전으로 묶어요 (최근에 끝낸 것부터) */
export function doneGroups(done, today) {
  const yest = addDays(today, -1);
  const week = addDays(today, -6);
  const groups = [
    ['today', '오늘', (d) => d === today],
    ['yesterday', '어제', (d) => d === yest],
    ['week', '이번 주', (d) => d < yest && d >= week],
    ['before', '그 전', (d) => d < week || d > today],
  ];
  const sorted = [...done].sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  return groups
    .map(([key, label, fn]) => ({ key, label, items: sorted.filter((t) => fn(t.doneAt ? dayOf(t.doneAt) : '0000-00-00')) }))
    .filter((g) => g.items.length);
}

/** datetime-local 칸 값 ↔ 시각(ms) */
export const toLocalInput = (ms) => (ms ? `${dayOf(ms)}T${hm(ms)}` : '');
export function fromLocalInput(v) {
  const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() : 0;
}

/** 홈 화면에 보여 줄 할 일: 끝내지 않은 일 중 모레까지 할 일과 날짜 없는 일 */
export function upcomingTodos(today, limit = 4, list = todos()) {
  const until = addDays(today, 2);
  const open = list.filter((t) => !t.done && (!t.date || t.date <= until)).sort(byDate);
  return { items: open.slice(0, limit), more: Math.max(0, open.length - limit), total: list.filter((t) => !t.done).length };
}

// ---- 반복: 매일, 또는 고른 요일마다 ----
// repeat: '' | 'daily' | 'weekly', days: [0~6] (0 일요일). 예전 'weekly'처럼 days가 없으면 할 일 날짜의 요일
/** 월요일부터 보여 줄 요일 순서 */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** 반복하는 요일 목록 (반복이 아니면 빈 목록) */
export function repeatDays(t, today = '') {
  if (t.repeat === 'daily') return [0, 1, 2, 3, 4, 5, 6];
  if (t.repeat !== 'weekly') return [];
  const ds = [...new Set((Array.isArray(t.days) ? t.days : []).map(Number).filter((n) => n >= 0 && n <= 6))];
  if (ds.length) return ds.sort((a, b) => a - b);
  const base = t.date || today;
  return base ? [parse(base).getDay()] : [];
}

/** '매일', '매주 월·수·금', '평일', '주말', '매주' */
export function repeatLabel(t) {
  if (t.repeat === 'daily') return '매일';
  if (t.repeat !== 'weekly') return '';
  if (!Array.isArray(t.days) || !t.days.length) return '매주';
  const ds = repeatDays(t);
  if (ds.length === 7) return '매일';
  if (ds.join() === '1,2,3,4,5') return '평일';
  if (ds.join() === '0,6') return '주말';
  return `매주 ${WEEK_ORDER.filter((d) => ds.includes(d)).map((d) => DOW_NAMES[d]).join('·')}`;
}

/** 저장할 반복 값 맞추기: 일곱 요일을 다 고르면 매일, 요일이 하나도 없으면 날짜의 요일 */
export function normalizeRepeat(t, today = '') {
  const repeat = t.repeat === 'daily' || t.repeat === 'weekly' ? t.repeat : '';
  if (repeat !== 'weekly') return { repeat, days: undefined };
  const days = repeatDays({ ...t, repeat }, today);
  if (days.length === 7) return { repeat: 'daily', days: undefined };
  return { repeat, days };
}

/** 반복하는 일을 끝냈을 때 만들 다음 할 일 (반복이 아니면 null)
 *  다음 날짜: 원래 날짜 다음이면서 오늘이나 그 뒤인, 반복하는 요일 중 가장 빠른 날 */
export function nextRepeat(t, today) {
  const ds = repeatDays(t, today);
  if (!ds.length) return null;
  const base = t.date || today;
  let date = addDays(base, 1);
  for (let i = 0; i < 800 && (date < today || !ds.includes(parse(date).getDay())); i++) date = addDays(date, 1);
  const { id, createdAt, updatedAt, done, doneAt, batchId, purchaseId, nextId, ...rest } = t;
  // 장보기 목록은 체크를 모두 풀어서 다시 넣어요
  if (Array.isArray(rest.items)) rest.items = rest.items.map((it) => ({ ...it, done: false }));
  return { ...rest, date, done: false };
}

/** '계란' → '계란으로', '두부' → '두부로', '쌀' → '쌀로' (받침이 없거나 ㄹ이면 '로') */
export function withRo(word) {
  const ch = String(word).trim().slice(-1);
  const code = ch.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return `${word}(으)로`;
  const jong = code % 28;
  return `${word}${jong === 0 || jong === 8 ? '로' : '으로'}`;
}

// ---- 장보기 목록: 할 일 하나에 살 것 여러 개 ----
/** '우유, 계란\n두부·양파' → ['우유','계란','두부','양파'] (빈 칸·같은 이름은 빼요) */
export function splitItems(text) {
  const seen = new Set();
  return String(text || '')
    .split(/[,，、·\n]+/)
    .map((x) => x.replace(/^[-*•\s]+/, '').trim().slice(0, 30))
    .filter((x) => x && !seen.has(x) && seen.add(x));
}

/** 목록에 이름들을 더해요. 이미 있는 이름은 다시 넣지 않아요 (띄어쓰기·대소문자는 같은 것으로 봐요) */
export function addItems(items = [], names = []) {
  const have = new Set(items.map((it) => norm(it.name)));
  return [...items, ...names.filter((n) => !have.has(norm(n)) && have.add(norm(n))).map((name) => ({ name, done: false }))];
}

/**
 * 다른 장보기 목록에 이미 있는 이름 (끝내지 않은 목록의 체크하지 않은 품목). 장보기끼리 같은 품목이 겹치지 않게 써요.
 * @returns {{ has(name): boolean, where(name): object|undefined }} where는 그 품목이 있는 장보기 할 일
 */
export function listedElsewhere(list = todos(), exceptId = null) {
  const m = new Map();
  for (const t of list)
    if (!t.done && !t.deleted && t.kind === 'shop' && t.id !== exceptId)
      for (const it of t.items || []) if (!it.done && !m.has(norm(it.name))) m.set(norm(it.name), t);
  return { has: (n) => m.has(norm(n)), where: (n) => m.get(norm(n)) };
}

/** 장보기 목록에 넣을 이름을 나눠요: 넣을 것과 다른 장보기에 이미 있어서 뺀 것 */
export function splitDupes(names = [], list = todos(), exceptId = null) {
  const other = listedElsewhere(list, exceptId);
  const add = [];
  const dup = [];
  for (const n of names) (other.has(n) ? dup : add).push(n);
  return { add, dup, where: other.where };
}

/** 장보기 목록 진행: 산 것 수, 전체 수 */
export function shopProgress(t) {
  const items = Array.isArray(t && t.items) ? t.items : [];
  return { done: items.filter((it) => it.done).length, total: items.length };
}

/** 장보기 목록에서 i번째를 체크하거나 풀어요 (새 할 일을 돌려줘요) */
export function toggleItem(t, i) {
  return { ...t, items: (t.items || []).map((it, j) => (j === i ? { ...it, done: !it.done } : it)) };
}

/** 거의 다 쓴 재료 이름 (남은 양이 20% 이하) */
export function lowItems(lots = pantry(), limit = 6) {
  return [...new Set(lots.filter((l) => l.amount > 0 && l.left / l.amount <= 0.2).map((l) => l.name))].slice(0, limit);
}

/**
 * 살 것 하나를 장보기에 넣어요: 끝내지 않은 장보기 할 일 중 가장 빠른 날 것에 더하고, 없으면 새로 만들어요.
 * @returns {{ todo, created: boolean, dup: boolean }}
 */
export function addToShop(name, today, list = todos()) {
  const open = list.filter((t) => !t.done && t.kind === 'shop').sort(byDate);
  // 어느 장보기 목록에든 이미 있으면 넣지 않아요
  const where = listedElsewhere(list).where(name);
  if (where) return { todo: where, created: false, dup: true };
  const t = open[0];
  if (!t) return { todo: { title: '장보기', kind: 'shop', date: today, items: [{ name, done: false }], repeat: '', memo: '', done: false }, created: true, dup: false };
  const items = Array.isArray(t.items) ? t.items : [];
  const dup = items.some((it) => norm(it.name) === norm(name));
  return { todo: dup ? t : { ...t, items: addItems(items, [name]) }, created: false, dup };
}

// ---- 밀프랩 재료: 냉장고에 있는 것과 사야 할 것 ----
const norm = (x) => String(x || '').replace(/\s+/g, '').toLowerCase();
/** 재료 이름에 맞는 냉장고 재료: 이름이 같거나 한쪽이 다른 쪽을 품으면 (예: 닭가슴살 ↔ 하림 닭가슴살 1kg) */
// 낱말로 나눠요 (용량·숫자 덩어리는 빼요): '서울우유 1L' → ['서울우유'], '구운 계란 10구' → ['구운', '계란']
const words = (x) =>
  String(x || '')
    .toLowerCase()
    .split(/[\s,()[\]/·+×*_|-]+/)
    .filter((w) => w && /[가-힣a-z]/.test(w) && !/^\d/.test(w));
/**
 * 같은 재료인지: 이름이 같거나(띄어쓰기 무시), 한쪽 이름이 다른 쪽 낱말의 끝에 붙어 있을 때
 * (우유 ↔ 서울우유 1L ○, 닭가슴살 ↔ 하림 닭가슴살 1kg ○, 마늘 ↔ 깐마늘 ○, 고추 ↔ 고추장 ×, 파 ↔ 양파 ×)
 */
export function sameFood(a, b) {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  if (x === y) return true;
  // 한 글자 이름(무·파)은 낱말이 통째로 같을 때만, 두 글자 이상은 낱말 끝에 붙어 있어도 같아요
  const tail = (name, part) => words(name).some((w) => w === part || (part.length >= 2 && w.endsWith(part)));
  return tail(a, y) || tail(b, x);
}
export function findLots(name, lots = pantry()) {
  if (!norm(name)) return [];
  return lots.filter((l) => sameFood(name, l.name));
}

/** 냉장고에서 찾은 재료(lots)의 남은 양 글자: '260g', 단위가 다르면 '260g + 2개' */
export function leftSumText(hit) {
  const by = new Map();
  for (const l of hit || []) {
    const k = `${l.kind}|${l.unit}`;
    const cur = by.get(k) || { kind: l.kind, unit: l.unit, left: 0 };
    cur.left += l.left;
    by.set(k, cur);
  }
  return [...by.values()].map((x) => amountText(x.left, x.kind, x.unit)).join(' + ');
}
/** 이름으로 찾은 냉장고 남은 양 글자 (없으면 '') */
export const leftText = (name, lots = pantry()) => leftSumText(findLots(name, lots));

/**
 * 재료 한 줄({name, size, used})에 보여 줄 냉장고 남은 양 안내
 * - lots는 이 기록이 쓴 양을 빼고 센 냉장고 재료라서, 보이는 양은 '이 기록을 쓰기 전' 양이에요.
 *   쓴 양이 있으면 '쓰고 나면' 남는 양도 같이 보여 줘요 ('냉장고 남은 760g → 쓰고 나면 260g').
 *   saved: 이미 저장한 기록을 고치는 중이면 '이 기록 전 냉장고 760g → 쓰고 나면 260g'
 * - 쓴 양이 남은 양보다 많으면 경고(warn). 냉장고에 재료가 하나라도 있는데 이 재료는 없으면 '냉장고에 없어요'(none). 냉장고가 비어 있으면 안내하지 않아요
 * @returns {{ text: string, warn: boolean, none: boolean }}
 */
export function ingLeft(it, lots, { saved = false } = {}) {
  const name = String((it && it.name) || '').trim();
  if (!name || !lots || !lots.length) return { text: '', warn: false, none: false };
  const hit = findLots(name, lots);
  if (!hit.length) return { text: '냉장고에 없어요', warn: false, none: true };
  const s = parseSize(it.size);
  const same = hit.filter((l) => l.kind === (s ? s.kind : 'g'));
  const used = Number(it.used) || 0;
  const avail = sum(same, (l) => l.left);
  if (used && same.length && used > avail + 0.5) return { text: saved ? `이 기록 전 냉장고에는 ${leftSumText(same)}만 있었어요` : `냉장고에는 ${leftSumText(same)}만 남았어요`, warn: true, none: false };
  const base = `${saved ? '이 기록 전 냉장고' : '냉장고 남은'} ${leftSumText(hit)}`;
  if (used && same.length) {
    const rest = avail - used;
    return { text: `${base} → ${rest <= 0.5 ? '다 써요' : `쓰고 나면 ${amountText(rest, same[0].kind, same[0].unit)}`}`, warn: false, none: false };
  }
  return { text: base, warn: false, none: false };
}

/**
 * 밀프랩 재료마다 냉장고에 있는지: { name, have, lots }
 * @returns {{ list: Array<{name, have, lots}>, have: number, need: number }}
 */
export function prepStock(items = [], lots = pantry()) {
  const list = items.map((it) => {
    const hit = findLots(it.name, lots);
    return { name: it.name, have: hit.length > 0, lots: hit };
  });
  return { list, have: list.filter((x) => x.have).length, need: list.filter((x) => !x.have).length };
}

const ymdOf = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * 지출 기록에 산 품목과 같은 이름이 끝내지 않은 장보기 목록에 있으면 체크해요.
 * 이름은 밀프랩 재료처럼 맞춰요(띄어쓰기 무시, 한쪽이 다른 쪽을 품으면 같음: 우유 ↔ 서울우유 1L).
 * 장보기 목록을 만들기 전 날짜의 지출은 맞추지 않아요(지난 영수증을 나중에 적을 때 잘못 체크되지 않게).
 * 품목이 없으면 내용(제목)으로 맞춰요. 산 품목 하나는 장보기 품목 하나만 체크해요(날짜가 빠른 목록부터).
 * @returns {Array<{ todo, checked: string[], all: boolean }>} 바뀐 장보기 할 일들
 */
export function shopMatches(purchase, list = todos(), skipId = null) {
  const names = (purchase.items || []).map((it) => (it.name || '').trim()).filter(Boolean);
  if (!names.length && (purchase.title || '').trim()) names.push(purchase.title.trim());
  if (!names.length) return [];
  const bought = names.map((name) => ({ name }));
  const used = new Set(); // 산 품목 하나는 장보기 품목 하나만 체크해요 (날짜가 빠른 목록부터)
  const out = [];
  // 매주 반복하는 장보기를 끝내면 다음 회차가 바로 생겨요. 그건 이번 장보기와 상관없어서 빼요
  const nextCopies = new Set(list.filter((t) => t.done && t.nextId).map((t) => t.nextId));
  const shops = list
    .filter((t) => !t.done && !t.deleted && t.kind === 'shop' && t.id !== skipId && !nextCopies.has(t.id) && Array.isArray(t.items))
    .sort(byDate);
  for (const t of shops) {
    if (t.createdAt && purchase.date && purchase.date < ymdOf(t.createdAt)) continue;
    const checked = [];
    const items = t.items.map((it) => {
      if (it.done) return it;
      const j = bought.findIndex((b, k) => !used.has(k) && findLots(it.name, [b]).length);
      if (j < 0) return it;
      used.add(j);
      checked.push(it.name);
      return { ...it, done: true };
    });
    if (checked.length) out.push({ todo: { ...t, items }, checked, all: items.every((it) => it.done) });
  }
  return out;
}

/** 끝내지 않은 장보기 목록에 이미 들어 있는 이름 (체크하지 않은 것만) */
export function listedNames(list = todos()) {
  return listedElsewhere(list);
}

/**
 * A 방식: 밀프랩에서 냉장고에 없는 재료를 장보기 목록에 복사해요 (한 번 누를 때 한 번, 이후엔 따로 움직여요).
 * 넣을 곳: 오늘부터 밀프랩 날까지의 장보기 할 일 중 가장 빠른 것 → 없으면 날짜 없는 장보기 → 없으면 밀프랩 전날(오늘보다 앞이면 오늘) 새로 만들어요.
 * 이미 목록에 있는 이름은 다시 넣지 않아요. 넣은 품목에는 어느 밀프랩에서 왔는지(from) 남겨 둬요 (나중에 B 방식 시험용).
 * @returns {{ todo: object|null, added: string[], created: boolean }}
 */
export function prepToShop(prep, today, list = todos(), lots = pantry()) {
  const missing = prepStock(prep.items || [], lots)
    .list.filter((x) => !x.have)
    .map((x) => x.name);
  if (!missing.length) return { todo: null, added: [], created: false };
  const until = prep.date || '9999-12-31';
  const shops = list.filter((t) => !t.done && t.kind === 'shop' && (!t.date || (t.date >= today && t.date <= until))).sort(byDate);
  const listed = listedNames(list);
  const mk = (name) => ({ name, done: false, from: prep.id || '' });
  const t = shops[0];
  if (!t) {
    const add = missing.filter((n) => !listed.has(n));
    if (!add.length) return { todo: null, added: [], created: false };
    const before = prep.date ? addDays(prep.date, -1) : today;
    return { todo: { title: '장보기', kind: 'shop', date: before < today ? today : before, items: add.map(mk), repeat: '', memo: '', done: false }, added: add, created: true };
  }
  const have = new Set((t.items || []).map((it) => norm(it.name)));
  const add = missing.filter((n) => !have.has(norm(n)) && !listed.has(n));
  return { todo: add.length ? { ...t, items: [...(t.items || []), ...add.map(mk)] } : null, added: add, created: false };
}

/**
 * 장보기 추천: 끝내지 않은 밀프랩의 재료 중 냉장고에 없고 아직 어느 장보기 목록에도 없는 것 (밀프랩 날짜가 빠른 순)
 * @returns {Array<{ name, from, title }>}
 */
export function prepNeeds(list = todos(), lots = pantry()) {
  const listed = listedNames(list);
  const seen = new Set();
  const out = [];
  const preps = list.filter((t) => !t.done && !t.deleted && t.kind === 'prep' && Array.isArray(t.items) && t.items.length).sort(byDate);
  for (const t of preps)
    for (const x of prepStock(t.items, lots).list)
      if (!x.have && !listed.has(x.name) && !seen.has(x.name)) {
        seen.add(x.name);
        out.push({ name: x.name, from: t.id, title: t.title });
      }
  return out;
}

// ---- 예전에 만든 음식의 재료 ----
/**
 * 메뉴 이름으로 예전에 만든 기록(대량 조리·집밥)을 찾아 그때 쓴 재료를 돌려줘요.
 * 이름이 같으면 먼저, 아니면 한쪽이 다른 쪽을 품는 것(카레 ↔ 닭가슴살 카레). 같으면 최근 것.
 * 만들어 둔 음식으로 먹은 끼니(곁들인 것만 적힘)는 빼요.
 * @returns {{ id, menu, date, ingredients, names } | null}
 */
export function pastRecipe(menu, { list = null, exceptId = null, exact = false } = {}) {
  const n = norm(menu);
  if (n.length < 2) return null;
  const recs = list || [...batches(), ...meals().filter((m) => m.type === 'home' && !m.batchId)];
  const score = (r) => {
    const m = norm(r.menu);
    if (m.length < 2) return 0;
    return m === n ? 2 : n.includes(m) || m.includes(n) ? 1 : 0;
  };
  const hits = recs
    .filter((r) => r.id !== exceptId && !r.deleted && Array.isArray(r.ingredients) && r.ingredients.some((g) => (g.name || '').trim()))
    .map((r) => ({ r, s: score(r) }))
    .filter((x) => (exact ? x.s === 2 : x.s))
    .sort((a, b) => b.s - a.s || ((a.r.date || '') < (b.r.date || '') ? 1 : (a.r.date || '') > (b.r.date || '') ? -1 : 0));
  if (!hits.length) return null;
  const r = hits[0].r;
  const ingredients = r.ingredients.filter((g) => (g.name || '').trim());
  return { id: r.id, menu: r.menu, date: r.date || '', ingredients, names: [...new Set(ingredients.map((g) => g.name.trim()))] };
}

// ---- 만들어 둔 음식 종류: 밀프랩 · 반찬 · 국·찌개 ----
export const BATCH_KINDS = [
  ['prep', '밀프랩'],
  ['side', '반찬'],
  ['soup', '국·찌개'],
];
const MEAL_RE = /밥|덮밥|도시락|카레|파스타|면$|볶음면|리조또|샌드위치|밀프랩|부리또|오트밀/;
const SOUP_RE = /국$|국\s|찌개|탕$|전골|스프|수프|미역국|곰탕/;
const SIDE_RE = /볶음|무침|조림|나물|장아찌|김치|깍두기|전$|부침|멸치|진미채|계란말이|어묵|샐러드|피클|절임|젓갈|잡채|쌈장|장조림/;
/** 만들어 둔 음식의 종류: 적어 둔 값 → 이름으로 짐작 (볶음밥은 밀프랩, 어묵볶음은 반찬) */
export function batchKind(b) {
  if (b && BATCH_KINDS.some(([k]) => k === b.kind)) return b.kind;
  const m = String((b && b.menu) || '');
  if (MEAL_RE.test(m)) return 'prep';
  if (SOUP_RE.test(m)) return 'soup';
  if (SIDE_RE.test(m)) return 'side';
  return 'prep';
}

/**
 * '만들었어요' → 대량 조리 재료: 냉장고에 있는 재료는 가장 오래된 것의 이름·용량·가격을 그대로 써요
 * (이름이 같아야 냉장고에서 쓴 양이 빠져요). 없는 재료는 이름만 넣어요.
 */
export function prepIngredients(items = [], lots = pantry()) {
  return items.map((it) => {
    const lot = findLots(it.name, lots)[0];
    return lot ? { name: lot.name, size: lot.size || '', price: lot.price || 0, portion: 1, used: '' } : { name: it.name, size: '', price: 0, portion: 1, used: '' };
  });
}

/** 냉장고에 있는 재료 이름 (오래된 것부터, 같은 이름은 하나만) */
export function pantryNames(lots = pantry(), limit = 8) {
  return [...new Set([...lots].sort((a, b) => b.age - a.age).map((l) => l.name))].slice(0, limit);
}

const PRESETS = {
  prep: ['주말 밀프랩', '닭가슴살 삶아 두기', '도시락 반찬 만들기', '카레 만들어 두기'],
  ready: ['채소 손질해 두기', '쌀 씻어 두기', '냉동 고기 해동', '도시락 싸기'],
  shop: ['장보기', '온라인 장보기 주문'],
  etc: ['냉장고 정리'],
};

/**
 * 미리 해 두면 좋은 일 추천: 오래된 재료 쓰기, 곧 끝나는 만들어 둔 음식, 종류별 자주 하는 일.
 * @returns {Array<{title, kind, why?}>}
 */
export function todoIdeas(kind = 'prep', { lots = pantry(), batches = openBatches(), list = todos() } = {}) {
  const have = new Set(list.filter((t) => !t.done).map((t) => t.title));
  const out = [];
  if (kind === 'prep' || kind === 'ready') {
    const old = [...new Set(lots.filter((l) => l.age >= 5).map((l) => l.name))].slice(0, 3);
    for (const name of old) out.push({ title: kind === 'prep' ? `${withRo(name)} 밀프랩` : `${name} 손질해 두기`, kind, why: '산 지 오래된 재료' });
  }
  if (kind === 'prep' && batches.length && batches.every((b) => b.info.left <= 1)) out.push({ title: '다음 밀프랩 준비', kind, why: '만들어 둔 음식이 거의 끝났어요' });
  for (const title of PRESETS[kind] || []) out.push({ title, kind });
  const seen = new Set();
  return out.filter((x) => !have.has(x.title) && !seen.has(x.title) && seen.add(x.title)).slice(0, 6);
}

export const kindLabel = (k) => (TODO_KINDS[k] || TODO_KINDS.etc).label;

/** 저장해 둔 순서(키 목록)를 기본 목록에 적용합니다. 모르는 키는 빼고, 새로 생긴 키는 기본 순서대로 뒤에 붙여요 */
export function applyOrder(defaults, saved) {
  const valid = new Set(defaults);
  const head = (Array.isArray(saved) ? saved : []).filter((k, i, a) => valid.has(k) && a.indexOf(k) === i);
  return [...head, ...defaults.filter((k) => !head.includes(k))];
}

/** 목록에서 key를 n칸 옮긴 새 목록 (끝을 넘지 않아요) */
export function moveKey(list, key, n) {
  const i = list.indexOf(key);
  const j = Math.max(0, Math.min(list.length - 1, i + n));
  if (i < 0 || i === j) return [...list];
  const out = [...list];
  out.splice(i, 1);
  out.splice(j, 0, key);
  return out;
}
