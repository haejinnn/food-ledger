// 기록 폼: 끼니 · 추가·수정 요청 · 대량 조리 · 운동 · 구매 · 원래 있던 재료
import * as S from './store.js';
import { CATS, MEALS, TYPES } from './store.js';
import * as T from './stats.js';
import * as N from './nutrition.js';
import * as PL from './plan.js';
import * as DS from './design.js';
import { $, $$, F, P, PORTIONS, STAR, dec, esc, fmt, hydrate, num, safeId, setBg, setF, sheet, state, svg, toast, undoToast, won } from './ui.js';
import { completeTodo, doneOn } from './todo.js';
import { names } from './orders.js';
import { batchPickLines } from './pantry.js';

// 지금 시각으로 끼니 짐작 (먹은 시간으로 끼니를 고를 때와 같은 기준)
export const guessMeal = () => T.mealFromTime(DS.nowTime()) || '간식';
export const ingCost = (list) => Math.round(T.sum(list, T.ingCost));

// 알림은 시트가 열려 있으면 시트 안으로 옮겨 보여 줘요. 시트 내용을 바꾸거나 비우기 전에 밖으로 빼 둬야 사라지지 않아요.
export function rescueToast() {
  const t = document.getElementById('toast');
  if (t && t.parentElement !== document.body) document.body.appendChild(t);
}
export function openSheet(html) {
  rescueToast();
  sheet.innerHTML = html;
  $$('textarea.grow', sheet).forEach(growText);
  if (!sheet.open) {
    sheet.showModal();
    // 창을 열면 브라우저가 첫 버튼(왼쪽 위 닫기 X)에 초점을 줘서, 아이폰에서는 X 둘레에 초점 테두리(동그라미)가 보여요.
    // 창 자체에 초점을 둬요 (화면 읽기 프로그램도 창 제목부터 읽어요). 키보드로 Tab을 누르면 X부터 갈 수 있어요.
    sheet.focus({ preventScroll: true });
  }
  sheet.scrollTop = 0;
}
export function closeSheet() {
  if (sheet.open) sheet.close();
}
export const sheetHead = (title, date, menu = '') => `
  <div class="sheet-h">
    <button type="button" class="icon-btn plain" data-action="close" aria-label="닫기">${svg(P.close)}</button>
    <h2>${title}</h2>
    <label class="visually-hidden" for="f-date">날짜</label>
    <input id="f-date" type="date" class="input date" data-f="date" value="${esc(date)}" max="${T.today()}" required>
    ${menu}
  </div>`;
/**
 * 제목 오른쪽 '⋯' 메뉴: 삭제·다시 열기처럼 가끔 쓰는 버튼을 모아 창 아래를 짧게 해요.
 * items: [{ action, label, id?, danger?, attrs? }] (없는 건 빼요)
 */
export function sheetMenu(items) {
  const list = items.filter(Boolean);
  if (!list.length) return '';
  return `<div class="sheet-more">
      <button type="button" class="icon-btn plain" data-action="sheet-menu" aria-label="더 보기" aria-haspopup="menu" aria-expanded="false">${svg(P.more, 20)}</button>
      <div class="sheet-menu" role="menu" hidden>${list
        .map((x) => `<button type="button" role="menuitem" class="${x.danger ? 'danger-text' : ''}" data-action="${x.action}"${x.id ? ` data-id="${esc(x.id)}"` : ''}${x.attrs || ''}>${x.label}</button>`)
        .join('')}</div>
    </div>`;
}
/** 메모 칸: 처음엔 한 줄, 적는 만큼 늘어나요 */
export function growText(t) {
  t.style.height = 'auto';
  t.style.height = `${Math.max(48, t.scrollHeight + 2)}px`;
}
const delItem = (label = '이 기록 삭제') => ({ action: 'delete', label, danger: true });

// ---------- 추가·수정 요청 ----------
export const REQ_TYPES = [
  ['add', '추가해 주세요'],
  ['fix', '고쳐 주세요'],
];
export const reqLabel = (k) => (REQ_TYPES.find((x) => x[0] === k) || REQ_TYPES[0])[1];
/**
 * 모든 사용자의 요청: 지금 사용자 것(mine)과, 이 기기에 받아 둔 다른 사용자 것(who = 이름).
 * 요청은 적은 사용자 기록에 저장돼서, 사용자를 바꾸면 안 보여 '없어졌다'고 느껴졌어요.
 */
export function allRequests() {
  const me = S.activeId();
  const out = S.requests().map((r) => ({ ...r, mine: true }));
  for (const p of S.profiles()) {
    if (p.id === me) continue;
    let theirs = [];
    try {
      theirs = S.peek(p.id, () => S.requests());
    } catch {}
    for (const r of theirs) out.push({ ...r, mine: false, who: p.name });
  }
  return out.sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0));
}
export function requestList() {
  const list = allRequests();
  if (!list.length) return '<p class="hint">아직 적은 요청이 없어요.</p>';
  // 다른 사용자가 적은 요청은 보기만 해요 (그 사용자로 바꾸면 고치거나 지울 수 있어요)
  return `<ul class="req-list">${list
    .map(
      (r) => `<li class="${r.done ? 'done' : ''}">
        ${
          r.mine
            ? `<button type="button" class="req-ck plain" data-action="req-done" data-id="${esc(r.id)}" aria-pressed="${!!r.done}" aria-label="${r.done ? '반영됨, 다시 열기' : '반영됨으로 표시'}"><span class="box" aria-hidden="true">${r.done ? svg(P.check, 12, 3) : ''}</span></button>`
            : `<span class="req-ck" aria-hidden="true"><span class="box ${r.done ? 'on' : ''}">${r.done ? svg(P.check, 12, 3) : ''}</span></span>`
        }
        <span class="req-body"><small class="muted">${reqLabel(r.type)} · ${T.shortDay(r.date || T.today())}${r.who ? ` · ${esc(r.who)}` : ''}${r.done ? ' · 반영됨' : r.hold ? ' · 검토 중' : ''}</small><span class="req-text">${esc(r.text)}</span>${r.reply ? `<span class="req-reply">↳ ${esc(r.reply)}</span>` : ''}</span>
        ${r.mine ? `<button type="button" class="icon-btn plain sm" data-action="req-del" data-id="${esc(r.id)}" aria-label="요청 지우기">${svg(P.close, 14)}</button>` : ''}
      </li>`,
    )
    .join('')}</ul>`;
}
export function openRequests() {
  setF({ kind: 'request', isNew: true, d: { type: 'add', text: '' } });
  openSheet(`
  <form class="sheet-form" data-form="request" novalidate>
    <div class="sheet-h">
      <button type="button" class="icon-btn plain" data-action="close" aria-label="닫기">${svg(P.close)}</button>
      <h2>추가·수정 요청</h2><span></span>
    </div>
    <p class="hint">앱에 더하고 싶은 기능이나 고칠 점을 적어 두세요. 동기화하면 비공개 저장소에 남고, 정기적으로 확인해서 반영하면 '반영됨'과 답글이 달려요.</p>
    <div class="seg cols2">${REQ_TYPES.map(([k, l]) => `<button type="button" class="chip" data-group="type" data-val="${k}">${l}</button>`).join('')}</div>
    <div class="field"><label for="r-text">내용</label>
      <textarea id="r-text" class="input" data-f="text" rows="4" maxlength="1000" placeholder="예) 홈에서 물 마신 양도 기록하고 싶어요"></textarea>
    </div>
    <button type="submit" class="btn block">접수하기</button>
    <section class="sec req-sec">
      <div class="row"><h3>접수한 요청</h3><button type="button" class="link-btn tiny" data-action="req-copy">아직 안 된 것 복사</button></div>
      <div id="req-list">${requestList()}</div>
    </section>
  </form>`);
  refreshRequest();
}
export function refreshRequest() {
  $$('[data-group]', sheet).forEach((b) => b.setAttribute('aria-pressed', String(F.d[b.dataset.group] === b.dataset.val)));
}
export function saveRequest() {
  const text = (F.d.text || '').trim();
  if (!text) return toast('내용을 적어 주세요');
  S.upsert('requests', { type: F.d.type || 'add', text, date: T.today(), done: false });
  F.d.text = '';
  $('#r-text', sheet).value = '';
  $('#req-list', sheet).innerHTML = requestList();
  toast('접수했어요');
}

export function openMeal(id, { meal = '', menu = '', type = '' } = {}) {
  const rec = id ? S.getMeal(id) : null;
  if (id && !rec) return toast('기록을 찾을 수 없어요');
  const isToday = state.date === T.today();
  const now = DS.nowTime();
  // 새 기록은 늘 지금 시각을 먹은 시간으로 채워요 (고칠 수 있어요)
  const pickMeal = meal || (isToday ? guessMeal() : '점심');
  setF({
    kind: 'meal',
    isNew: !rec,
    photoBlob: null,
    photoRemoved: false,
    mealPicked: !!meal, // 끼니를 직접 고르면 시간을 바꿔도 끼니는 그대로
    d: rec
      ? structuredClone(rec)
      : { date: state.date, meal: pickMeal, time: now, type: TYPES[type] ? type : 'home', menu, cost: 0, ingredients: [], rating: 0, memo: '', photo: null, inCard: true },
  });
  F.d.ingredients = Array.isArray(F.d.ingredients) ? F.d.ingredients : [];
  F.d.dishes = Array.isArray(F.d.dishes) ? F.d.dishes : [];
  const d = F.d;
  const menus = T.recentValues(S.meals(), 'menu');
  const groc = [...new Set(T.purchasedItems().map((x) => x.name))];
  const tpls = [...S.templates()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const bs = T.openBatches();
  F.prevBatch = rec ? rec.batchId || null : null;
  openSheet(`
  <form class="sheet-form" data-form="meal" novalidate>
    ${sheetHead(F.isNew ? '끼니 기록' : '기록 수정', d.date, F.isNew ? '' : sheetMenu([delItem()]))}
    <div class="meal-top">
      <div class="photo-pick sm" id="photo-pick">${svg(P.camera, 22, 1.6)}<span>사진</span>
        <input type="file" accept="image/*" data-f="photo" aria-label="사진 선택"></div>
      <div class="field grow"><label for="f-menu">메뉴</label>
        <input id="f-menu" class="input" data-f="menu" value="${esc(d.menu)}" placeholder="예) 닭가슴살 덮밥" autocomplete="off" list="dl-menu" maxlength="60">
        <datalist id="dl-menu">${menus.map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>
        <button type="button" class="link-btn danger-text self-start" data-action="remove-photo" id="photo-remove" hidden>사진 지우기</button>
      </div>
    </div>
    <div class="batch-pick" id="batch-pick">
      <span class="lbl">만들어 둔 음식에서 한 끼</span>
      ${batchPickLines(bs)}
    </div>
    <div class="batch-on" id="batch-on" hidden>
      <span class="grow"><b id="batch-on-name"></b><small id="batch-on-meta"></small></span>
      <button type="button" class="link-btn" data-action="unuse-batch">연결 해제</button>
    </div>

    ${
        tpls.length
          ? `<div class="chips scroll-line tpl-row" role="group" aria-label="자주 먹는 메뉴">${tpls
              .map((t) => `<button type="button" class="pill" data-action="use-tpl" data-id="${esc(t.id)}">${esc(t.menu)}</button>`)
              .join('')}</div>`
          : ''
      }

    <fieldset><legend class="legend-row"><span>끼니</span>
        <label class="meal-time-f">먹은 시간<input id="f-time" type="time" class="input" data-f="time" value="${esc(T.mealClock(d))}"></label></legend>
      <div class="seg cols4">${MEALS.map((m) => `<button type="button" class="chip" data-group="meal" data-val="${m}">${m}</button>`).join('')}</div>
    </fieldset>
    <fieldset><legend>유형</legend>
      <div class="seg cols5">${Object.entries(TYPES)
        .map(([k, t]) => `<button type="button" class="chip type" data-group="type" data-val="${k}" style="--bg:${t.bg};--fg:${t.fg}">${t.label}</button>`)
        .join('')}</div>
    </fieldset>

    <details class="fold" id="home-box" ${F.isNew ? 'open' : ''}>
      <summary><h3 id="home-box-h">재료 원가로 계산</h3><b class="num fold-sum" id="home-total-sum"></b></summary>
      <div class="cost-box">
      <p class="hint" id="home-box-hint">구매한 품목에서 고르면 가격·용량이 채워져요. 쓴 양(g)을 적으면 그만큼만 계산해요.</p>
      <div class="ing-suggest" id="ing-suggest" hidden></div>
      <div class="ing head" aria-hidden="true"><span>재료</span><span class="r">산 가격</span><span class="r">쓴 양</span><span></span></div>
      <div id="ing-list"></div>
      <div class="ing-picker" id="ing-picker" hidden>
        <input class="input" id="ing-search" placeholder="구매한 품목 검색" autocomplete="off" aria-label="구매한 품목 검색">
        <ul class="pick-list" id="pick-list"></ul>
        <div class="grid2">
          <button type="button" class="btn ghost" data-action="ing-manual">직접 입력</button>
          <button type="button" class="btn" data-action="ing-picker-close">완료</button>
        </div>
      </div>
      <button type="button" class="link-btn self-start" data-action="add-ing" id="add-ing">+ 재료 추가</button>
      <div class="field" id="home-manual"><label for="f-homecost" class="hint">재료 없이 원가만 적어도 돼요</label>
        <div class="money"><span>₩</span><input id="f-homecost" data-f="cost" inputmode="numeric" placeholder="0" value="${fmt(d.cost)}"></div>
      </div>
      <div class="row total"><span id="home-total-l">이 한 끼 원가</span><b class="num" id="home-total"></b></div>
      <datalist id="dl-groc">${groc.map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>
      </div>
    </details>

    <div class="field" id="paid-box"><label for="f-amount">결제 금액</label>
      <div class="money"><span>₩</span><input id="f-amount" data-f="cost" inputmode="numeric" placeholder="0" value="${fmt(d.cost)}"></div>
      <p class="hint">배달·외식·편의점·카페 금액은 가계부 지출에 자동으로 들어가요.</p>
    </div>

    <details class="fold" id="nutr-fold" ${F.isNew && (d.dishes || []).length ? 'open' : ''}>
      <summary><h3>영양</h3><em class="ftag auto" id="nutr-auto-tag" hidden>자동</em><span class="nutr-sum num fold-sum" id="nutr-sum"></span></summary>
    <section class="nutr-box" id="nutr-box">
      <p class="hint" id="nutr-src"></p>
      <p class="auto-note" id="nutr-auto" hidden>메뉴 이름으로 자동 추가했어요 <button type="button" class="link-btn tiny" data-action="auto-off">자동 추가 빼기</button></p>
      <ul class="nutr-break" id="nutr-break" aria-label="음식·재료별 영양"></ul>
      <div id="nutr-unknown"></div>
      <div id="food-new"></div>
      <div class="dish-list" id="dish-list"></div>
      <div class="chips" id="dish-suggest"></div>
      <input class="input" id="dish-search" placeholder="음식·재료·가공식품 찾기 (예: 공기밥, 올리브유, 아몬드브리즈)" autocomplete="off" aria-label="음식 찾아 더하기">
      <ul class="pick-list" id="dish-results" hidden></ul>
      <details class="nutr-manual" ${d.nutrManual && Number(d.nutrManual.kcal) ? 'open' : ''}><summary>직접 적기</summary>
        <div class="nm-grid">${[
          ['kcal', '열량 kcal'],
          ['c', '탄수화물 g'],
          ['p', '단백질 g'],
          ['f', '지방 g'],
        ]
          .map(([k, l]) => `<label><span>${l}</span><input class="input num" data-nm="${k}" inputmode="decimal" value="${d.nutrManual && d.nutrManual[k] !== undefined && d.nutrManual[k] !== '' ? esc(String(d.nutrManual[k])) : ''}"></label>`)
          .join('')}</div>
        <p class="hint">열량을 적으면 자동 계산 대신 이 값을 써요. 비우면 다시 자동으로 계산해요.</p>
      </details>
    </section>
    </details>

    <details class="fold" id="more-fold" ${d.memo || d.rating ? 'open' : ''}>
      <summary><h3>만족도 · 메모</h3><span class="fold-sum muted">${d.rating ? `★ ${Number(d.rating)}` : ''}</span></summary>
      <div class="fold-body">
    <div class="field"><span class="lbl" id="lbl-rate">만족도</span>
      <div class="stars" role="group" aria-labelledby="lbl-rate">${[1, 2, 3, 4, 5]
        .map((n) => `<button type="button" class="star" data-action="rate" data-n="${n}" aria-label="별점 ${n}점">${STAR}</button>`)
        .join('')}</div>
    </div>
    <div class="field"><label for="f-memo">메모</label>
      <textarea id="f-memo" class="input grow" data-f="memo" rows="1" placeholder="맛, 양, 다음엔 이렇게…" maxlength="300">${esc(d.memo)}</textarea>
    </div>
    <label class="switch"><span>인스타 카드에 포함하기</span><input type="checkbox" data-f="inCard" ${d.inCard !== false ? 'checked' : ''}></label>
    <label class="switch" id="tpl-switch"><span>자주 먹는 메뉴로 저장<small>메뉴·유형·재료 구성을 다음에 한 번에 불러와요</small></span><input type="checkbox" data-f="saveTpl"></label>
      </div>
    </details>
    <button type="submit" class="btn block">저장하기</button>
  </form>`);
  renderIngList();
  refreshMeal();
}

export const sizeUnit = (s) => (s ? (s.kind === 'ea' ? s.unit : s.kind) : '');
// 산 용량을 모르는데 쓴 양(g)만 적었으면 재료비를 나눌 수 없어 비워 둬요 (산 용량을 적으면 계산돼요)
export const ingCostText = (it) => (Number(it.price) ? won(T.ingCost(it)) : '');

// 이 기록을 만들기 전의 냉장고 재료 (고치는 기록이 이미 쓴 양은 남은 양에서 빼지 않아요). 폼마다 한 번만 계산해요
const fridgeLots = () => F.fridge || (F.fridge = T.pantryAll({ exceptId: F.d && F.d.id }).filter((l) => l.left > l.amount * 0.001));
/** 재료 줄 아래에 보일 냉장고 남은 양 안내 */
export const ingLeftHint = (it) => PL.ingLeft(it, fridgeLots(), { saved: !F.isNew });

export function ingRow(it, i) {
  const s = T.parseSize(it.size);
  // 쓴 양은 언제나 숫자로 적어요: 용량을 알면 그 단위(g·ml·개), 모르면 g.
  // 비워 두면 전부 쓴 것으로 봐요. 예전에 1/2처럼 고른 기록은 그 비율을 안내 글자로 보여 줘요.
  const unit = s ? sizeUnit(s) : 'g';
  const old = !Number(it.used) && Number(it.portion) && Math.abs(Number(it.portion) - 1) > 1e-6 ? (PORTIONS.find(([v]) => Math.abs(v - Number(it.portion)) < 1e-6) || [])[1] : '';
  const use = `<span class="cell use-cell"><input class="input num" data-ing="used" inputmode="decimal" value="${it.used ? esc(String(it.used)) : ''}" placeholder="${esc(old || '전부')}" aria-label="쓴 양 (${unit})"><i>${esc(unit)}</i><small data-cost>${ingCostText(it)}</small></span>`;
  const lh = ingLeftHint(it);
  const sizeLine = `<div class="ing-size" ${s || !Number(it.used) ? 'hidden' : ''}><label>산 용량 <input class="input" data-ing="size" value="${esc(it.size || '')}" placeholder="예) 500g" maxlength="20" aria-label="산 용량"></label><span>지금은 산 가격 전체로 계산돼요. 적으면 쓴 만큼만 계산해요</span></div>`;
  return `<div class="ing" data-i="${i}">
    <input class="input" data-ing="name" list="dl-groc" value="${esc(it.name)}" placeholder="재료" aria-label="재료 이름" maxlength="40">
    <span class="cell"><input class="input num" data-ing="price" inputmode="numeric" value="${fmt(it.price)}" placeholder="가격" aria-label="산 가격"><small>${esc(it.size || '')}</small></span>
    ${use}
    <button type="button" class="icon-btn plain sm" data-action="del-ing" aria-label="재료 삭제">${svg(P.close, 14)}</button>
    ${sizeLine}
    <div class="ing-left ${lh.warn ? 'warn' : lh.none ? 'none' : ''}" data-left ${lh.text ? '' : 'hidden'}>${esc(lh.text)}</div>
  </div>`;
}

// 구매한 품목 고르기
export function renderPickList() {
  const box = $('#pick-list', sheet);
  if (!box) return;
  const q = ($('#ing-search', sheet).value || '').replace(/\s+/g, '');
  const added = new Set(F.d.ingredients.map((x) => `${(x.name || '').trim()}|${x.size || ''}`));
  const list = F.pickItems.map((x, k) => ({ ...x, k })).filter((x) => !q || x.name.replace(/\s+/g, '').includes(q));
  const shown = list.slice(0, 40);
  const hasFridge = shown.some((x) => x.left != null);
  box.innerHTML = list.length
    ? shown
        .map((x, i) => {
          const on = added.has(`${x.name}|${x.size}`);
          const unit = T.unitPrice(x.price, x.size);
          // 일부를 쓰고 남았으면 '남은 1.2kg / 1.5kg'(남은 양 / 산 양). 하나도 안 썼으면 위 소제목('냉장고에 남은 재료')이 알려 줘서 산 용량·단가만
          const small = x.partial
            ? `<b class="left">남은 ${esc(T.amountText(x.left, x.kind, x.unit))}</b> / ${esc(T.amountText(x.amount, x.kind, x.unit))}`
            : esc([x.size, unit].filter(Boolean).join(' · '));
          const head =
            hasFridge && i === 0
              ? `<li class="pick-h" aria-hidden="true">냉장고에 남은 재료</li>`
              : hasFridge && x.left == null && shown[i - 1] && shown[i - 1].left != null
                ? `<li class="pick-h" aria-hidden="true">산 적 있는 다른 품목</li>`
                : '';
          return `${head}<li><button type="button" class="pick ${on ? 'on' : ''}" data-action="pick-ing" data-k="${x.k}" aria-pressed="${on}">
            <span class="nm">${esc(x.name)}</span>
            <small>${small}</small>
            <span class="num">${on ? '추가됨' : fmt(x.price)}</span></button></li>`;
        })
        .join('')
    : `<li class="hint empty">${F.pickItems.length ? '찾는 품목이 없어요' : '아직 구매 기록에 적힌 품목이 없어요. 직접 입력해 주세요'}</li>`;
}

export function toggleIngPicker(open) {
  const pk = $('#ing-picker', sheet);
  pk.hidden = !open;
  $('#add-ing', sheet).hidden = open;
  if (open) {
    F.pickItems = T.pickableItems({ exceptId: F.d.id });
    $('#ing-search', sheet).value = '';
    renderPickList();
  }
}
export function renderIngList() {
  $('#ing-list', sheet).innerHTML = F.d.ingredients.map(ingRow).join('');
}

// 같은 이름으로 기록했던 음식(집밥 끼니·대량 조리)이 있으면 그때 쓴 재료를 추천해요. 누르면 넣어요
export function renderIngSuggest() {
  const box = $('#ing-suggest', sheet);
  if (!box) return;
  const d = F.d;
  const r = d.type === 'home' && !d.batchId && !F.ingSugOff && (d.menu || '').trim() ? PL.pastRecipe(d.menu, { exceptId: d.id, exact: true }) : null;
  const have = new Set((d.ingredients || []).map((x) => String(x.name || '').trim()));
  const bought = r ? T.purchasedItems() : [];
  const seen = new Set();
  const rest = r
    ? r.ingredients
        .map((g) => {
          const name = String(g.name).trim();
          const now = bought.find((x) => x.name === name && (x.size || '') === (g.size || '') && x.price);
          return { name, size: g.size || '', price: now ? now.price : Number(g.price) || 0, portion: g.portion || 1, used: g.used || '' };
        })
        .filter((x) => !have.has(x.name) && !seen.has(x.name) && seen.add(x.name))
    : [];
  F.ingSug = rest;
  box.hidden = !rest.length;
  if (!rest.length) return (box.innerHTML = '');
  box.innerHTML = `<div class="ing-sug-h"><span>${svg(P.list, 14, 2)}지난번 <b>${esc(r.menu)}</b> 재료 <small class="muted">${r.date ? T.shortDay(r.date) : ''}</small></span>
    <button type="button" class="icon-btn plain sm" data-action="ing-sug-off" aria-label="재료 추천 닫기">${svg(P.close, 12, 2)}</button></div>
    <div class="chips">${rest.length > 1 ? `<button type="button" class="pill sm recipe-all" data-action="ing-sug-all">모두 넣기 ${rest.length}</button>` : ''}${rest
      .map((x, k) => {
        // 지난번에 쓴 양 · 냉장고에 남은 양 ('120g · 남은 260g'), 냉장고에 없으면 '냉장고에 없어요'
        const lots = fridgeLots();
        const left = lots.length ? PL.leftText(x.name, lots) : '';
        const note = [Number(x.used) ? `${x.used}${sizeUnit(T.parseSize(x.size)) || 'g'}` : '', lots.length ? (left ? `남은 ${left}` : '냉장고에 없어요') : ''].filter(Boolean).join(' · ');
        return `<button type="button" class="pill sm" data-action="ing-sug" data-k="${k}">+ ${esc(x.name)}${note ? ` <small class="${lots.length && !left ? 'none' : ''}">${esc(note)}</small>` : ''}</button>`;
      })
      .join('')}</div>`;
}

export function refreshMeal() {
  const d = F.d;
  renderIngSuggest();
  $$('[data-group]', sheet).forEach((b) => b.setAttribute('aria-pressed', String(d[b.dataset.group] === b.dataset.val)));
  const home = d.type === 'home';
  if (d.batchId && !home) delete d.batchId;
  const bt = d.batchId ? S.getBatch(d.batchId) : null;
  $('#batch-on', sheet).hidden = !bt;
  $('#batch-pick', sheet).hidden = !!bt || !home;
  if (bt) {
    $('#batch-on-name', sheet).textContent = `${bt.menu} · 한 끼 ${won(T.batchInfo(bt).per)}`;
    $('#batch-on-meta', sheet).textContent = `${T.shortDay(bt.date)} 대량 조리 · ${bt.servings}끼 분량`;
  }
  // 만들어 둔 음식으로 먹을 때도 계란 프라이·김치처럼 곁들인 재료를 더할 수 있어요
  $('#home-box', sheet).hidden = !home;
  $('#home-box-h', sheet).textContent = bt ? '곁들여 먹은 것 (선택)' : '재료 원가로 계산';
  $('#home-box-hint', sheet).textContent = bt
    ? '반찬이나 더 넣은 재료를 적으면 재료비와 영양에 더해져요. 만들어 둔 음식은 위에서 한 끼 몫으로 계산돼요.'
    : '구매한 품목에서 고르면 가격·용량이 채워져요. 쓴 양(g)을 적으면 그만큼만 계산해요.';
  $('#home-total-l', sheet).textContent = bt ? '이 한 끼 합계' : '이 한 끼 원가';
  $('#tpl-switch', sheet).hidden = !!bt;
  $('#paid-box', sheet).hidden = home;
  const hasIng = d.ingredients.length > 0;
  $('#home-manual', sheet).hidden = hasIng || !!bt;
  if (bt) d.cost = batchMealCost(bt, d.ingredients);
  else if (home && hasIng) d.cost = ingCost(d.ingredients);
  $('#home-total', sheet).textContent = won(d.cost);
  // 접었을 때 한 줄 요약: '재료 2개 · ₩1,343'
  const ingN = d.ingredients.filter((it) => (it.name || '').trim()).length;
  $('#home-total-sum', sheet).textContent = `${ingN ? `재료 ${ingN}개 · ` : ''}${won(d.cost)}`;
  if ((d.dishes || []).some((x) => x.auto) && !autoAllowed()) d.dishes = d.dishes.filter((x) => !x.auto);
  $$('[data-f="cost"]', sheet).forEach((i) => {
    if (i !== document.activeElement) i.value = fmt(d.cost);
  });
  $$('.star', sheet).forEach((s) => s.classList.toggle('on', Number(s.dataset.n) <= (d.rating || 0)));
  renderNutr();
  const pick = $('#photo-pick', sheet);
  const hasPhoto = !!F.photoBlob || (!!d.photo && !F.photoRemoved);
  $('#photo-remove', sheet).hidden = !hasPhoto;
  if (F.photoBlob) {
    if (!F.photoURL) F.photoURL = URL.createObjectURL(F.photoBlob);
    delete pick.dataset.photo;
    setBg(pick, F.photoURL);
  } else if (d.photo && !F.photoRemoved && safeId(d.photo)) {
    pick.dataset.photo = d.photo;
    hydrate(sheet);
  } else {
    delete pick.dataset.photo;
    pick.style.backgroundImage = '';
    pick.classList.remove('has');
  }
}

export const SRC_TEXT = { manual: '직접 적은 값', batch: '대량 조리 한 끼 몫', ing: '재료와 쓴 양으로 계산', dish: '고른 음식 1인분 기준' };

// 계산하지 못한 재료: 표에 없으면 눌러서 직접 적고, 양을 모르면 알려만 줘요
export function unknownHtml(unknown) {
  const noFood = unknown.filter((x) => x.why === 'food');
  const noQty = unknown.filter((x) => x.why === 'qty');
  return [
    noFood.length
      ? `<p class="hint">영양 정보가 없는 재료 <span class="chips inline">${noFood
          .map((x) => `<button type="button" class="pill sm" data-action="food-new" data-name="${esc(x.name)}" data-size="${esc(x.size)}">${esc(x.name)} +</button>`)
          .join('')}</span></p>`
      : '',
    noQty.length ? `<p class="hint">용량을 몰라 빠진 재료: ${noQty.map((x) => esc(x.name)).join(', ')}</p>` : '',
  ].join('');
}

export function renderFoodNew() {
  const box = $('#food-new', sheet);
  if (!box) return;
  const x = F.foodNew;
  if (!x) return (box.innerHTML = '');
  box.innerHTML = `<div class="food-new">
    <div class="row"><b>${esc(x.name)}</b><div class="seg one-line">${[
      ['100g', '100g당'],
      ['ea', '1개당'],
    ]
      .map(([v, l]) => `<button type="button" class="pill sm" data-action="food-per" data-val="${v}" aria-pressed="${x.per === v}">${l}</button>`)
      .join('')}</div></div>
    <div class="nm-grid">${[
      ['kcal', '열량 kcal'],
      ['c', '탄수화물 g'],
      ['p', '단백질 g'],
      ['f', '지방 g'],
    ]
      .map(([k, l]) => `<label><span>${l}</span><input class="input num" data-fn="${k}" inputmode="decimal" value="${x[k] ?? ''}"></label>`)
      .join('')}</div>
    <p class="hint">포장지 영양성분표를 보고 적어 주세요. 다음부터는 이 이름을 자동으로 계산해요.</p>
    <div class="online-food">
      <button type="button" class="btn ghost sm" data-action="food-online">${svg(P.search, 15, 2)}온라인에서 찾기</button>
      <small class="muted">Open Food Facts(공개 식품 DB)에 이름만 보내요. 해외 제품 위주라 영어 이름이 더 잘 찾아져요.</small>
      <ul class="pick-list" id="online-results" hidden></ul>
    </div>
    <div class="grid2"><button type="button" class="btn ghost" data-action="food-cancel">취소</button><button type="button" class="btn" data-action="food-save">저장</button></div>
  </div>`;
  $('[data-fn="kcal"]', box).focus();
}

// ---- 메뉴 이름으로 영양 자동 등록 ----
// 새 기록에서만, 재료로 계산되는 끼니(집밥 재료·대량 조리)와 직접 적은 영양·불러온 자주 먹는 메뉴는 건드리지 않아요.
// 자동으로 더한 음식에는 auto 표시를 해 두고, 메뉴를 고치면 그것만 바꿔요. 양을 바꾸면 내가 고른 것으로 바뀌어요.
export function autoAllowed() {
  const d = F.d;
  if (!F.isNew || F.autoOff || F.tplUsed || d.batchId) return false;
  if (d.nutrManual && Number(d.nutrManual.kcal)) return false;
  if (d.type === 'home' && (d.ingredients || []).some((it) => (it.name || '').trim())) return false;
  return true;
}
export function applyAutoDishes() {
  if (!F || F.kind !== 'meal') return;
  const d = F.d;
  const before = JSON.stringify(d.dishes || []);
  d.dishes = (d.dishes || []).filter((x) => !x.auto);
  if (autoAllowed()) {
    for (const x of N.autoDishes(d.menu)) if (!d.dishes.some((y) => y.name === x.name)) d.dishes.push({ ...x, auto: true });
  }
  if (JSON.stringify(d.dishes) !== before) renderNutr();
}

// 음식·재료가 각각 얼마나인지: 칼로리 비중 막대와 탄·단·지
export const BREAK_TAG = { batch: '만들어 둔 음식', ing: '재료', dish: '음식', extra: '더한 재료' };
export function renderBreakdown(d, r) {
  const box = $('#nutr-break', sheet);
  if (!box) return;
  const rows = N.mealBreakdown(d);
  if (!rows.length) return (box.innerHTML = '');
  const total = rows.reduce((a, x) => a + (x.n ? x.n.kcal : 0), 0);
  box.innerHTML =
    (r && r.src === 'manual' ? '<li class="hint">직접 적은 값을 쓰고 있어요. 아래는 참고용 계산이에요.</li>' : '') +
    rows
      .map((x) => {
        const pct = x.n && total ? Math.round((x.n.kcal / total) * 100) : 0;
        return `<li class="${x.n ? '' : 'none'}">
        <div class="nb-top"><span class="nb-name"><b>${esc(x.name)}</b><em>${BREAK_TAG[x.src]}${x.amount ? ` · ${esc(x.amount)}` : ''}</em></span><span class="num nb-kcal">${x.n ? `${fmt(x.n.kcal) || 0}kcal` : x.why === 'qty' ? '양 모름' : '영양 정보 없음'}</span></div>
        ${x.n ? `<div class="nb-bar"><i style="width:${Math.max(2, pct)}%"></i></div><div class="nb-mac num"><span>탄 ${Math.round(x.n.c)}g</span><span>단 ${Math.round(x.n.p)}g</span><span>지 ${Math.round(x.n.f)}g</span><span class="pct">${pct}%</span></div>` : ''}
      </li>`;
      })
      .join('');
}

export function renderNutr() {
  if (!$('#nutr-box', sheet)) return;
  const d = F.d;
  const r = N.mealNutr(d);
  $('#nutr-sum', sheet).textContent = r.n ? N.nutrText(r.n, r.src !== 'manual') : '–';
  const hasBase = !!d.batchId || (d.type === 'home' && d.ingredients.length);
  $('#nutr-src', sheet).textContent = r.n
    ? `${SRC_TEXT[r.src] || ''}${r.src === 'batch' && d.ingredients.some((it) => (it.name || '').trim()) ? ' + 곁들인 재료' : ''}${r.src !== 'manual' && d.dishes.length && r.src !== 'dish' ? ' + 고른 음식' : ''} · 추정치예요`
    : hasBase
      ? '재료 용량을 알면 자동으로 계산해요. 아래에서 음식을 고르거나 직접 적어도 돼요.'
      : '메뉴에 맞는 음식을 고르면 1인분 기준으로 계산해요.';
  $('#nutr-unknown', sheet).innerHTML = r.src === 'manual' ? '' : unknownHtml(r.unknown);
  renderBreakdown(d, r);
  const hasAuto = (d.dishes || []).some((x) => x.auto);
  const an = $('#nutr-auto', sheet);
  if (an) an.hidden = !hasAuto;
  const at = $('#nutr-auto-tag', sheet);
  if (at) at.hidden = !hasAuto;
  $('#dish-list', sheet).innerHTML = d.dishes
    .map((x, i) => {
      if (x.ing) {
        const e = N.extraNutr(x);
        if (!e) return '';
        return `<div class="dish-row" data-i="${i}"><span class="nm">${esc(x.name)}<small>${fmt(e.kcal)}kcal</small></span>
        <button type="button" class="icon-btn sm" data-action="dish-amt" data-n="-1" aria-label="양 줄이기">−</button>
        <span class="amt num">${esc(N.extraAmount(x))}</span>
        <button type="button" class="icon-btn sm" data-action="dish-amt" data-n="1" aria-label="양 늘리기">+</button>
        <button type="button" class="icon-btn plain sm" data-action="dish-del" aria-label="${esc(x.name)} 빼기">${svg(P.close, 14)}</button></div>`;
      }
      const dish = N.getDish(x.name);
      if (!dish) return '';
      const amt = Number(x.amt) || 1;
      const autoTag = x.auto ? '<em class="ftag auto">자동</em>' : '';
      return `<div class="dish-row" data-i="${i}"><span class="nm">${esc(dish.name)}${autoTag}<small>${fmt(dish.kcal * amt)}kcal</small></span>
        <button type="button" class="icon-btn sm" data-action="dish-amt" data-n="-1" aria-label="양 줄이기">−</button>
        <span class="amt num">${amt}<small>${esc(dish.unit)}</small></span>
        <button type="button" class="icon-btn sm" data-action="dish-amt" data-n="1" aria-label="양 늘리기">+</button>
        <button type="button" class="icon-btn plain sm" data-action="dish-del" aria-label="${esc(dish.name)} 빼기">${svg(P.close, 14)}</button></div>`;
    })
    .join('');
  const added = new Set(d.dishes.map((x) => x.name));
  const sug = (hasBase ? [N.getDish('공기밥')] : N.suggestDishes(d.menu)).filter((x) => x && !added.has(x.name));
  $('#dish-suggest', sheet).innerHTML = r.src === 'manual' ? '' : sug.map((x) => `<button type="button" class="pill sm" data-action="dish-add" data-name="${esc(x.name)}">+ ${esc(x.name)} <small>${fmt(x.kcal)}kcal</small></button>`).join('');
}

// 음식·재료·가공식품을 함께 찾아요. 없으면 직접 적거나 온라인(Open Food Facts)에서 찾을 수 있어요.
export const FOOD_TAG = { dish: '음식', ing: '재료', product: '가공식품', custom: '내가 적음' };
export function renderDishResults() {
  const box = $('#dish-results', sheet);
  const q = $('#dish-search', sheet).value;
  const list = N.searchFoods(q);
  box.hidden = !q.trim();
  const tail = q.trim()
    ? `<li class="pick-more"><button type="button" class="link-btn tiny" data-action="food-new" data-name="${esc(q.trim())}" data-add="1">'${esc(q.trim())}' 영양 정보 직접 적기 · 온라인에서 찾기 ›</button></li>`
    : '';
  box.innerHTML =
    (list.length
      ? list
          .map((x) => {
            const tag = x.kind === 'dish' ? 'dish' : x.custom ? 'custom' : x.product ? 'product' : 'ing';
            return `<li><button type="button" class="pick" data-action="dish-add" data-kind="${x.kind}" data-name="${esc(x.name)}"><span class="nm">${esc(x.name)} <em class="ftag ${tag}">${FOOD_TAG[tag]}</em></span><small>${esc(x.unit)}</small><span class="num">${fmt(x.kcal)}kcal</span></button></li>`;
          })
          .join('')
      : `<li class="hint empty">찾는 음식이 없어요.</li>`) + tail;
}

export async function saveMeal() {
  // 사진을 저장하는 사이 두 번 누르거나 시트를 닫아도 한 번만 저장되게, 필요한 값은 먼저 꺼내 둬요
  if (F.saving) return;
  // 메뉴를 적자마자 저장해도 메뉴 이름으로 찾은 음식(영양)이 빠지지 않게 바로 맞춰요
  if (F.autoTimer) {
    clearTimeout(F.autoTimer);
    F.autoTimer = null;
    applyAutoDishes();
  }
  const form = F;
  const d = form.d;
  if (!d.date) return toast('날짜를 골라 주세요');
  if (d.date > T.today()) return toast('오늘 이후 날짜는 기록할 수 없어요');
  form.saving = true;
  const bt = d.batchId ? S.getBatch(d.batchId) : null;
  if (bt) {
    d.ingredients = d.ingredients.filter((it) => (it.name || '').trim() || Number(it.price));
    d.cost = batchMealCost(bt, d.ingredients);
  } else if (d.type === 'home') {
    delete d.batchId;
    d.ingredients = d.ingredients.filter((it) => (it.name || '').trim() || Number(it.price));
    if (d.ingredients.length) d.cost = ingCost(d.ingredients);
  } else {
    delete d.batchId;
    d.ingredients = [];
  }
  const prevBatch = form.prevBatch;
  d.dishes = (d.dishes || []).filter((x) => (x.ing ? N.findFood(x.name) : N.getDish(x.name))).map(({ auto, ...x }) => x);
  // 자동으로 찾은 음식을 끈 끼니는 나중에 음식 목록이 늘어도 다시 채우지 않아요
  if (form.autoOff) d.noAuto = true;
  if (!d.nutrManual || !Number(d.nutrManual.kcal)) delete d.nutrManual;
  const nr = N.mealNutr(d);
  if (nr.n) {
    d.nutr = nr.n;
    d.nutrSrc = nr.src;
    d.nutrDb = N.DB_VERSION;
  } else {
    delete d.nutr;
    delete d.nutrSrc;
  }
  d.menu = (d.menu || '').trim();
  d.cost = Number(d.cost) || 0;
  if (form.photoBlob) {
    const pid = S.uid();
    await S.putPhoto(pid, form.photoBlob);
    if (d.photo) S.discardPhoto(d.photo);
    d.photo = pid;
  } else if (form.photoRemoved && d.photo) {
    S.discardPhoto(d.photo);
    d.photo = null;
  }
  if (!T.mealClock(d)) delete d.time;
  state.date = d.date;
  const isNew = form.isNew;
  const saveTpl = form.saveTpl && d.menu && !d.batchId;
  if (F === form) closeSheet();
  if (saveTpl) {
    const old = S.templates().find((t) => t.menu === d.menu);
    S.upsert('templates', {
      ...(old ? { id: old.id, createdAt: old.createdAt } : {}),
      menu: d.menu,
      type: d.type,
      cost: d.type === 'home' ? 0 : d.cost,
      ingredients: d.ingredients.map(({ name, size, price, portion, used }) => ({ name, size: size || '', price, portion: portion || 1, used: used || '' })),
      dishes: d.dishes,
      ...(d.nutrManual ? { nutrManual: d.nutrManual } : {}),
    });
  }
  S.upsert('meals', d);
  if (d.batchId) settleBatch(d.batchId);
  if (prevBatch && prevBatch !== d.batchId) settleBatch(prevBatch);
  toast(isNew ? '기록했어요' : '수정했어요');
}

// ---------- 만들어 둔 음식: 남은 끼니 정리 (작은 창) ----------
// 남은 끼니를 '다른 사람이 먹었어요 · 기록 없이 내가 먹었어요 · 버렸어요 · 아직 남아 있어요'로 나눠요.
// 처음엔 모두 '아직 남아 있어요'. 한 줄을 누르면 남은 끼니를 모두 그걸로, −/+로 나눌 수 있어요 (합은 늘 남은 끼니 수).
// 일부만 정리하면 나머지는 냉장고에 그대로 남고, 남은 끼니가 0이 되면 끝나요.
let mini = null;
export function openLeftover(id) {
  const b = S.getBatch(id);
  if (!b || b.closed) return;
  const info = T.batchInfo(b);
  const left = info.left;
  if (!left) return;
  const prev = T.batchLeftover(b); // 전에 일부만 정리해 둔 끼니
  const n = { keep: left, other: 0, me: 0, waste: 0 };
  const rows = [...T.LEFTOVER_KINDS, ['keep', '아직 남아 있어요', '냉장고에 그대로 둬요']];
  const order = ['keep', 'other', 'me', 'waste']; // 한 끼 더할 때 가져오는 순서
  if (!mini) {
    mini = document.createElement('dialog');
    mini.className = 'mini';
    mini.setAttribute('aria-label', '남은 끼니 정리');
    document.body.appendChild(mini);
    mini.addEventListener('click', (e) => {
      if (e.target === mini) mini.close(); // 바깥(어두운 곳)을 누르면 닫혀요
    });
  }
  const paint = () => {
    const cost = Number(b.cost) || 0;
    const waste = prev.waste + n.waste;
    const used = info.eaten + prev.other + prev.me + n.other + n.me;
    const settle = left - n.keep;
    const perText = n.keep
      ? `정리 후 냉장고에 <b class="num">${n.keep}끼</b> 남아요 · 한 끼 <b class="num">${won(cost / Math.max(1, info.servings - waste))}</b>`
      : used
        ? `모두 정리돼요 · 재료비 ${won(cost)}를 먹은 ${used}끼에 나눠 한 끼 <b class="num">${won(cost / used)}</b>`
        : '모두 정리돼요 · 먹은 끼니가 없어서 재료비는 모두 버린 것으로 남아요';
    const already = T.leftoverText(b);
    mini.innerHTML = `<form class="mini-form" novalidate>
      <h2>남은 ${left}끼는 어떻게 됐나요?</h2>
      <p class="hint m0">${esc(b.menu)} · ${info.servings}끼 중 ${info.eaten}끼 기록함${already ? ` · 정리함: ${already}` : ''}</p>
      <div class="lo-list">${rows.map(
        ([k, label, hint]) => `<div class="lo-row ${n[k] ? 'on' : ''}">
          <button type="button" class="lo-name plain" data-lo-all="${k}" aria-pressed="${n[k] === left}"><b>${label}</b><small>${hint}</small></button>
          ${
            left > 1
              ? `<span class="lo-step"><button type="button" class="icon-btn sm" data-lo-k="${k}" data-lo-d="-1" aria-label="${label} 한 끼 빼기" ${n[k] ? '' : 'disabled'}>−</button><b class="num">${n[k]}</b><button type="button" class="icon-btn sm" data-lo-k="${k}" data-lo-d="1" aria-label="${label} 한 끼 더하기" ${n[k] < left ? '' : 'disabled'}>+</button></span>`
              : `<span class="lo-check" aria-hidden="true">${n[k] ? svg(P.check, 18, 2.4) : ''}</span>`
          }
        </div>`,
      ).join('')}</div>
      <p class="hint m0 lo-after">${perText}</p>
      <div class="mini-btns"><button type="button" class="btn ghost" data-lo-cancel>취소</button><button type="submit" class="btn" ${settle ? '' : 'disabled'}>${settle ? (n.keep ? `${settle}끼 정리하기` : '모두 정리하기') : '정리할 끼니를 골라 주세요'}</button></div>
    </form>`;
  };
  paint();
  const onClick = (e) => {
    const all = e.target.closest('[data-lo-all]');
    const step = e.target.closest('[data-lo-k]');
    if (e.target.closest('[data-lo-cancel]')) return mini.close();
    if (all) {
      for (const k of order) n[k] = k === all.dataset.loAll ? left : 0;
    } else if (step) {
      const k = step.dataset.loK;
      if (Number(step.dataset.loD) > 0) {
        // 더하면 다른 줄(다른 사람 → 기록 없이 → 버림 순)에서 한 끼 가져와요
        const from = order.find((x) => x !== k && n[x] > 0);
        if (!from) return;
        n[from]--;
        n[k]++;
      } else {
        if (!n[k]) return;
        // 빼면 '아직 남아 있어요'로 돌려줘요 (그 줄이면 '다른 사람'으로)
        const to = k === 'keep' ? 'other' : 'keep';
        n[k]--;
        n[to]++;
      }
    } else return;
    paint();
  };
  const onSubmit = (e) => {
    e.preventDefault();
    mini.close();
    if (sheet.open) closeSheet();
    const fresh = S.getBatch(id);
    if (!fresh || fresh.closed || n.keep === left) return;
    const p0 = T.batchLeftover(fresh);
    const leftover = { other: p0.other + n.other, me: p0.me + n.me, waste: p0.waste + n.waste };
    const done = n.keep === 0;
    const closed = !done ? false : leftover.other + leftover.me === 0 && n.waste === left ? 'discarded' : 'settled';
    S.upsert('batches', { ...fresh, leftover, ...(done ? { closed, closedAt: T.today() } : {}) });
    settleBatch(id);
    toast(done ? `${fresh.menu} 남은 ${left}끼를 정리했어요` : `${fresh.menu} ${left - n.keep}끼를 정리했어요 · ${n.keep}끼 남았어요`);
  };
  mini.addEventListener('click', onClick);
  mini.addEventListener('submit', onSubmit);
  mini.addEventListener('close', () => {
    mini.removeEventListener('click', onClick);
    mini.removeEventListener('submit', onSubmit);
  }, { once: true });
  mini.showModal();
  mini.focus({ preventScroll: true });
}

// ---------- 대량 조리 ----------
// 다 먹으면 자동으로 끝내고, 끝난 음식은 실제로 먹은 끼니 수로 재료비를 다시 나눠 각 끼니 원가를 맞춥니다.
export function settleBatch(id) {
  let b = S.getBatch(id);
  if (!b) return;
  const eaten = S.meals().filter((m) => m.batchId === id);
  const servings = Math.max(1, Number(b.servings) || 1);
  const lo = T.batchLeftover(b);
  const gone = eaten.length + lo.other + lo.me + lo.waste; // 기록한 끼니 + 정리한 끼니
  if (!b.closed && gone >= servings) b = S.upsert('batches', { ...b, closed: 'eaten', closedAt: T.today() });
  else if (b.closed === 'eaten' && gone < servings) b = S.upsert('batches', { ...b, closed: false, closedAt: '' });
  for (const m of eaten) {
    const cost = batchMealCost(b, m.ingredients);
    const nr = N.mealNutr(m);
    const nutr = nr.n || undefined;
    const same = JSON.stringify(nutr || null) === JSON.stringify(m.nutr || null);
    if (Number(m.cost) !== cost || !same) S.upsert('meals', { ...m, cost, nutr, nutrSrc: nr.n ? nr.src : undefined });
  }
}

export function openBatch(id, preset = {}, fromTodo = null) {
  const rec = id ? S.getBatch(id) : null;
  if (id && !rec) return toast('기록을 찾을 수 없어요');
  setF({
    kind: 'batch',
    isNew: !rec,
    fromTodo,
    d: rec ? structuredClone(rec) : { date: T.today(), menu: '', ingredients: [], cost: 0, servings: 4, storage: 'fridge', memo: '', closed: false, ...preset },
  });
  F.d.ingredients = Array.isArray(F.d.ingredients) ? F.d.ingredients : [];
  F.d.kind = PL.batchKind(F.d);
  const d = F.d;
  const info = rec ? T.batchInfo(rec) : null;
  const groc = [...new Set(T.purchasedItems().map((x) => x.name))];
  const status = !info
    ? ''
    : rec.closed
      ? `<p class="hint warn-box">${T.leftoverText(rec) ? `끝냈어요 (${T.leftoverText(rec)}).` : '다 먹었어요.'} 재료비는 실제로 먹은 ${info.eaten + info.other + info.me}끼에 나눠 한 끼 ${won(info.per)}이에요.</p>`
      : `<p class="hint">지금까지 ${info.eaten}끼 먹었고${T.leftoverText(rec) ? ` (정리함: ${T.leftoverText(rec)})` : ''} ${info.left}끼 남았어요.</p>`;
  openSheet(`
  <form class="sheet-form" data-form="batch" novalidate>
    ${sheetHead(
      F.isNew ? '대량 조리 기록' : '대량 조리 수정',
      d.date,
      F.isNew
        ? ''
        : sheetMenu([
            rec.closed ? { action: 'batch-reopen', label: '다시 열기' } : { action: 'batch-leftover', id: rec.id, label: '남은 끼니 정리' },
            delItem(),
          ]),
    )}
    ${F.isNew ? '<p class="hint">한 번에 만들어 여러 끼에 나눠 먹는 음식이에요. 재료비는 여기서 한 번만 계산하고, 먹을 때는 끼니 기록에서 이 음식을 고르면 한 끼 몫만 들어가요.</p>' : ''}
    ${status}
    <div class="field"><label for="b-menu">메뉴</label>
      <input id="b-menu" class="input" data-f="menu" value="${esc(d.menu)}" placeholder="예) 카레, 닭가슴살 볶음밥" maxlength="60" autocomplete="off">
      <div class="recipe-hint" id="b-recipe"></div>
    </div>
    <details class="fold" id="b-ing-fold" ${F.isNew || !d.ingredients.length ? 'open' : ''}>
      <summary><h3>재료 · 영양</h3><b class="num fold-sum" id="b-ing-sum"></b></summary>
    <section class="cost-box">
      <div class="ing head" aria-hidden="true"><span>재료</span><span class="r">산 가격</span><span class="r">쓴 양</span><span></span></div>
      <div id="ing-list"></div>
      <div class="ing-picker" id="ing-picker" hidden>
        <input class="input" id="ing-search" placeholder="구매한 품목 검색" autocomplete="off" aria-label="구매한 품목 검색">
        <ul class="pick-list" id="pick-list"></ul>
        <div class="grid2">
          <button type="button" class="btn ghost" data-action="ing-manual">직접 입력</button>
          <button type="button" class="btn" data-action="ing-picker-close">완료</button>
        </div>
      </div>
      <button type="button" class="link-btn self-start" data-action="add-ing" id="add-ing">+ 재료 추가</button>
      <div class="field" id="home-manual"><label for="b-cost" class="hint">재료 없이 원가만 적어도 돼요</label>
        <div class="money"><span>₩</span><input id="b-cost" data-f="cost" inputmode="numeric" placeholder="0" value="${fmt(d.cost)}"></div>
      </div>
      <div class="row total"><span>재료비 합계</span><b class="num" id="home-total"></b></div>
      <datalist id="dl-groc">${groc.map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>
      <div class="batch-nutr">
        <div class="row"><h3>영양</h3><span class="nutr-sum num" id="b-nutr-one"></span></div>
        <span class="hint" id="nutr-sum"></span><div id="nutr-unknown"></div><div id="food-new"></div>
        <details class="nutr-manual" ${d.nutrManual && Number(d.nutrManual.kcal) ? 'open' : ''}><summary>직접 적기 (한 끼 기준)</summary>
          <div class="nm-grid">${[
            ['kcal', '열량 kcal'],
            ['c', '탄수화물 g'],
            ['p', '단백질 g'],
            ['f', '지방 g'],
          ]
            .map(([k, l]) => `<label><span>${l}</span><input class="input num" data-bm="${k}" inputmode="decimal" value="${d.nutrManual && d.nutrManual[k] !== undefined && d.nutrManual[k] !== '' ? esc(String(d.nutrManual[k])) : ''}"></label>`)
            .join('')}</div>
          <p class="hint">재료로 계산이 안 되거나 레시피 영양을 알면 한 끼 기준으로 적어 주세요. 열량을 비우면 다시 재료로 계산해요.</p>
        </details>
      </div>
    </section>
    </details>
    <div class="line-field"><label for="b-serv">몇 끼 분량</label>
      <div class="serv-row sm">
        <button type="button" class="icon-btn" data-action="serv" data-n="-1" aria-label="한 끼 줄이기">−</button>
        <input id="b-serv" class="input num" data-f="servings" inputmode="numeric" value="${esc(String(d.servings))}">
        <button type="button" class="icon-btn" data-action="serv" data-n="1" aria-label="한 끼 늘리기">+</button>
      </div>
      <b class="num per" id="b-per"></b>
    </div>
    <div class="grid2 kind-store">
      <fieldset><legend>종류</legend>
        <div class="seg cols3">${PL.BATCH_KINDS.map(([k, l]) => `<button type="button" class="chip" data-group="kind" data-val="${k}">${l}</button>`).join('')}</div>
      </fieldset>
      <fieldset><legend>보관 <small class="muted" id="b-keep"></small></legend>
        <div class="seg cols2"><button type="button" class="chip" data-group="storage" data-val="fridge">냉장</button><button type="button" class="chip" data-group="storage" data-val="freezer">냉동</button></div>
      </fieldset>
    </div>
    <div class="field"><label for="b-memo">메모</label>
      <textarea id="b-memo" class="input grow" data-f="memo" rows="1" maxlength="300" placeholder="양념, 소분 방법…">${esc(d.memo || '')}</textarea>
    </div>
    <button type="submit" class="btn block">저장하기</button>
  </form>`);
  renderIngList();
  refreshBatch();
}

export function refreshBatch() {
  const d = F.d;
  // 예전에 같은 메뉴를 만든 적이 있고 아직 재료가 없으면 그때 재료를 한 번에 불러올 수 있어요
  const rb = $('#b-recipe', sheet);
  if (rb) {
    const r = !d.ingredients.length && d.menu ? PL.pastRecipe(d.menu, { exceptId: d.id }) : null;
    F.batchRecipe = r;
    rb.innerHTML = r
      ? `<button type="button" class="pill sm recipe-all" data-action="batch-recipe">지난번 ${esc(r.menu)}${r.date ? `(${T.shortDay(r.date)})` : ''} 재료 ${r.ingredients.length}개 불러오기</button>`
      : '';
  }
  $$('[data-group]', sheet).forEach((b) => b.setAttribute('aria-pressed', String(d[b.dataset.group] === b.dataset.val)));
  const hasIng = d.ingredients.length > 0;
  $('#home-manual', sheet).hidden = hasIng;
  if (hasIng) d.cost = ingCost(d.ingredients);
  $('#home-total', sheet).textContent = won(d.cost);
  const c = $('#b-cost', sheet);
  if (c !== document.activeElement) c.value = fmt(d.cost);
  $('#b-per', sheet).textContent = `한 끼 ${won((Number(d.cost) || 0) / Math.max(1, num(d.servings)))}`;
  const sv = Math.max(1, num(d.servings));
  const total = batchTotal(d);
  const one = total.n ? N.roundN(N.addN(N.ZERO(), total.n, 1 / sv)) : null;
  $('#b-nutr-one', sheet).textContent = one ? `한 끼 ${N.nutrText(one, !total.manual)}` : '–';
  $('#nutr-sum', sheet).innerHTML = total.manual
    ? `직접 적은 한 끼 값 × ${sv}끼 = 전체 ${N.kcalText(total.n.kcal)}`
    : total.n
      ? `재료로 계산한 전체 ${N.kcalText(total.n.kcal)} ÷ ${sv}끼 · 추정치예요`
      : d.ingredients.length
        ? '재료 용량을 알면 영양도 자동으로 계산해요. 아래 직접 적기도 돼요.'
        : '재료를 추가하면 영양이 자동으로 계산돼요.';
  $('#nutr-unknown', sheet).innerHTML = total.manual ? '' : unknownHtml(total.unknown);
  // 접었을 때 한 줄 요약: '₩15,415 · 한 끼 676kcal' (열량을 모르면 '재료 6개 · ₩15,415')
  const ingN = d.ingredients.filter((it) => (it.name || '').trim()).length;
  const sum = $('#b-ing-sum', sheet);
  if (sum) sum.textContent = (one ? [won(d.cost), `한 끼 ${N.kcalText(one.kcal)}`] : [ingN ? `재료 ${ingN}개` : '', won(d.cost)]).filter(Boolean).join(' · ');
  const keep = $('#b-keep', sheet);
  if (keep) keep.textContent = d.storage === 'freezer' ? '한 달 안에' : '4일 안에';
}

// 대량 조리 전체 영양: 직접 적은 한 끼 값 × 끼니 수, 없으면 재료 합계
export function batchTotal(d) {
  const m = d.nutrManual;
  const sv = Math.max(1, num(d.servings));
  if (m && Number(m.kcal) > 0) return { n: N.roundN(N.addN(N.ZERO(), m, sv)), manual: true, unknown: [] };
  const r = N.ingredientsNutr(d.ingredients);
  return { n: r.n, manual: false, unknown: r.unknown };
}

export function saveBatch() {
  const d = F.d;
  d.menu = (d.menu || '').trim();
  if (!d.menu) return toast('메뉴를 적어 주세요');
  if (!d.date) return toast('날짜를 골라 주세요');
  if (d.date > T.today()) return toast('오늘 이후 날짜는 기록할 수 없어요');
  d.ingredients = d.ingredients.filter((it) => (it.name || '').trim() || Number(it.price));
  if (d.ingredients.length) d.cost = ingCost(d.ingredients);
  d.cost = Number(d.cost) || 0;
  d.servings = Math.max(1, num(d.servings));
  if (!d.nutrManual || !Number(d.nutrManual.kcal)) delete d.nutrManual;
  const nr = batchTotal(d);
  if (nr.n) d.nutr = nr.n;
  else delete d.nutr;
  const isNew = F.isNew;
  const fromTodo = F.fromTodo;
  closeSheet();
  const saved = S.upsert('batches', d);
  settleBatch(saved.id);
  if (fromTodo) completeTodo(fromTodo, { batchId: saved.id, ...doneOn(saved.date) }, true);
  toast(isNew ? `${d.menu} ${d.servings}끼 분량을 기록했어요${fromTodo ? ' · 할 일도 끝냈어요' : ''}` : '수정했어요');
}

/** 끼니 기록 폼에 적은 내용이 있는지 (다른 화면으로 넘어가기 전에 확인) */
export function mealDirty() {
  const d = F.d;
  return !!(F.photoBlob || (d.menu || '').trim() || (d.ingredients || []).some((it) => (it.name || '').trim()) || (d.dishes || []).length || (d.memo || '').trim() || Number(d.rating));
}

/** 만들어 둔 음식 한 끼 몫 + 곁들여 먹은 재료비 */
export const batchMealCost = (b, extras) => Math.round(T.batchInfo(b).per) + ingCost((extras || []).filter((it) => (it.name || '').trim() || Number(it.price)));

export function useBatch(id) {
  const b = S.getBatch(id);
  if (!b || !F || F.kind !== 'meal') return;
  F.d.batchId = b.id;
  F.d.type = 'home';
  F.d.menu = b.menu;
  F.d.ingredients = [];
  F.d.cost = Math.round(T.batchInfo(b).per);
  $('#f-menu', sheet).value = b.menu;
  renderIngList();
  refreshMeal();
}

// ---------- 운동 기록 ----------
export function recentWorkouts() {
  const seen = new Set();
  const out = [];
  for (const w of [...S.workouts()].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))) {
    const key = `${w.kind}|${w.name || ''}|${w.min}|${w.level}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(w);
    if (out.length >= 5) break;
  }
  return out;
}

export function openWorkout(id) {
  const rec = id ? S.getWorkout(id) : null;
  if (id && !rec) return toast('기록을 찾을 수 없어요');
  setF({
    kind: 'workout',
    isNew: !rec,
    d: rec ? structuredClone(rec) : { date: state.date, kind: '걷기', name: '', min: 30, level: '2', km: '', kcal: 0, kcalManual: false, memo: '' },
  });
  const d = F.d;
  d.level = String(d.level || '2');
  F.recent = F.isNew ? recentWorkouts() : [];
  openSheet(`
  <form class="sheet-form" data-form="workout" novalidate>
    ${sheetHead(F.isNew ? '운동 기록' : '운동 수정', d.date, F.isNew ? '' : sheetMenu([delItem()]))}
    ${
      F.recent.length
        ? `<div class="field"><span class="lbl">지난 기록 불러오기</span><div class="chips scroll-line">${F.recent
            .map((w, i) => `<button type="button" class="pill" data-action="use-recent-wk" data-i="${i}">${esc(N.workoutName(w))} ${Number(w.min) || 0}분</button>`)
            .join('')}</div></div>`
        : ''
    }
    <fieldset><legend>종류</legend>
      <div class="chips">${N.WORKOUTS.map(([k]) => `<button type="button" class="pill" data-group="kind" data-val="${k}">${k}</button>`).join('')}</div>
    </fieldset>
    <div class="field" id="wk-name-f"><label for="w-name">운동 이름</label><input id="w-name" class="input" data-f="name" value="${esc(d.name || '')}" placeholder="예) 배드민턴, 클라이밍" maxlength="30"></div>
    <div class="field"><label for="w-min">시간 (분)</label>
      <div class="serv-row">
        <button type="button" class="icon-btn" data-action="wk-min" data-n="-5" aria-label="5분 줄이기">−</button>
        <input id="w-min" class="input num" data-f="min" inputmode="numeric" value="${Number(d.min) || ''}">
        <button type="button" class="icon-btn" data-action="wk-min" data-n="5" aria-label="5분 늘리기">+</button>
      </div>
      <div class="chips">${[15, 30, 45, 60, 90].map((m) => `<button type="button" class="pill sm" data-action="wk-set-min" data-n="${m}">${m}분</button>`).join('')}</div>
    </div>
    <fieldset><legend>강도</legend>
      <div class="seg cols3">${N.LEVELS.map((l, i) => `<button type="button" class="chip" data-group="level" data-val="${i + 1}">${l}</button>`).join('')}</div>
    </fieldset>
    <div class="field" id="wk-km-f"><label for="w-km">거리 (km · 선택)</label>
      <input id="w-km" class="input num" data-f="km" inputmode="decimal" value="${esc(String(d.km || ''))}" placeholder="예) 5">
      <p class="hint" id="wk-pace"></p>
    </div>
    <div class="field"><label for="w-kcal">소모 칼로리 (kcal)</label>
      <input id="w-kcal" class="input num" data-f="wkcal" inputmode="numeric" value="${d.kcalManual ? esc(String(d.kcal)) : ''}">
      <p class="hint" id="wk-kcal-hint"></p>
    </div>
    <div class="field"><label for="w-memo">메모</label>
      <textarea id="w-memo" class="input grow" data-f="memo" rows="1" maxlength="300" placeholder="루틴, 컨디션…">${esc(d.memo || '')}</textarea>
    </div>
    <button type="submit" class="btn block">저장하기</button>
  </form>`);
  refreshWorkout();
}

export function refreshWorkout() {
  const d = F.d;
  $$('[data-group]', sheet).forEach((b) => b.setAttribute('aria-pressed', String(String(d[b.dataset.group]) === b.dataset.val)));
  $('#wk-name-f', sheet).hidden = d.kind !== '기타';
  $('#wk-km-f', sheet).hidden = !N.hasDistance(d.kind);
  $('#wk-pace', sheet).textContent = N.pace(d) ? `페이스 ${N.pace(d)}` : '';
  const auto = N.workoutKcal(d);
  const w = Number(N.body().weight);
  const inp = $('#w-kcal', sheet);
  inp.placeholder = auto ? `약 ${fmt(auto)}` : '직접 적기';
  $('#wk-kcal-hint', sheet).innerHTML = w
    ? `비워 두면 몸무게 ${w}kg 기준으로 자동 계산해요 (약 ${fmt(auto)}kcal).`
    : `<a href="#settings/body">설정에서 몸무게를 적으면</a> 자동으로 계산해요.`;
}

export function saveWorkout() {
  const d = F.d;
  if (!d.date) return toast('날짜를 골라 주세요');
  if (d.date > T.today()) return toast('오늘 이후 날짜는 기록할 수 없어요');
  d.min = num(d.min);
  if (!d.min) return toast('운동 시간을 적어 주세요');
  d.level = Number(d.level) || 2;
  d.km = N.hasDistance(d.kind) ? dec(d.km) || '' : '';
  if (d.kind !== '기타') d.name = '';
  d.name = (d.name || '').trim();
  d.memo = (d.memo || '').trim();
  if (!d.kcalManual) d.kcal = N.workoutKcal(d);
  state.date = d.date;
  const isNew = F.isNew;
  closeSheet();
  S.upsert('workouts', d);
  toast(isNew ? `${N.workoutName(d)} ${d.min}분을 기록했어요` : '수정했어요');
}

// ---------- 구매 기록 폼 ----------
export const STORE_PRESETS = ['쿠팡', '컬리', '네이버', '마트', '시장', '편의점'];

export function openPurchase(id, preset = {}, fromTodo = null) {
  const rec = id ? S.getPurchase(id) : null;
  if (id && !rec) return toast('기록을 찾을 수 없어요');
  const t = T.today();
  const defDate = fromTodo || state.month === t.slice(0, 7) ? t : `${state.month}-01`;
  setF({
    kind: 'purchase',
    isNew: !rec,
    fromTodo,
    d: rec ? structuredClone(rec) : { date: defDate, category: 'grocery', store: '', title: '', items: [], amount: 0, memo: '', ...preset },
  });
  F.d.items = Array.isArray(F.d.items) ? F.d.items : [];
  F.amountTouched =
    !!rec && (F.d.items.length > 0 ? Number(rec.amount) !== T.sum(F.d.items, (i) => i.price) : Number(rec.amount) > 0);
  const d = F.d;
  const stores = T.recentValues(S.purchases(), 'store');
  const storeChips = [...STORE_PRESETS, ...stores.filter((v) => !STORE_PRESETS.includes(v)).slice(0, 3)];
  openSheet(`
  <form class="sheet-form" data-form="purchase" novalidate>
    ${sheetHead(F.isNew ? '장보기·구매 기록' : '구매 수정', d.date, F.isNew ? '' : sheetMenu([delItem()]))}
    <details class="fold scan-fold" ${F.isNew ? 'open' : ''}>
      <summary><h3>영수증·주문 내역 캡처로 채우기</h3></summary>
    <section class="scan-box">
      <div class="scan-head">${svg(P.receipt, 26, 1.6)}
        <span><b>영수증·주문 내역 캡처로 채우기</b><small>여러 장도 한 번에 돼요. 복사한 이미지는 붙여넣기(PC는 ⌘/Ctrl+V). 이미지는 이 기기 밖으로 나가지 않아요</small></span>
      </div>
      <div class="scan-actions">
        <label class="btn ghost">${svg(P.camera, 18)}사진 고르기<input type="file" accept="image/*" multiple data-f="scan" class="visually-hidden"></label>
        <button type="button" class="btn ghost" data-action="paste-scan">${svg(P.paste, 18)}붙여넣기</button>
      </div>
      <div class="scan-thumbs" id="scan-thumbs"></div>
      <p class="hint" id="scan-status" role="status" aria-live="polite"></p>
    </section>
    </details>
    <fieldset><legend>분류</legend>
      <div class="seg one-line">${Object.entries(CATS)
        .map(([k, c]) => `<button type="button" class="chip" data-group="category" data-val="${k}">${c.label}</button>`)
        .join('')}</div>
    </fieldset>
    <p class="hint warn-box" id="dup-hint">끼니 기록에서 배달·외식·카페 금액을 넣었다면 여기에 또 적지 않아도 돼요. 두 번 더해져요.</p>
    <fieldset><legend>구매처</legend>
      <div class="chips store-chips scroll-line">${storeChips
        .map((v) => `<button type="button" class="chip" data-action="pick-store" data-val="${esc(v)}">${esc(v)}</button>`)
        .join('')}<button type="button" class="chip" data-action="store-own" id="store-own">직접 입력</button></div>
    </fieldset>
    <div class="field" id="p-store-f" ${d.store && !storeChips.includes(d.store) ? '' : 'hidden'}><label for="p-store" class="visually-hidden">구매처 직접 입력</label>
      <input id="p-store" class="input" data-f="store" value="${esc(d.store)}" list="dl-store" placeholder="직접 입력 (예: 이마트 성수점, 동네 정육점)" maxlength="40">
      <datalist id="dl-store">${stores.map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>
    </div>
    <div class="field"><label for="p-title">내용</label>
      <input id="p-title" class="input" data-f="title" value="${esc(d.title)}" placeholder="예) 일주일 장보기" maxlength="60">
    </div>
    <section class="cost-box">
      <div class="row"><h3>품목</h3><span class="hint">용량을 적으면 100g당 가격이 나와요</span></div>
      <div class="item-row head" aria-hidden="true"><span>품목</span><span>용량</span><span class="r">가격</span><span></span></div>
      <div id="item-list"></div>
      <button type="button" class="link-btn self-start" data-action="add-item">+ 품목 추가</button>
    </section>
    <div class="field"><label for="p-amount">결제 금액</label>
      <div class="money"><span>₩</span><input id="p-amount" data-f="amount" inputmode="numeric" placeholder="0" value="${fmt(d.amount)}"></div>
      <p class="hint" id="amount-hint"></p>
    </div>
    <div class="field"><label for="p-memo">메모</label>
      <textarea id="p-memo" class="input grow" data-f="memo" rows="1" maxlength="300">${esc(d.memo)}</textarea>
    </div>
    <button type="submit" class="btn block">저장하기</button>
  </form>`);
  renderItemList();
  refreshPurchase();
}

/**
 * 구매 품목 한 줄의 쓴 양·남은 양 ('쓴 400g · 남은 600g'). 저장해 둔 구매 기록의 품목 그대로일 때만 보여요
 * (이름이나 용량을 고치면 다른 품목이 되니까요). 냉장고에 들어가지 않는 구매(배달·외식 등)는 없어요
 */
function itemUse(it, i, lots, saved) {
  const s = saved && saved.items && saved.items[i];
  if (!s || (s.name || '').trim() !== (it.name || '').trim() || (s.size || '') !== (it.size || '')) return '';
  const l = lots.find((x) => x.i === i);
  if (!l) return '';
  if (l.done) return '다 썼어요로 정리했어요';
  const amt = (v) => T.amountText(v, l.kind, l.unit);
  if (l.kind === 'pt') return l.used > 0 ? `약 ${Math.round(l.used * 100)}% 썼어요` : '아직 안 썼어요';
  if (!(l.used > 0)) return '아직 안 썼어요';
  return l.left > l.amount * 0.001 ? `쓴 ${amt(l.used)} · 남은 ${amt(l.left)}` : `다 썼어요 (쓴 ${amt(l.used)})`;
}

export function renderItemList() {
  const saved = F.isNew ? null : S.getPurchase(F.d.id);
  const lots = saved ? T.pantryAll().filter((l) => l.pid === F.d.id) : [];
  $('#item-list', sheet).innerHTML = F.d.items
    .map(
      (it, i) => `<div class="item-row" data-i="${i}">
      <input class="input nm" data-item="name" value="${esc(it.name)}" placeholder="품목 이름" aria-label="품목 이름" maxlength="40"${it.full ? ` title="${esc(it.full)}"` : ''}>
      <input class="input sz" data-item="size" value="${esc(it.size || '')}" placeholder="500g" aria-label="용량이나 개수 (예: 500g, 6입)" maxlength="20">
      <span class="pr-cell"><input class="input num pr" data-item="price" inputmode="numeric" value="${fmt(it.price)}" placeholder="0" aria-label="품목 가격"><small data-unit>${esc(T.unitPrice(it.price, it.size))}</small></span>
      <button type="button" class="icon-btn plain sm" data-action="del-item" aria-label="품목 삭제">${svg(P.close, 14)}</button>
      ${(() => {
        const u = itemUse(it, i, lots, saved);
        return u ? `<div class="item-left" data-itemleft>${esc(u)}</div>` : '';
      })()}
    </div>`,
    )
    .join('');
}

// ---------- 원래 있던 재료 ----------
// 장보기 없이 집에 있던 재료를 냉장고에 넣어요. 지출에는 들어가지 않아요(가격은 적으면 재료비 계산에만 써요).
export function openStock(id) {
  const rec = id ? S.getPurchase(id) : null;
  if (id && !rec) return toast('기록을 찾을 수 없어요');
  setF({
    kind: 'stock',
    isNew: !rec,
    d: rec ? structuredClone(rec) : { date: T.today(), category: 'grocery', stock: true, store: '', title: '원래 있던 재료', items: [{ name: '', size: '', price: 0 }], amount: 0, memo: '' },
  });
  F.d.items = Array.isArray(F.d.items) && F.d.items.length ? F.d.items : [{ name: '', size: '', price: 0 }];
  const d = F.d;
  openSheet(`
  <form class="sheet-form" data-form="stock" novalidate>
    ${sheetHead(F.isNew ? '있던 재료 등록' : '등록한 재료 고치기', d.date, F.isNew ? '' : sheetMenu([delItem()]))}
    <p class="hint">장보기 없이 집에 원래 있던 재료를 냉장고에 넣어요. 지출에는 들어가지 않아요.</p>
    <section class="cost-box">
      <div class="row"><h3>재료</h3><span class="hint">용량을 적으면 남은 양을 계산해요</span></div>
      <div class="item-row head" aria-hidden="true"><span>재료</span><span>용량</span><span class="r">가격(선택)</span><span></span></div>
      <div id="item-list"></div>
      <button type="button" class="link-btn self-start" data-action="add-item">+ 재료 추가</button>
    </section>
    <div class="field"><label for="s-memo">메모</label>
      <textarea id="s-memo" class="input grow" data-f="memo" rows="1" maxlength="300" placeholder="예) 엄마가 주신 반찬 재료">${esc(d.memo || '')}</textarea>
    </div>
    <button type="submit" class="btn block">저장하기</button>
  </form>`);
  renderItemList();
  if (F.isNew) $('#item-list .nm', sheet)?.focus();
}

export function saveStock() {
  const d = F.d;
  if (!d.date) return toast('날짜를 골라 주세요');
  if (d.date > T.today()) return toast('오늘 이후 날짜는 기록할 수 없어요');
  d.items = d.items.filter((i) => (i.name || '').trim());
  if (!d.items.length) return toast('재료 이름을 적어 주세요');
  Object.assign(d, { category: 'grocery', stock: true, amount: 0, store: '', title: '원래 있던 재료' });
  const isNew = F.isNew;
  closeSheet();
  S.upsert('purchases', d);
  toast(isNew ? `재료 ${d.items.length}개를 냉장고에 넣었어요` : '수정했어요');
}

export function refreshPurchase() {
  const d = F.d;
  $$('[data-group]', sheet).forEach((b) => b.setAttribute('aria-pressed', String(d[b.dataset.group] === b.dataset.val)));
  $$('[data-action="pick-store"]', sheet).forEach((b) => b.setAttribute('aria-pressed', String((d.store || '').trim() === b.dataset.val)));
  const own = $('#store-own', sheet);
  if (own) own.setAttribute('aria-pressed', String(!$('#p-store-f', sheet).hidden));
  $('#dup-hint', sheet).hidden = !['delivery', 'dineout', 'cafe'].includes(d.category);
  const itemsSum = T.sum(d.items, (i) => i.price);
  if (d.items.length && !F.amountTouched) d.amount = itemsSum;
  const amt = $('#p-amount', sheet);
  if (amt !== document.activeElement) amt.value = fmt(d.amount);
  $('#amount-hint', sheet).textContent = d.items.length
    ? `품목 합계 ${won(itemsSum)}${F.amountTouched && itemsSum !== d.amount ? ' · 할인·배송비 등으로 다르면 결제 금액을 직접 고쳐 주세요' : ''}`
    : '';
}

export function savePurchase() {
  const d = F.d;
  if (!d.date) return toast('날짜를 골라 주세요');
  if (d.date > T.today()) return toast('오늘 이후 날짜는 기록할 수 없어요');
  d.items = d.items.filter((i) => (i.name || '').trim() || Number(i.price));
  d.amount = Number(d.amount) || 0;
  if (!d.amount) return toast('결제 금액을 입력해 주세요');
  d.store = (d.store || '').trim();
  d.title = (d.title || '').trim();
  state.month = d.date.slice(0, 7);
  const isNew = F.isNew;
  const fromTodo = F.fromTodo;
  // 고친 기록이면 원래 있던 품목은 이미 맞춰 봤어요. 새로 더한 품목만 장보기와 맞춰요
  const prev = isNew ? null : S.getPurchase(d.id);
  const prevNames = new Set(((prev && prev.items) || []).map((it) => (it.name || '').trim()));
  closeSheet();
  const saved = S.upsert('purchases', d);
  if (fromTodo) completeTodo(fromTodo, { purchaseId: saved.id, ...doneOn(saved.date) }, true);
  const msg = isNew ? `기록했어요${fromTodo ? ' · 할 일도 끝냈어요' : ''}` : '수정했어요';
  const toMatch = isNew ? saved : { ...saved, title: '', items: (saved.items || []).filter((it) => !prevNames.has((it.name || '').trim())) };
  if (!autoCheckShop(toMatch, fromTodo, msg)) toast(msg);
}

/** 산 품목과 같은 이름을 장보기 목록에서 체크해요. 다 체크되면 그 할 일도 끝내요. 되돌리기로 체크만 되돌릴 수 있어요 */
export function autoCheckShop(purchase, skipId, msg) {
  const hits = PL.shopMatches(purchase, S.todos(), skipId);
  if (!hits.length) return false;
  const befores = hits.map((h) => structuredClone(S.getTodo(h.todo.id)));
  const nexts = [];
  for (const h of hits) {
    S.upsert('todos', h.todo);
    if (!h.all) continue;
    completeTodo(h.todo.id, doneOn(purchase.date), true);
    const nx = S.getTodo(h.todo.id)?.nextId;
    if (nx) nexts.push(nx);
  }
  const names = [...new Set(hits.flatMap((h) => h.checked))];
  const shown = names.length > 3 ? `${names.slice(0, 3).join('·')} 외 ${names.length - 3}개` : names.join('·');
  const done = hits.filter((h) => h.all).length;
  undoToast(`${msg} · 장보기에서 ${shown} 체크${done ? ', 할 일도 끝냈어요' : '했어요'}`, () => {
    for (const id of nexts) S.remove('todos', id);
    for (const b of befores) S.upsert('todos', b);
    toast('장보기 체크를 되돌렸어요');
  });
  return true;
}
