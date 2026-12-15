// 내역 › 할 일: 목록 · 아침/저녁 · 장보기 · 할 일 폼
import * as S from './store.js';
import * as T from './stats.js';
import * as PL from './plan.js';
import { $, $$, F, P, esc, num, setF, sheet, state, svg, toast, undoToast } from './ui.js';
import { names } from './orders.js';
import { closeSheet, openSheet, sheetMenu } from './forms.js';
import { drag } from './app.js';

// ---------- 준비할 일 ----------
// 밀프랩·재료 손질·장보기처럼 미리 해 둘 일. 날짜는 할 일을 할 날이에요.
export function dueLabel(date) {
  if (!date) return '';
  const t = T.today();
  if (date === t) return '오늘';
  if (date === T.addDays(t, 1)) return '내일';
  if (date < t) return `${T.shortDay(date)} · 지남`;
  return T.shortDay(date);
}
export function todoItem(t, drag = false) {
  const bits = [PL.kindLabel(t.kind)];
  if (t.kind === 'prep' && Number(t.servings)) bits.push(`${Number(t.servings)}끼`);
  const wl = PL.whenLabel(t.when);
  if (t.done) {
    // 끝낸 일은 '지남' 대신 언제 끝냈는지와 예정보다 늦었는지·일렀는지를 보여 줘요
    const dl = PL.doneLabel(t, T.today());
    if (dl.when) bits.push(`${dl.when} 끝냄`);
    if (dl.diff) bits.push(dl.diff);
  } else if (t.date) bits.push(wl ? `${dueLabel(t.date)} ${wl}` : dueLabel(t.date));
  else if (wl) bits.push(wl);
  const pg = PL.shopProgress(t);
  const isShop = t.kind === 'shop';
  const ps = t.kind === 'prep' && pg.total && !t.done ? PL.prepStock(t.items) : null;
  if (ps) bits.push(ps.need ? `재료 ${ps.need}개 사야 해요` : '재료 다 있어요');
  else if (pg.total && isShop) bits.push(t.done ? `${pg.total}개` : `${pg.done}/${pg.total} 샀어요`);
  const rl = PL.repeatLabel(t);
  if (rl) bits.push(rl);
  const late = !t.done && t.date && t.date < T.today();
  const k = S.TODO_KINDS[t.kind] || S.TODO_KINDS.etc;
  const lotTip = (x) => (x.have ? `냉장고: ${x.lots.map((l) => `${l.name} ${T.amountText(l.left, l.kind, l.unit)}`).join(', ')}` : '냉장고에 없어요');
  const listed = ps && ps.need ? PL.listedNames() : null;
  const toBuy = ps ? ps.list.filter((x) => !x.have && !listed.has(x.name)).length : 0;
  const checks = ps
    ? `<ul class="shop-checks prep-ings" aria-label="${esc(t.title)} 재료">${ps.list
        .map((x) => {
          const inList = !x.have && listed.has(x.name);
          return `<li class="ing-st ${x.have ? 'have' : 'need'}" title="${esc(inList ? '장보기 목록에 있어요' : lotTip(x))}"><span class="dot" aria-hidden="true"></span>${esc(x.name)}${x.have ? `<small class="left">${esc(PL.leftSumText(x.lots))}</small>` : ''}${inList ? `<span class="in-list" aria-label="장보기 목록에 있음">${svg(P.cart, 12, 2)}</span>` : ''}<span class="visually-hidden">${x.have ? ' 있음' : ' 사야 함'}</span></li>`;
        })
        .join('')}${toBuy ? `<li><button type="button" class="prep-shop-btn plain" data-action="prep-shop" data-id="${esc(t.id)}">${svg(P.plus, 12, 2.4)}없는 재료 ${toBuy}개 장보기에 넣기</button></li>` : ''}</ul>`
    : pg.total && !t.done && isShop
      ? `<ul class="shop-checks" aria-label="${esc(t.title)} 살 것">${t.items
          .map(
            (it, i) =>
              `<li><button type="button" class="shop-ck plain" data-action="shop-check" data-id="${esc(t.id)}" data-i="${i}" aria-pressed="${!!it.done}"><span class="box" aria-hidden="true">${it.done ? svg(P.check, 12, 3) : ''}</span><span class="nm">${esc(it.name)}</span></button></li>`,
          )
          .join('')}</ul>`
      : '';
  return `<li class="todo ${t.done ? 'done' : ''} ${checks ? 'has-items' : ''}" data-id="${esc(t.id)}">
    ${drag && !t.done ? `<span class="todo-drag" data-no-swipe title="끌어서 다른 날로 옮기기" aria-hidden="true">${svg(P.grip, 16, 2.4)}</span>` : ''}
    <span class="todo-ic" style="background:${k.bg};color:${k.fg}" aria-hidden="true">${svg(P[k.icon], 16, 1.9)}</span>
    <button class="todo-main plain" data-action="edit-todo" data-id="${esc(t.id)}">
      <span class="title">${esc(t.title)}</span>
      <span class="meta ${late ? 'warn' : ''}">${esc(bits.join(' · '))}${t.memo ? ` · ${esc(t.memo)}` : ''}</span>
    </button>
    ${t.kind === 'prep' && !t.done ? `<button class="btn sm ghost" data-action="todo-batch" data-id="${esc(t.id)}">만들었어요</button>` : ''}
    ${t.kind === 'shop' && !t.done && pg.done ? `<button class="btn sm ghost" data-action="todo-shop" data-id="${esc(t.id)}">장봤어요</button>` : ''}
    <button class="tick" data-action="${t.done ? 'todo-undone' : 'todo-done'}" data-id="${esc(t.id)}" aria-label="${esc(t.title)} ${t.done ? '다시 할 일로' : '끝내기'}" aria-pressed="${!!t.done}">${t.done ? svg(P.check, 14, 2.6) : ''}</button>
    ${checks}
  </li>`;
}

// 접어 둔 묶음은 이 기기에 기억해요. 처음엔 오늘·내일·지난 일만 펼쳐 둬요.
export const TODO_OPEN_DEFAULT = { overdue: true, today: true, tomorrow: true, week: false, later: false, someday: false, done: false };
export const todoFold = () => S.getSettings().todoFold || {};
export const isOpen = (key) => (key in todoFold() ? !!todoFold()[key] : !!TODO_OPEN_DEFAULT[key]);

export function homeTodos() {
  const { items, more, total } = PL.upcomingTodos(T.today());
  const folded = !!S.getSettings().homeTodoFolded;
  const head = `<div class="section-h"><h2><button class="fold-h plain" data-action="home-todo-fold" aria-expanded="${!folded}">할 일${folded && total ? ` <small class="muted">${total}</small>` : ''}${svg(folded ? P.right : P.down, 16, 2)}</button></h2><span><a class="link-btn" href="#orders" data-action="goto-todo">${total ? `전체 ${total}` : '목록'} ›</a> <button class="link-btn" data-action="add-todo">+ 추가</button></span></div>`;
  if (folded) return `<section class="sec">${head}</section>`;
  if (!items.length)
    return `<section class="sec">${head}<p class="hint">${
      total ? '모레까지 할 일은 없어요.' : '주말 밀프랩, 재료 손질, 장보기처럼 미리 해 둘 일을 적어 두면 여기에 보여요.'
    }</p></section>`;
  return `<section class="sec">${head}<ul class="list todos">${items.map((t) => todoItem(t)).join('')}</ul>${more ? `<a class="more-link" href="#orders" data-action="goto-todo">${more}개 더 보기 ›</a>` : ''}</section>`;
}

// 할 일 탭에서는 손잡이를 끌어 다른 묶음(날짜)으로 옮길 수 있어요. 빈 묶음은 끄는 동안에만 보여요.
export const todoGroup = (key, label, items, drag = false) => {
  const drop = drag && PL.DROP_KEYS.includes(key);
  return `<details class="todo-group ${items.length ? '' : 'is-empty'}" data-fold="${key}" ${drop ? `data-drop="${key}"` : ''} ${isOpen(key) ? 'open' : ''}><summary><span>${label}</span><span class="cnt">${items.length}</span></summary>${
    drop && (key === 'today' || key === 'tomorrow')
      ? whenZones(items, drag)
      : items.length
        ? (key === 'today' || key === 'tomorrow' ? PL.splitWhen(items) : [{ label: '', items }])
            .map((s) => `${s.label ? `<p class="todo-when">${s.label}</p>` : ''}<ul class="list todos">${s.items.map((t) => todoItem(t, drag)).join('')}</ul>`)
            .join('')
        : '<p class="drop-hint">여기에 놓으면 옮겨져요</p>'
  }</details>`;
};

// 오늘·내일은 아침 · 언제든 · 저녁 자리를 늘 그려 두고, 빈 자리는 끄는 동안에만 보여요 (손잡이로 아침↔저녁 옮기기)
export const WHEN_ICON = { am: 'sun', '': 'clock', pm: 'moon' };
export function whenZones(items, drag) {
  const split = items.some((t) => t.when === 'am' || t.when === 'pm');
  return PL.WHEN_ORDER.map(([w, label]) => {
    const its = items.filter((t) => (t.when === 'am' || t.when === 'pm' ? t.when : '') === w);
    return `<div class="when-sec when-${w || 'any'} ${its.length ? '' : 'is-empty'} ${split ? 'split' : ''}" data-when-drop="${w}"><p class="todo-when ${split ? '' : 'drag-only'}"><span class="wpill">${svg(P[WHEN_ICON[w]], 13, 2.2)}${label}</span>${
      its.length ? `<span class="wcnt">${its.length}</span>` : ''
    }</p>${
      its.length ? `<ul class="list todos">${its.map((t) => todoItem(t, drag)).join('')}</ul>` : `<p class="drop-hint">${label}${w ? '으로' : '로'} 옮기기</p>`
    }</div>`;
  }).join('');
}

// 끝낸 일: 오늘 · 어제 · 이번 주 · 그 전으로 나눠 최근에 끝낸 것부터
export function doneSection(done) {
  const groups = PL.doneGroups(done, T.today());
  return `<details class="todo-group done-group" data-fold="done" ${isOpen('done') ? 'open' : ''}><summary><span>끝낸 일</span><span class="cnt">${done.length}</span></summary>${groups
    .map((g) => `<h3 class="done-h">${g.label}</h3><ul class="list todos">${g.items.map((t) => todoItem(t)).join('')}</ul>`)
    .join('')}</details>`;
}

export function todoBody() {
  const everything = S.todos();
  // 할 일이 없는 종류는 필터에 보이지 않아요. 걸러 보던 종류가 0개가 되면 '전체'로 돌아가요
  const counts = PL.kindCounts(everything).filter((c) => c.n);
  if (state.todoKind && !counts.some((c) => c.kind === state.todoKind)) state.todoKind = '';
  const kind = state.todoKind;
  const shown = kind ? everything.filter((t) => (S.TODO_KINDS[t.kind] ? t.kind : 'etc') === kind) : everything;
  const { groups, all, done, openCount } = PL.todoGroups(T.today(), shown);
  const total = counts.reduce((a, c) => a + c.n, 0);
  const filters =
    counts.length > 1
      ? `<div class="todo-filter" role="group" aria-label="종류로 걸러 보기"><button type="button" class="kf" data-action="todo-filter" data-val="" aria-pressed="${!kind}">전체 <b>${total}</b></button>${counts
          .map((c) => {
            const k = S.TODO_KINDS[c.kind];
            return `<button type="button" class="kf" data-action="todo-filter" data-val="${c.kind}" aria-pressed="${kind === c.kind}" style="--kfg:${k.fg};--kbg:${k.bg}">${svg(P[k.icon], 13, 2)}${k.label} <b>${c.n}</b></button>`;
          })
          .join('')}</div>`
      : `<span class="muted small">할 일 ${openCount}개</span>`;
  const keys = [...groups.map((g) => g.key), ...(done.length ? ['done'] : [])];
  const allOpen = keys.length && keys.every(isOpen);
  return `
  <div class="todo-add" role="group" aria-label="할 일 추가">
    ${Object.entries(S.TODO_KINDS)
      .map(
        ([k, v]) =>
          `<button class="btn sm ghost" data-action="add-todo" data-kind="${k}" aria-label="${v.label} 할 일 추가"><span class="plus">${svg(P.plus, 12, 2.8)}</span><span style="color:${v.fg};display:inline-flex">${svg(P[v.icon], 15, 2)}</span>${v.short || v.label}</button>`,
      )
      .join('')}
  </div>
  ${
    openCount || done.length
      ? `<div class="todo-groups">
    <div class="todo-groups-h">${filters}${
      keys.length ? `<button class="link-btn tiny" data-action="todo-fold-all" data-val="${allOpen ? 0 : 1}">${allOpen ? '모두 접기' : '모두 펼치기'}</button>` : ''
    }</div>
    ${openCount > 0 ? '<p class="hint tiny">왼쪽 손잡이(⋮⋮)를 끌어 다른 날로 옮길 수 있어요.</p>' : ''}
    ${all.filter((g) => g.items.length || PL.DROP_KEYS.includes(g.key)).map((g) => todoGroup(g.key, g.label, g.items, true)).join('')}
    ${done.length ? doneSection(done) : ''}
  </div>`
      : ''
  }
  ${openCount || kind ? '' : `<div class="empty">할 일이 없어요.<br>주말에 몰아서 밀프랩을 하거나, 전날 재료를 손질해 두면 평일 끼니가 쉬워져요.</div>`}`;
}

export function openTodo(id, preset = {}) {
  const rec = id ? S.getTodo(id) : null;
  if (id && !rec) return toast('할 일을 찾을 수 없어요');
  const kind = preset.kind || 'prep';
  setF({
    kind: 'todo',
    isNew: !rec,
    d: rec ? structuredClone(rec) : { title: '', kind, date: T.today(), servings: 4, repeat: '', memo: '', done: false, items: [], ...preset },
  });
  const d = F.d;
  d.items = Array.isArray(d.items) ? d.items : [];
  d.repeat = d.repeat || '';
  d.when = d.when === 'am' || d.when === 'pm' ? d.when : '';
  openSheet(`
  <form class="sheet-form todo-form" data-form="todo" novalidate>
    <div class="sheet-h">
      <button type="button" class="icon-btn plain" data-action="close" aria-label="닫기">${svg(P.close)}</button>
      <h2>${F.isNew ? '할 일 추가' : '할 일 고치기'}</h2>
      ${F.isNew ? '' : sheetMenu([{ action: 'delete', label: '이 할 일 삭제', danger: true }])}
    </div>
    <fieldset><legend class="visually-hidden">종류</legend>
      <div class="seg cols4">${Object.entries(S.TODO_KINDS)
        .map(([k, v]) => `<button type="button" class="chip kind-chip" data-group="kind" data-val="${k}" style="--kfg:${v.fg}">${svg(P[v.icon], 15, 2)}${v.label}</button>`)
        .join('')}</div>
      <p class="hint" id="td-kind-hint" hidden></p>
    </fieldset>
    <div class="field"><label for="td-title" class="visually-hidden">할 일</label>
      <input id="td-title" class="input" data-f="title" value="${esc(d.title || '')}" maxlength="40" placeholder="예) 닭가슴살 삶아 두기" autocomplete="off">
      <div class="chips td-ideas" id="td-ideas"></div>
    </div>
    <div class="field"><label for="td-date">날짜</label>
      <div class="td-date-row">
        <div class="seg cols4" id="td-dates">
          <button type="button" class="chip" data-action="todo-date" data-val="today">오늘</button>
          <button type="button" class="chip" data-action="todo-date" data-val="tomorrow">내일</button>
          <button type="button" class="chip" data-action="todo-date" data-val="weekend" aria-label="이번 주말">주말</button>
          <button type="button" class="chip" data-action="todo-date" data-val="none" aria-label="날짜 없음">없음</button>
        </div>
        <input id="td-date" type="date" class="input" data-f="date" value="${esc(d.date || '')}" aria-label="날짜 직접 고르기">
      </div>
      <div class="seg cols3 td-when" role="group" aria-label="아침·저녁">${PL.WHEN.map(([k, l]) => `<button type="button" class="chip" data-group="when" data-val="${k}">${l}</button>`).join('')}</div>
    </div>
    <div class="td-line" id="td-serv-f"><label for="td-serv">몇 끼 분량</label>
      <div class="serv-row">
        <button type="button" class="icon-btn" data-action="td-serv" data-n="-1" aria-label="한 끼 줄이기">−</button>
        <input id="td-serv" class="input num" data-f="servings" inputmode="numeric" value="${Number(d.servings) || ''}">
        <button type="button" class="icon-btn" data-action="td-serv" data-n="1" aria-label="한 끼 늘리기">+</button>
      </div>
    </div>
    <div class="field" id="td-items-f"><label for="td-item" id="td-items-lbl">살 것</label>
      <div class="add-row"><input id="td-item" class="input" placeholder="예) 우유, 계란, 두부" maxlength="300" autocomplete="off" enterkeyhint="enter"><button type="button" class="btn" data-action="td-item-add">넣기</button></div>
      <p class="hint" id="td-items-hint"></p>
      <div class="chips td-ideas" id="td-low"></div>
      <ul class="shop-edit" id="td-items"></ul>
      <p class="hint" id="td-stock" role="status"></p>
      <label class="td-line td-toshop" id="td-toshop-f" hidden><span>없는 재료 <b id="td-toshop-n">0</b>개 장보기에도 넣기 <small>저장할 때</small></span><input type="checkbox" id="td-toshop" data-action="td-toshop"></label>
    </div>
    ${
      d.done
        ? `<div class="field"><label for="td-done-at">끝낸 날짜·시각 <small class="muted">늦게 체크했으면 고쳐 주세요</small></label>
      <input id="td-done-at" type="datetime-local" class="input" data-f="doneAt" value="${esc(PL.toLocalInput(d.doneAt))}" max="${esc(PL.toLocalInput(Date.now()))}"></div>`
        : ''
    }
    <div class="field td-repeat-f" role="group" aria-labelledby="td-rep-lbl"><span class="lbl" id="td-rep-lbl">반복 <small class="muted">끝내면 다음 날짜로 다시 생겨요</small></span>
      <div class="seg cols3">${[['', '안 함'], ['daily', '매일'], ['weekly', '요일 고르기']].map(([k, l]) => `<button type="button" class="chip" data-group="repeat" data-val="${k}">${l}</button>`).join('')}</div>
      <div class="dow-chips" id="td-days" aria-label="반복할 요일">${PL.WEEK_ORDER.map((n) => `<button type="button" class="dow" data-action="td-day" data-d="${n}" aria-pressed="false">${T.DOW[n]}</button>`).join('')}</div>
    </div>
    <div class="field"><label for="td-memo" class="visually-hidden">메모</label>
      <textarea id="td-memo" class="input" data-f="memo" rows="1" maxlength="200" placeholder="메모 (순서, 양념…)">${esc(d.memo || '')}</textarea>
    </div>
    <button type="submit" class="btn block">저장하기</button>
  </form>`);
  refreshTodo();
  if (F.isNew && !d.title) $('#td-title', sheet).focus();
}

export function todoDate(val) {
  const t = T.today();
  return val === 'today' ? t : val === 'tomorrow' ? T.addDays(t, 1) : val === 'weekend' ? PL.weekendOf(t) : '';
}

export function refreshTodo() {
  const d = F.d;
  $$('[data-group]', sheet).forEach((b) => b.setAttribute('aria-pressed', String(d[b.dataset.group] === b.dataset.val)));
  $('#td-kind-hint', sheet).textContent = (S.TODO_KINDS[d.kind] || {}).hint || '';
  $('#td-serv-f', sheet).hidden = d.kind !== 'prep';
  // 요일 고르기를 누르면 할 일 날짜의 요일부터 골라 둬요
  if (d.repeat === 'weekly' && !(Array.isArray(d.days) && d.days.length)) d.days = PL.repeatDays({ ...d, days: [] }, T.today());
  const ds = d.repeat === 'weekly' ? d.days.map(Number) : [];
  $('#td-days', sheet).hidden = d.repeat !== 'weekly';
  $$('#td-days [data-d]', sheet).forEach((b) => b.setAttribute('aria-pressed', String(ds.includes(Number(b.dataset.d)))));
  const listKind = d.kind === 'shop' || d.kind === 'prep';
  $('#td-items-f', sheet).hidden = !listKind;
  $('#td-items-lbl', sheet).textContent = d.kind === 'prep' ? '재료' : '살 것';
  // 쉼표·줄바꿈으로 여러 개를 한 번에 넣을 수 있다는 건 입력칸 안에서 알려 줘요
  $('#td-item', sheet).placeholder = d.kind === 'prep' ? '닭가슴살, 브로콜리 (쉼표로 여러 개)' : '우유, 계란, 두부 (쉼표로 여러 개)';
  $('#td-items-hint', sheet).textContent = '';
  $('#td-title', sheet).placeholder = d.kind === 'shop' ? '할 일 (비우면 장보기)' : d.kind === 'prep' ? '할 일 (예: 닭가슴살 삶아 두기)' : '할 일';
  renderShopEdit();
  $$('#td-dates [data-val]', sheet).forEach((b) => b.setAttribute('aria-pressed', String(todoDate(b.dataset.val) === (d.date || ''))));
  const di = $('#td-date', sheet);
  if (di.value !== (d.date || '')) di.value = d.date || '';
  if (F.ideasKind === d.kind) return; // 추천은 종류가 바뀔 때만 다시 그려요
  F.ideasKind = d.kind;
  // 밀프랩은 추천 칩 없이 직접 적어요
  const ideas = d.kind === 'prep' ? [] : PL.todoIdeas(d.kind).slice(0, 4);
  $('#td-ideas', sheet).innerHTML = ideas
    .map((x, i) => `<button type="button" class="pill sm" data-action="todo-idea" data-i="${i}" title="${esc(x.why || '')}">${esc(x.title)}</button>`)
    .join('');
  F.ideas = ideas;
}

/** 입력 화면의 살 것 목록과 '거의 다 쓴 재료' 추천 */
export function renderShopEdit() {
  const d = F.d;
  if (d.kind !== 'shop' && d.kind !== 'prep') return;
  const lots = T.pantry();
  const prep = d.kind === 'prep';
  const ps = prep ? PL.prepStock(d.items, lots).list : [];
  const others = prep ? null : PL.listedElsewhere(S.todos(), d.id);
  const del = (it, i) => `<button type="button" class="icon-btn plain sm" data-action="td-item-del" data-i="${i}" aria-label="${esc(it.name)} 빼기">${svg(P.close, 14)}</button>`;
  $('#td-items', sheet).innerHTML = d.items
    .map((it, i) => {
      if (!prep) {
        // 예전에 겹쳐 넣은 품목은 어느 장보기에 또 있는지 알려 줘요
        const w = !it.done && others.where(it.name);
        return `<li class="${it.done ? 'on' : ''}"><span class="nm">${it.done ? `${svg(P.check, 12, 3)} ` : ''}${esc(it.name)}</span>${w ? `<span class="st dup">${esc(dayTitle(w))}에도 있어요</span>` : ''}${del(it, i)}</li>`;
      }
      const x = ps[i];
      const left = x.have ? x.lots.map((l) => T.amountText(l.left, l.kind, l.unit)).join(' + ') : '';
      return `<li class="ing-st ${x.have ? 'have' : 'need'}"><span class="nm"><span class="dot" aria-hidden="true"></span>${esc(it.name)}</span><span class="st">${x.have ? `있어요 · ${esc(left)}` : '사야 해요'}</span>${del(it, i)}</li>`;
    })
    .join('');
  const sum = $('#td-stock', sheet);
  if (sum) {
    const need = ps.filter((x) => !x.have).length;
    sum.textContent = prep && ps.length ? (need ? `냉장고에 ${ps.length - need}개 있고, ${need}개는 사야 해요` : '재료가 냉장고에 다 있어요') : '';
  }
  const have = new Set(d.items.map((it) => it.name));
  // 밀프랩: 예전에 같은 음식을 만든 적이 있으면 그때 재료를 먼저 추천해요 ('카레 만들어 두기' → 지난번 카레)
  const recipe = prep ? PL.pastRecipe(prepMenu(d.title || '')) : null;
  const rNames = recipe ? recipe.names.filter((n) => !have.has(n)) : [];
  F.recipe = rNames.length ? rNames : null;
  const sugg = (prep ? PL.pantryNames(lots) : PL.lowItems(lots)).filter((n) => !have.has(n) && !rNames.includes(n) && !(others && others.has(n)));
  // 냉장고에 남은 양을 칩에 붙여요: 있으면 '남은 260g', 지난번 재료인데 없으면 '없어요'(사야 해요)
  const leftNote = (n, none = '') => {
    const t = PL.leftText(n, lots);
    return t ? `남은 ${t}` : none;
  };
  const chip = (n, from = '', note = '') =>
    `<button type="button" class="pill sm" data-action="td-item-low" data-val="${esc(n)}"${from ? ` data-from="${esc(from)}"` : ''}>+ ${esc(n)}${note ? ` <small>${esc(note)}</small>` : ''}</button>`;
  // 장보기: 밀프랩에 적었는데 냉장고에 없고 아직 어느 장보기에도 없는 재료를 먼저 보여 줘요
  const needs = prep ? [] : PL.prepNeeds(S.todos(), lots).filter((x) => !have.has(x.name));
  $('#td-low', sheet).innerHTML =
    (rNames.length
      ? `<span class="muted small">지난번 ${esc(recipe.menu)}${recipe.date ? `(${T.shortDay(recipe.date)})` : ''} 재료</span><button type="button" class="pill sm recipe-all" data-action="td-recipe-all">모두 넣기 ${rNames.length}</button>${rNames.map((n) => chip(n, '', lots.length ? leftNote(n, '없어요') : '')).join('')}`
      : '') +
    (needs.length ? `<span class="muted small">밀프랩에 필요한 재료</span>${needs.map((x) => chip(x.name, x.from)).join('')}` : '') +
    (sugg.length ? `<span class="muted small">${prep ? '냉장고에 있는 재료' : '거의 다 쓴 재료'}</span>${sugg.map((n) => chip(n, '', leftNote(n))).join('')}` : '');
  // 밀프랩: 없는 재료(아직 장보기에 없는 것)가 있으면 저장할 때 장보기에도 넣을지 물어봐요
  const box = $('#td-toshop-f', sheet);
  if (box) {
    const listed = prep ? PL.listedNames(S.todos()) : new Set();
    const toBuy = ps.filter((x) => !x.have && !listed.has(x.name)).length;
    box.hidden = !prep || !toBuy;
    if (toBuy) {
      if (F.toShop === undefined) F.toShop = true;
      $('#td-toshop-n', sheet).textContent = String(toBuy);
      $('#td-toshop', sheet).checked = F.toShop;
    }
  }
}
/** 장보기 할 일 이름과 날짜: '장보기(12.08 화)' */
export const dayTitle = (t) => `${t.title}${t.date ? `(${T.shortDay(t.date)})` : ''}`;

/** 장보기 입력에 넣을 이름에서 다른 장보기 목록에 이미 있는 것은 빼고, 뺀 것을 알려 줘요 */
export function dropDupes(names) {
  if (F.d.kind !== 'shop') return names;
  const r = PL.splitDupes(names, S.todos(), F.d.id);
  if (r.dup.length) {
    const groups = new Map();
    for (const n of r.dup) {
      const k = dayTitle(r.where(n));
      groups.set(k, [...(groups.get(k) || []), n]);
    }
    toast(`${[...groups].map(([k, ns]) => `${ns.join('·')}은(는) ${k}에 있어요`).join(' / ')}`, 3600);
  }
  return r.add;
}

export function addTodoItems(text) {
  const inp = $('#td-item', sheet);
  const all = PL.splitItems(text ?? inp.value);
  if (!all.length) return inp.focus();
  const names = dropDupes(all);
  F.d.items = PL.addItems(F.d.items, names);
  inp.value = '';
  renderShopEdit();
  inp.focus();
}

export function saveTodo() {
  const d = F.d;
  // 넣기를 누르지 않고 적어만 둔 것도 함께 넣어요
  const pending = $('#td-item', sheet);
  const listKind = d.kind === 'shop' || d.kind === 'prep';
  if (listKind && pending && pending.value.trim()) d.items = PL.addItems(d.items, dropDupes(PL.splitItems(pending.value)));
  if (!listKind) d.items = [];
  d.title = (d.title || '').trim();
  if (!d.title && d.kind === 'shop' && d.items.length) d.title = '장보기';
  if (!d.title) return toast('할 일을 적어 주세요');
  if (!d.items.length) delete d.items;
  d.memo = (d.memo || '').trim();
  d.servings = d.kind === 'prep' ? Math.max(1, num(d.servings) || 1) : '';
  if (d.when !== 'am' && d.when !== 'pm') delete d.when;
  const rp = PL.normalizeRepeat(d, T.today());
  d.repeat = rp.repeat;
  if (rp.days) d.days = rp.days;
  else delete d.days;
  const isNew = F.isNew;
  // 적어만 두고 '넣기'를 안 누른 재료도 위에서 넣었으니, 사야 할 게 있는지 지금 다시 봐요 (기본은 켜짐)
  const toShop =
    d.kind === 'prep' && !d.done && F.toShop !== false && PL.prepStock(d.items || []).list.some((x) => !x.have && !PL.listedNames(S.todos()).has(x.name));
  closeSheet();
  const saved = S.upsert('todos', d);
  const msg = isNew ? `'${d.title}'을(를) 추가했어요` : '수정했어요';
  if (!toShop) return toast(msg);
  // 없는 재료를 장보기 목록에 복사해요 (A 방식과 같은 규칙). 되돌리기는 장보기 쪽만 되돌려요
  const r = PL.prepToShop(saved, T.today());
  if (!r.todo) return toast(msg);
  const prev = r.created ? null : structuredClone(S.getTodo(r.todo.id));
  const shop = S.upsert('todos', r.todo);
  undoToast(`${msg} · 장보기에 ${r.added.join('·')} 넣었어요`, () => {
    if (prev) S.upsert('todos', prev);
    else S.remove('todos', shop.id);
    toast('장보기에 넣은 것을 되돌렸어요');
  });
}

/** 밀프랩 할 일 이름 → 대량 조리 메뉴: '양배추로 밀프랩' → 양배추, '카레 만들어 두기' → 카레, 그 밖에는 그대로 */
export function prepMenu(title) {
  const m = title.match(/^(.+?)(?:으?로 밀프랩| 만들어 두기| 만들기)$/);
  return m ? m[1].trim() : title;
}

/** 지난 날짜의 기록으로 할 일을 끝냈으면 끝낸 시각을 그날로 (시·분은 지금) */
export function doneOn(date) {
  if (!date || date >= T.today()) return {};
  const [y, m, d] = date.split('-').map(Number);
  const now = new Date();
  return { doneAt: new Date(y, m - 1, d, now.getHours(), now.getMinutes()).getTime() };
}

/** 할 일 끝내기. 매주 반복이면 다음 주 할 일을 만들고, 되돌리기로 둘 다 되돌릴 수 있어요 */
export function completeTodo(id, extra = {}, quiet = false) {
  const t = S.getTodo(id);
  if (!t || t.done) return;
  const before = structuredClone(t);
  const nx = PL.nextRepeat(t, T.today());
  const created = nx ? S.upsert('todos', nx) : null;
  // 다음 주 할 일을 기억해 두면, 나중에 '다시 할 일로' 되돌릴 때 함께 지울 수 있어요
  S.upsert('todos', { ...t, done: true, doneAt: Date.now(), ...(created ? { nextId: created.id } : {}), ...extra });
  if (quiet) return;
  undoToast(created ? `끝냈어요 · 다음 날짜 ${T.shortDay(created.date)}` : '끝냈어요', () => {
    S.upsert('todos', before);
    if (created) S.remove('todos', created.id);
    toast('되돌렸어요');
  });
}
