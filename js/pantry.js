// 내역 › 냉장고 (만들어 둔 음식 · 남은 재료) · 가격 비교
import * as S from './store.js';
import { CATS, TYPES } from './store.js';
import * as T from './stats.js';
import * as N from './nutrition.js';
import * as PL from './plan.js';
import * as DS from './design.js';
import { CAT_ICON, P, badge, esc, fmt, setF, state, svg, toast, view, won } from './ui.js';
import { openSheet } from './forms.js';
import { render } from './app.js';

// 만들어 둔 음식 한 끼 열량 (재료를 안 적었으면 음식 표 1인분으로 어림해서 ≈)
const kcalPer = (b) => {
  const n = N.batchServing(b);
  return n ? ` · ${b.nutr ? '' : '≈'}${fmt(n.kcal)}kcal` : '';
};

// ---------- 냉장고 ----------
// 만들어 둔 음식은 밀프랩 · 반찬 · 국·찌개로 나눠 꺾쇠로 접을 수 있어요 (접은 상태는 이 기기에 기억)
export const batchFoldOpen = (k) => (S.getSettings().batchFold || {})[k] !== false;
// 그 밖에 펼쳐 둔 것(끝난 음식, 가격 비교 품목)도 다시 그릴 때 그대로 두어요 (이 기기에 기억)
export const keepOpen = (k) => !!(S.getSettings().keepOpen || {})[k];
// 끼니 기록의 '만들어 둔 음식에서 한 끼': 밀프랩 줄이 먼저, 반찬 줄이 다음 (국·찌개는 그다음)
export function batchPickLines(bs) {
  const chip = (b) =>
    `<button type="button" class="pill" data-action="use-batch" data-id="${esc(b.id)}">${esc(b.menu)} · 남은 ${b.info.left}끼${kcalPer(b)}</button>`;
  const add = '<button type="button" class="pill ghost" data-action="new-batch">+ 대량 조리 기록</button>';
  const lines = PL.BATCH_KINDS.map(([k, l]) => ({ k, l, list: bs.filter((b) => PL.batchKind(b) === k) })).filter((x) => x.list.length);
  if (!lines.length) return `<div class="chips scroll-line">${add}</div>`;
  return lines
    .map((x, n) => `<div class="bp-line"><span class="bp-tag bk-${x.k}">${x.l}</span><div class="chips scroll-line">${x.list.map(chip).join('')}${n === lines.length - 1 ? add : ''}</div></div>`)
    .join('');
}

// 보기 방식(크게·목록·앨범)은 만들어 둔 음식과 남은 재료에 함께 써요
export function pantryViewSeg() {
  const pp = pantryPrefs();
  return `<div class="seg cols3 pantry-view-seg" role="group" aria-label="보기 방식">${PANTRY_VIEWS.map(
    ([k, l]) => `<button class="chip" data-action="pantry-pref" data-k="view" data-val="${k}" aria-pressed="${pp.view === k}">${l}</button>`,
  ).join('')}</div>`;
}
export const batchSort = () => S.getSettings().batchSort || 'old';

export function batchSection() {
  const bs = T.sortBatches(T.openBatches(), batchSort());
  const groups = PL.BATCH_KINDS.map(([k, label]) => ({ k, label, items: bs.filter((b) => PL.batchKind(b) === k) })).filter((g) => g.items.length);
  return `<section class="sec">
    <div class="section-h pantry-h first"><h2>만들어 둔 음식 <small class="muted">${bs.length || ''}</small></h2><button class="link-btn" data-action="new-batch">+ 대량 조리 기록</button></div>
    ${
      bs.length
        ? `<div class="pantry-tools batch-tools"><span class="hint">종류를 누르면 접히고 펼쳐져요</span>
    <label class="visually-hidden" for="batch-sort">만든 음식 정렬</label>
    <select id="batch-sort" class="input sm-select" data-batch-sort>${T.BATCH_SORTS.map(([k, l]) => `<option value="${k}" ${batchSort() === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
  </div>` + groups
            .map(
              (g) =>
                `<details class="todo-group batch-group" data-bfold="${g.k}" ${batchFoldOpen(g.k) ? 'open' : ''}><summary><span>${g.label}</span><span class="cnt">${g.items.reduce((s, b) => s + b.info.left, 0)}끼 · ${g.items.length}가지</span></summary>${batchList(g.items)}</details>`,
            )
            .join('')
        : `<p class="hint">카레·볶음밥처럼 한 번에 만들어 여러 끼 나눠 먹는 음식을 기록하면, 끼니마다 한 끼 몫만 계산돼요.</p>`
    }
    ${pastBatches()}
  </section>`;
}

// 남은 재료와 같은 보기 방식: 목록은 한 줄, 앨범은 칸 (앨범엔 버튼 없이 눌러서 열어요)
export const batchAge = (i) => (i.age === 0 ? '오늘' : `${i.age}일 전`);
export const batchPct = (i) => Math.max(4, Math.round((i.left / i.servings) * 100));
export function batchRow(b) {
  const i = b.info;
  return `<li class="${i.old ? 'old' : ''}">
    <button class="nm plain" data-action="edit-batch" data-id="${esc(b.id)}">${esc(b.menu)}</button>
    <span class="num left">${i.left}끼</span>
    <span class="num usedc">${i.eaten}/${i.servings}</span>
    <span class="age">${batchAge(i)}</span>
    <button class="icon-btn plain sm" data-action="eat-batch" data-id="${esc(b.id)}" aria-label="${esc(b.menu)} 한 끼 먹기">${svg(P.fork, 16, 2)}</button>
  </li>`;
}
export function batchTile(b) {
  const i = b.info;
  return `<li class="${i.old ? 'old' : ''}">
    <button class="tile-open plain" data-action="edit-batch" data-id="${esc(b.id)}">
      <b class="nm">${esc(b.menu)}</b>
      <span class="num left">${i.left}끼 <small>남음</small></span>
      <span class="meter"><i style="width:${batchPct(i)}%"></i></span>
      <span class="tile-used">${i.eaten}/${i.servings}끼 먹음</span>
      <span class="age">${batchAge(i)} · ${b.storage === 'freezer' ? '냉동' : '냉장'}</span>
    </button>
  </li>`;
}
export function batchList(bs) {
  const view = pantryPrefs().view;
  if (view === 'rows')
    return `<ul class="pantry-rows"><li class="head" aria-hidden="true"><span>음식</span><span>남음</span><span>먹음</span><span>만든 날</span><span></span></li>${bs.map(batchRow).join('')}</ul>`;
  if (view === 'grid') return `<ul class="pantry-grid">${bs.map(batchTile).join('')}</ul>`;
  return `<ul class="pantry">${bs
            .map((b) => {
              const i = b.info;
              const age = i.age === 0 ? '오늘' : `${i.age}일 전`;
              return `<li class="${i.old ? 'old' : ''}">
          <button class="pt-main plain" data-action="edit-batch" data-id="${esc(b.id)}">
            <div class="row"><b class="nm">${esc(b.menu)}</b><span class="num left">남은 ${i.left}끼 <small>/ ${i.servings}끼</small></span></div>
            <div class="meter"><i style="width:${Math.max(4, (i.left / i.servings) * 100)}%"></i></div>
            <span class="meta">${age} · ${b.storage === 'freezer' ? '냉동' : '냉장'} · 한 끼 ${won(i.per)}${kcalPer(b)}${i.old ? ` · <b class="warn">${b.storage === 'freezer' ? '한 달 넘음' : '빨리 먹어요'}</b>` : ''}</span>
          </button>
          <div class="pt-act">
            <button class="btn sm" data-action="eat-batch" data-id="${esc(b.id)}">한 끼 먹기</button>
            <button class="link-btn tiny" data-action="batch-leftover" data-id="${esc(b.id)}">남은 끼니 정리</button>
          </div>
        </li>`;
            })
            .join('')}</ul>`;
}

// 다 먹었거나 남은 끼니를 정리한 음식: 최근 것만 접어서 보여 주고, 누르면 고치거나 다시 열 수 있어요
export function pastBatches() {
  const past = S.batches()
    .filter((b) => b.closed)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 10);
  if (!past.length) return '';
  return `<details class="past-batches" data-keep="past-batches" ${keepOpen('past-batches') ? 'open' : ''}><summary>끝난 음식 ${past.length}</summary><ul>${past
    .map((b) => {
      const i = T.batchInfo(b);
      return `<li><button class="plain" data-action="edit-batch" data-id="${esc(b.id)}">
        <b>${esc(b.menu)}</b><span class="meta">${T.shortDay(b.date)} · ${i.eaten}/${i.servings}끼 먹음${T.leftoverText(b) ? ` · ${T.leftoverText(b)}` : ''}${b.nutr ? ` · 한 끼 ${fmt(b.nutr.kcal / i.servings)}kcal` : ''}</span>
        <span class="num">한 끼 ${won(i.per)}</span></button></li>`;
    })
    .join('')}</ul></details>`;
}

// 남은 재료 보기 방식(크게·목록·앨범)과 거르기·정렬은 이 기기에 기억해 둬요
export const PANTRY_VIEWS = [
  ['card', '크게', 'rows'],
  ['rows', '목록', 'list'],
  ['grid', '앨범', 'grid'],
];
export const pantryPrefs = () => ({ view: 'card', sort: 'old', filter: 'all', cat: 'all', ...(S.getSettings().pantry || {}) });

// 재료 종류(색)와 탄단지(작은 글자): 채소·과일 초록, 고기·생선·달걀 빨강, 유제품·두부 파랑, 곡류·면·빵 노랑, 가공식품·소스 보라
export const MACRO_TAG = { c: '탄', p: '단', f: '지' };
export const MACRO_NAME = { c: '탄수화물', p: '단백질', f: '지방' };
export const tagLot = (l) => {
  const fg = N.foodGroup(l.name, l.cat);
  const mi = N.macroInfo(l.name);
  // mt: 꽤 많이 든 영양소(거르기에 써요), mw: 조금 든 영양소(채소 등, 연하게만 보여 줘요)
  return { ...l, fg, fgi: N.FOOD_GROUPS.findIndex(([k]) => k === fg), mt: mi && mi.strong ? mi.k : '', mw: mi && !mi.strong ? mi.k : '', mg: mi ? mi.g : 0 };
};
export const fgAttr = (l) => (l.fg ? `fg fg-${l.fg}` : '');
export const mtag = (l) =>
  l.mt
    ? `<span class="mtag mt-${l.mt}" title="${MACRO_NAME[l.mt]}이 많은 재료 (100g에 ${l.mg}g)" aria-label="${MACRO_NAME[l.mt]}">${MACRO_TAG[l.mt]}</span>`
    : l.mw
      ? `<span class="mtag weak mt-${l.mw}" title="${MACRO_NAME[l.mw]}이 조금 든 재료 (100g에 ${l.mg}g)" aria-label="${MACRO_NAME[l.mw]} 조금">${MACRO_TAG[l.mw]}</span>`
      : '';
export const fgDot = (l) => (l.fg ? `<span class="fg-dot" title="${N.groupLabel(l.fg)}" aria-hidden="true"></span>` : '');

export function lotAmount(l, withTotal = true) {
  return `${esc(T.amountText(l.left, l.kind, l.unit))}${withTotal && l.kind !== 'pt' ? ` <small>/ ${esc(T.amountText(l.amount, l.kind, l.unit))}</small>` : ''}`;
}
export const lotAge = (l) => (l.age === 0 ? '오늘' : `${l.age}일 전`);
// 얼마나 썼는지: 끼니·만들어 둔 음식 기록에 재료로 적은 양 기준
export const usedPct = (l) => (l.amount ? Math.round((l.used / l.amount) * 100) : 0);
export const usedText = (l) => (l.used > 0 ? `${T.amountText(l.used, l.kind, l.unit)} 씀 (${usedPct(l)}%)` : '아직 안 씀');
export const lotPct = (l) => Math.max(4, Math.round((l.left / l.amount) * 100));
export const doneBtn = (l, cls = 'btn ghost sm', label = '다 썼어요') =>
  `<button class="${cls}" data-action="pantry-done" data-pid="${esc(l.pid)}" data-i="${l.i}" aria-label="${esc(l.name)} 다 썼어요">${label}</button>`;

export const lotBtn = (l) => `data-action="lot-detail" data-pid="${esc(l.pid)}" data-i="${l.i}"`;
export function lotCard(l) {
  return `<li class="${l.age >= 7 ? 'old' : ''} ${fgAttr(l)}">
    <button class="pt-main plain" ${lotBtn(l)}>
      <div class="row"><b class="nm">${esc(l.name)}${mtag(l)}</b><span class="num left">${lotAmount(l)}</span></div>
      <div class="meter"><i style="width:${lotPct(l)}%"></i></div>
      <span class="meta">${lotAge(l)} · ${esc(l.stock ? '원래 있던 재료' : l.store || '구매처 없음')}${l.kind !== 'pt' ? ` · ${esc(usedText(l))}` : ''}${l.age >= 7 ? ' · <b class="warn">오래됨</b>' : ''}</span>
    </button>
    ${doneBtn(l)}
  </li>`;
}
// 쓴 양 숫자: '4개 · 13%' (양을 모르는 재료는 –)
export const usedCell = (l) => (l.kind === 'pt' ? '–' : l.used > 0 ? `${esc(T.amountText(l.used, l.kind, l.unit))}<small class="used">${usedPct(l)}%</small>` : '0<small class="used">0%</small>');
export function lotRow(l) {
  return `<li class="${l.age >= 7 ? 'old' : ''} ${fgAttr(l)}">
    <button class="nm plain" ${lotBtn(l)}>${fgDot(l)}${esc(l.name)}${mtag(l)}</button>
    <span class="num left">${lotAmount(l, false)}</span>
    <span class="num usedc">${usedCell(l)}</span>
    <span class="age">${lotAge(l)}</span>
    ${doneBtn(l, 'icon-btn plain sm', svg(P.check, 16, 2))}
  </li>`;
}
// 앨범은 한눈에 보는 용도라 '다 썼어요'(✓)를 두지 않아요. 재료를 눌러 여는 창에서 할 수 있어요
export function lotTile(l) {
  return `<li class="${l.age >= 7 ? 'old' : ''} ${fgAttr(l)}">
    <button class="tile-open plain" ${lotBtn(l)}>
      <b class="nm">${fgDot(l)}${esc(l.name)}${mtag(l)}</b>
      <span class="num left">${lotAmount(l, false)} <small>남음</small></span>
      <span class="meter"><i style="width:${lotPct(l)}%"></i></span>
      <span class="tile-used">${l.kind === 'pt' ? '쓴 양 –' : `${esc(T.amountText(l.used, l.kind, l.unit))} 씀 · ${usedPct(l)}%`}</span>
      <span class="age">${lotAge(l)}</span>
    </button>
  </li>`;
}

export function renderPantry() {
  if (DS.design() === 'c') return pantryC();
  const all = T.pantry().map(tagLot);
  if (!all.length)
    return `${pantryViewSeg()}${batchSection()}<div class="empty">남은 재료가 없어요.<br>장보기를 품목·용량과 함께 적으면 여기서 남은 양을 볼 수 있어요.</div>
    <div class="grid2"><button class="btn ghost" data-action="add-purchase">${svg(P.cart, 18, 2)}장보기 추가</button><button class="btn ghost" data-action="add-stock">${svg(P.plus, 18, 2)}있던 재료 등록</button></div>`;
  const pp = pantryPrefs();
  // 재료가 없는 종류는 필터에 보이지 않아요. 골라 둔 종류가 0개가 되면 '모든 종류'로 돌아가요
  const catHas = (c) => (c.startsWith('m-') ? all.some((l) => l.mt === c.slice(2)) : all.some((l) => l.fg === c));
  if (pp.cat !== 'all' && !catHas(pp.cat)) {
    pp.cat = 'all';
    S.setSettings({ pantry: { ...pantryPrefs(), cat: 'all' } });
  }
  // 종류(채소·고기 …)나 탄단지(단백질 재료 …)로 거를 수 있어요
  const inCat = (l) => pp.cat === 'all' || l.fg === pp.cat || (pp.cat.startsWith('m-') && l.mt === pp.cat.slice(2));
  const lots = T.pantryView(all.filter(inCat), pp);
  const old = all.filter((l) => l.age >= 7).length;
  // 종류별 정렬이면 종류마다 소제목을 넣어요
  const withHeads = (render) =>
    lots
      .map((l, i) => `${pp.sort === 'group' && (i === 0 || lots[i - 1].fg !== l.fg) ? `<li class="fg-h fg-${l.fg}" aria-hidden="true"><span class="fg-dot"></span>${N.groupLabel(l.fg)}</li>` : ''}${render(l)}`)
      .join('');
  const list =
    pp.view === 'rows'
      ? `<ul class="pantry-rows"><li class="head" aria-hidden="true"><span>재료</span><span>남음</span><span>씀</span><span>산 날</span><span></span></li>${withHeads(lotRow)}</ul>`
      : pp.view === 'grid'
        ? `<ul class="pantry-grid">${withHeads(lotTile)}</ul>`
        : `<ul class="pantry">${withHeads(lotCard)}</ul>`;
  const catCount = (k) => all.filter((l) => l.fg === k).length;
  const macroCount = (k) => all.filter((l) => l.mt === k).length;
  const catChips = `<div class="chips scroll-line fg-chips" role="group" aria-label="종류로 거르기">${[
    `<button class="pill sm" data-action="pantry-pref" data-k="cat" data-val="all" aria-pressed="${pp.cat === 'all'}">모든 종류</button>`,
    ...N.FOOD_GROUPS.filter(([k]) => catCount(k)).map(
      ([k, l]) => `<button class="pill sm fg-pill fg-${k}" data-action="pantry-pref" data-k="cat" data-val="${k}" aria-pressed="${pp.cat === k}"><span class="fg-dot" aria-hidden="true"></span>${l} ${catCount(k)}</button>`,
    ),
    ...['p', 'c', 'f'].filter((k) => macroCount(k)).map(
      (k) => `<button class="pill sm mt-pill" data-action="pantry-pref" data-k="cat" data-val="m-${k}" aria-pressed="${pp.cat === `m-${k}`}"><span class="mtag mt-${k}" aria-hidden="true">${MACRO_TAG[k]}</span>${MACRO_NAME[k]} ${macroCount(k)}</button>`,
    ),
  ].join('')}</div>`;
  return `${pantryViewSeg()}${batchSection()}
  <div class="section-h pantry-h"><h2>남은 재료 <small class="muted">${lots.length === all.length ? all.length : `${lots.length} / ${all.length}`}</small></h2>
    <button class="link-btn" data-action="add-stock">+ 있던 재료 등록</button>
  </div>
  <p class="hint">${
    pp.view === 'grid'
      ? "끼니 기록의 재료로 쓴 만큼 빠져요. 재료를 누르면 얼마나 썼는지 보고, 기록 없이 다 쓴 재료는 '다 썼어요'로 정리할 수 있어요."
      : "끼니 기록의 재료로 쓴 만큼 빠져요. 기록 없이 다 쓴 재료는 '다 썼어요'(✓)를 눌러 주세요. 재료를 누르면 얼마나 썼는지 볼 수 있어요."
  }</p>
  <div class="pantry-tools">
    <div class="chips" role="group" aria-label="거르기">${T.PANTRY_FILTERS.map(([k, l]) => {
      const n = k === 'old' ? old : 0;
      return `<button class="pill sm ${k === 'old' && old ? 'warn-pill' : ''}" data-action="pantry-pref" data-k="filter" data-val="${k}" aria-pressed="${pp.filter === k}">${l}${n ? ` ${n}` : ''}</button>`;
    }).join('')}</div>
    <label class="visually-hidden" for="pantry-sort">정렬</label>
    <select id="pantry-sort" class="input sm-select" data-pantry-sort>${T.PANTRY_SORTS.map(([k, l]) => `<option value="${k}" ${pp.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
  </div>
  ${catChips}
  ${lots.length ? list : `<p class="hint center">조건에 맞는 재료가 없어요.</p>`}`;
}

/** 구매 기록의 품목 하나에 보관 장소·유통기한 같은 값을 적어요 */
export function setLotField(pid, i, patch) {
  const p = S.getPurchase(pid);
  const k = Number(i);
  if (!p || !p.items || !p.items[k]) return;
  S.upsert('purchases', { ...p, items: p.items.map((it, j) => (j === k ? { ...it, ...patch } : it)) });
}

// ---------- 시안 C: 냉장고를 보관 장소별 아이콘 격자로, 유통기한 순으로 ----------
export function pantryC() {
  const all = T.pantry().map((l) => ({ ...tagLot(l), keep: DS.lotKeep(l) }));
  const loc = state.pantryLoc || 'fridge';
  const counts = Object.fromEntries(DS.LOCS.map(([k]) => [k, all.filter((l) => l.keep.loc === k).length]));
  const lots = all.filter((l) => l.keep.loc === loc).sort((a, b) => a.keep.dleft - b.keep.dleft);
  const soon = lots.filter((l) => l.keep.dleft <= 3);
  const rest = lots.filter((l) => l.keep.dleft > 3);
  const badge = (l) => {
    const dl = l.keep.dleft;
    const txt = dl < 0 ? `${-dl}일 지남` : dl === 0 ? 'D-day' : `D-${dl}`;
    return `<span class="dbadge ${dl <= 0 ? 'over' : dl <= 3 ? 'soon' : ''}" title="${l.keep.guessed ? '산 날로 짐작한 날짜' : '적어 둔 날짜'}">${txt}${l.keep.guessed ? '·' : ''}</span>`;
  };
  const icon = (l) => `<button class="iconlot ${fgAttr(l)}" data-action="lot-detail" data-pid="${esc(l.pid)}" data-i="${l.i}">
    ${badge(l)}<span class="e" aria-hidden="true">${DS.foodEmoji(l.name)}</span><b>${esc(l.name)}</b><small class="num">${esc(T.amountText(l.left, l.kind, l.unit))}</small></button>`;
  return `${batchSection()}
  <div class="section-h pantry-h"><h2>남은 재료 <small class="muted">${all.length}</small></h2><button class="link-btn" data-action="add-stock">+ 있던 재료 등록</button></div>
  <div class="seg cols3" role="group" aria-label="보관 장소">${DS.LOCS.map(
    ([k, l]) => `<button class="chip" data-action="pantry-loc" data-val="${k}" aria-pressed="${loc === k}">${l} ${counts[k]}</button>`,
  ).join('')}</div>
  ${
    lots.length
      ? `${soon.length ? `<div class="section-h"><h2 class="h-sm">곧 먹어야 해요</h2><span class="muted small">유통기한 순</span></div><div class="icongrid">${soon.map(icon).join('')}</div>` : ''}
         ${rest.length ? `<div class="section-h"><h2 class="h-sm">${soon.length ? '넉넉해요' : '유통기한 순'}</h2></div><div class="icongrid">${rest.map(icon).join('')}</div>` : ''}`
      : `<p class="hint center">${DS.LOCS.find(([k]) => k === loc)[1]}에 있는 재료가 없어요.</p>`
  }
  <p class="hint">유통기한에 점(·)이 붙은 건 산 날로 짐작한 날짜예요. 재료를 눌러 보관 장소와 날짜를 고칠 수 있어요.</p>`;
}

// 재료 한 줄 자세히: 산 양·쓴 양·남은 양과 어디에 썼는지
export function openLot(pid, i) {
  const l = T.pantryLot(pid, i);
  if (!l) return toast('재료를 찾을 수 없어요');
  setF(null);
  const amt = (v) => (l.kind === 'pt' ? '' : esc(T.amountText(v, l.kind, l.unit)));
  const rest = l.done ? '다 쓴 것으로 표시함' : l.kind === 'pt' ? '양을 몰라요 (용량을 적으면 계산돼요)' : amt(l.left);
  openSheet(`
  <div class="sheet-form">
    <div class="sheet-h">
      <button type="button" class="icon-btn plain" data-action="close" aria-label="닫기">${svg(P.close)}</button>
      <h2>${esc(l.name)}</h2>
    </div>
    <div class="lot-stats">
      <div><span class="k">${l.stock ? '등록한 양' : '산 양'}</span><b class="num">${l.kind === 'pt' ? '–' : amt(l.amount)}</b></div>
      <div><span class="k">쓴 양</span><b class="num">${l.kind === 'pt' ? '–' : amt(l.used)}</b>${l.kind !== 'pt' ? `<small>${usedPct(l)}%</small>` : ''}</div>
      <div><span class="k">남은 양</span><b class="num">${rest}</b></div>
    </div>
    ${l.kind !== 'pt' ? `<div class="meter"><i style="width:${Math.min(100, usedPct(l))}%"></i></div>` : ''}
    ${(() => {
      const fg = N.foodGroup(l.name, l.cat);
      const mi = N.macroInfo(l.name);
      const mtxt = mi ? ` · <span class="mtag ${mi.strong ? '' : 'weak'} mt-${mi.k}">${MACRO_TAG[mi.k]}</span> ${MACRO_NAME[mi.k]}이 ${mi.strong ? '많아요' : '조금 있어요'} <small class="muted">(100g에 ${mi.g}g)</small>` : '';
      return `<div class="field"><span class="lbl">종류 ${l.cat ? '' : '<small class="muted">(이름으로 짐작했어요)</small>'}${mtxt}</span><div class="seg cols3 fg-seg">${N.FOOD_GROUPS.map(
        ([v, lab]) => `<button type="button" class="chip fg-${v}" data-action="lot-cat" data-pid="${esc(l.pid)}" data-i="${l.i}" data-val="${v}" aria-pressed="${fg === v}"><span class="fg-dot" aria-hidden="true"></span>${lab}</button>`,
      ).join('')}</div></div>`;
    })()}
    ${(() => {
      const k = DS.lotKeep(l);
      return `<div class="field"><span class="lbl">보관 장소</span><div class="seg cols3">${DS.LOCS.map(
        ([v, lab]) => `<button type="button" class="chip" data-action="lot-loc" data-pid="${esc(l.pid)}" data-i="${l.i}" data-val="${v}" aria-pressed="${k.loc === v}">${lab}</button>`,
      ).join('')}</div></div>
      <div class="field"><label for="lot-exp">유통기한${k.guessed ? ' <small class="muted">(산 날로 짐작한 날짜)</small>' : ''}</label>
        <input id="lot-exp" type="date" class="input" data-lot-exp data-pid="${esc(l.pid)}" data-i="${l.i}" value="${esc(k.exp)}"></div>`;
    })()}
    <dl class="kv-list">
      <div><dt>${l.stock ? '등록한 날' : '산 날'}</dt><dd>${T.dayLabel(l.date)} (${lotAge(l)})</dd></div>
      ${l.stock ? '<div><dt>어디서</dt><dd>원래 있던 재료</dd></div>' : `<div><dt>구매처</dt><dd>${esc(l.store || '없음')}</dd></div>`}
      ${l.size ? `<div><dt>용량</dt><dd>${esc(l.size)}</dd></div>` : ''}
      ${l.price ? `<div><dt>가격</dt><dd class="num">${won(l.price)}${l.kind !== 'pt' && l.used ? ` · 쓴 만큼 ${won((l.price * l.used) / l.amount)}` : ''}</dd></div>` : ''}
    </dl>
    <h3 class="h-xs">쓴 기록 ${l.uses.length ? l.uses.length : ''}</h3>
    ${
      l.uses.length
        ? `<ul class="list">${l.uses
            .slice()
            .reverse()
            .map(
              (u) => `<li><button class="item" data-action="${u.batch ? 'edit-batch' : 'edit-meal'}" data-id="${esc(u.id)}">
          <span class="main"><span class="title">${esc(u.menu || (u.batch ? '만들어 둔 음식' : '끼니'))}</span><span class="meta">${T.shortDay(u.date)}${u.batch ? ' · 대량 조리' : u.meal ? ` · ${esc(u.meal)}` : ''}</span></span>
          <span class="amt"><b class="num">${esc(T.amountText(u.take, l.kind, l.unit))}</b></span></button></li>`,
            )
            .join('')}</ul>`
        : '<p class="hint">아직 끼니 기록에 재료로 쓴 적이 없어요.</p>'
    }
    ${l.done ? '' : doneBtn(l, 'btn block ghost', '다 썼어요')}
    <button type="button" class="btn block ghost" data-action="${l.stock ? 'edit-stock' : 'edit-purchase'}" data-id="${esc(l.pid)}">${l.stock ? '등록한 재료 고치기' : '구매 기록 보기'}</button>
  </div>`);
}

// ---------- 가격 비교 ----------
export function renderPrices() {
  const book = T.priceBook();
  if (!book.length)
    return `<div class="empty">아직 비교할 품목이 없어요.<br>장보기에 품목·용량·가격을 적으면 100g당 가격을 비교해 드려요.</div>`;
  const unitTxt = (e) => (e.u ? `${e.u.unit}당 ${won(e.u.v)}` : '');
  return `
  <p class="hint">같은 이름의 품목끼리 단가(100g·1개당)를 비교해요. 누르면 구매 기록이 펼쳐져요.</p>
  <ul class="price-book">${book
    .map((g) => {
      const best = g.stores[0];
      const cheaper = g.stores.length > 1 ? `<span class="tag good">${esc(best.store)}이 가장 싸요</span>` : '';
      return `<li><details data-keep="price:${esc(g.name)}" ${keepOpen(`price:${g.name}`) ? 'open' : ''}>
        <summary>
          <span class="nm">${esc(g.name)}</span>
          <span class="meta">${g.count}번 구매${g.min ? ` · 최저 ${esc(unitTxt(g.min))}` : ''}</span>
          <span class="num">${esc(unitTxt(g.latest) || won(g.latest.price))}</span>
        </summary>
        ${cheaper}
        ${
          g.stores.length > 1
            ? `<div class="store-cmp">${g.stores
                .map((s) => `<div><span>${esc(s.store)}</span><span class="muted">${s.n}번</span><span class="num">평균 ${g.unit}당 ${won(s.avg)}</span></div>`)
                .join('')}</div>`
            : ''
        }
        <div class="hist">${g.list
          .map(
            (e) => `<div class="${g.min && e === g.min ? 'best' : ''}"><span>${esc(T.shortDay(e.date))}</span><span>${esc(e.store)}</span><span class="muted">${esc(e.size)}</span><span class="num">${fmt(e.price)}</span><small>${esc(unitTxt(e))}</small></div>`,
          )
          .join('')}</div>
      </details></li>`;
    })
    .join('')}</ul>`;
}

export function entryItem(e) {
  const c = CATS[e.cat];
  const ico = `<span class="ico" style="background:${c.bg};color:${c.fg}">${svg(P[CAT_ICON[e.cat]], 18)}</span>`;
  if (e.kind === 'meal') {
    const m = e.rec;
    const ty = TYPES[m.type] || TYPES.home;
    return `<li><button class="item" data-action="edit-meal" data-id="${esc(m.id)}">${ico}
      <span class="main"><span class="title">${esc(m.menu || ty.label)}</span><span class="meta">${ty.label} · ${esc(m.meal)} 끼니 기록</span></span>
      <span class="amt"><b class="num">${won(e.amount)}</b></span></button></li>`;
  }
  const p = e.rec;
  const items = (p.items || []).filter((i) => i.name);
  const meta = [c.label, p.title && p.store ? p.store : '', items.length ? `${items.length}개 품목` : ''].filter(Boolean);
  return `<li><button class="item" data-action="edit-purchase" data-id="${esc(p.id)}">${ico}
      <span class="main"><span class="title">${esc(p.title || p.store || c.label)}</span><span class="meta">${meta.map(esc).join(' · ')}</span></span>
      <span class="amt"><b class="num">${won(e.amount)}</b></span></button>
      ${items.length ? `<div class="items-grid">${items.map(itemCell).join('')}</div>` : ''}
    </li>`;
}

export function itemCell(i) {
  const unit = T.unitPrice(i.price, i.size);
  const meta = [i.size, unit].filter(Boolean).join(' · ');
  return `<div><span class="nm">${esc(i.name)}</span><small>${esc(meta)}</small><span class="num">${fmt(i.price)}</span></div>`;
}
