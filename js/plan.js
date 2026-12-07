// 준비할 일(밀프랩·손질·장보기)을 날짜별로 묶고, 미리 해 두면 좋은 일을 추천합니다.
import { todos, TODO_KINDS } from './store.js';
import { addDays, parse, pantry, openBatches } from './stats.js';

const byDate = (a, b) => (a.date || '9999') < (b.date || '9999') ? -1 : (a.date || '9999') > (b.date || '9999') ? 1 : (a.createdAt || 0) - (b.createdAt || 0);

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

/** 홈 화면에 보여 줄 할 일: 끝내지 않은 일 중 모레까지 할 일과 날짜 없는 일 */
export function upcomingTodos(today, limit = 4, list = todos()) {
  const until = addDays(today, 2);
  const open = list.filter((t) => !t.done && (!t.date || t.date <= until)).sort(byDate);
  return { items: open.slice(0, limit), more: Math.max(0, open.length - limit), total: list.filter((t) => !t.done).length };
}

/** 매주 반복하는 일을 끝냈을 때 만들 다음 할 일 (반복이 아니면 null) */
export function nextRepeat(t, today) {
  if (!t.repeat || t.repeat !== 'weekly') return null;
  let date = addDays(t.date || today, 7);
  while (date < today) date = addDays(date, 7); // 한참 지나서 끝냈으면 앞으로 오는 같은 요일로
  const { id, createdAt, updatedAt, done, doneAt, batchId, ...rest } = t;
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
  if (kind === 'shop' && lots.length && lots.filter((l) => l.left / l.amount <= 0.2).length) {
    const low = [...new Set(lots.filter((l) => l.left / l.amount <= 0.2).map((l) => l.name))].slice(0, 3);
    out.push({ title: `${low.join('·')} 사기`, kind, why: '거의 다 쓴 재료' });
  }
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
