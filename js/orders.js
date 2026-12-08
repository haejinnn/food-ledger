// 내역 › 지출 내역, 기록 찾기
import * as S from './store.js';
import { CATS, TYPES } from './store.js';
import * as T from './stats.js';
import * as N from './nutrition.js';
import * as PL from './plan.js';
import { $, P, esc, gearBtn, hydrate, state, stepper, svg, won } from './ui.js';
import { mealItem, workoutItem } from './home.js';
import { todoBody } from './todo.js';
import { entryItem, renderPantry, renderPrices } from './pantry.js';

// ---------- 구매·주문 내역 ----------
// 내역 화면의 탭: 옆으로 밀어서(스와이프) 넘길 수도 있어요
// 순서는 설정에서 바꿀 수 있고, 이 기기에 기억해요
export const ORDER_TABS = [
  ['list', '지출 내역', '장보기·지출'],
  ['pantry', '냉장고', '냉장고'],
  ['todo', '할 일', '할 일'],
  ['price', '가격 비교', '가격 비교'],
];
export function orderTabs() {
  const keys = PL.applyOrder(ORDER_TABS.map(([k]) => k), S.getSettings().ordersOrder);
  return keys.map((k) => ORDER_TABS.find(([x]) => x === k));
}
export const curOrdersTab = () => {
  const tabs = orderTabs();
  return (tabs.find(([k]) => k === state.ordersTab) || tabs[0])[0];
};

export function renderOrders() {
  const tabs0 = orderTabs();
  const cur = tabs0.find(([k]) => k === curOrdersTab());
  const tabs = `<div class="tabs3" role="tablist" style="--n:${tabs0.length}">${tabs0.map(
    ([k, l]) => `<button role="tab" data-action="orders-tab" data-val="${k}" aria-selected="${cur[0] === k}">${l}</button>`,
  ).join('')}</div>`;
  const head = `
  <header class="top">
    <h1>${cur[2]}</h1>
    <div class="top-actions">${gearBtn()}</div>
  </header>
  ${tabs}`;
  const body = cur[0] === 'pantry' ? renderPantry() : cur[0] === 'price' ? renderPrices() : cur[0] === 'todo' ? todoBody() : renderSpendList();
  return `${head}<div class="tab-body" id="tab-body">${body}</div>`;
}

export function renderSpendList() {
  const month = state.month;
  const sp = T.monthSpending(month);
  const entries = state.filter === 'all' ? sp.entries : sp.entries.filter((e) => e.cat === state.filter);
  const groups = new Map();
  for (const e of entries) {
    if (!groups.has(e.date)) groups.set(e.date, []);
    groups.get(e.date).push(e);
  }
  const cats = Object.entries(CATS);
  return `
  ${stepper('month', T.monthLongLabel(month), '이전 달', '다음 달', month >= T.today().slice(0, 7))}

  <section class="card">
    <div class="row"><span class="muted small">${T.monthLabel(month)} 결제 합계 · ${sp.count}건</span><span class="num total-lg">${won(sp.total)}</span></div>
    <div class="stack" role="img" aria-label="분류별 지출 비율">
      ${sp.total ? cats.filter(([k]) => sp.byCat[k]).map(([k, c]) => `<i style="width:${(sp.byCat[k] / sp.total) * 100}%;background:${c.color}"></i>`).join('') : ''}
    </div>
    <div class="legend grid2">
      ${cats.map(([k, c]) => `<div class="li"><span class="dot" style="background:${c.color}"></span><span class="grow">${c.label}</span><span class="num">${won(sp.byCat[k])}</span></div>`).join('')}
    </div>
  </section>

  <button class="btn block ghost" data-action="add-purchase">${svg(P.cart, 18, 2)}장보기·구매 추가</button>

  <div class="chips fit-line" role="group" aria-label="분류 필터">
    <button class="pill" data-action="filter" data-val="all" aria-pressed="${state.filter === 'all'}">전체</button>
    ${cats.map(([k, c]) => `<button class="pill" data-action="filter" data-val="${k}" aria-pressed="${state.filter === k}">${c.label}</button>`).join('')}
  </div>

  ${
    groups.size
      ? [...groups]
          .map(
            ([date, list]) => `<section class="sec">
              <h2 class="date-h"><span>${T.dayLabel(date)}</span><span class="num">${won(T.sum(list, (x) => x.amount))}</span></h2>
              <ul class="list">${list.map(entryItem).join('')}</ul>
            </section>`,
          )
          .join('')
      : `<div class="empty">${state.filter === 'all' ? '이 달의 지출 기록이 없어요.<br>장보기 영수증이나 배달 주문을 적어 보세요.' : '이 분류의 기록이 없어요.'}</div>`
  }`;
}

export function oldPantryNote() {
  const old = T.pantry().filter((l) => l.age >= 7);
  const oldB = T.openBatches().filter((b) => b.info.old);
  if (!old.length && !oldB.length) return '';
  const uniq = [...new Set([...oldB.map((b) => `${b.menu}(${b.info.age}일째)`), ...old.map((l) => l.name)])];
  const names = uniq.slice(0, 3).join(', ');
  return `<button class="note-bar" data-action="goto-pantry">${svg(P.cart, 16, 2)}<span>오래된 재료·음식: <b>${esc(names)}</b>${uniq.length > 3 ? ` 외 ${uniq.length - 3}개` : ''}</span><span class="go">›</span></button>`;
}

// ---------- 기록 찾기 ----------
// 메뉴·가게·품목·메모로 지난 기록을 찾아요. 띄어쓰기와 대소문자는 무시해요.
export const normQ = (v) => String(v || '').replace(/\s+/g, '').toLowerCase();
export const names = (list) => (Array.isArray(list) ? list.map((x) => x && x.name).filter(Boolean) : []);

export function searchRecords(q) {
  const words = String(q || '').trim().split(/\s+/).map(normQ).filter(Boolean);
  if (!words.length) return [];
  const hit = (parts) => {
    const text = normQ(parts.filter(Boolean).join(' '));
    return words.every((w) => text.includes(w));
  };
  const out = [];
  for (const m of S.meals()) {
    const ty = TYPES[m.type] || TYPES.home;
    if (hit([m.menu, m.memo, m.meal, ty.label, ...names(m.ingredients), ...names(m.dishes)])) out.push({ kind: 'meal', date: m.date, amount: Number(m.cost) || 0, rec: m });
  }
  for (const p of S.purchases()) {
    const cat = CATS[p.category] ? p.category : 'etc';
    if (hit([p.title, p.store, p.memo, CATS[cat].label, ...names(p.items)])) out.push({ kind: 'purchase', cat, date: p.date, amount: Number(p.amount) || 0, rec: p });
  }
  for (const w of S.workouts()) {
    if (hit([N.workoutName(w), w.kind, w.name, w.memo, '운동'])) out.push({ kind: 'workout', date: w.date, amount: 0, rec: w });
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.rec.createdAt || 0) - (a.rec.createdAt || 0)));
}

export const SEARCH_LIMIT = 100;
export function searchResults() {
  const q = state.q.trim();
  if (!q) return `<div class="empty">메뉴, 가게, 재료·품목, 메모로 찾을 수 있어요.<br>예) 짬뽕, 쿠팡, 계란</div>`;
  const all = searchRecords(q);
  if (!all.length) return `<div class="empty">'${esc(q)}'에 맞는 기록이 없어요.</div>`;
  const nMeal = all.filter((x) => x.kind === 'meal').length;
  const nBuy = all.filter((x) => x.kind === 'purchase').length;
  const nWk = all.length - nMeal - nBuy;
  const spent = T.sum(all, (x) => x.amount);
  const summary = [nMeal && `끼니 ${nMeal}`, nBuy && `구매 ${nBuy}`, nWk && `운동 ${nWk}`].filter(Boolean).join(' · ');
  const groups = new Map();
  for (const x of all.slice(0, SEARCH_LIMIT)) {
    if (!groups.has(x.date)) groups.set(x.date, []);
    groups.get(x.date).push(x);
  }
  const item = (x) => (x.kind === 'meal' ? mealItem(x.rec) : x.kind === 'workout' ? workoutItem(x.rec) : entryItem(x));
  return `<section class="card">
      <div class="row"><span class="muted small">${summary}</span><span class="num total-lg">${won(spent)}</span></div>
      <p class="hint">끼니는 결제 금액·재료 원가, 구매는 결제 금액을 더했어요.</p>
    </section>
    ${[...groups]
      .map(([date, list]) => `<section class="sec"><h2 class="date-h"><span>${T.dayLabel(date)}</span><span class="muted small">${date.slice(0, 4)}년</span></h2><ul class="list">${list.map(item).join('')}</ul></section>`)
      .join('')}
    ${all.length > SEARCH_LIMIT ? `<p class="hint center">최근 ${SEARCH_LIMIT}건만 보여요. 검색어를 더 적어 보세요.</p>` : ''}`;
}

export function renderSearch() {
  return `
  <header class="top">
    <div><a class="eyebrow back" href="#home">‹ 홈으로</a><h1>기록 찾기</h1></div>
  </header>
  <div class="field"><label class="visually-hidden" for="search-q">검색어</label>
    <input id="search-q" class="input" type="search" enterkeyhint="search" placeholder="메뉴·가게·재료·메모" value="${esc(state.q)}" autocomplete="off" data-search>
  </div>
  <div id="search-results">${searchResults()}</div>`;
}

export function refreshSearch() {
  const box = $('#search-results');
  if (!box) return;
  box.innerHTML = searchResults();
  hydrate(box);
}
