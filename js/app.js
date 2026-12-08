import * as S from './store.js';
import { MEALS, TYPES, CATS } from './store.js';
import * as T from './stats.js';
import * as Sync from './sync.js';
import { drawWeekCard, ensureFonts } from './card.js';
import * as N from './nutrition.js';
import * as PL from './plan.js';
import * as DS from './design.js';

// ---------- 공통 도구 ----------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (v) => {
  const m = String(v ?? '').replace(/,/g, '').match(/\d+(?:\.\d+)?/);
  const n = m ? Math.round(parseFloat(m[0])) : 0;
  return Number.isFinite(n) ? n : 0;
};
// 소수까지 읽는 숫자 칸(영양 g, 몸무게, km 등): '1,200' → 1200, 빈칸·글자는 NaN
const dec = (v) => {
  const m = String(v ?? '').replace(/,/g, '').match(/\d+(?:\.\d+)?|\.\d+/);
  return m ? parseFloat(m[0]) : NaN;
};
const fmt = (n) => (Number(n) ? Math.round(Number(n)).toLocaleString('ko-KR') : '');
const won = T.won;
const safeId = (id) => /^[a-z0-9]+$/i.test(String(id || ''));

const svg = (d, size = 22, sw = 1.8) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const P = {
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  inbox: '<path d="M4 5h16v11h-8l-5 4v-4H4z"/><path d="M8.5 9.5h7M8.5 12.5h4"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  paste: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h4"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/><path d="M3 4h2l2.5 11h11l2-8H6.5"/>',
  bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  fork: '<path d="M7 3v8M5 3v4a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 2-2 6 0 8v10"/>',
  cup: '<path d="M6 8h12l-1.5 12h-9z"/><path d="M5 8h14M9 4h6"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M5 20h14"/>',
  share: '<path d="M12 15V3M7 8l5-5 5 5M5 13v7h14v-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  down: '<path d="M5 9l7 7 7-7"/>',
  pot: '<path d="M4 10h16v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"/><path d="M2 10h20M9 7c0-1.5 1.3-2.5 3-2.5s3 1 3 2.5"/>',
  knife: '<path d="M4 20l8.5-8.5"/><path d="M12.5 11.5L20 4c.8 3.4-.6 6.6-3.6 8.4l-3.9-.9z"/>',
  checklist: '<path d="M10 6h10M10 12h10M10 18h10M4 6l1.2 1.2L7.5 5M4 12l1.2 1.2 2.3-2.2M4 18l1.2 1.2 2.3-2.2"/>',
  grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
  rows: '<rect x="4" y="4" width="16" height="7" rx="2"/><rect x="4" y="13" width="16" height="7" rx="2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  sunrise: '<path d="M4 18h16M7.5 18a4.5 4.5 0 0 1 9 0M12 6v3M5.6 10.6l1.4 1.4M18.4 10.6 17 12M3 14.5h2M19 14.5h2"/>',
  cookie: '<circle cx="12" cy="12" r="8.5"/><circle cx="9" cy="9.5" r=".8"/><circle cx="14.5" cy="11" r=".8"/><circle cx="10.5" cy="15" r=".8"/>',
};
const SLOT_ICON = { 아침: 'sunrise', 점심: 'sun', 저녁: 'moon', 간식: 'cookie' };
const STAR =
  '<svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" stroke="#C9A227" stroke-width="1.5" stroke-linejoin="round"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/></svg>';
const CAT_ICON = { grocery: 'cart', delivery: 'bag', dineout: 'fork', cafe: 'cup', etc: 'tag' };
const PORTIONS = [
  [1, '전부'],
  [0.5, '1/2'],
  [1 / 3, '1/3'],
  [0.25, '1/4'],
  [0.2, '1/5'],
  [0.1, '1/10'],
];

let toastTimer;
let undoFn = null; // 알림의 '되돌리기' 버튼을 누르면 실행할 일
let undoExpire = null; // 되돌리지 않고 시간이 지나면 실행할 일 (사진 정리 등)
function finishUndo() {
  const fn = undoExpire;
  undoFn = null;
  undoExpire = null;
  if (fn) fn();
}
function toastEl() {
  // 혹시 알림 칸이 사라졌으면 다시 만들어요 (알림 하나 때문에 저장 흐름이 멈추지 않게)
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.className = 'toast';
    t.setAttribute('role', 'status');
    t.setAttribute('aria-live', 'polite');
    document.body.appendChild(t);
  }
  return t;
}
function toast(msg, ms = 2600) {
  finishUndo();
  const t = toastEl();
  t.classList.remove('has-undo');
  // 입력 시트가 열려 있으면 시트 위에 보이도록 옮겨 줍니다
  const host = document.getElementById('sheet').open ? document.getElementById('sheet') : document.body;
  if (t.parentElement !== host) host.appendChild(t);
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// 삭제한 뒤 잠깐 '되돌리기' 버튼을 보여 줍니다. 시간이 지나거나 다른 알림이 뜨면 onExpire를 실행해요.
function undoToast(msg, onUndo, onExpire, label = '되돌리기', ms = 6000) {
  toast(msg, ms);
  const t = toastEl();
  t.innerHTML = `<span>${esc(msg)}</span><button type="button" class="toast-undo">${esc(label)}</button>`;
  t.classList.add('has-undo');
  undoFn = onUndo;
  undoExpire = onExpire || null;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove('show', 'has-undo');
    finishUndo();
  }, ms);
}
// 알림 칸이 다시 만들어져도 되돌리기 버튼이 동작하게 문서 전체에서 받아요
document.addEventListener('click', (e) => {
  if (!e.target.closest('#toast .toast-undo') || !undoFn) return;
  const fn = undoFn;
  undoFn = null;
  undoExpire = null;
  clearTimeout(toastTimer);
  toastEl().classList.remove('show', 'has-undo');
  fn();
});

// 지운 기록을 그대로 되살립니다. 고친 시각이 새로 찍혀서 다른 기기에도 되살아나요.
function removeWithUndo(kind, id, msg, after, onUndo) {
  const orig = S.getData()[kind].find((r) => r.id === id && !r.deleted);
  if (!orig) return;
  const copy = structuredClone(orig);
  const photo = kind === 'meals' && copy.photo ? copy.photo : null;
  const pid = S.activeId(); // 그 사이 사용자를 바꿔도 지운 사람 기준으로 정리해요
  if (photo) S.holdPhoto(photo, pid); // 되돌릴 수 있는 동안은 사진을 남겨 둬요
  S.remove(kind, id);
  if (after) after();
  undoToast(
    msg,
    () => {
      if (S.activeId() !== pid) return toast('다른 사용자로 바뀌어서 되돌릴 수 없어요');
      if (photo) S.releasePhoto(photo, false, pid);
      S.upsert(kind, copy);
      if (onUndo) onUndo();
      if (kind === 'meals' && copy.batchId) settleBatch(copy.batchId);
      toast('되돌렸어요');
    },
    () => {
      // 되돌릴 수 없게 된 뒤에야 사진을 지워요 (다른 끼니가 쓰고 있으면 남겨요)
      if (photo) S.releasePhoto(photo, true, pid).then(() => Sync.schedule());
    },
  );
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1500);
}

// ---------- 사진 표시 ----------
const photoURLs = new Map();
async function photoURL(id) {
  if (!safeId(id)) return null;
  if (photoURLs.has(id)) return photoURLs.get(id);
  let blob = await S.getPhoto(id);
  if (!blob) blob = await Sync.fetchPhoto(id).catch(() => null);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  photoURLs.set(id, url);
  return url;
}
function setBg(el, url) {
  el.style.backgroundImage = `url("${url}")`;
  el.classList.add('has');
}
function hydrate(root) {
  $$('[data-photo]', root).forEach(async (el) => {
    const url = await photoURL(el.dataset.photo);
    if (url && el.dataset.photo) setBg(el, url);
  });
}

// ---------- 상태 & 라우팅 ----------
const state = {
  date: T.today(),
  month: T.today().slice(0, 7),
  filter: 'all',
  todoKind: '', // 할 일 탭 종류 필터 ('' 전체)
  ordersTab: null, // 처음엔 첫 번째 탭
  week: T.weekStart(T.today()),
  q: '',
};
const view = $('#view');
const sheet = $('#sheet');
const VIEWS = { home: renderHome, orders: renderOrders, report: renderReport, card: renderCard, settings: renderSettings, search: renderSearch };
const currentView = () => {
  const v = location.hash.slice(1).split('/')[0];
  return VIEWS[v] ? v : 'home';
};

// ---- 가로 스크롤 위치 지키기 ----
// 필터 칩을 누르면 화면을 새로 그려서 가로 줄이 맨 앞으로 돌아가요. 그리기 전 위치를 기억했다가 되돌려요.
const H_SCROLL = '.scroll-line, .todo-filter, .dock-chips, .seg.one-line';
const hKey = (el, i) => `${el.getAttribute('aria-label') || el.className}#${i}`;
let lastView = '';
function keepHScroll() {
  const saved = new Map();
  $$(H_SCROLL, view).forEach((el, i) => {
    if (el.scrollLeft) saved.set(hKey(el, i), el.scrollLeft);
  });
  if (!saved.size) return null;
  return () =>
    $$(H_SCROLL, view).forEach((el, i) => {
      const x = saved.get(hKey(el, i));
      if (x) el.scrollLeft = x;
    });
}

function render() {
  if (location.hash === '#todo') {
    // 예전 '준비할 일' 주소는 내역 화면의 준비할 일 탭으로
    state.ordersTab = 'todo';
    history.replaceState(null, '', '#orders');
  }
  const v = currentView();
  // 가로로 넘기는 줄(필터 칩 등)은 다시 그려도 보던 자리에 머물러요 (같은 화면일 때만)
  const restoreH = v === lastView ? keepHScroll() : null;
  view.innerHTML = VIEWS[v]();
  if (restoreH) restoreH();
  lastView = v;
  $$('.tabbar a').forEach((a) => {
    if (a.dataset.tab === v) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  hydrate(view);
  if (v === 'card') paintCard();
  if (v === 'search' && !state.q) $('#search-q')?.focus();
  if (v === 'settings') refreshQuota();
}

const stepper = (action, label, prevLabel, nextLabel, nextDisabled) => `
  <div class="stepper">
    <button class="icon-btn plain" data-action="${action}" data-n="-1" aria-label="${prevLabel}">${svg(P.left, 18, 2)}</button>
    <span class="step-label">${label}</span>
    <button class="icon-btn plain" data-action="${action}" data-n="1" aria-label="${nextLabel}" ${nextDisabled ? 'disabled' : ''}>${svg(P.right, 18, 2)}</button>
  </div>`;

// 지금 쓰는 사람: 이름 첫 글자 동그라미. 누르면 사용자 바꾸기
const PROFILE_COLORS = ['#2E7D4F', '#C2562B', '#2B5FA8', '#7A4E22', '#5E4592', '#9A4510'];
const profileColor = (id) => PROFILE_COLORS[Math.max(0, S.allProfiles().findIndex((x) => x.id === id)) % PROFILE_COLORS.length];
const avatar = (p, cls = '') => `<span class="avatar ${cls}" style="background:${profileColor(p.id)}" aria-hidden="true">${esc([...(p.name || '?')][0])}</span>`;
const userBtn = () => {
  const p = S.activeProfile();
  return `<button class="user-btn" data-action="profiles" aria-label="지금 사용자 ${esc(p.name)} · 사용자 바꾸기">${avatar(p)}</button>`;
};
// 오른쪽 위: 사용자(누르면 사용자 바꾸기·설정)와 찾기 두 개만
const gearBtn = () =>
  `${userBtn()}<button type="button" class="icon-btn" data-action="open-requests" aria-label="추가·수정 요청" title="추가·수정 요청">${svg(P.inbox, 20)}</button><a class="icon-btn" href="#search" aria-label="기록 찾기">${svg(P.search, 20)}</a>`;

const badge = (t) => `<span class="badge" style="background:${t.bg};color:${t.fg}">${t.label}</span>`;

// ---------- 홈 ----------
function renderHome() {
  const d = state.date;
  const t = T.today();
  const isToday = d === t;
  const month = d.slice(0, 7);
  const budget = Number(S.prefs().budget) || 0;
  const sp = T.monthSpending(month);
  const pct = budget ? sp.total / budget : 0;
  const isCurMonth = month === t.slice(0, 7);
  const dayNo = Number(t.slice(8));
  const left = isCurMonth ? T.daysInMonth(month) - dayNo + 1 : 0;
  const remain = budget - sp.total;
  const list = T.mealsOn(d);
  const ms = T.mealStats(list);
  const dayWord = isToday ? '오늘' : '이날';
  const wsToday = N.workoutsOn(d);
  const c = { d, t, isToday, month, budget, sp, pct, isCurMonth, dayNo, left, remain, list, ms, dayWord, wsToday };

  let foot = '';
  if (!budget) foot = `<a class="sub foot" href="#settings/budget">설정에서 한 달 예산을 정하면 남은 금액을 알려 드려요 ›</a>`;
  else if (isCurMonth && remain > 0) foot = `<p class="sub foot">남은 ${left}일 동안 하루 약 <b class="num">${won(remain / left)}</b> 쓸 수 있어요</p>`;
  else if (isCurMonth && remain <= 0) foot = `<p class="sub foot">이번 달 예산을 넘었어요. 남은 기간은 집밥 위주로 가 볼까요?</p>`;
  c.foot = foot;

  const dz = DS.design();
  if (dz === 'a') return homeA(c);
  if (dz === 'b') return homeB(c);
  if (dz === 'c') return homeC(c);
  return `
  ${homeHeader(c)}

  <section class="dark" aria-label="${T.monthLabel(month)} 예산">
    <div class="row sub"><span>${T.monthLabel(month)} 지출 · 결제 기준</span><span>예산 <span class="num">${won(budget)}</span></span></div>
    <div class="big num">${won(sp.total)}</div>
    <div class="bar"><i class="${pct > 1 ? 'over' : ''}" style="width:${Math.min(100, pct * 100)}%"></i></div>
    <div class="row small">
      <span class="sub">${budget ? `${Math.round(pct * 100)}% 사용` : '예산 미설정'}${isCurMonth ? ` · ${dayNo}일째` : ''}</span>
      ${budget ? `<span>${remain >= 0 ? '남은 예산' : '초과'} <b class="num">${won(Math.abs(remain))}</b></span>` : ''}
    </div>
    ${foot}
  </section>

  ${homeMeals(c)}

  ${healthCard(d, dayWord, isToday)}
  ${oldPantryNote()}
  ${homeTodos()}

  ${homeWorkouts(c)}`;
}

function homeHeader(c, title) {
  return `<header class="top">
    <div>
      <p class="eyebrow">${T.dayLabel(c.d)}${c.isToday ? '' : ` · <button class="inline-link" data-action="today">오늘로</button>`}</p>
      <h1>${title || `${c.dayWord}의 식비`}</h1>
    </div>
    <div class="top-actions">
      <button class="icon-btn plain" data-action="day" data-n="-1" aria-label="이전 날">${svg(P.left, 18, 2)}</button>
      <button class="icon-btn plain" data-action="day" data-n="1" aria-label="다음 날" ${c.isToday ? 'disabled' : ''}>${svg(P.right, 18, 2)}</button>
      ${gearBtn()}
    </div>
  </header>`;
}
// 아침 · 점심 · 저녁(· 간식)으로 나눠요. 오늘은 아직 안 먹은 끼니도 자리를 보여 주고, 누르면 그 끼니로 기록해요.
const MAIN_SLOTS = ['아침', '점심', '저녁'];
// 지금 시각에 해당하는 큰 끼니 자리 (간식 시간이면 다음 끼니, 밤이면 저녁)
function slotNow() {
  const [h, m] = DS.nowTime().split(':').map(Number);
  const t = h * 60 + m;
  return t >= 5 * 60 && t < 10 * 60 + 30 ? 0 : t >= 5 * 60 && t < 14 * 60 + 30 ? 1 : 2;
}
// 빈 끼니 칸에서 바로 기록: 만들어 둔 음식(오래된 것 먼저) · 그 끼니에 자주 먹은 메뉴
function slotPicks(meal) {
  const bs = T.openBatches()
    .filter((b) => b.info.left > 0)
    .sort((a, b) => Number(b.info.old) - Number(a.info.old) || (a.date < b.date ? -1 : 1))
    .slice(0, 4);
  const favs = T.slotFavorites(S.meals(), meal, { today: T.today() });
  state.slotFav = favs;
  if (!bs.length && !favs.length) return '';
  const bChips = bs
    .map((b) => {
      const label = b.info.old ? `${b.menu} · ${b.info.age}일째 · ${b.info.left}끼` : `${b.menu} · ${b.info.left}끼`;
      return `<button type="button" class="pill sm ${b.info.old ? 'warn' : ''}" data-action="slot-batch" data-id="${esc(b.id)}" data-meal="${meal}" aria-label="${esc(b.menu)} 한 끼를 ${meal}으로 바로 기록">${b.info.old ? svg(P.clock, 13, 2.2) : ''}${esc(label)}</button>`;
    })
    .join('');
  const fChips = favs
    .map((m, i) => `<button type="button" class="pill sm" data-action="slot-fav" data-i="${i}" data-meal="${meal}" aria-label="${esc(m.menu)}를 ${meal}으로 바로 기록">${esc(m.menu)} <small>${m.count}번</small></button>`)
    .join('');
  return `${bs.length ? `<p class="slot-lbl">냉장고에 있어요 · 누르면 바로 기록</p><div class="chips">${bChips}</div>` : ''}${
    favs.length ? `<p class="slot-lbl">${meal}에 자주 먹었어요</p><div class="chips">${fChips}</div>` : ''
  }`;
}
function homeMealSlots(c) {
  const slots = T.mealSlots(c.list, { always: c.isToday || c.list.length ? ['아침', '점심', '저녁'] : [] });
  // 칩은 지금(또는 그다음) 비어 있는 끼니 한 칸에만 보여 줘서 화면이 길어지지 않게 해요
  const pos = slotNow();
  const pickMeal = c.isToday ? slots.find((g) => !g.items.length && MAIN_SLOTS.indexOf(g.meal) >= pos)?.meal : null;
  return `<div class="meal-slots">${slots
    .map((g) => {
      const sum = g.items.length ? `<span class="slot-sum num">${g.kcal ? `${fmt(g.kcal)}kcal · ` : ''}${won(g.cost)}</span>` : '';
      const head = `<p class="slot-h"><span class="wpill">${svg(P[SLOT_ICON[g.meal]], 13, 2.2)}${g.meal}</span>${sum}</p>`;
      const picks = g.meal === pickMeal ? slotPicks(g.meal) : '';
      const add = `<button type="button" class="slot-empty" data-action="add-meal" data-meal="${g.meal}">${svg(P.plus, 14, 2.2)}${picks ? '직접 기록하기' : `${g.meal} 기록하기`}</button>`;
      const body = g.items.length
        ? `<ul class="list">${g.items.map((m) => mealItem(m, { slot: true })).join('')}</ul>`
        : picks
          ? `<div class="slot-pick">${picks}${add}</div>`
          : add;
      return `<div class="meal-slot slot-${g.meal}">${head}${body}</div>`;
    })
    .join('')}</div>`;
}
// 같은 메뉴를 최근 4일 중 3일 이상 먹었으면 알려 주고, 요즘 안 먹은 메뉴를 권해요 ('알겠어요'를 누르면 사흘 동안 숨겨요)
// 받침이 있으면 '을', 없으면 '를' (한글로 끝나지 않으면 '을(를)')
function objJosa(word) {
  const ch = String(word).trim().slice(-1).charCodeAt(0);
  if (!(ch >= 0xac00 && ch <= 0xd7a3)) return '을(를)';
  return (ch - 0xac00) % 28 ? '을' : '를';
}
function repeatNote(c) {
  if (!c.isToday) return '';
  const t = T.today();
  const all = S.meals();
  const seen = S.getSettings().repeatSeen || {};
  const rep = T.repeatMenus(all, t).filter((r) => !(seen[r.menu] && seen[r.menu] >= T.addDays(t, -2)));
  if (!rep.length) return '';
  const r = rep[0];
  const miss = T.missedFavorites(all, t, { except: rep.map((x) => x.menu) });
  state.missed = miss;
  return `<div class="repeat-note" role="note">
    <div class="rn-h"><p class="m0"><b>${esc(r.menu)}</b>${objJosa(r.menu)} 최근 4일 중 <b class="num">${r.days}일</b> 먹었어요. 다른 것도 곁들여 볼까요?</p>
      <button type="button" class="link-btn tiny" data-action="repeat-ok" data-menu="${esc(r.menu)}">알겠어요</button></div>
    ${
      miss.length
        ? `<p class="slot-lbl">요즘 안 먹은 메뉴 · 누르면 기록 화면이 열려요</p><div class="chips">${miss
            .map((m, i) => `<button type="button" class="pill sm" data-action="repeat-menu" data-i="${i}">${esc(m.menu)} <small>${m.count}번</small></button>`)
            .join('')}</div>`
        : ''
    }
    <p class="hint m0">모자란 영양소가 있으면 아래 '${c.dayWord} 영양'에 채울 음식이 떠요.</p>
  </div>`;
}
function homeMeals(c) {
  return `<section class="sec">
    <div class="section-h"><h2>${c.dayWord} 먹은 것${c.ms.count ? ` <small class="muted num">${won(c.ms.total)}</small>` : ''}</h2><button class="link-btn" data-action="add-meal">+ 기록하기</button></div>
    ${
      c.list.length || c.isToday
        ? homeMealSlots(c) + repeatNote(c)
        : `<div class="empty">아직 기록이 없어요.<br>사진 한 장과 금액만 남겨도 충분해요.<div><button class="btn" data-action="add-meal">${svg(P.plus, 18, 2.2)}끼니 기록하기</button></div></div>`
    }
  </section>`;
}
function homeWorkouts(c) {
  return `<section class="sec">
    <div class="section-h"><h2>${c.dayWord} 운동</h2><button class="link-btn" data-action="add-workout">+ 운동 기록</button></div>
    ${c.wsToday.length ? `<ul class="list">${c.wsToday.map(workoutItem).join('')}</ul>` : `<p class="hint">기록한 운동이 없어요.</p>`}
  </section>`;
}

// ---------- 시안 A: 차분한 대시보드 ----------
// 지난달 같은 날까지와 비교하는 칩, 최근 4달 막대
function compareChip(cmp) {
  if (!cmp.before && !cmp.cur) return '';
  if (!cmp.before) return `<span class="delta">지난달 기록 없음</span>`;
  const more = cmp.diff > 0;
  return `<span class="delta ${more ? 'up' : ''}">지난달보다 ${won(Math.abs(cmp.diff))} ${more ? '더 썼어요' : '적어요'}</span>`;
}
function monthBars(months, curMonth) {
  const max = Math.max(...months.map((x) => x.total), 1);
  return `<div class="mbars">${months
    .map((x) => `<div class="mb ${x.month === curMonth ? 'now' : ''}"><i style="height:${Math.max(4, Math.round((x.total / max) * 100))}%"></i><span>${T.monthLabel(x.month)}</span></div>`)
    .join('')}</div>`;
}
function homeA(c) {
  const cmp = DS.monthCompare(c.isCurMonth ? c.t : `${c.month}-${String(T.daysInMonth(c.month)).padStart(2, '0')}`);
  return `
  ${homeHeader(c)}
  <section class="card calm-budget" aria-label="${T.monthLabel(c.month)} 예산">
    <div class="row"><span class="muted small">${T.monthLabel(c.month)} 식비</span>${c.isCurMonth ? compareChip(cmp) : ''}</div>
    <div class="big num">${won(c.sp.total)}</div>
    <div class="bar light"><i class="${c.pct > 1 ? 'over' : ''}" style="width:${Math.min(100, c.pct * 100)}%"></i></div>
    <div class="row small"><span class="muted">${c.budget ? `예산 ${won(c.budget)}의 ${Math.round(c.pct * 100)}%` : '예산 미설정'}</span>${
      c.budget && c.isCurMonth && c.remain > 0 ? `<span>하루 <b class="num">${won(c.remain / c.left)}</b></span>` : c.budget && c.remain <= 0 ? '<span class="warn">예산 초과</span>' : ''
    }</div>
    ${monthBars(DS.monthTotals(c.month, 4), c.month)}
  </section>
  <div class="grid3">
    <div class="stat"><div class="k">${c.dayWord} 식비</div><div class="v num">${won(c.ms.total)}</div></div>
    <div class="stat"><div class="k">집밥 비율</div><div class="v num">${c.ms.count ? Math.round(c.ms.homeRatio * 100) + '%' : '–'}</div></div>
    <div class="stat"><div class="k">1끼 평균</div><div class="v num">${c.ms.count ? won(c.ms.avg) : '–'}</div></div>
  </div>
  ${homeMeals(c)}
  ${healthCard(c.d, c.dayWord, c.isToday)}
  ${oldPantryNote()}
  ${homeTodos()}
  ${homeWorkouts(c)}`;
}

// 리포트 위쪽: 지난달 같은 날까지 비교, 3개월 흐름, 늘고 있는 분류
function reportCompareA(month) {
  const t = T.today();
  const cur = month === t.slice(0, 7);
  const ref = cur ? t : `${month}-${String(T.daysInMonth(month)).padStart(2, '0')}`;
  const cmp = DS.monthCompare(ref);
  const deltas = DS.catDeltas(ref).slice(0, 4);
  return `<section class="card calm-budget">
    <div class="row"><h2 class="h-sm">지난달과 비교</h2>${compareChip(cmp)}</div>
    <p class="muted small m0">${T.monthLabel(month)} ${cur ? '지금까지' : '전체'} <b class="num ink">${won(cmp.cur)}</b> · ${T.monthLabel(cmp.prev)} 같은 날짜까지 <b class="num ink">${won(cmp.before)}</b></p>
    ${monthBars(DS.monthTotals(month, 3), month)}
    ${
      deltas.length
        ? `<div class="deltas"><b class="small">지난달보다 늘거나 줄어든 분류</b>${deltas
            .map((x) => `<div class="row small"><span><span class="dot" style="background:${CATS[x.cat].color}"></span> ${CATS[x.cat].label}</span><span class="delta ${x.diff > 0 ? 'up' : ''}">${x.diff > 0 ? '+' : '−'}${won(Math.abs(x.diff))}</span></div>`)
            .join('')}</div>`
        : ''
    }
  </section>`;
}

// ---------- 시안 B: 빠른 기록 타임라인 ----------
function homeB(c) {
  const t = N.target();
  const day = N.dayNutr(c.d);
  const events = [
    ...c.list.map((m) => ({ time: DS.mealTime(m), kind: 'meal', m })),
    ...c.wsToday.map((w) => ({ time: /^\d{2}:\d{2}$/.test(w.time || '') ? w.time : '19:00', kind: 'wk', w })),
  ].sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));
  const quick = (state.quick = DS.quickMeals(c.t));
  const pills = [
    `식비 <b class="num">${won(c.ms.total)}</b>`,
    day.n && day.n.kcal ? `<b class="num">${fmt(day.n.kcal)}</b>${t ? ` / ${fmt(t.kcal)}` : ''}kcal` : '',
    t && day.n ? `단백질 <b class="num">${Math.round(day.n.p)}</b>/${Math.round(t.p)}g` : '',
    c.budget && c.isCurMonth && c.remain > 0 ? `하루 예산 <b class="num">${won(c.remain / c.left)}</b>` : '',
  ].filter(Boolean);
  return `
  ${homeHeader(c, c.isToday ? '오늘' : T.dayLabel(c.d).split(' ').slice(0, 2).join(' '))}
  <div class="sumline">${pills.map((x) => `<span class="spill">${x}</span>`).join('')}</div>
  <section class="timeline" aria-label="${c.dayWord} 시간순 기록">
    ${events
      .map((e) =>
        e.kind === 'meal'
          ? `<button class="ev" data-action="edit-meal" data-id="${esc(e.m.id)}"><span class="t num">${e.time}</span><span class="thumb" ${
              e.m.photo && safeId(e.m.photo) ? `data-photo="${esc(e.m.photo)}"` : ''
            }>${svg(P.camera, 16)}</span><span class="grow"><b>${esc(e.m.menu || (TYPES[e.m.type] || TYPES.home).label)}</b><small>${esc(e.m.meal)} · ${(TYPES[e.m.type] || TYPES.home).label} · ${won(e.m.cost)}</small></span><span class="k num">${e.m.nutr ? fmt(e.m.nutr.kcal) : '–'}</span></button>`
          : `<button class="ev wk" data-action="edit-workout" data-id="${esc(e.w.id)}"><span class="t num">${e.time}</span><span class="thumb wk">${svg(P.pulse, 16)}</span><span class="grow"><b>${esc(N.workoutName(e.w))} ${Number(e.w.min) || 0}분</b><small>운동</small></span><span class="k num">${N.burned(e.w) ? `−${fmt(N.burned(e.w))}` : '–'}</span></button>`,
      )
      .join('')}
    ${c.isToday ? `<button class="ev ghost" data-action="add-meal"><span class="t num">지금</span><span class="grow">${esc(guessMeal())} 기록하기</span><span class="k">＋</span></button>` : ''}
  </section>
  ${healthCard(c.d, c.dayWord, c.isToday)}
  ${oldPantryNote()}
  ${homeTodos()}
  ${S.getSettings().dockFolded
    ? `<div class="dock-space sm" aria-hidden="true"></div>
  <button class="dock-mini" data-action="dock-fold" aria-expanded="false">${svg(P.plus, 16, 2.4)}빠른 기록 펼치기</button>`
    : `<div class="dock-space" aria-hidden="true"></div>
  <div class="quick-dock" role="region" aria-label="빠른 기록">
    <div class="dock-top"><span class="dock-h">빠른 기록 · 누르면 바로 저장돼요</span><button class="dock-fold" data-action="dock-fold" aria-expanded="true" aria-label="빠른 기록 접기">${svg(P.down, 16, 2.2)}접기</button></div>
    ${
      quick.length
        ? `<div class="dock-chips">${quick
            .map((m, i) => `<button class="dchip" data-action="quick-meal" data-i="${i}">+ ${esc(m.menu)}<small>${m.nutr ? ` ${fmt(m.nutr.kcal)}kcal` : ''}</small></button>`)
            .join('')}</div>`
        : '<span class="dock-h">끼니를 몇 번 기록하면 자주 먹는 메뉴가 여기에 모여요</span>'
    }
    <button class="dock-in" data-action="add-meal-menu"><span>무엇을 먹었나요? (예: 김치찌개 백반)</span>${svg(P.camera, 18)}</button>
  </div>`}`;
}

// ---------- 시안 C: 사진·아이콘 일기 ----------
function homeC(c) {
  const ws = T.weekStart(c.d);
  const days = Array.from({ length: 7 }, (_, i) => T.addDays(ws, i));
  const week = days.flatMap((x) => T.mealsOn(x));
  const wst = T.mealStats(week);
  const ratio = wst.homeAvg ? wst.deliveryAvg / wst.homeAvg : 0;
  const tile = (m) => {
    const ty = TYPES[m.type] || TYPES.home;
    return `<button class="ptile" data-action="edit-meal" data-id="${esc(m.id)}">
      <span class="pimg" ${m.photo && safeId(m.photo) ? `data-photo="${esc(m.photo)}"` : ''} style="--pbg:${ty.bg};--pfg:${ty.fg}"><em>${esc(m.meal)} · ${ty.label}</em></span>
      <span class="pcap"><b>${esc(m.menu || ty.label)}</b><small class="num">${won(m.cost)}${m.nutr ? ` · ${fmt(m.nutr.kcal)}kcal` : ''}</small></span>
    </button>`;
  };
  return `
  <header class="top">
    <div><p class="eyebrow">${T.dayLabel(c.d)}${c.isToday ? '' : ` · <button class="inline-link" data-action="today">오늘로</button>`}</p><h1>${c.isToday ? '오늘 뭐 먹었지?' : `${T.dayLabel(c.d).split(' ').slice(0, 2).join(' ')}에 먹은 것`}</h1></div>
    <div class="top-actions">
      <button class="icon-btn plain" data-action="day" data-n="-7" aria-label="지난주">${svg(P.left, 18, 2)}</button>
      <button class="icon-btn plain" data-action="day" data-n="7" aria-label="다음 주" ${T.addDays(c.d, 7) > c.t ? 'disabled' : ''}>${svg(P.right, 18, 2)}</button>
      ${gearBtn()}
    </div>
  </header>
  <div class="daystrip" role="group" aria-label="이번 주">${days
    .map((x) => {
      const dt = T.parse(x);
      const has = T.mealsOn(x).length;
      return `<button class="dday ${x === c.d ? 'on' : ''}" data-action="goto-day" data-date="${x}" ${x > c.t ? 'disabled' : ''}>${T.DOW[dt.getDay()]}<b>${dt.getDate()}</b><i class="${has ? 'has' : ''}"></i></button>`;
    })
    .join('')}</div>
  <div class="pgrid">
    ${c.list.map(tile).join('')}
    <button class="ptile add" data-action="add-meal"><span>＋</span>${c.list.length ? '하나 더 기록' : `${esc(guessMeal())} 기록하기`}</button>
  </div>
  <section class="mood" aria-label="이번 주 요약">
    <div><span class="small">이번 주 식비</span><b class="num">${won(wst.total)}</b></div>
    <div class="r small">집밥 ${wst.homeCount}끼 · 배달 ${wst.deliveryCount}번${ratio ? `<br>배달 1번 = 집밥 ${ratio >= 1.5 ? Math.round(ratio) : ratio.toFixed(1)}끼` : ''}</div>
  </section>
  ${healthCard(c.d, c.dayWord, c.isToday)}
  ${oldPantryNote()}
  ${homeTodos()}
  ${homeWorkouts(c)}`;
}

// 이번 주 먹은 식비 막대: 리포트 화면에서 보여 줘요 (홈은 오늘 기록을 먼저 보이게)
function weekChartCard(d) {
  const t = T.today();
  const ws = T.weekStart(d);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = T.addDays(ws, i);
    return { date, total: T.sum(T.mealsOn(date), (m) => m.cost) };
  });
  const max = Math.max(...days.map((x) => x.total), 1);
  const top = days.reduce((a, b) => (b.total > a.total ? b : a));
  return `<section class="card">
    <div class="row"><h2 class="h-sm">이번 주 먹은 식비</h2><span class="num strong">${won(T.sum(days, (x) => x.total))}</span></div>
    <div class="chart">
      ${days
        .map((x) => {
          const isSel = x.date === d;
          const isTop = x === top && x.total > 0 && !isSel;
          const label = x.date === t ? '오늘' : T.DOW[T.parse(x.date).getDay()];
          return `<button class="col" data-action="goto-day" data-date="${x.date}" aria-label="${T.dayLabel(x.date)} ${won(x.total)}">
            ${isTop ? `<span class="vl num warn">${fmt(x.total)}원</span>` : ''}
            <span class="b ${isSel ? 'hi' : isTop ? 'max' : ''}" style="height:${Math.round((x.total / max) * 70)}px"></span>
            <span class="lb ${isSel ? 'sel' : ''}">${label}</span></button>`;
        })
        .join('')}
    </div>
    <p class="hint">식비는 집밥 재료 원가와 결제 금액을 더한 값이에요.</p>
  </section>`;
}

// 하루 영양: 먹은 열량·탄단지를 목표와 비교하고, 운동으로 쓴 열량도 함께 보여 줘요
const MACROS = [
  ['탄수화물', 'c', '#D9A441'],
  ['단백질', 'p', '#4C8BD9'],
  ['지방', 'f', '#A07DD1'],
];
function healthCard(d, dayWord, isToday) {
  const x = N.dayNutr(d);
  const t = N.target();
  const n = x.n;
  const notes = [];
  if (x.burn) notes.push(`운동으로 약 <b class="num">${fmt(x.burn)}kcal</b> 썼어요`);
  if (t && x.known) {
    const left = t.kcal + x.burn - n.kcal;
    notes.push(left >= 0 ? `${isToday ? '' : '그날 '}목표까지 약 <b class="num">${fmt(left)}kcal</b> 남았어요` : `목표보다 약 <b class="num warn">${fmt(-left)}kcal</b> 더 먹었어요`);
  }
  const ratioGaps = t && x.known ? N.macroGaps(n, t) : [];
  const share = t && x.known ? N.energyShare(n) : null;
  // 비율이 목표에 맞으면 한 줄로 알려 줘요
  const ratioOk = share && !ratioGaps.length ? { share, want: t.ratio } : null;
  const gaps = isToday ? ratioGaps.slice(0, 2) : [];
  // 비율은 맞아도 양이 모자라면(단백질) 채울 음식을 같이 권해요
  if (isToday && t && x.known && n.p < t.p * 0.8 && !gaps.some((g) => g.k === 'p')) {
    gaps.unshift({ k: 'p', label: '단백질', have: (N.energyShare(n) || { p: 0 }).p, want: t.ratio[1] / 100, short: 0, need: Math.round(t.p - n.p), byAmount: true });
    gaps.splice(2);
  } else if (!isToday && t && x.known && n.p < t.p * 0.8) notes.push(`단백질이 <b class="num">${fmt(t.p - n.p)}g</b> 부족해요`);
  if (!x.count && !x.burn) notes.push('끼니를 기록하면 칼로리와 탄단지가 자동으로 계산돼요');
  if (x.missing) notes.push(`영양 정보가 없는 끼니 ${x.missing}개는 빠져 있어요`);
  if (!t) notes.push(`<a href="#settings/body">설정에서 목표를 정하면 비교하고, 모자란 영양소를 채울 음식도 추천해 드려요 ›</a>`);
  const pct = t ? Math.min(100, (n.kcal / t.kcal) * 100) : 0;
  // 잔여 칼로리: 먹은 열량 − (기초대사 + 생활 활동 + 운동)
  const bal = x.count || x.burn ? N.energyBalance(n.kcal, x.burn) : null;
  const balLine = bal
    ? `<p class="kbal">잔여 칼로리 <b class="num ${bal.rest > 0 ? 'warn' : 'good'}">${bal.rest > 0 ? '+' : bal.rest < 0 ? '−' : ''}${fmt(Math.abs(bal.rest)) || 0}kcal</b>
        <small class="muted">먹은 ${fmt(bal.eaten) || 0} − 쓴 ${fmt(bal.spent)} (기초대사 ${fmt(bal.bmr)} · 생활 ${fmt(bal.life)}${bal.burn ? ` · 운동 ${fmt(bal.burn)}` : ''})${isToday ? ' · 하루 기준' : ''}</small></p>`
    : '';
  if (!bal && (x.count || x.burn) && !N.burnBase()) notes.push(`<a href="#settings/body">몸무게·키·나이를 적으면 잔여 칼로리도 계산해요 ›</a>`);

  // 리포트처럼 이번 주·이번 달 평균과 운동도 함께
  const ws = T.weekStart(d);
  const week = N.rangeHealth(ws, T.addDays(ws, 6) > T.today() ? T.today() : T.addDays(ws, 6));
  const month = d.slice(0, 7);
  const mn = N.monthNutr(month);
  const mw = N.monthWorkouts(month);
  const avgCell = (label, a, days) =>
    `<div class="hs"><span class="k">${label}</span>${
      a ? `<b class="num">${fmt(a.kcal)}<small>kcal</small></b><small>탄 ${Math.round(a.c)} · 단 ${Math.round(a.p)} · 지 ${Math.round(a.f)} · ${days}일</small>` : `<b class="num muted">–</b><small>기록이 쌓이면 보여요</small>`
    }</div>`;
  const pDays = t && mn.days ? `<p class="hint">${T.monthLabel(month)} 단백질 목표 채운 날 <b>${mn.proteinDays}</b> / ${mn.days}일${mn.share ? ` · 열량 비율 탄 ${mn.share[0]} : 단 ${mn.share[1]} : 지 ${mn.share[2]}` : ''}</p>` : '';
  return `<section class="card health">
    <div class="row"><h2 class="h-sm">${dayWord} 영양</h2><span><b class="num strong">${fmt(n.kcal) || 0}</b> <small class="muted">${t ? `/ ${fmt(t.kcal)} kcal` : 'kcal'}</small></span></div>
    ${t ? `<div class="bar light"><i class="${n.kcal > t.kcal + x.burn ? 'over' : ''}" style="width:${pct}%"></i></div>` : ''}
    <div class="macros">${MACROS.map(
      ([l, k, col]) => `<div class="mac"><span class="k">${l}</span><span class="v num">${Math.round(n[k])}<small>${t ? ` / ${Math.round(t[k])}g` : 'g'}</small></span>${
        t ? `<div class="meter"><i style="width:${Math.min(100, (n[k] / t[k]) * 100)}%;background:${col}"></i></div>` : ''
      }</div>`,
    ).join('')}</div>
    ${balLine}
    ${notes.length ? `<p class="hint">${notes.join(' · ')}</p>` : ''}
    ${gaps.length || ratioOk ? gapBox(gaps, ratioOk) : ''}
    <div class="hstats">
      ${avgCell('이번 주 하루 평균', week.avg, week.days)}
      ${avgCell(`${T.monthLabel(month)} 하루 평균`, mn.avg, mn.days)}
      <div class="hs"><span class="k">이번 주 운동</span>${
        week.count ? `<b class="num">${fmt(week.min)}<small>분</small></b><small>${week.count}회${week.kcal ? ` · 약 ${fmt(week.kcal)}kcal` : ''} · ${T.monthLabel(month)} ${fmt(mw.min)}분</small>` : `<b class="num muted">–</b><small>${mw.count ? `${T.monthLabel(month)} ${fmt(mw.min)}분` : '운동을 기록해 보세요'}</small>`
      }</div>
    </div>
    ${pDays}
    <a class="more-link" href="#report">리포트에서 자세히 보기 ›</a>
  </section>`;
}

// 목표 비율보다 모자란 영양소를 채울 음식: 냉장고(재료·만들어 둔 음식) 2개 + 다른 음식 1개를 작은 칩으로
const SRC_LABEL = { batch: '만든 음식', fridge: '냉장고', idea: '추천' };
const sharePct = (v) => Math.round(v * 100);
function gapBox(gaps, ok) {
  const lots = gaps.length ? T.pantry() : [];
  const batches = gaps.length ? T.openBatches() : [];
  const okLine = ok
    ? `<p class="gap-ok">${svg(P.check, 12, 3)}탄단지 비율이 목표에 맞아요 <small class="muted">탄 ${sharePct(ok.share.c)} : 단 ${sharePct(ok.share.p)} : 지 ${sharePct(ok.share.f)} · 목표 ${ok.want.join(':')}</small></p>`
    : '';
  const chip = (f, g) => {
    const body = `<i>${SRC_LABEL[f.src]}</i>${esc(f.name)} ${esc(f.amount)} <small>+${f.add}g</small>`;
    const title = `${f.name} ${f.amount} · ${g.label} +${f.add}g · ${fmt(f.kcal)}kcal`;
    if (f.src === 'batch') return `<button type="button" class="gchip batch" data-action="eat-batch" data-id="${esc(f.id)}" title="${esc(title)}" aria-label="${esc(title)}, 한 끼 먹기">${body}</button>`;
    if (f.src === 'idea') return `<button type="button" class="gchip idea" data-action="gap-shop" data-val="${esc(f.name)}" title="${esc(title)}" aria-label="${esc(title)}, 장보기에 추가">${body}<b aria-hidden="true">+장보기</b></button>`;
    return `<span class="gchip fridge" title="${esc(title)}">${body}</span>`;
  };
  return `<div class="gap-box" aria-label="모자란 영양소 채우기">${okLine}${gaps
    .map((g) => {
      const foods = N.gapFoods(g, { lots, batches });
      const head = g.byAmount ? `약 ${fmt(g.need)}g 더` : `비율 ${sharePct(g.have)}% · 목표 ${sharePct(g.want)}%`;
      return `<div class="gap"><p class="gap-h"><b>${g.label}</b> 부족 <small class="muted">${head}</small></p>${
        foods.length ? `<div class="gap-chips">${foods.map((f) => chip(f, g)).join('')}</div>` : ''
      }</div>`;
    })
    .join('')}</div>`;
}

function workoutItem(w) {
  const kc = N.burned(w);
  const bits = [N.LEVELS[(Number(w.level) || 2) - 1], `${Number(w.min) || 0}분`];
  if (Number(w.km)) bits.push(`${w.km}km`);
  const pace = N.pace(w);
  if (pace) bits.push(pace);
  return `<li><button class="item" data-action="edit-workout" data-id="${esc(w.id)}">
    <span class="thumb wk">${svg(P.pulse, 20)}</span>
    <span class="main"><span class="meta">${esc(bits.join(' · '))}</span><span class="title">${esc(N.workoutName(w))}</span></span>
    <span class="amt"><b class="num">${kc ? `${fmt(kc)}kcal` : '–'}</b><small>소모</small></span>
  </button></li>`;
}

function mealItem(m, { slot = false } = {}) {
  const ty = TYPES[m.type] || TYPES.home;
  const clock = T.mealClock(m);
  const lead = slot ? (clock ? `<span class="mtime num">${clock}</span>` : '') : `${esc(m.meal)}${clock ? ` <span class="mtime num">${clock}</span>` : ''}`;
  return `<li><button class="item" data-action="edit-meal" data-id="${esc(m.id)}">
    <span class="thumb" ${m.photo && safeId(m.photo) ? `data-photo="${esc(m.photo)}"` : ''}>${svg(P.camera, 20)}</span>
    <span class="main">
      <span class="meta">${lead}${badge(ty)}${m.rating ? `<span class="rate">★ ${Number(m.rating)}</span>` : ''}${m.nutr ? `<span class="kc num">${fmt(m.nutr.kcal)}kcal</span>` : ''}</span>
      <span class="title">${esc(m.menu || ty.label)}</span>
    </span>
    <span class="amt"><b class="num">${won(m.cost)}</b><small>${m.batchId ? '대량 조리 몫' : m.type === 'home' ? '재료 원가' : '결제'}</small></span>
  </button></li>`;
}

// ---------- 준비할 일 ----------
// 밀프랩·재료 손질·장보기처럼 미리 해 둘 일. 날짜는 할 일을 할 날이에요.
function dueLabel(date) {
  if (!date) return '';
  const t = T.today();
  if (date === t) return '오늘';
  if (date === T.addDays(t, 1)) return '내일';
  if (date < t) return `${T.shortDay(date)} · 지남`;
  return T.shortDay(date);
}
function todoItem(t, drag = false) {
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
          return `<li class="ing-st ${x.have ? 'have' : 'need'}" title="${esc(inList ? '장보기 목록에 있어요' : lotTip(x))}"><span class="dot" aria-hidden="true"></span>${esc(x.name)}${inList ? `<span class="in-list" aria-label="장보기 목록에 있음">${svg(P.cart, 12, 2)}</span>` : ''}<span class="visually-hidden">${x.have ? ' 있음' : ' 사야 함'}</span></li>`;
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
const TODO_OPEN_DEFAULT = { overdue: true, today: true, tomorrow: true, week: false, later: false, someday: false, done: false };
const todoFold = () => S.getSettings().todoFold || {};
const isOpen = (key) => (key in todoFold() ? !!todoFold()[key] : !!TODO_OPEN_DEFAULT[key]);

function homeTodos() {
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
const todoGroup = (key, label, items, drag = false) => {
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
const WHEN_ICON = { am: 'sun', '': 'clock', pm: 'moon' };
function whenZones(items, drag) {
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
function doneSection(done) {
  const groups = PL.doneGroups(done, T.today());
  return `<details class="todo-group done-group" data-fold="done" ${isOpen('done') ? 'open' : ''}><summary><span>끝낸 일</span><span class="cnt">${done.length}</span></summary>${groups
    .map((g) => `<h3 class="done-h">${g.label}</h3><ul class="list todos">${g.items.map((t) => todoItem(t)).join('')}</ul>`)
    .join('')}</details>`;
}

function todoBody() {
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

function openTodo(id, preset = {}) {
  const rec = id ? S.getTodo(id) : null;
  if (id && !rec) return toast('할 일을 찾을 수 없어요');
  const kind = preset.kind || 'prep';
  F = {
    kind: 'todo',
    isNew: !rec,
    d: rec ? structuredClone(rec) : { title: '', kind, date: T.today(), servings: 4, repeat: '', memo: '', done: false, items: [], ...preset },
  };
  const d = F.d;
  d.items = Array.isArray(d.items) ? d.items : [];
  d.repeat = d.repeat || '';
  d.when = d.when === 'am' || d.when === 'pm' ? d.when : '';
  openSheet(`
  <form class="sheet-form todo-form" data-form="todo" novalidate>
    <div class="sheet-h">
      <button type="button" class="icon-btn plain" data-action="close" aria-label="닫기">${svg(P.close)}</button>
      <h2>${F.isNew ? '할 일 추가' : '할 일 고치기'}</h2>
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
    ${F.isNew ? '' : `<button type="button" class="btn block danger" data-action="delete">이 할 일 삭제</button>`}
  </form>`);
  refreshTodo();
  if (F.isNew && !d.title) $('#td-title', sheet).focus();
}

function todoDate(val) {
  const t = T.today();
  return val === 'today' ? t : val === 'tomorrow' ? T.addDays(t, 1) : val === 'weekend' ? PL.weekendOf(t) : '';
}

function refreshTodo() {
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
function renderShopEdit() {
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
  const chip = (n, from = '') =>
    `<button type="button" class="pill sm" data-action="td-item-low" data-val="${esc(n)}"${from ? ` data-from="${esc(from)}"` : ''}>+ ${esc(n)}</button>`;
  // 장보기: 밀프랩에 적었는데 냉장고에 없고 아직 어느 장보기에도 없는 재료를 먼저 보여 줘요
  const needs = prep ? [] : PL.prepNeeds(S.todos(), lots).filter((x) => !have.has(x.name));
  $('#td-low', sheet).innerHTML =
    (rNames.length
      ? `<span class="muted small">지난번 ${esc(recipe.menu)}${recipe.date ? `(${T.shortDay(recipe.date)})` : ''} 재료</span><button type="button" class="pill sm recipe-all" data-action="td-recipe-all">모두 넣기 ${rNames.length}</button>${rNames.map((n) => chip(n)).join('')}`
      : '') +
    (needs.length ? `<span class="muted small">밀프랩에 필요한 재료</span>${needs.map((x) => chip(x.name, x.from)).join('')}` : '') +
    (sugg.length ? `<span class="muted small">${prep ? '냉장고에 있는 재료' : '거의 다 쓴 재료'}</span>${sugg.map((n) => chip(n)).join('')}` : '');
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
const dayTitle = (t) => `${t.title}${t.date ? `(${T.shortDay(t.date)})` : ''}`;

/** 장보기 입력에 넣을 이름에서 다른 장보기 목록에 이미 있는 것은 빼고, 뺀 것을 알려 줘요 */
function dropDupes(names) {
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

function addTodoItems(text) {
  const inp = $('#td-item', sheet);
  const all = PL.splitItems(text ?? inp.value);
  if (!all.length) return inp.focus();
  const names = dropDupes(all);
  F.d.items = PL.addItems(F.d.items, names);
  inp.value = '';
  renderShopEdit();
  inp.focus();
}

function saveTodo() {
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
function prepMenu(title) {
  const m = title.match(/^(.+?)(?:으?로 밀프랩| 만들어 두기| 만들기)$/);
  return m ? m[1].trim() : title;
}

/** 지난 날짜의 기록으로 할 일을 끝냈으면 끝낸 시각을 그날로 (시·분은 지금) */
function doneOn(date) {
  if (!date || date >= T.today()) return {};
  const [y, m, d] = date.split('-').map(Number);
  const now = new Date();
  return { doneAt: new Date(y, m - 1, d, now.getHours(), now.getMinutes()).getTime() };
}

/** 할 일 끝내기. 매주 반복이면 다음 주 할 일을 만들고, 되돌리기로 둘 다 되돌릴 수 있어요 */
function completeTodo(id, extra = {}, quiet = false) {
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

// ---------- 구매·주문 내역 ----------
// 내역 화면의 탭: 옆으로 밀어서(스와이프) 넘길 수도 있어요
// 순서는 설정에서 바꿀 수 있고, 이 기기에 기억해요
const ORDER_TABS = [
  ['list', '지출 내역', '장보기·지출'],
  ['pantry', '냉장고', '냉장고'],
  ['todo', '할 일', '할 일'],
  ['price', '가격 비교', '가격 비교'],
];
function orderTabs() {
  const keys = PL.applyOrder(ORDER_TABS.map(([k]) => k), S.getSettings().ordersOrder);
  return keys.map((k) => ORDER_TABS.find(([x]) => x === k));
}
const curOrdersTab = () => {
  const tabs = orderTabs();
  return (tabs.find(([k]) => k === state.ordersTab) || tabs[0])[0];
};

function renderOrders() {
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

function renderSpendList() {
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

function oldPantryNote() {
  const old = T.pantry().filter((l) => l.age >= 7);
  const oldB = T.openBatches().filter((b) => b.info.old);
  if (!old.length && !oldB.length) return '';
  const uniq = [...new Set([...oldB.map((b) => `${b.menu}(${b.info.age}일째)`), ...old.map((l) => l.name)])];
  const names = uniq.slice(0, 3).join(', ');
  return `<button class="note-bar" data-action="goto-pantry">${svg(P.cart, 16, 2)}<span>오래된 재료·음식: <b>${esc(names)}</b>${uniq.length > 3 ? ` 외 ${uniq.length - 3}개` : ''}</span><span class="go">›</span></button>`;
}

// ---------- 냉장고 ----------
// 만들어 둔 음식은 밀프랩 · 반찬 · 국·찌개로 나눠 꺾쇠로 접을 수 있어요 (접은 상태는 이 기기에 기억)
const batchFoldOpen = (k) => (S.getSettings().batchFold || {})[k] !== false;
// 그 밖에 펼쳐 둔 것(끝난 음식, 가격 비교 품목)도 다시 그릴 때 그대로 두어요 (이 기기에 기억)
const keepOpen = (k) => !!(S.getSettings().keepOpen || {})[k];
// 끼니 기록의 '만들어 둔 음식에서 한 끼': 밀프랩 줄이 먼저, 반찬 줄이 다음 (국·찌개는 그다음)
function batchPickLines(bs) {
  const chip = (b) =>
    `<button type="button" class="pill" data-action="use-batch" data-id="${esc(b.id)}">${esc(b.menu)} · 남은 ${b.info.left}끼${b.nutr ? ` · ${fmt(b.nutr.kcal / b.info.servings)}kcal` : ''}</button>`;
  const add = '<button type="button" class="pill ghost" data-action="new-batch">+ 대량 조리 기록</button>';
  const lines = PL.BATCH_KINDS.map(([k, l]) => ({ k, l, list: bs.filter((b) => PL.batchKind(b) === k) })).filter((x) => x.list.length);
  if (!lines.length) return `<div class="chips scroll-line">${add}</div>`;
  return lines
    .map((x, n) => `<div class="bp-line"><span class="bp-tag bk-${x.k}">${x.l}</span><div class="chips scroll-line">${x.list.map(chip).join('')}${n === lines.length - 1 ? add : ''}</div></div>`)
    .join('');
}

// 보기 방식(크게·목록·앨범)은 만들어 둔 음식과 남은 재료에 함께 써요
function pantryViewSeg() {
  const pp = pantryPrefs();
  return `<div class="seg cols3 pantry-view-seg" role="group" aria-label="보기 방식">${PANTRY_VIEWS.map(
    ([k, l]) => `<button class="chip" data-action="pantry-pref" data-k="view" data-val="${k}" aria-pressed="${pp.view === k}">${l}</button>`,
  ).join('')}</div>`;
}
const batchSort = () => S.getSettings().batchSort || 'old';

function batchSection() {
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
const batchAge = (i) => (i.age === 0 ? '오늘' : `${i.age}일 전`);
const batchPct = (i) => Math.max(4, Math.round((i.left / i.servings) * 100));
function batchRow(b) {
  const i = b.info;
  return `<li class="${i.old ? 'old' : ''}">
    <button class="nm plain" data-action="edit-batch" data-id="${esc(b.id)}">${esc(b.menu)}</button>
    <span class="num left">${i.left}끼</span>
    <span class="num usedc">${i.eaten}/${i.servings}</span>
    <span class="age">${batchAge(i)}</span>
    <button class="icon-btn plain sm" data-action="eat-batch" data-id="${esc(b.id)}" aria-label="${esc(b.menu)} 한 끼 먹기">${svg(P.fork, 16, 2)}</button>
  </li>`;
}
function batchTile(b) {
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
function batchList(bs) {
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
            <span class="meta">${age} · ${b.storage === 'freezer' ? '냉동' : '냉장'} · 한 끼 ${won(i.per)}${b.nutr ? ` · ${fmt(b.nutr.kcal / i.servings)}kcal` : ''}${i.old ? ` · <b class="warn">${b.storage === 'freezer' ? '한 달 넘음' : '빨리 먹어요'}</b>` : ''}</span>
          </button>
          <div class="pt-act">
            <button class="btn sm" data-action="eat-batch" data-id="${esc(b.id)}">한 끼 먹기</button>
            <button class="link-btn tiny" data-action="batch-discard" data-id="${esc(b.id)}">남은 건 버렸어요</button>
          </div>
        </li>`;
            })
            .join('')}</ul>`;
}

// 다 먹었거나 버린 음식: 최근 것만 접어서 보여 주고, 누르면 고치거나 다시 열 수 있어요
function pastBatches() {
  const past = S.batches()
    .filter((b) => b.closed)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 10);
  if (!past.length) return '';
  return `<details class="past-batches" data-keep="past-batches" ${keepOpen('past-batches') ? 'open' : ''}><summary>끝난 음식 ${past.length}</summary><ul>${past
    .map((b) => {
      const i = T.batchInfo(b);
      return `<li><button class="plain" data-action="edit-batch" data-id="${esc(b.id)}">
        <b>${esc(b.menu)}</b><span class="meta">${T.shortDay(b.date)} · ${i.eaten}/${i.servings}끼 먹음${b.closed === 'discarded' ? ' · 남은 건 버림' : ''}${b.nutr ? ` · 한 끼 ${fmt(b.nutr.kcal / i.servings)}kcal` : ''}</span>
        <span class="num">한 끼 ${won(i.per)}</span></button></li>`;
    })
    .join('')}</ul></details>`;
}

// 남은 재료 보기 방식(크게·목록·앨범)과 거르기·정렬은 이 기기에 기억해 둬요
const PANTRY_VIEWS = [
  ['card', '크게', 'rows'],
  ['rows', '목록', 'list'],
  ['grid', '앨범', 'grid'],
];
const pantryPrefs = () => ({ view: 'card', sort: 'old', filter: 'all', cat: 'all', ...(S.getSettings().pantry || {}) });

// 재료 종류(색)와 탄단지(작은 글자): 채소·과일 초록, 고기·생선·달걀 빨강, 유제품·두부 파랑, 곡류·면·빵 노랑, 가공식품·소스 보라
const MACRO_TAG = { c: '탄', p: '단', f: '지' };
const MACRO_NAME = { c: '탄수화물', p: '단백질', f: '지방' };
const tagLot = (l) => {
  const fg = N.foodGroup(l.name, l.cat);
  const mi = N.macroInfo(l.name);
  // mt: 꽤 많이 든 영양소(거르기에 써요), mw: 조금 든 영양소(채소 등, 연하게만 보여 줘요)
  return { ...l, fg, fgi: N.FOOD_GROUPS.findIndex(([k]) => k === fg), mt: mi && mi.strong ? mi.k : '', mw: mi && !mi.strong ? mi.k : '', mg: mi ? mi.g : 0 };
};
const fgAttr = (l) => (l.fg ? `fg fg-${l.fg}` : '');
const mtag = (l) =>
  l.mt
    ? `<span class="mtag mt-${l.mt}" title="${MACRO_NAME[l.mt]}이 많은 재료 (100g에 ${l.mg}g)" aria-label="${MACRO_NAME[l.mt]}">${MACRO_TAG[l.mt]}</span>`
    : l.mw
      ? `<span class="mtag weak mt-${l.mw}" title="${MACRO_NAME[l.mw]}이 조금 든 재료 (100g에 ${l.mg}g)" aria-label="${MACRO_NAME[l.mw]} 조금">${MACRO_TAG[l.mw]}</span>`
      : '';
const fgDot = (l) => (l.fg ? `<span class="fg-dot" title="${N.groupLabel(l.fg)}" aria-hidden="true"></span>` : '');

function lotAmount(l, withTotal = true) {
  return `${esc(T.amountText(l.left, l.kind, l.unit))}${withTotal && l.kind !== 'pt' ? ` <small>/ ${esc(T.amountText(l.amount, l.kind, l.unit))}</small>` : ''}`;
}
const lotAge = (l) => (l.age === 0 ? '오늘' : `${l.age}일 전`);
// 얼마나 썼는지: 끼니·만들어 둔 음식 기록에 재료로 적은 양 기준
const usedPct = (l) => (l.amount ? Math.round((l.used / l.amount) * 100) : 0);
const usedText = (l) => (l.used > 0 ? `${T.amountText(l.used, l.kind, l.unit)} 씀 (${usedPct(l)}%)` : '아직 안 씀');
const lotPct = (l) => Math.max(4, Math.round((l.left / l.amount) * 100));
const doneBtn = (l, cls = 'btn ghost sm', label = '다 썼어요') =>
  `<button class="${cls}" data-action="pantry-done" data-pid="${esc(l.pid)}" data-i="${l.i}" aria-label="${esc(l.name)} 다 썼어요">${label}</button>`;

const lotBtn = (l) => `data-action="lot-detail" data-pid="${esc(l.pid)}" data-i="${l.i}"`;
function lotCard(l) {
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
const usedCell = (l) => (l.kind === 'pt' ? '–' : l.used > 0 ? `${esc(T.amountText(l.used, l.kind, l.unit))}<small class="used">${usedPct(l)}%</small>` : '0<small class="used">0%</small>');
function lotRow(l) {
  return `<li class="${l.age >= 7 ? 'old' : ''} ${fgAttr(l)}">
    <button class="nm plain" ${lotBtn(l)}>${fgDot(l)}${esc(l.name)}${mtag(l)}</button>
    <span class="num left">${lotAmount(l, false)}</span>
    <span class="num usedc">${usedCell(l)}</span>
    <span class="age">${lotAge(l)}</span>
    ${doneBtn(l, 'icon-btn plain sm', svg(P.check, 16, 2))}
  </li>`;
}
// 앨범은 한눈에 보는 용도라 '다 썼어요'(✓)를 두지 않아요. 재료를 눌러 여는 창에서 할 수 있어요
function lotTile(l) {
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

function renderPantry() {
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
function setLotField(pid, i, patch) {
  const p = S.getPurchase(pid);
  const k = Number(i);
  if (!p || !p.items || !p.items[k]) return;
  S.upsert('purchases', { ...p, items: p.items.map((it, j) => (j === k ? { ...it, ...patch } : it)) });
}

// ---------- 시안 C: 냉장고를 보관 장소별 아이콘 격자로, 유통기한 순으로 ----------
function pantryC() {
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
function openLot(pid, i) {
  const l = T.pantryLot(pid, i);
  if (!l) return toast('재료를 찾을 수 없어요');
  F = null;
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
function renderPrices() {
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

function entryItem(e) {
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

function itemCell(i) {
  const unit = T.unitPrice(i.price, i.size);
  const meta = [i.size, unit].filter(Boolean).join(' · ');
  return `<div><span class="nm">${esc(i.name)}</span><small>${esc(meta)}</small><span class="num">${fmt(i.price)}</span></div>`;
}

// ---------- 기록 찾기 ----------
// 메뉴·가게·품목·메모로 지난 기록을 찾아요. 띄어쓰기와 대소문자는 무시해요.
const normQ = (v) => String(v || '').replace(/\s+/g, '').toLowerCase();
const names = (list) => (Array.isArray(list) ? list.map((x) => x && x.name).filter(Boolean) : []);

function searchRecords(q) {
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

const SEARCH_LIMIT = 100;
function searchResults() {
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

function renderSearch() {
  return `
  <header class="top">
    <div><a class="eyebrow back" href="#home">‹ 홈으로</a><h1>기록 찾기</h1></div>
  </header>
  <div class="field"><label class="visually-hidden" for="search-q">검색어</label>
    <input id="search-q" class="input" type="search" enterkeyhint="search" placeholder="메뉴·가게·재료·메모" value="${esc(state.q)}" autocomplete="off" data-search>
  </div>
  <div id="search-results">${searchResults()}</div>`;
}

function refreshSearch() {
  const box = $('#search-results');
  if (!box) return;
  box.innerHTML = searchResults();
  hydrate(box);
}

// ---------- 월간 리포트 ----------
// 이 달의 대량 조리 요약
// 끼니별 정리: 횟수 · 평균 먹은 시간 · 1끼 평균 · 지출 비중, 아침 거른 날 · 밤 9시 이후 · 밖에서 쓴 돈이 큰 끼니
function mealPatternReport(month) {
  const list = T.mealsIn(month);
  if (!list.length) return '';
  const p = T.mealPattern(list);
  const rows = p.slots.filter((s) => s.n);
  const maxShare = Math.max(...rows.map((s) => s.share), 0.01);
  const notes = [];
  if (p.loggedDays) notes.push(`아침을 거른 날 <b class="num">${p.skipBreakfast}일</b> <small>점심·저녁을 기록한 ${p.loggedDays}일 중</small>`);
  if (p.timed) notes.push(`밤 9시 이후 먹은 것 <b class="num">${p.late}번</b> <small>시간을 적은 ${p.timed}끼 중</small>`);
  const out = p.topOutside;
  if (out && p.total && out.outside / p.total >= 0.2)
    notes.push(`<b>${out.meal}</b>에 밖에서 쓴 돈이 끼니 지출의 <b class="num">${Math.round((out.outside / p.total) * 100)}%</b> <small>${won(out.outside)} · 여기서 줄이면 효과가 가장 커요</small>`);
  return `<section class="card meal-pattern">
    <div class="row"><h2 class="h-sm">끼니별 정리</h2><span class="muted tiny">끼니 기록 금액 기준</span></div>
    <div class="mp-rows" role="table" aria-label="끼니별 횟수, 평균 먹은 시간, 1끼 평균, 지출 비중">
      <div class="mp-row head" role="row"><span role="columnheader">끼니</span><span role="columnheader">횟수</span><span role="columnheader">평균 시간</span><span role="columnheader">1끼 평균</span><span role="columnheader">지출 비중</span></div>
      ${rows
        .map(
          (s) => `<div class="mp-row slot-${s.meal}" role="row"><span role="cell"><span class="wpill">${svg(P[SLOT_ICON[s.meal]], 12, 2.2)}${s.meal}</span></span><span role="cell" class="num">${s.n}끼</span><span role="cell" class="num">${s.avgTime || '–'}</span><span role="cell" class="num">${won(s.avg)}</span><span role="cell" class="mp-bar"><i style="width:${Math.round((s.share / maxShare) * 100)}%"></i><em class="num">${Math.round(s.share * 100)}%</em></span></div>`,
        )
        .join('')}
    </div>
    ${notes.length ? `<ul class="mp-notes">${notes.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}
    ${p.timed ? '' : '<p class="hint m0">먹은 시간이 쌓이면 평균 시간과 밤 9시 이후 먹은 횟수도 보여 드려요.</p>'}
  </section>`;
}

function batchReport(month, deliveryAvg) {
  const made = S.batches().filter((b) => (b.date || '').startsWith(month));
  const eaten = T.mealsIn(month).filter((m) => m.batchId);
  if (!made.length && !eaten.length) return '';
  const avg = eaten.length ? T.sum(eaten, (m) => m.cost) / eaten.length : 0;
  const save = deliveryAvg > 0 && avg > 0 ? deliveryAvg - avg : 0;
  const wasted = made.filter((b) => b.closed === 'discarded').length;
  return `<section class="card">
    <h2 class="h-sm">대량 조리</h2>
    <div class="kv"><span>만든 횟수</span><span><b>${made.length}번</b>${wasted ? ` <small class="muted">(남겨서 버림 ${wasted}번)</small>` : ''}</span></div>
    <div class="kv"><span>나눠 먹은 끼니</span><span><b>${eaten.length}끼</b> · 한 끼 평균 <b class="num">${won(avg)}</b></span></div>
    ${save > 0 ? `<div class="kv last"><span>배달 1회 평균과 비교</span><span>한 끼에 <b class="num" style="color:var(--accent)">${won(save)}</b> 아꼈어요</span></div>` : ''}
  </section>`;
}

function nutritionReport(month) {
  const x = N.monthNutr(month);
  if (!x.known) return '';
  const t = x.target;
  const sh = x.share || [0, 0, 0];
  const cols = MACROS.map((m) => m[2]);
  const costCard = x.cost.length
    ? `<section class="card">
    <h2 class="h-sm">식비로 본 영양</h2>
    <div class="kv cost-h"><span></span><span class="cols2h"><span>단백질 10g당</span><span>1,000kcal당</span></span></div>
    ${x.cost
      .map(
        (r, i) => `<div class="kv ${i === x.cost.length - 1 ? 'last' : ''}"><span>${r.label} <small class="muted">${r.n}끼</small></span><span class="cols2h"><b class="num">${r.per10p ? won(r.per10p) : '–'}</b><b class="num">${won(r.per1000)}</b></span></div>`,
      )
      .join('')}
    <p class="hint">영양 정보와 금액이 함께 있는 끼니만 계산했어요. 집밥은 재료 원가 기준이에요.</p>
  </section>`
    : '';
  return `<section class="card">
    <h2 class="h-sm">영양</h2>
    <div class="kv"><span>하루 평균 열량</span><span><b class="num">${fmt(x.avg.kcal)}kcal</b>${t ? ` <small class="muted">/ 목표 ${fmt(t.kcal)}</small>` : ''}</span></div>
    <div class="kv"><span>하루 평균 탄 · 단 · 지</span><span class="num">${Math.round(x.avg.c)} · ${Math.round(x.avg.p)} · ${Math.round(x.avg.f)}g</span></div>
    <div class="ratio-bar" role="img" aria-label="열량 비율 탄수화물 ${sh[0]}%, 단백질 ${sh[1]}%, 지방 ${sh[2]}%">${['탄', '단', '지']
      .map((l, i) => (sh[i] ? `<i style="width:${sh[i]}%;background:${cols[i]}">${sh[i] >= 12 ? `${l} ${sh[i]}%` : ''}</i>` : ''))
      .join('')}</div>
    ${t ? `<p class="hint m0">목표 비율 ${t.ratio.join(' : ')}</p>` : ''}
    ${t ? `<div class="kv last"><span>단백질 목표 채운 날</span><span><b>${x.proteinDays}</b> / ${x.days}일</span></div>` : ''}
    <p class="hint">영양 정보가 있는 끼니 ${x.known}/${x.count}개 · ${x.days}일 기준 추정치예요.</p>
  </section>
  ${costCard}`;
}

function workoutReport(month) {
  const x = N.monthWorkouts(month);
  if (!x.count) return '';
  const max = Math.max(150, ...x.weeks.map((w) => w.min));
  return `<section class="card">
    <h2 class="h-sm">운동</h2>
    <div class="kv"><span>운동한 날</span><span><b>${x.days}일</b> · ${x.count}번</span></div>
    <div class="kv"><span>총 시간</span><span><b class="num">${fmt(x.min)}분</b>${x.kcal ? ` · 약 <b class="num">${fmt(x.kcal)}kcal</b> 소모` : ''}</span></div>
    ${x.km ? `<div class="kv"><span>총 거리</span><span><b class="num">${+x.km.toFixed(1)}km</b></span></div>` : ''}
    <div class="kv last"><span>많이 한 운동</span><span>${x.kinds
      .slice(0, 3)
      .map(([k, n]) => `${esc(k)} ${n}번`)
      .join(' · ')}</span></div>
    <div class="chart wide">${x.weeks
      .map(
        (w) => `<div class="col"><span class="vl num ${w.min >= 150 ? 'accent strong' : ''}">${w.min}분</span><span class="b ${w.min >= 150 ? 'hi' : ''}" style="height:${Math.round((w.min / max) * 70)}px"></span><span class="lb">${w.label}</span></div>`,
      )
      .join('')}</div>
    <p class="hint">일주일에 150분(보통 강도)이 일반적인 권장량이에요.</p>
  </section>`;
}

// 사용자가 둘 이상이면 리포트 위에 '우리 집 전체'를 보여 줘요
function householdSection(month) {
  const ps = S.profiles();
  if (ps.length < 2) return '';
  const rows = ps.map((p) =>
    S.peek(p.id, () => {
      const sp = T.monthSpending(month);
      const ms = T.mealStats(T.mealsIn(month));
      return { p, total: sp.total, budget: Number(S.prefs().budget) || 0, meals: ms.count, homeRatio: ms.homeRatio, delivery: sp.byCat.delivery || 0 };
    }),
  );
  const total = T.sum(rows, (r) => r.total);
  const max = Math.max(1, ...rows.map((r) => r.total));
  return `<section class="card house">
    <div class="row"><h2 class="h-sm">우리 집 전체</h2><span class="num total-lg">${won(total)}</span></div>
    <ul>${rows
      .map(
        (r) => `<li>
        ${avatar(r.p)}
        <div class="grow">
          <div class="row"><b>${esc(r.p.name)}</b><span class="num">${won(r.total)}</span></div>
          <div class="meter"><i style="width:${Math.max(2, (r.total / max) * 100)}%;background:${profileColor(r.p.id)}"></i></div>
          <span class="meta">끼니 ${r.meals}번 · 집밥 ${Math.round(r.homeRatio * 100)}% · 배달 ${won(r.delivery)}${r.budget ? ` · 예산 ${Math.round((r.total / r.budget) * 100)}%` : ''}</span>
        </div>
      </li>`,
      )
      .join('')}</ul>
    <p class="hint">다른 사람 기록은 동기화로 받아 온 것 기준이에요.</p>
  </section>`;
}

// 월간 리포트의 지금 달: 오늘 하루를 한 줄로 (배달 = 집밥 몇 끼, 집밥만, 끼니·쓴 돈) + 하루 예산·열량
const fmtRatio = (r) => (r >= 1.5 ? Math.round(r) : r.toFixed(1));
function todaySummary(homeAvg, budget) {
  const t = T.today();
  const L = T.dayLine(t, { homeAvg, budget });
  let main;
  if (L.kind === 'none') main = `<p class="summary sm">오늘은 아직 기록이 없어요. 끼니를 남기면 오늘 하루를 한 줄로 정리해 드려요.</p>`;
  else if (L.kind === 'delivery') main = `<p class="summary">오늘 배달 ${L.delivery}번 = 집밥 <span class="mint">${fmtRatio(L.ratio)}끼</span></p>`;
  else if (L.kind === 'home') main = `<p class="summary">오늘은 집밥만 <span class="mint">${L.count}끼</span></p>`;
  else main = `<p class="summary">${L.count ? `오늘 ${L.count}끼 · ` : '오늘 쓴 돈 '}<span class="mint">${won(L.spend)}</span></p>`;
  const sub = [];
  if (L.kind === 'delivery') sub.push(`${won(L.delivCost)} ÷ 집밥 1끼 ${won(homeAvg)}`);
  else if (L.kind !== 'none' && L.spend && L.count) sub.push(`쓴 돈 ${won(L.spend)}`);
  if (budget && L.kind !== 'none') sub.push(L.spend <= L.perDay ? `하루 예산 ${won(L.perDay)} 안` : `하루 예산보다 ${won(L.spend - L.perDay)} 더`);
  const dn = N.dayNutr(t);
  const tg = N.target();
  if (dn.known) sub.push(`약 ${N.kcalText(dn.n.kcal)}${tg ? ` / 목표 ${N.kcalText(tg.kcal)}` : ''}`);
  return `<section class="dark">
    <span class="sub">오늘의 한 줄 요약</span>
    ${main}
    ${sub.length ? `<span class="sub num">${sub.join(' · ')}</span>` : ''}
  </section>`;
}

function renderReport() {
  const month = state.month;
  const t = T.today();
  const sp = T.monthSpending(month);
  const budget = Number(S.prefs().budget) || 0;
  const ms = T.mealStats(T.mealsIn(month));
  const weeks = T.weeklySpending(month);
  const deliveries = sp.entries.filter((e) => e.cat === 'delivery');
  const deliveryAvg = deliveries.length ? T.sum(deliveries, (e) => e.amount) / deliveries.length : 0;
  const pct = budget ? sp.total / budget : 0;
  const remain = budget - sp.total;
  const finished = month < t.slice(0, 7);

  const head = `
  <header class="top">
    <h1>월간 리포트</h1>
    ${gearBtn()}
  </header>
  ${stepper('month', T.monthLongLabel(month), '이전 달', '다음 달', month >= t.slice(0, 7))}
  ${householdSection(month)}`;

  if (!sp.count && !ms.count && !N.workoutsIn(month).length) {
    return head + `<div class="empty">${T.monthLongLabel(month)}에는 아직 기록이 없어요.</div>`;
  }

  let badgeHtml = '';
  if (budget) {
    badgeHtml =
      remain >= 0
        ? `<span class="badge lg" style="background:#E4F1E8;color:#22663F">${finished ? '예산 달성' : '예산 안'}</span>`
        : `<span class="badge lg" style="background:#FBE4DE;color:#A3311B">예산 초과</span>`;
  }

  let acc = 0;
  const cats = Object.entries(CATS);
  const segs = cats
    .filter(([k]) => sp.byCat[k])
    .map(([k, c]) => {
      const from = acc;
      acc += (sp.byCat[k] / sp.total) * 100;
      return `${c.color} ${from}% ${acc}%`;
    });
  const donutBg = segs.length ? `conic-gradient(${segs.join(',')})` : '#EFECE5';
  const donutLabel = cats
    .filter(([k]) => sp.byCat[k])
    .map(([k, c]) => `${c.label} ${Math.round((sp.byCat[k] / sp.total) * 100)}%`)
    .join(', ');

  const ratio = ms.homeAvg > 0 && deliveryAvg > 0 ? deliveryAvg / ms.homeAvg : 0;
  const maxW = Math.max(...weeks.map((w) => w.total), 1);
  const topW = weeks.reduce((a, b) => (b.total > a.total ? b : a));

  return `${head}
  <section class="card col-gap">
    <div class="row"><span class="muted small">${T.monthLabel(month)} 식비 ${finished ? '결산' : '중간 점검'}</span>${badgeHtml}</div>
    <div class="row baseline start"><span class="num hero">${won(sp.total)}</span>${budget ? `<span class="num muted">/ ${won(budget)}</span>` : ''}</div>
    ${budget ? `<div class="bar light"><i class="${pct > 1 ? 'over' : ''}" style="width:${Math.min(100, pct * 100)}%"></i></div>
    <p class="muted small m0">${Math.round(pct * 100)}% 사용 · <b class="num ink">${won(Math.abs(remain))}</b> ${remain >= 0 ? (finished ? '남기고 마감했어요' : '남았어요') : '초과했어요'}</p>` : ''}
  </section>

  ${DS.design() === 'a' ? reportCompareA(month) : ''}

  ${weekChartCard(state.date)}

  <section class="card donut-card">
    <div class="donut" role="img" aria-label="분류별 지출 비율: ${esc(donutLabel || '기록 없음')}" style="background:${donutBg}">
      <div><span class="num strong">${ms.count}</span><span class="muted tiny">끼 기록</span></div>
    </div>
    <div class="legend grow">
      ${cats.map(([k, c]) => `<div class="li"><span class="dot" style="background:${c.color}"></span><span class="grow">${c.label} <b>${sp.total ? Math.round((sp.byCat[k] / sp.total) * 100) : 0}%</b></span><span class="num">${won(sp.byCat[k])}</span></div>`).join('')}
    </div>
  </section>

  <div class="grid2">
    <div class="stat"><div class="k">1끼 평균</div><div class="v lg num">${ms.count ? won(ms.avg) : '–'}</div></div>
    <div class="stat"><div class="k">집밥 1끼 원가</div><div class="v lg num accent">${ms.homeCount ? won(ms.homeAvg) : '–'}</div></div>
    <div class="stat"><div class="k">배달 1회 평균</div><div class="v lg num warn">${deliveries.length ? won(deliveryAvg) : '–'}</div></div>
    <div class="stat"><div class="k">집밥 · 배달 횟수</div><div class="v lg num">${ms.homeCount} · ${deliveries.length}</div></div>
  </div>

  ${mealPatternReport(month)}

  ${
    month === t.slice(0, 7)
      ? todaySummary(ms.homeAvg, budget)
      : `<section class="dark">
    <span class="sub">${T.monthLabel(month)} 한 줄 요약</span>
    ${
      ratio
        ? `<p class="summary">배달 1번 = 집밥 <span class="mint">${ratio >= 1.5 ? Math.round(ratio) : ratio.toFixed(1)}끼</span></p>
           <span class="sub num">${won(deliveryAvg)} ÷ ${won(ms.homeAvg)} ≈ ${ratio.toFixed(1)}</span>`
        : `<p class="summary sm">집밥과 배달 기록이 함께 쌓이면 '배달 1번 = 집밥 몇 끼'를 계산해 드려요.</p>`
    }
  </section>`
  }

  ${batchReport(month, deliveryAvg)}

  ${nutritionReport(month)}

  ${workoutReport(month)}

  ${
    ms.cheapest
      ? `<section class="card">
    <div class="kv"><span>가장 알뜰한 한 끼</span><span><b>${esc(ms.cheapest.menu || TYPES[ms.cheapest.type]?.label)}</b> <span class="num">${won(ms.cheapest.cost)}</span></span></div>
    <div class="kv last"><span>가장 비싼 한 끼</span><span><b>${esc(ms.priciest.menu || TYPES[ms.priciest.type]?.label)}</b> <span class="num">${won(ms.priciest.cost)}</span></span></div>
  </section>`
      : ''
  }

  <section class="card">
    <h2 class="h-sm">주별 지출</h2>
    <div class="chart wide">
      ${weeks
        .map(
          (w) => `<div class="col"><span class="vl num ${w === topW && w.total ? 'warn strong' : ''}">${w.total ? fmt(w.total) + '원' : '0원'}</span>
          <span class="b ${w === topW && w.total ? 'max' : ''}" style="height:${Math.round((w.total / maxW) * 70)}px"></span><span class="lb">${w.label}</span></div>`,
        )
        .join('')}
    </div>
  </section>

  <a class="btn block" href="#card">${svg('<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="12" cy="12" r="4"/>', 18, 2)}인스타 카드 만들기</a>`;
}

// ---------- 인스타 카드 ----------
function renderCard() {
  const ws = state.week;
  const thisWeek = T.weekStart(T.today());
  const p = S.prefs();
  const end = T.addDays(ws, 6);
  const range = `${Number(ws.slice(5, 7))}.${Number(ws.slice(8))} – ${Number(end.slice(5, 7))}.${Number(end.slice(8))}${ws === thisWeek ? ' · 이번 주' : ''}`;
  return `
  <header class="top">
    <div><p class="eyebrow">인스타 카드 · 1080×1350</p><h1>주간 식비 영수증</h1></div>
    ${gearBtn()}
  </header>
  ${stepper('week', range, '이전 주', '다음 주', ws >= thisWeek)}
  <div class="canvas-wrap"><canvas id="card-canvas" width="1080" height="1350" role="img" aria-label="주간 식비 영수증 미리보기"></canvas></div>
  <div class="field"><label for="c-goal">다음 주 목표</label><input id="c-goal" class="input" data-pref="goal" value="${esc(p.goal)}" placeholder="예) 배달 0회 · 7만원 이하" maxlength="40"></div>
  <div class="field"><label for="c-handle">인스타 계정</label><input id="c-handle" class="input" data-pref="handle" value="${esc(p.handle)}" placeholder="@my_food_ledger" autocapitalize="off" autocomplete="off" spellcheck="false" maxlength="30"></div>
  <label class="switch"><span>영양·운동도 넣기<small>하루 평균 열량·단백질과 운동 시간을 카드에 함께 보여 줘요</small></span><input type="checkbox" data-cardopt="health" ${p.cardHealth ? 'checked' : ''}></label>
  <div class="grid2">
    <button class="btn" data-action="card-save">${svg(P.download, 18, 2)}이미지 저장</button>
    <button class="btn ghost" data-action="card-share">${svg(P.share, 18, 2)}공유하기</button>
  </div>
  <p class="hint">'인스타 카드에 포함하기'를 끈 끼니는 카드에서 빠져요. 구매처·결제 정보는 카드에 들어가지 않아요.</p>`;
}

let paintToken = 0;
async function paintCard() {
  const token = ++paintToken;
  const w = T.weekCard(state.week);
  const p = S.prefs();
  await ensureFonts(['이번 주 식비 영수증 합계 끼 1끼 평균 집밥 비율 최저 한 끼 다음 주 목표 기록 없음 외식 배달 카페 편의점 월화수목금토일 하루 열량 단백질 운동 분 회', p.goal || '목표를 적어 보세요']);
  const canvas = $('#card-canvas');
  if (!canvas || token !== paintToken) return;
  drawWeekCard(canvas, w, { goal: p.goal, handle: p.handle, health: p.cardHealth ? N.weekHealth(state.week) : null });
}

function cardFile() {
  return new Promise((resolve) =>
    $('#card-canvas').toBlob((blob) => resolve(new File([blob], `food-receipt-${state.week}.png`, { type: 'image/png' })), 'image/png'),
  );
}

// ---------- 설정 ----------
function syncStatusText() {
  const st = Sync.getStatus();
  if (!Sync.isConfigured()) return '연결 안 됨 · 이 기기에만 저장 중';
  if (st.state === 'syncing') return '동기화 중…';
  if (st.state === 'error') return `동기화 실패: ${st.message}`;
  const last = S.getSettings().lastSync;
  return last ? `연결됨 · 마지막 동기화 ${new Date(last).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '연결됨';
}

const targetHint = (sug) => (sug ? `비워 두면 추천값 ${fmt(sug)}kcal를 써요.` : '몸무게·키·나이를 적으면 추천값을 계산해 드려요.');
const targetSum = (t) => (t ? `하루 목표: <b>${fmt(t.kcal)}kcal</b> · 탄수화물 ${fmt(t.c)}g · 단백질 ${fmt(t.p)}g · 지방 ${fmt(t.f)}g` : '');
// 입력 중에는 화면을 다시 그리지 않고 추천값 글자만 바꿔요 (다음 칸으로 넘어갈 때 포커스 유지)
function updateBodyHints() {
  const sug = N.suggestKcal();
  const k = $('#t-kcal');
  if (!k) return;
  k.placeholder = sug ? `추천 ${fmt(sug)}` : '예) 1,800';
  $('#t-hint').textContent = targetHint(sug);
  $('#t-sum').innerHTML = targetSum(N.target());
}

function bodySection() {
  const b = N.body();
  const tp = N.targetPref();
  const sug = N.suggestKcal();
  const t = N.target();
  const ratio = tp.ratio || N.RATIOS[0][0];
  const mode = tp.mode || 'keep';
  const mine = S.foods();
  return `<section class="card form-card">
    <h2 class="h-sm">몸 · 영양 목표</h2>
    <p class="hint">몸무게는 운동 소모 칼로리에, 키·나이·성별은 하루 권장 열량 추천에 써요. 모두 선택이고, 이 사용자 기록과 함께 저장돼요.</p>
    <div class="grid3">
      <div class="field"><label for="b-weight">몸무게 kg</label><input id="b-weight" class="input num" inputmode="decimal" data-body="weight" value="${esc(String(b.weight || ''))}"></div>
      <div class="field"><label for="b-height">키 cm</label><input id="b-height" class="input num" inputmode="decimal" data-body="height" value="${esc(String(b.height || ''))}"></div>
      <div class="field"><label for="b-age">나이</label><input id="b-age" class="input num" inputmode="numeric" data-body="age" value="${esc(String(b.age || ''))}"></div>
    </div>
    <fieldset><legend>성별</legend><div class="seg cols3">${[
      ['f', '여성'],
      ['m', '남성'],
      ['', '선택 안 함'],
    ]
      .map(([v, l]) => `<button class="chip" data-action="set-body" data-k="sex" data-val="${v}" aria-pressed="${(b.sex || '') === v}">${l}</button>`)
      .join('')}</div></fieldset>
    <div class="field"><label for="b-act">평소 활동량</label><select id="b-act" class="input" data-body="activity">${N.ACTIVITY.map(
      ([v, l]) => `<option value="${v}" ${Number(b.activity || 1.375) === v ? 'selected' : ''}>${l}</option>`,
    ).join('')}</select></div>
    <fieldset><legend>목표</legend><div class="seg cols3">${N.GOAL_MODES.map(
      ([v, l]) => `<button class="chip" data-action="set-target" data-k="mode" data-val="${v}" aria-pressed="${mode === v}">${l}</button>`,
    ).join('')}</div></fieldset>
    <div class="field"><label for="t-kcal">하루 목표 열량 kcal</label>
      <input id="t-kcal" class="input num" inputmode="numeric" data-target="kcal" value="${tp.kcal ? fmt(tp.kcal) : ''}" placeholder="${sug ? `추천 ${fmt(sug)}` : '예) 1,800'}">
      <p class="hint" id="t-hint">${targetHint(sug)}</p>
    </div>
    <fieldset><legend>탄단지 비율 (열량 기준)</legend><div class="seg cols3">${N.RATIOS.map(
      ([v, l]) => `<button class="chip" data-action="set-target" data-k="ratio" data-val="${v}" aria-pressed="${ratio === v}">${l}<small class="block">${v.replace(/:/g, ' : ')}</small></button>`,
    ).join('')}</div></fieldset>
    <p class="hint" id="t-sum">${targetSum(t)}</p>
    <button class="btn ghost" data-action="nutr-backfill">지난 끼니 영양 계산하기</button>
    <p class="hint">재료·음식으로 계산할 수 있는 지난 기록에 영양 정보를 채워요. 직접 적은 값은 그대로 둬요.</p>
    ${
      mine.length
        ? `<h3 class="h-xs">내가 적은 영양 정보</h3><ul class="tpl-list">${mine
            .map(
              (x) => `<li><span><b>${esc(x.name)}</b><small class="muted">${x.per === 'ea' ? '1개당' : '100g당'} ${fmt(x.kcal)}kcal · 탄 ${x.c} · 단 ${x.p} · 지 ${x.f}</small></span><button class="icon-btn plain sm" data-action="del-food" data-id="${esc(x.id)}" aria-label="${esc(x.name)} 지우기">${svg(P.close, 14)}</button></li>`,
            )
            .join('')}</ul>`
        : ''
    }
  </section>`;
}

function tabOrderSection() {
  const tabs = orderTabs();
  return `<section class="card form-card" id="tab-order">
    <h2 class="h-sm">내역 탭 순서</h2>
    <p class="hint">내역 화면 위쪽 탭의 순서예요. 맨 위가 처음 열리는 탭이고, 이 기기에 기억돼요.</p>
    <ol class="order-list">${tabs
      .map(
        ([k, l], i) => `<li><span class="n num">${i + 1}</span><b>${l}</b>
        <button class="icon-btn plain sm" data-action="tab-move" data-k="${k}" data-n="-1" aria-label="${l} 위로" ${i === 0 ? 'disabled' : ''}>${svg('<path d="M6 15l6-6 6 6"/>', 18, 2)}</button>
        <button class="icon-btn plain sm" data-action="tab-move" data-k="${k}" data-n="1" aria-label="${l} 아래로" ${i === tabs.length - 1 ? 'disabled' : ''}>${svg('<path d="M6 9l6 6 6-6"/>', 18, 2)}</button></li>`,
      )
      .join('')}</ol>
    ${S.getSettings().ordersOrder ? `<button class="link-btn" data-action="tab-order-reset">기본 순서로 되돌리기</button>` : ''}
  </section>`;
}

// 설정: 묶음 목록을 먼저 보여 주고, 누르면 그 묶음 화면(#settings/이름)으로 들어가요
const SETTING_PAGES = {
  design: '디자인 시안',
  budget: '가계부',
  tpl: '자주 먹는 메뉴',
  tabs: '내역 탭 순서',
  body: '몸 · 영양 목표',
  sync: '기기 간 동기화 · GitHub',
  backup: '백업',
  data: '데이터',
};
const settingsPage = () => {
  const k = location.hash.slice(1).split('/')[1] || '';
  return SETTING_PAGES[k] ? k : '';
};

function settingsSection(k) {
  const p = S.prefs();
  const c = Sync.config();
  const st = Sync.getStatus();
  const on = Sync.isConfigured();
  if (k === 'budget')
    return `
  <section class="card form-card">
    <h2 class="h-sm">가계부</h2>
    <div class="field"><label for="s-budget">한 달 식비 예산</label>
      <div class="money"><span>₩</span><input id="s-budget" inputmode="numeric" data-setpref="budget" value="${fmt(p.budget)}" placeholder="300,000"></div>
    </div>
  </section>`;
  if (k === 'tpl')
    return S.templates().length
      ? `<section class="card form-card">
    <h2 class="h-sm">자주 먹는 메뉴</h2>
    <ul class="tpl-list">${S.templates()
      .map(
        (t) => `<li><span><b>${esc(t.menu)}</b><small class="muted">${esc(TYPES[t.type]?.label || '')}${
          t.ingredients && t.ingredients.length ? ` · 재료 ${t.ingredients.length}개` : ''
        }</small></span><button class="icon-btn plain sm" data-action="del-tpl" data-id="${esc(t.id)}" aria-label="${esc(t.menu)} 빼기">${svg(P.close, 14)}</button></li>`,
      )
      .join('')}</ul>
  </section>`
      : `<div class="empty">자주 먹는 메뉴가 없어요.<br>끼니 기록에서 '자주 먹는 메뉴로 저장'을 켜면 여기에 모여요.</div>`;
  if (k === 'tabs') return tabOrderSection();
  if (k === 'design')
    return `<section class="card form-card">
    <p class="hint">같은 기록으로 디자인만 바꿔 볼 수 있어요. 이 기기에만 적용되고, 언제든 기본으로 돌아갈 수 있어요.</p>
    <div class="design-list">${DS.DESIGNS.map(
      ([key, label, desc]) => `<button class="design-opt" data-action="set-design" data-val="${key}" aria-pressed="${DS.design() === key}"><b>${label}</b><small>${desc}</small></button>`,
    ).join('')}</div>
    <p class="hint">A는 홈과 리포트, B는 홈과 빠른 기록, C는 홈과 냉장고가 달라져요. 오늘 영양 카드는 모두 같아요.</p>
  </section>`;
  if (k === 'body') return bodySection();
  if (k === 'sync')
    return `
  <section class="card form-card">
    <h2 class="h-sm">기기 간 동기화 · GitHub</h2>
    <p class="hint">휴대폰과 PC의 기록을 맞추려면 본인 GitHub의 <b>비공개 저장소</b>와 연결하세요. 연결하지 않아도 이 기기에서는 그대로 쓸 수 있어요.</p>
    <p class="sync-status ${on ? st.state : 'off'}" id="sync-status" role="status">${esc(syncStatusText())}</p>
    <div class="field"><label for="g-owner">GitHub 계정 이름</label><input id="g-owner" class="input" value="${esc(c.owner || '')}" autocapitalize="off" autocomplete="off" spellcheck="false"></div>
    <div class="field"><label for="g-repo">기록 저장소 이름</label><input id="g-repo" class="input" value="${esc(c.repo || '')}" placeholder="food-ledger-data" autocapitalize="off" autocomplete="off" spellcheck="false"></div>
    <div class="field"><label for="g-branch">브랜치</label><input id="g-branch" class="input" value="${esc(c.branch || 'main')}" autocapitalize="off" autocomplete="off" spellcheck="false"></div>
    <div class="field"><label for="g-token">액세스 토큰</label><input id="g-token" type="password" class="input" value="${esc(c.token || '')}" placeholder="github_pat_…" autocomplete="off" spellcheck="false">
      <p class="hint">GitHub › Settings › Developer settings › Fine-grained tokens에서 기록 저장소 하나만 고르고 Contents 권한을 Read and write로 주세요. 토큰은 이 기기 브라우저에만 저장돼요.</p>
    </div>
    <div class="grid2">
      <button class="btn" data-action="gh-connect">연결하고 동기화</button>
      <button class="btn ghost" data-action="gh-sync" ${on ? '' : 'disabled'}>지금 동기화</button>
    </div>
    ${on ? `<button class="link-btn danger-text" data-action="gh-disconnect">이 기기에서 연결 해제</button>` : ''}
  </section>`;
  if (k === 'backup')
    return `
  <section class="card form-card">
    <h2 class="h-sm">백업</h2>
    <div class="grid2">
      <button class="btn ghost" data-action="export-json">백업 파일 저장</button>
      <label class="btn ghost file-btn">백업 불러오기<input type="file" accept="application/json,.json" data-change="import-json" class="visually-hidden"></label>
    </div>
    <div class="grid2">
      <button class="btn ghost" data-action="export-csv-meals">끼니 CSV</button>
      <button class="btn ghost" data-action="export-csv-spend">지출 CSV</button>
    </div>
    <button class="btn ghost" data-action="export-csv-workouts">운동 CSV</button>
    <p class="hint">CSV는 엑셀·구글 시트에서 열 수 있어요. 백업 파일에는 사진이 들어가지 않아요.</p>
  </section>`;
  if (k === 'data')
    return `
  <section class="card form-card">
    <h2 class="h-sm">데이터</h2>
    <p class="hint">${esc(S.activeProfile().name)}: 끼니 ${S.meals().length}개 · 구매 ${S.purchases().length}개 저장됨</p>
    <div id="storage-note">${storageNote()}</div>
    <button class="btn block danger" data-action="wipe">${esc(S.activeProfile().name)}의 모든 기록 삭제</button>
  </section>`;
  return '';
}

const setRow = (k, title, meta = '', right = '') =>
  `<a class="gi" href="#settings/${k}"><span class="grow"><b>${title}</b>${meta ? `<small>${meta}</small>` : ''}</span>${right ? `<span class="muted small num">${right}</span>` : ''}<span class="chev" aria-hidden="true">›</span></a>`;

function renderSettings() {
  const k = settingsPage();
  if (k)
    return `
  <header class="top">
    <div><a class="eyebrow back" href="#settings">‹ 설정</a><h1>${SETTING_PAGES[k]}</h1></div>
  </header>
  <div class="set-page">${settingsSection(k)}</div>`;
  const p = S.prefs();
  const t = N.target();
  const on = Sync.isConfigured();
  const last = S.getSettings().lastSync;
  return `
  <header class="top">
    <div><a class="eyebrow back" href="#home">‹ 홈으로</a><h1>설정</h1></div>
  </header>

  <section class="card form-card">
    <h2 class="h-sm">사용자</h2>
    <p class="hint">사람마다 기록·예산이 따로 저장돼요. 같은 저장소에 연결하면 사용자 목록도 함께 맞춰져요.</p>
    <button class="btn ghost user-row" data-action="profiles">${avatar(S.activeProfile())}<span>지금 사용자 <b>${esc(S.activeProfile().name)}</b></span><span class="muted">바꾸기·추가 ›</span></button>
  </section>

  <p class="set-label">보기</p>
  <nav class="set-group">
    ${setRow('design', '디자인 시안', (DS.DESIGNS.find(([k]) => k === DS.design()) || DS.DESIGNS[0])[1])}
  </nav>

  <p class="set-label">가계부</p>
  <nav class="set-group">
    ${setRow('budget', '한 달 식비 예산', '', won(p.budget))}
    ${setRow('tpl', '자주 먹는 메뉴', '', `${S.templates().length}개`)}
    ${setRow('tabs', '내역 탭 순서', orderTabs().map(([, l]) => l).join(' · '))}
  </nav>

  <p class="set-label">영양</p>
  <nav class="set-group">
    ${setRow('body', '몸 · 영양 목표', t ? `하루 ${fmt(t.kcal)}kcal` : '목표를 정하면 비교해 드려요', S.foods().length ? `내가 적은 영양 ${S.foods().length}개` : '')}
  </nav>

  <p class="set-label">기록 보관</p>
  <nav class="set-group">
    ${setRow('sync', '기기 간 동기화 · GitHub', on ? (last ? `연결됨 · ${new Date(last).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '연결됨') : '연결 안 됨 · 이 기기에만 저장 중')}
    ${setRow('backup', '백업', '백업 파일 · CSV')}
    ${setRow('data', '데이터', `끼니 ${S.meals().length}개 · 구매 ${S.purchases().length}개`)}
  </nav>`;
}

// 이 기기 저장 공간 상태: 기록 크기, 남은 공간, 브라우저가 지우지 않게 보호됐는지, 저장 실패 여부
const LOCAL_LIMIT = 5 * 1024 * 1024; // localStorage에 저장할 때의 대략적인 한도
let persisted = null;
let quota = null; // { usage, quota } (지원하는 브라우저만)
const bytesText = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))}KB` : n < 1024 ** 3 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${(n / 1024 ** 3).toFixed(1)}GB`);
function storageNote() {
  const used = S.dataBytes();
  const local = S.storageMode() === 'local';
  const limit = local ? LOCAL_LIMIT : quota && quota.quota;
  const usage = local ? used : quota ? quota.usage : 0;
  const pct = limit ? Math.min(100, Math.round((usage / limit) * 100)) : null;
  const where = local ? '브라우저 기본 저장소(5MB 안팎)에 저장 중' : `사진 포함 ${bytesText(usage)} 사용${limit ? ` · 남은 공간 약 ${bytesText(Math.max(0, limit - usage))}` : ''}`;
  const warn = S.storageFull()
    ? '<p class="hint danger-text"><b>저장 공간이 가득 차 최근 기록이 이 기기에 저장되지 않았어요.</b> 백업 파일을 저장하고, 동기화를 켜 두세요.</p>'
    : pct !== null && pct >= 80
      ? '<p class="hint danger-text">저장 공간이 거의 찼어요. 백업 파일을 저장해 두세요.</p>'
      : '';
  const keep =
    persisted === true
      ? '브라우저가 이 기록을 임의로 지우지 않도록 보호돼 있어요.'
      : persisted === false
        ? '브라우저가 공간이 부족할 때 기록을 지울 수 있어요. 홈 화면에 추가해 쓰거나 백업·동기화를 켜 두세요.'
        : '';
  return `<p class="hint">기록 약 ${bytesText(used)} · ${where}${keep ? `<br>${keep}` : ''}</p>${warn}`;
}

// 브라우저에 "이 앱 데이터는 지우지 말아 달라"고 요청하고, 남은 공간을 알아 둡니다 (지원하는 브라우저만)
async function requestPersist() {
  try {
    if (navigator.storage && navigator.storage.persist) persisted = (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    persisted = null;
  }
  await refreshQuota();
}
async function refreshQuota() {
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const e = await navigator.storage.estimate();
      quota = e && e.quota ? { usage: e.usage || 0, quota: e.quota } : null;
    }
  } catch {
    quota = null;
  }
  if (currentView() === 'settings') {
    const box = $('#storage-note');
    if (box) box.innerHTML = storageNote();
  }
}

function csv(rows) {
  return (
    '﻿' +
    rows
      .map((r) =>
        r
          .map((v) => {
            let s = String(v ?? '');
            // =, +, -, @로 시작하는 글자는 엑셀이 수식으로 실행할 수 있어서 앞에 '를 붙여요 (숫자는 그대로)
            if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
            return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(','),
      )
      .join('\n')
  );
}

// ---------- 끼니 기록 폼 ----------
let F = null; // 열려 있는 폼의 상태

// 지금 시각으로 끼니 짐작 (먹은 시간으로 끼니를 고를 때와 같은 기준)
const guessMeal = () => T.mealFromTime(DS.nowTime()) || '간식';
const ingCost = (list) => Math.round(T.sum(list, T.ingCost));

// 알림은 시트가 열려 있으면 시트 안으로 옮겨 보여 줘요. 시트 내용을 바꾸거나 비우기 전에 밖으로 빼 둬야 사라지지 않아요.
function rescueToast() {
  const t = document.getElementById('toast');
  if (t && t.parentElement !== document.body) document.body.appendChild(t);
}
function openSheet(html) {
  rescueToast();
  sheet.innerHTML = html;
  if (!sheet.open) {
    sheet.showModal();
    // 창을 열면 브라우저가 첫 버튼(왼쪽 위 닫기 X)에 초점을 줘서, 아이폰에서는 X 둘레에 초점 테두리(동그라미)가 보여요.
    // 창 자체에 초점을 둬요 (화면 읽기 프로그램도 창 제목부터 읽어요). 키보드로 Tab을 누르면 X부터 갈 수 있어요.
    sheet.focus({ preventScroll: true });
  }
  sheet.scrollTop = 0;
}
function closeSheet() {
  if (sheet.open) sheet.close();
}
sheet.addEventListener('close', () => {
  // 닫자마자 다른 창을 다시 열었으면(닫힘 알림이 늦게 오면) 새 창을 지우지 않아요
  if (sheet.open) return;
  if (F && F.photoURL) URL.revokeObjectURL(F.photoURL);
  if (F && F.scans) F.scans.forEach((s) => URL.revokeObjectURL(s.url));
  F = null;
  rescueToast();
  sheet.innerHTML = '';
});

const sheetHead = (title, date) => `
  <div class="sheet-h">
    <button type="button" class="icon-btn plain" data-action="close" aria-label="닫기">${svg(P.close)}</button>
    <h2>${title}</h2>
    <label class="visually-hidden" for="f-date">날짜</label>
    <input id="f-date" type="date" class="input date" data-f="date" value="${esc(date)}" max="${T.today()}" required>
  </div>`;

// ---------- 추가·수정 요청 ----------
const REQ_TYPES = [
  ['add', '추가해 주세요'],
  ['fix', '고쳐 주세요'],
];
const reqLabel = (k) => (REQ_TYPES.find((x) => x[0] === k) || REQ_TYPES[0])[1];
function requestList() {
  const list = [...S.requests()].sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0));
  if (!list.length) return '<p class="hint">아직 적은 요청이 없어요.</p>';
  return `<ul class="req-list">${list
    .map(
      (r) => `<li class="${r.done ? 'done' : ''}">
        <button type="button" class="req-ck plain" data-action="req-done" data-id="${esc(r.id)}" aria-pressed="${!!r.done}" aria-label="${r.done ? '반영됨, 다시 열기' : '반영됨으로 표시'}"><span class="box" aria-hidden="true">${r.done ? svg(P.check, 12, 3) : ''}</span></button>
        <span class="req-body"><small class="muted">${reqLabel(r.type)} · ${T.shortDay(r.date || T.today())}${r.done ? ' · 반영됨' : ''}</small>${esc(r.text)}</span>
        <button type="button" class="icon-btn plain sm" data-action="req-del" data-id="${esc(r.id)}" aria-label="요청 지우기">${svg(P.close, 14)}</button>
      </li>`,
    )
    .join('')}</ul>`;
}
function openRequests() {
  F = { kind: 'request', isNew: true, d: { type: 'add', text: '' } };
  openSheet(`
  <form class="sheet-form" data-form="request" novalidate>
    <div class="sheet-h">
      <button type="button" class="icon-btn plain" data-action="close" aria-label="닫기">${svg(P.close)}</button>
      <h2>추가·수정 요청</h2><span></span>
    </div>
    <p class="hint">앱에 더하고 싶은 기능이나 고칠 점을 적어 두세요. 이 사용자 기록과 함께 저장되고, 동기화하면 비공개 저장소에도 남아요.</p>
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
function refreshRequest() {
  $$('[data-group]', sheet).forEach((b) => b.setAttribute('aria-pressed', String(F.d[b.dataset.group] === b.dataset.val)));
}
function saveRequest() {
  const text = (F.d.text || '').trim();
  if (!text) return toast('내용을 적어 주세요');
  S.upsert('requests', { type: F.d.type || 'add', text, date: T.today(), done: false });
  F.d.text = '';
  $('#r-text', sheet).value = '';
  $('#req-list', sheet).innerHTML = requestList();
  toast('접수했어요');
}

function openMeal(id, { meal = '', menu = '', type = '' } = {}) {
  const rec = id ? S.getMeal(id) : null;
  if (id && !rec) return toast('기록을 찾을 수 없어요');
  const isToday = state.date === T.today();
  const now = DS.nowTime();
  // 오늘 새 기록은 지금 시각을 먹은 시간으로 채워요. 고른 끼니가 지금 시각과 안 맞으면(저녁에 아침 기록 등) 비워 둬요.
  const pickMeal = meal || (isToday ? guessMeal() : '점심');
  const autoTime = isToday && T.mealFromTime(now) === pickMeal ? now : '';
  F = {
    kind: 'meal',
    isNew: !rec,
    photoBlob: null,
    photoRemoved: false,
    timeAuto: !rec && !!autoTime, // 손대지 않은 자동 시각이면 끼니를 바꿀 때 같이 비워요
    mealPicked: !!meal, // 끼니를 직접 고르면 시간을 바꿔도 끼니는 그대로
    d: rec
      ? structuredClone(rec)
      : { date: state.date, meal: pickMeal, time: autoTime, type: TYPES[type] ? type : 'home', menu, cost: 0, ingredients: [], rating: 0, memo: '', photo: null, inCard: true },
  };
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
    ${sheetHead(F.isNew ? '끼니 기록' : '기록 수정', d.date)}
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

    <details class="fold" id="home-box" open>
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

    <details class="fold" id="nutr-fold" ${!F.isNew || (d.dishes || []).length ? 'open' : ''}>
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
      <textarea id="f-memo" class="input" data-f="memo" rows="2" placeholder="맛, 양, 다음엔 이렇게…" maxlength="300">${esc(d.memo)}</textarea>
    </div>
    <label class="switch"><span>인스타 카드에 포함하기</span><input type="checkbox" data-f="inCard" ${d.inCard !== false ? 'checked' : ''}></label>
    <label class="switch" id="tpl-switch"><span>자주 먹는 메뉴로 저장<small>메뉴·유형·재료 구성을 다음에 한 번에 불러와요</small></span><input type="checkbox" data-f="saveTpl"></label>
      </div>
    </details>
    <button type="submit" class="btn block">저장하기</button>
    ${F.isNew ? '' : `<button type="button" class="btn block danger" data-action="delete">이 기록 삭제</button>`}
  </form>`);
  renderIngList();
  refreshMeal();
}

const sizeUnit = (s) => (s ? (s.kind === 'ea' ? s.unit : s.kind) : '');
// 산 용량을 모르는데 쓴 양(g)만 적었으면 재료비를 나눌 수 없어 비워 둬요 (산 용량을 적으면 계산돼요)
const ingCostText = (it) => (Number(it.price) ? won(T.ingCost(it)) : '');

function ingRow(it, i) {
  const s = T.parseSize(it.size);
  // 쓴 양은 언제나 숫자로 적어요: 용량을 알면 그 단위(g·ml·개), 모르면 g.
  // 비워 두면 전부 쓴 것으로 봐요. 예전에 1/2처럼 고른 기록은 그 비율을 안내 글자로 보여 줘요.
  const unit = s ? sizeUnit(s) : 'g';
  const old = !Number(it.used) && Number(it.portion) && Math.abs(Number(it.portion) - 1) > 1e-6 ? (PORTIONS.find(([v]) => Math.abs(v - Number(it.portion)) < 1e-6) || [])[1] : '';
  const use = `<span class="cell use-cell"><input class="input num" data-ing="used" inputmode="decimal" value="${it.used ? esc(String(it.used)) : ''}" placeholder="${esc(old || '전부')}" aria-label="쓴 양 (${unit})"><i>${esc(unit)}</i><small data-cost>${ingCostText(it)}</small></span>`;
  const sizeLine = `<div class="ing-size" ${s || !Number(it.used) ? 'hidden' : ''}><label>산 용량 <input class="input" data-ing="size" value="${esc(it.size || '')}" placeholder="예) 500g" maxlength="20" aria-label="산 용량"></label><span>지금은 산 가격 전체로 계산돼요. 적으면 쓴 만큼만 계산해요</span></div>`;
  return `<div class="ing" data-i="${i}">
    <input class="input" data-ing="name" list="dl-groc" value="${esc(it.name)}" placeholder="재료" aria-label="재료 이름" maxlength="40">
    <span class="cell"><input class="input num" data-ing="price" inputmode="numeric" value="${fmt(it.price)}" placeholder="가격" aria-label="산 가격"><small>${esc(it.size || '')}</small></span>
    ${use}
    <button type="button" class="icon-btn plain sm" data-action="del-ing" aria-label="재료 삭제">${svg(P.close, 14)}</button>
    ${sizeLine}
  </div>`;
}

// 구매한 품목 고르기
function renderPickList() {
  const box = $('#pick-list', sheet);
  if (!box) return;
  const q = ($('#ing-search', sheet).value || '').replace(/\s+/g, '');
  const added = new Set(F.d.ingredients.map((x) => `${(x.name || '').trim()}|${x.size || ''}`));
  const list = F.pickItems.map((x, k) => ({ ...x, k })).filter((x) => !q || x.name.replace(/\s+/g, '').includes(q));
  box.innerHTML = list.length
    ? list
        .slice(0, 40)
        .map((x) => {
          const on = added.has(`${x.name}|${x.size}`);
          const unit = T.unitPrice(x.price, x.size);
          return `<li><button type="button" class="pick ${on ? 'on' : ''}" data-action="pick-ing" data-k="${x.k}" aria-pressed="${on}">
            <span class="nm">${esc(x.name)}</span>
            <small>${esc([x.size, unit].filter(Boolean).join(' · '))}</small>
            <span class="num">${on ? '추가됨' : fmt(x.price)}</span></button></li>`;
        })
        .join('')
    : `<li class="hint empty">${F.pickItems.length ? '찾는 품목이 없어요' : '아직 구매 기록에 적힌 품목이 없어요. 직접 입력해 주세요'}</li>`;
}

function toggleIngPicker(open) {
  const pk = $('#ing-picker', sheet);
  pk.hidden = !open;
  $('#add-ing', sheet).hidden = open;
  if (open) {
    F.pickItems = T.purchasedItems();
    $('#ing-search', sheet).value = '';
    renderPickList();
  }
}
function renderIngList() {
  $('#ing-list', sheet).innerHTML = F.d.ingredients.map(ingRow).join('');
}

// 같은 이름으로 기록했던 음식(집밥 끼니·대량 조리)이 있으면 그때 쓴 재료를 추천해요. 누르면 넣어요
function renderIngSuggest() {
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
      .map((x, k) => `<button type="button" class="pill sm" data-action="ing-sug" data-k="${k}">+ ${esc(x.name)}${Number(x.used) ? ` <small>${esc(String(x.used))}${esc(sizeUnit(T.parseSize(x.size)) || 'g')}</small>` : ''}</button>`)
      .join('')}</div>`;
}

function refreshMeal() {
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
  $('#home-total-sum', sheet).textContent = won(d.cost);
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

const SRC_TEXT = { manual: '직접 적은 값', batch: '대량 조리 한 끼 몫', ing: '재료와 쓴 양으로 계산', dish: '고른 음식 1인분 기준' };

// 계산하지 못한 재료: 표에 없으면 눌러서 직접 적고, 양을 모르면 알려만 줘요
function unknownHtml(unknown) {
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

function renderFoodNew() {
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
function autoAllowed() {
  const d = F.d;
  if (!F.isNew || F.autoOff || F.tplUsed || d.batchId) return false;
  if (d.nutrManual && Number(d.nutrManual.kcal)) return false;
  if (d.type === 'home' && (d.ingredients || []).some((it) => (it.name || '').trim())) return false;
  return true;
}
function applyAutoDishes() {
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
const BREAK_TAG = { batch: '만들어 둔 음식', ing: '재료', dish: '음식', extra: '더한 재료' };
function renderBreakdown(d, r) {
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

function renderNutr() {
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
const FOOD_TAG = { dish: '음식', ing: '재료', product: '가공식품', custom: '내가 적음' };
function renderDishResults() {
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

async function saveMeal() {
  // 사진을 저장하는 사이 두 번 누르거나 시트를 닫아도 한 번만 저장되게, 필요한 값은 먼저 꺼내 둬요
  if (F.saving) return;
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

// ---------- 대량 조리 ----------
// 다 먹으면 자동으로 끝내고, 끝난 음식은 실제로 먹은 끼니 수로 재료비를 다시 나눠 각 끼니 원가를 맞춥니다.
function settleBatch(id) {
  let b = S.getBatch(id);
  if (!b) return;
  const eaten = S.meals().filter((m) => m.batchId === id);
  const servings = Math.max(1, Number(b.servings) || 1);
  if (!b.closed && eaten.length >= servings) b = S.upsert('batches', { ...b, closed: 'eaten', closedAt: T.today() });
  else if (b.closed === 'eaten' && eaten.length < servings) b = S.upsert('batches', { ...b, closed: false, closedAt: '' });
  for (const m of eaten) {
    const cost = batchMealCost(b, m.ingredients);
    const nr = N.mealNutr(m);
    const nutr = nr.n || undefined;
    const same = JSON.stringify(nutr || null) === JSON.stringify(m.nutr || null);
    if (Number(m.cost) !== cost || !same) S.upsert('meals', { ...m, cost, nutr, nutrSrc: nr.n ? nr.src : undefined });
  }
}

function openBatch(id, preset = {}, fromTodo = null) {
  const rec = id ? S.getBatch(id) : null;
  if (id && !rec) return toast('기록을 찾을 수 없어요');
  F = {
    kind: 'batch',
    isNew: !rec,
    fromTodo,
    d: rec ? structuredClone(rec) : { date: T.today(), menu: '', ingredients: [], cost: 0, servings: 4, storage: 'fridge', memo: '', closed: false, ...preset },
  };
  F.d.ingredients = Array.isArray(F.d.ingredients) ? F.d.ingredients : [];
  F.d.kind = PL.batchKind(F.d);
  const d = F.d;
  const info = rec ? T.batchInfo(rec) : null;
  const groc = [...new Set(T.purchasedItems().map((x) => x.name))];
  const status = !info
    ? ''
    : rec.closed
      ? `<p class="hint warn-box">${rec.closed === 'discarded' ? '남은 건 버린 것으로 끝냈어요.' : '다 먹었어요.'} 재료비는 실제로 먹은 ${info.eaten}끼에 나눠 한 끼 ${won(info.per)}이에요.</p>`
      : `<p class="hint">지금까지 ${info.eaten}끼 먹었고 ${info.left}끼 남았어요.</p>`;
  openSheet(`
  <form class="sheet-form" data-form="batch" novalidate>
    ${sheetHead(F.isNew ? '대량 조리 기록' : '대량 조리 수정', d.date)}
    <p class="hint">한 번에 만들어 여러 끼에 나눠 먹는 음식이에요. 재료비는 여기서 한 번만 계산하고, 먹을 때는 끼니 기록에서 이 음식을 고르면 한 끼 몫만 들어가요.</p>
    ${status}
    <div class="field"><label for="b-menu">메뉴</label>
      <input id="b-menu" class="input" data-f="menu" value="${esc(d.menu)}" placeholder="예) 카레, 닭가슴살 볶음밥" maxlength="60" autocomplete="off">
      <div class="recipe-hint" id="b-recipe"></div>
    </div>
    <section class="cost-box">
      <div class="row"><h3>재료</h3></div>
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
    <div class="field"><label for="b-serv">몇 끼 분량</label>
      <div class="serv-row">
        <button type="button" class="icon-btn" data-action="serv" data-n="-1" aria-label="한 끼 줄이기">−</button>
        <input id="b-serv" class="input num" data-f="servings" inputmode="numeric" value="${esc(String(d.servings))}">
        <button type="button" class="icon-btn" data-action="serv" data-n="1" aria-label="한 끼 늘리기">+</button>
        <b class="num per" id="b-per"></b>
      </div>
      <p class="hint">다 먹기 전에 끝내면 실제로 먹은 끼니 수로 다시 나눠요.</p>
    </div>
    <fieldset><legend>종류</legend>
      <div class="seg cols3">${PL.BATCH_KINDS.map(([k, l]) => `<button type="button" class="chip" data-group="kind" data-val="${k}">${l}</button>`).join('')}</div>
    </fieldset>
    <fieldset><legend>보관</legend>
      <div class="seg cols2"><button type="button" class="chip" data-group="storage" data-val="fridge">냉장 (4일 안에)</button><button type="button" class="chip" data-group="storage" data-val="freezer">냉동 (한 달 안에)</button></div>
    </fieldset>
    <div class="field"><label for="b-memo">메모</label>
      <textarea id="b-memo" class="input" data-f="memo" rows="2" maxlength="300" placeholder="양념, 소분 방법…">${esc(d.memo || '')}</textarea>
    </div>
    <button type="submit" class="btn block">저장하기</button>
    ${
      F.isNew
        ? ''
        : `${rec.closed ? `<button type="button" class="btn block ghost" data-action="batch-reopen">다시 열기</button>` : `<button type="button" class="btn block ghost" data-action="batch-discard" data-id="${esc(rec.id)}">남은 건 버렸어요</button>`}
    <button type="button" class="btn block danger" data-action="delete">이 기록 삭제</button>`
    }
  </form>`);
  renderIngList();
  refreshBatch();
}

function refreshBatch() {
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
}

// 대량 조리 전체 영양: 직접 적은 한 끼 값 × 끼니 수, 없으면 재료 합계
function batchTotal(d) {
  const m = d.nutrManual;
  const sv = Math.max(1, num(d.servings));
  if (m && Number(m.kcal) > 0) return { n: N.roundN(N.addN(N.ZERO(), m, sv)), manual: true, unknown: [] };
  const r = N.ingredientsNutr(d.ingredients);
  return { n: r.n, manual: false, unknown: r.unknown };
}

function saveBatch() {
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
function mealDirty() {
  const d = F.d;
  return !!(F.photoBlob || (d.menu || '').trim() || (d.ingredients || []).some((it) => (it.name || '').trim()) || (d.dishes || []).length || (d.memo || '').trim() || Number(d.rating));
}

/** 만들어 둔 음식 한 끼 몫 + 곁들여 먹은 재료비 */
const batchMealCost = (b, extras) => Math.round(T.batchInfo(b).per) + ingCost((extras || []).filter((it) => (it.name || '').trim() || Number(it.price)));

function useBatch(id) {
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
function recentWorkouts() {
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

function openWorkout(id) {
  const rec = id ? S.getWorkout(id) : null;
  if (id && !rec) return toast('기록을 찾을 수 없어요');
  F = {
    kind: 'workout',
    isNew: !rec,
    d: rec ? structuredClone(rec) : { date: state.date, kind: '걷기', name: '', min: 30, level: '2', km: '', kcal: 0, kcalManual: false, memo: '' },
  };
  const d = F.d;
  d.level = String(d.level || '2');
  F.recent = F.isNew ? recentWorkouts() : [];
  openSheet(`
  <form class="sheet-form" data-form="workout" novalidate>
    ${sheetHead(F.isNew ? '운동 기록' : '운동 수정', d.date)}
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
      <textarea id="w-memo" class="input" data-f="memo" rows="2" maxlength="300" placeholder="루틴, 컨디션…">${esc(d.memo || '')}</textarea>
    </div>
    <button type="submit" class="btn block">저장하기</button>
    ${F.isNew ? '' : `<button type="button" class="btn block danger" data-action="delete">이 기록 삭제</button>`}
  </form>`);
  refreshWorkout();
}

function refreshWorkout() {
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

function saveWorkout() {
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
const STORE_PRESETS = ['쿠팡', '컬리', '네이버', '마트', '시장', '편의점'];

function openPurchase(id, preset = {}, fromTodo = null) {
  const rec = id ? S.getPurchase(id) : null;
  if (id && !rec) return toast('기록을 찾을 수 없어요');
  const t = T.today();
  const defDate = fromTodo || state.month === t.slice(0, 7) ? t : `${state.month}-01`;
  F = {
    kind: 'purchase',
    isNew: !rec,
    fromTodo,
    d: rec ? structuredClone(rec) : { date: defDate, category: 'grocery', store: '', title: '', items: [], amount: 0, memo: '', ...preset },
  };
  F.d.items = Array.isArray(F.d.items) ? F.d.items : [];
  F.amountTouched =
    !!rec && (F.d.items.length > 0 ? Number(rec.amount) !== T.sum(F.d.items, (i) => i.price) : Number(rec.amount) > 0);
  const d = F.d;
  const stores = T.recentValues(S.purchases(), 'store');
  const storeChips = [...STORE_PRESETS, ...stores.filter((v) => !STORE_PRESETS.includes(v)).slice(0, 3)];
  openSheet(`
  <form class="sheet-form" data-form="purchase" novalidate>
    ${sheetHead(F.isNew ? '장보기·구매 기록' : '구매 수정', d.date)}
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
    <fieldset><legend>분류</legend>
      <div class="seg one-line">${Object.entries(CATS)
        .map(([k, c]) => `<button type="button" class="chip" data-group="category" data-val="${k}">${c.label}</button>`)
        .join('')}</div>
    </fieldset>
    <p class="hint warn-box" id="dup-hint">끼니 기록에서 배달·외식·카페 금액을 넣었다면 여기에 또 적지 않아도 돼요. 두 번 더해져요.</p>
    <fieldset><legend>구매처</legend>
      <div class="chips store-chips scroll-line">${storeChips
        .map((v) => `<button type="button" class="chip" data-action="pick-store" data-val="${esc(v)}">${esc(v)}</button>`)
        .join('')}</div>
    </fieldset>
    <div class="field"><label for="p-store" class="visually-hidden">구매처 직접 입력</label>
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
      <textarea id="p-memo" class="input" data-f="memo" rows="2" maxlength="300">${esc(d.memo)}</textarea>
    </div>
    <button type="submit" class="btn block">저장하기</button>
    ${F.isNew ? '' : `<button type="button" class="btn block danger" data-action="delete">이 기록 삭제</button>`}
  </form>`);
  renderItemList();
  refreshPurchase();
}

function renderItemList() {
  $('#item-list', sheet).innerHTML = F.d.items
    .map(
      (it, i) => `<div class="item-row" data-i="${i}">
      <input class="input nm" data-item="name" value="${esc(it.name)}" placeholder="품목 이름" aria-label="품목 이름" maxlength="40"${it.full ? ` title="${esc(it.full)}"` : ''}>
      <input class="input sz" data-item="size" value="${esc(it.size || '')}" placeholder="500g" aria-label="용량이나 개수 (예: 500g, 6입)" maxlength="20">
      <span class="pr-cell"><input class="input num pr" data-item="price" inputmode="numeric" value="${fmt(it.price)}" placeholder="0" aria-label="품목 가격"><small data-unit>${esc(T.unitPrice(it.price, it.size))}</small></span>
      <button type="button" class="icon-btn plain sm" data-action="del-item" aria-label="품목 삭제">${svg(P.close, 14)}</button>
    </div>`,
    )
    .join('');
}

// ---------- 원래 있던 재료 ----------
// 장보기 없이 집에 있던 재료를 냉장고에 넣어요. 지출에는 들어가지 않아요(가격은 적으면 재료비 계산에만 써요).
function openStock(id) {
  const rec = id ? S.getPurchase(id) : null;
  if (id && !rec) return toast('기록을 찾을 수 없어요');
  F = {
    kind: 'stock',
    isNew: !rec,
    d: rec ? structuredClone(rec) : { date: T.today(), category: 'grocery', stock: true, store: '', title: '원래 있던 재료', items: [{ name: '', size: '', price: 0 }], amount: 0, memo: '' },
  };
  F.d.items = Array.isArray(F.d.items) && F.d.items.length ? F.d.items : [{ name: '', size: '', price: 0 }];
  const d = F.d;
  openSheet(`
  <form class="sheet-form" data-form="stock" novalidate>
    ${sheetHead(F.isNew ? '있던 재료 등록' : '등록한 재료 고치기', d.date)}
    <p class="hint">장보기 없이 집에 원래 있던 재료를 냉장고에 넣어요. 지출에는 들어가지 않아요.</p>
    <section class="cost-box">
      <div class="row"><h3>재료</h3><span class="hint">용량을 적으면 남은 양을 계산해요</span></div>
      <div class="item-row head" aria-hidden="true"><span>재료</span><span>용량</span><span class="r">가격(선택)</span><span></span></div>
      <div id="item-list"></div>
      <button type="button" class="link-btn self-start" data-action="add-item">+ 재료 추가</button>
    </section>
    <div class="field"><label for="s-memo">메모</label>
      <textarea id="s-memo" class="input" data-f="memo" rows="2" maxlength="300" placeholder="예) 엄마가 주신 반찬 재료">${esc(d.memo || '')}</textarea>
    </div>
    <button type="submit" class="btn block">저장하기</button>
    ${F.isNew ? '' : `<button type="button" class="btn block danger" data-action="delete">이 기록 삭제</button>`}
  </form>`);
  renderItemList();
  if (F.isNew) $('#item-list .nm', sheet)?.focus();
}

function saveStock() {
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

function refreshPurchase() {
  const d = F.d;
  $$('[data-group]', sheet).forEach((b) => b.setAttribute('aria-pressed', String(d[b.dataset.group] === b.dataset.val)));
  $$('[data-action="pick-store"]', sheet).forEach((b) => b.setAttribute('aria-pressed', String((d.store || '').trim() === b.dataset.val)));
  $('#dup-hint', sheet).hidden = !['delivery', 'dineout', 'cafe'].includes(d.category);
  const itemsSum = T.sum(d.items, (i) => i.price);
  if (d.items.length && !F.amountTouched) d.amount = itemsSum;
  const amt = $('#p-amount', sheet);
  if (amt !== document.activeElement) amt.value = fmt(d.amount);
  $('#amount-hint', sheet).textContent = d.items.length
    ? `품목 합계 ${won(itemsSum)}${F.amountTouched && itemsSum !== d.amount ? ' · 할인·배송비 등으로 다르면 결제 금액을 직접 고쳐 주세요' : ''}`
    : '';
}

function savePurchase() {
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
function autoCheckShop(purchase, skipId, msg) {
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

// ---------- 사용자 바꾸기 ----------
function openProfiles() {
  const cur = S.activeId();
  openSheet(`
  <div class="sheet-form">
    <div class="sheet-h"><button type="button" class="icon-btn plain" data-action="close" aria-label="닫기">${svg(P.close)}</button><h2>누가 기록하나요?</h2><span></span></div>
    <ul class="profile-list">${S.profiles()
      .map(
        (p) => `<li>
        <button class="profile ${p.id === cur ? 'on' : ''}" data-action="use-profile" data-id="${esc(p.id)}" aria-pressed="${p.id === cur}">
          ${avatar(p, 'lg')}<span class="nm">${esc(p.name)}</span>${p.id === cur ? '<span class="now">사용 중</span>' : ''}
        </button>
        <button class="icon-btn plain sm" data-action="rename-profile" data-id="${esc(p.id)}" aria-label="${esc(p.name)} 이름 바꾸기">${svg(P.pencil, 16)}</button>
        ${p.id !== 'main' && p.id !== cur ? `<button class="icon-btn plain sm" data-action="remove-profile" data-id="${esc(p.id)}" aria-label="${esc(p.name)} 목록에서 빼기">${svg(P.close, 16)}</button>` : '<span></span>'}
      </li>`,
      )
      .join('')}</ul>
    <div class="field"><label for="pf-new">사용자 추가</label>
      <div class="add-row"><input id="pf-new" class="input" maxlength="12" placeholder="이름 (예: 해진, 민수)" enterkeyhint="done"><button type="button" class="btn" data-action="add-profile">추가</button></div>
    </div>
    <p class="hint">기록·예산·인스타 카드는 사람마다 따로예요. 동기화 토큰은 기기에 한 번만 넣으면 모든 사용자에게 쓰여요.</p>
    ${currentView() === 'settings' ? '' : `<button type="button" class="btn block ghost" data-action="goto-settings">${svg(P.gear, 18)}설정</button>`}
  </div>`);
}

sheet.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'td-item' && !e.isComposing) {
    e.preventDefault();
    return addTodoItems();
  }
  if (e.key === 'Enter' && e.target.id === 'pf-new' && !e.isComposing) {
    e.preventDefault();
    return $('[data-action="add-profile"]', sheet).click();
  }
  // 입력칸에서 Enter(키보드 '완료')를 눌러도 기록이 저장되지 않게 해요. 저장은 '저장하기' 버튼으로만.
  const el = e.target;
  if (e.key !== 'Enter' || e.isComposing || el.tagName !== 'INPUT' || ['checkbox', 'radio', 'button', 'submit', 'file'].includes(el.type)) return;
  e.preventDefault();
  const first = el.id === 'dish-search' ? $('#dish-results .pick', sheet) : el.id === 'ing-search' ? $('#pick-list .pick', sheet) : null;
  if (first) first.click();
  else el.blur();
});

// ---------- 이벤트 ----------
sheet.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!F) return;
  if (F.kind === 'meal') saveMeal();
  else if (F.kind === 'batch') saveBatch();
  else if (F.kind === 'workout') saveWorkout();
  else if (F.kind === 'todo') saveTodo();
  else if (F.kind === 'request') saveRequest();
  else if (F.kind === 'stock') saveStock();
  else savePurchase();
});

function refreshForm() {
  if (!F) return;
  if (F.kind === 'meal') refreshMeal();
  else if (F.kind === 'request') refreshRequest();
  else if (F.kind === 'batch') refreshBatch();
  else if (F.kind === 'workout') refreshWorkout();
  else if (F.kind === 'todo') refreshTodo();
  else if (F.kind === 'stock') return;
  else refreshPurchase();
}

sheet.addEventListener('input', (e) => {
  if (!F) return;
  const el = e.target;
  if (el.dataset.ing) {
    const it = F.d.ingredients[Number(el.closest('.ing').dataset.i)];
    const row = el.closest('.ing');
    if (el.dataset.ing === 'name') {
      it.name = el.value;
      // 목록(datalist)에서 고르면 inputType이 없거나 'insertReplacementText'예요. 한 글자씩 칠 때는 채우지 않아요.
      const picked = !e.inputType || e.inputType === 'insertReplacementText';
      const hit = picked && T.purchasedItems().find((x) => x.name === el.value.trim());
      if (hit && !Number(it.price)) {
        // 목록에서 고른 이름이면 가격·용량을 채우고 줄을 다시 그려요
        Object.assign(it, { price: hit.price, size: hit.size });
        const i = Number(row.dataset.i);
        renderIngList();
        $(`#ing-list .ing[data-i="${i}"] [data-ing="name"]`, sheet).focus();
        return refreshForm();
      }
    } else if (el.dataset.ing === 'price') it.price = num(el.value);
    else if (el.dataset.ing === 'used') {
      it.used = dec(el.value) || '';
      if (it.used) it.portion = 1; // 숫자로 적으면 예전 비율(1/2 등)은 쓰지 않아요
    } else if (el.dataset.ing === 'size') it.size = el.value.trim();
    else it.portion = Number(el.value);
    const sl = row.querySelector('.ing-size');
    if (sl && el.dataset.ing !== 'size') sl.hidden = !!T.parseSize(it.size) || !Number(it.used);
    const c = row.querySelector('[data-cost]');
    if (c) c.textContent = ingCostText(it);
    return refreshForm();
  }
  if (el.id === 'ing-search') return renderPickList();
  if (el.id === 'dish-search') return renderDishResults();
  if (el.dataset.nm) {
    const m = { ...(F.d.nutrManual || {}) };
    m[el.dataset.nm] = el.value === '' ? '' : dec(el.value) || 0;
    F.d.nutrManual = m;
    return renderNutr();
  }
  if (el.dataset.bm) {
    const m = { ...(F.d.nutrManual || {}) };
    m[el.dataset.bm] = el.value === '' ? '' : dec(el.value) || 0;
    F.d.nutrManual = m;
    return refreshBatch();
  }
  if (el.dataset.fn) {
    F.foodNew[el.dataset.fn] = el.value === '' ? '' : dec(el.value) || 0;
    return;
  }
  if (el.dataset.item) {
    const row = el.closest('.item-row');
    const it = F.d.items[Number(row.dataset.i)];
    if (el.dataset.item === 'name') it.name = el.value;
    else if (el.dataset.item === 'size') it.size = el.value;
    else it.price = num(el.value);
    row.querySelector('[data-unit]').textContent = T.unitPrice(it.price, it.size);
    return refreshForm();
  }
  const f = el.dataset.f;
  if (!f || f === 'photo' || f === 'scan') return;
  if (f === 'cost' || f === 'amount') {
    F.d[f] = num(el.value);
    if (f === 'amount') F.amountTouched = true;
  } else if (f === 'inCard') F.d.inCard = el.checked;
  else if (f === 'saveTpl') return (F.saveTpl = el.checked);
  else if (f === 'servings') F.d.servings = num(el.value);
  else if (f === 'min') F.d.min = num(el.value);
  else if (f === 'doneAt') {
    const v = PL.fromLocalInput(el.value);
    if (v) F.d.doneAt = Math.min(v, Date.now()); // 앞으로의 시각은 적지 않아요
  }
  else if (f === 'wkcal') {
    F.d.kcalManual = el.value.trim() !== '';
    F.d.kcal = num(el.value);
  } else F.d[f] = el.value;
  if (f === 'time' && F.kind === 'meal') {
    F.timeAuto = false;
    const g = T.mealFromTime(el.value);
    if (g && !F.mealPicked) F.d.meal = g;
  }
  if (f === 'menu' && F.kind === 'meal') {
    clearTimeout(F.autoTimer);
    F.autoTimer = setTimeout(() => applyAutoDishes(), 500);
  }
  refreshForm();
});

// 캡처 이미지에서 품목·금액·구매처·날짜를 읽어 폼에 채웁니다. 저장 전에 직접 확인·수정할 수 있어요.
// 여러 장은 차례로 읽고, 겹쳐 찍힌 같은 품목(같은 이름·같은 가격)은 한 번만 넣어요.
function queueScan(files) {
  if (!F || F.kind !== 'purchase') return;
  F.scans = F.scans || [];
  const form = F;
  for (const file of files) {
    const entry = { url: URL.createObjectURL(file), state: 'wait', n: 0 };
    F.scans.push(entry);
    F.scanChain = (F.scanChain || Promise.resolve()).then(() => (F === form ? scanOne(file, entry) : null));
  }
  renderScans();
}

function renderScans() {
  const box = $('#scan-thumbs', sheet);
  if (!box || !F || !F.scans) return;
  const label = { wait: '대기', run: '읽는 중', done: '', fail: '실패' };
  box.innerHTML = F.scans
    .map(
      (s, i) =>
        `<span class="scan-thumb ${s.state}" style="background-image:url('${s.url}')" aria-label="캡처 ${i + 1}: ${
          s.state === 'done' ? `품목 ${s.n}개` : label[s.state]
        }"><b>${s.state === 'done' ? `${s.n}개` : label[s.state]}</b></span>`,
    )
    .join('');
}

const sameItem = (a, b) => {
  const k = (x) => String(x.name || '').replace(/\s+/g, '');
  if (Number(a.price) !== Number(b.price)) return false;
  const x = k(a);
  const y = k(b);
  if (!x || !y) return false;
  if (x === y || x.includes(y) || y.includes(x)) return true;
  // 글자 한두 개를 다르게 읽은 경우(줄기째/출기째)도 같은 품목으로 봐요
  const grams = (t) => new Set([...t].slice(1).map((c, i) => t[i] + c));
  const gx = grams(x);
  const gy = grams(y);
  let same = 0;
  gx.forEach((g) => gy.has(g) && same++);
  return (2 * same) / (gx.size + gy.size) >= 0.7;
};

async function scanOne(file, entry) {
  const form = F;
  const status = (msg) => {
    const el = $('#scan-status', sheet);
    if (el && F === form) el.textContent = msg;
  };
  const idx = F.scans.indexOf(entry) + 1;
  const pre = F.scans.length > 1 ? `${idx}/${F.scans.length}장 · ` : '';
  entry.state = 'run';
  renderScans();
  try {
    const { readImage, parseReceipt } = await import('./ocr.js');
    const text = await readImage(file, (p, msg) => status(`${pre}${msg} ${Math.round(p * 100)}%`));
    if (F !== form) return;
    const r = parseReceipt(text);
    let dup = 0;
    for (const it of r.items) {
      const item = { name: it.name, size: it.size || '', price: it.price, ...(it.full && it.full !== it.name ? { full: it.full } : {}) };
      if (F.d.items.some((x) => sameItem(x, item))) dup++;
      else F.d.items.push(item);
    }
    entry.n = r.items.length - dup;
    entry.total = r.total || 0;
    entry.state = 'done';
    if (r.store && !(F.d.store || '').trim()) {
      F.d.store = r.store;
      $('#p-store', sheet).value = r.store;
    }
    if (r.date && r.date <= T.today() && F.isNew) {
      F.d.date = r.date;
      $('#f-date', sheet).value = r.date;
    }
    // 읽은 캡처 모두에 결제 금액이 있으면 그 합을, 아니면 품목 합계를 결제 금액으로 씁니다
    const done = F.scans.filter((s) => s.state === 'done');
    if (done.every((s) => s.total)) {
      F.d.amount = T.sum(done, (s) => s.total);
      F.amountTouched = true;
      F.amountFromScan = true;
    } else if (F.amountFromScan) {
      F.amountTouched = false;
      F.amountFromScan = false;
    }
    renderItemList();
    refreshPurchase();
    const added = T.sum(done, (s) => s.n);
    status(
      added
        ? `품목 ${added}개를 읽었어요${dup ? ` (겹친 품목 ${dup}개는 뺐어요)` : ''}. 잘못 읽은 글자나 금액은 저장 전에 고쳐 주세요.`
        : r.total
          ? '품목은 못 찾았고 결제 금액만 읽었어요.'
          : '읽어 낸 품목이 없어요. 글자가 크게 보이게 캡처해서 다시 해 보거나 직접 입력해 주세요.',
    );
  } catch (err) {
    entry.state = 'fail';
    status(err.message || '이미지를 읽지 못했어요');
  } finally {
    if (F === form) renderScans();
  }
}

const imageFiles = (items) =>
  [...(items || [])]
    .filter((i) => i.kind === 'file' && i.type.startsWith('image/'))
    .map((i) => i.getAsFile())
    .filter(Boolean);

async function pasteFromClipboard() {
  if (!navigator.clipboard || !navigator.clipboard.read) return toast('이 브라우저는 붙여넣기 버튼을 지원하지 않아요. 사진 고르기를 이용해 주세요');
  try {
    const files = [];
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) => t.startsWith('image/'));
      if (type) files.push(new File([await item.getType(type)], `paste.${type.split('/')[1]}`, { type }));
    }
    if (!files.length) return toast('복사해 둔 이미지가 없어요');
    queueScan(files);
  } catch {
    toast('붙여넣기를 허용하지 않아서 이미지를 가져오지 못했어요');
  }
}

// ⌘/Ctrl+V로 이미지를 붙여넣으면 장보기 기록을 열고 바로 읽어요
document.addEventListener('paste', (e) => {
  const files = imageFiles(e.clipboardData && e.clipboardData.items);
  if (!files.length) return;
  if (sheet.open && (!F || F.kind !== 'purchase')) return;
  e.preventDefault();
  if (!sheet.open) openPurchase();
  queueScan(files);
});

// 메모 앱에서 줄마다 적은 목록을 붙여 넣으면 줄마다 하나씩 넣어요 (한 줄 입력칸은 줄바꿈을 지워 버려서)
sheet.addEventListener('paste', (e) => {
  if (e.target.id !== 'td-item' || !F || F.kind !== 'todo') return;
  const text = e.clipboardData && e.clipboardData.getData('text');
  if (!text || !/\n/.test(text)) return;
  e.preventDefault();
  addTodoItems(`${e.target.value}\n${text}`);
});

sheet.addEventListener('change', async (e) => {
  const el = e.target;
  // 재료 이름을 다 적고 나가면, 산 적 있는 품목과 이름이 같을 때 가격·용량을 채워요
  if (el.dataset.ing === 'name' && F && el.closest('.ing')) {
    const it = F.d.ingredients[Number(el.closest('.ing').dataset.i)];
    const hit = it && T.purchasedItems().find((x) => x.name === el.value.trim());
    if (hit && !Number(it.price)) {
      Object.assign(it, { price: hit.price, size: hit.size });
      renderIngList();
      refreshForm();
    }
    return;
  }
  if (el.dataset.lotExp !== undefined) {
    setLotField(el.dataset.pid, el.dataset.i, { exp: el.value });
    return toast('유통기한을 적었어요');
  }
  if (el.dataset.f === 'menu' && F && F.kind === 'meal') {
    clearTimeout(F.autoTimer);
    return applyAutoDishes();
  }
  if (el.dataset.ing === 'size' && F) {
    // 산 용량을 다 적으면 줄을 다시 그려 단위(g·개)와 재료비를 맞춰요
    renderIngList();
    return refreshForm();
  }
  if (el.dataset.f === 'scan') {
    const files = [...(el.files || [])];
    el.value = '';
    if (files.length && F && F.kind === 'purchase') queueScan(files);
    return;
  }
  if (el.dataset.f === 'photo' && el.files && el.files[0]) {
    const form = F;
    try {
      const blob = await S.resizeImage(el.files[0]);
      if (!F || F !== form) return;
      if (F.photoURL) URL.revokeObjectURL(F.photoURL);
      F.photoURL = null;
      F.photoBlob = blob;
      F.photoRemoved = false;
      refreshForm();
    } catch {
      toast('사진을 불러오지 못했어요');
    }
    el.value = '';
  } else if (el.getAttribute('inputmode') === 'numeric') {
    el.value = fmt(num(el.value));
  }
});

document.addEventListener('click', async (e) => {
  const groupBtn = e.target.closest('[data-group]');
  if (groupBtn && F && sheet.contains(groupBtn)) {
    if (F.kind === 'meal' && groupBtn.dataset.group === 'type' && (F.d.type === 'home') !== (groupBtn.dataset.val === 'home')) F.d.cost = 0;
    F.d[groupBtn.dataset.group] = groupBtn.dataset.val;
    if (F.kind === 'meal' && groupBtn.dataset.group === 'meal') {
      F.mealPicked = true;
      // 자동으로 채운 지금 시각이 고른 끼니와 안 맞으면 비워요
      if (F.timeAuto && T.mealFromTime(F.d.time) !== F.d.meal) {
        F.d.time = '';
        F.timeAuto = false;
        const ti = $('#f-time', sheet);
        if (ti) ti.value = '';
      }
    }
    refreshForm();
    if (F.kind === 'meal' && groupBtn.dataset.group === 'type') applyAutoDishes();
    return;
  }
  const btn = e.target.closest('[data-action]');
  if (!btn || btn.disabled) return;
  const a = btn.dataset.action;
  const n = Number(btn.dataset.n);
  switch (a) {
    case 'td-day': {
      // 요일을 여러 개 고를 수 있어요 (마지막 하나는 끄지 않아요)
      const v = Number(btn.dataset.d);
      const cur = (F.d.days || []).map(Number);
      const next = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
      if (!next.length) return toast('요일을 하나 이상 골라 주세요');
      F.d.days = next.sort((x, y) => x - y);
      return refreshTodo();
    }
    case 'add-meal':
      return openMeal(null, { meal: btn.dataset.meal || '' });
    case 'edit-meal':
      return openMeal(btn.dataset.id);
    case 'add-purchase':
      return openPurchase();
    case 'add-stock':
      return openStock();
    case 'edit-stock':
      return openStock(btn.dataset.id);
    case 'add-workout':
      return openWorkout();
    case 'edit-workout':
      return openWorkout(btn.dataset.id);
    case 'use-recent-wk': {
      const w = F.recent[Number(btn.dataset.i)];
      if (!w) return;
      Object.assign(F.d, { kind: w.kind, name: w.name || '', min: w.min, level: String(w.level || 2), km: w.km || '', kcalManual: false, kcal: 0 });
      $('#w-min', sheet).value = F.d.min;
      $('#w-name', sheet).value = F.d.name;
      $('#w-km', sheet).value = F.d.km;
      $('#w-kcal', sheet).value = '';
      return refreshWorkout();
    }
    case 'wk-min':
    case 'wk-set-min':
      F.d.min = Math.max(0, (a === 'wk-min' ? num(F.d.min) : 0) + n);
      $('#w-min', sheet).value = F.d.min || '';
      return refreshWorkout();
    case 'auto-off':
      F.autoOff = true;
      F.d.dishes = (F.d.dishes || []).filter((x) => !x.auto);
      return renderNutr();
    case 'dish-add': {
      const name = btn.dataset.name;
      if (!F.d.dishes.some((x) => x.name === name)) {
        if (btn.dataset.kind === 'ing') {
          const food = N.findFood(name);
          if (food) F.d.dishes.push({ name, ing: true, ...N.defaultPortion(food) });
        } else F.d.dishes.push({ name, amt: 1 });
      }
      const sInp = $('#dish-search', sheet);
      sInp.value = '';
      $('#dish-results', sheet).hidden = true;
      return renderNutr();
    }
    case 'dish-amt': {
      const i = Number(btn.closest('.dish-row').dataset.i);
      const x = F.d.dishes[i];
      if (x.ing) F.d.dishes[i] = N.stepExtra(x, n > 0 ? 1 : -1);
      else x.amt = N.stepDishAmt(x.amt, n);
      delete F.d.dishes[i].auto;
      return renderNutr();
    }
    case 'dish-del': {
      const [gone] = F.d.dishes.splice(Number(btn.closest('.dish-row').dataset.i), 1);
      if (gone && gone.auto) F.autoOff = true;
      return renderNutr();
    }
    case 'food-new': {
      const sz = T.parseSize(btn.dataset.size);
      const old = S.foods().find((x) => x.name === btn.dataset.name);
      F.foodNew = old ? { ...old } : { name: btn.dataset.name, per: sz && sz.kind === 'ea' ? 'ea' : '100g', kcal: '', c: '', p: '', f: '' };
      F.foodNew.addAfter = btn.dataset.add === '1';
      if (btn.dataset.add === '1') {
        $('#dish-search', sheet).value = '';
        $('#dish-results', sheet).hidden = true;
      }
      return renderFoodNew();
    }
    case 'food-online': {
      const x = F.foodNew;
      const box = $('#online-results', sheet);
      if (!x || !box) return;
      box.hidden = false;
      box.innerHTML = '<li class="hint empty">찾는 중…</li>';
      try {
        const list = await N.searchOnline(x.name);
        F.online = list;
        box.innerHTML = list.length
          ? list
              .map(
                (o, i) => `<li><button type="button" class="pick" data-action="food-online-pick" data-i="${i}"><span class="nm">${esc(o.name)}${o.brand ? ` <small>${esc(o.brand)}</small>` : ''}</span><small>100g당</small><span class="num">${fmt(o.kcal)}kcal</span></button></li>`,
              )
              .join('')
          : '<li class="hint empty">온라인에서도 못 찾았어요. 영어 이름으로 찾거나 직접 적어 주세요.</li>';
      } catch (err) {
        box.innerHTML = `<li class="hint empty">${esc(err.message || '온라인 검색에 실패했어요')}. 인터넷 연결을 확인해 주세요.</li>`;
      }
      return;
    }
    case 'food-online-pick': {
      const o = F.online && F.online[Number(btn.dataset.i)];
      if (!o || !F.foodNew) return;
      Object.assign(F.foodNew, { per: '100g', kcal: o.kcal, c: o.c, p: o.p, f: o.f });
      renderFoodNew();
      return toast('100g당 값으로 채웠어요. 확인하고 저장해 주세요');
    }
    case 'food-per':
      F.foodNew.per = btn.dataset.val;
      return $$('[data-action="food-per"]', sheet).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.val === F.foodNew.per)));
    case 'food-cancel':
      F.foodNew = null;
      return renderFoodNew();
    case 'food-save': {
      const x = F.foodNew;
      if (!x || !(Number(x.kcal) > 0)) return toast('열량(kcal)을 적어 주세요');
      const old = S.foods().find((f) => f.name === x.name);
      S.upsert('foods', { ...(old ? { id: old.id, createdAt: old.createdAt } : {}), name: x.name, per: x.per, kcal: Number(x.kcal), c: Number(x.c) || 0, p: Number(x.p) || 0, f: Number(x.f) || 0 });
      // 찾기에서 바로 적은 거면 이 끼니에도 더해요
      if (x.addAfter && F.d.dishes && !F.d.dishes.some((y) => y.name === x.name)) F.d.dishes.push({ name: x.name, ing: true, ...(x.per === 'ea' ? { n: 1 } : { g: 100 }) });
      F.foodNew = null;
      renderFoodNew();
      refreshForm();
      return toast(`${x.name} 영양 정보를 저장했어요`);
    }
    case 'del-food': {
      const x = S.foods().find((f) => f.id === btn.dataset.id);
      if (!x) return;
      return removeWithUndo('foods', x.id, `'${x.name}' 영양 정보를 지웠어요`);
    }
    case 'set-body': {
      S.setPref('body', { ...N.body(), [btn.dataset.k]: btn.dataset.val });
      return;
    }
    case 'set-target': {
      S.setPref('target', { ...N.targetPref(), [btn.dataset.k]: btn.dataset.val });
      return;
    }
    case 'nutr-backfill': {
      let n = 0;
      for (const m of S.meals()) {
        if (m.nutrSrc === 'manual') continue;
        const r = N.mealNutr(m);
        if (r.n && JSON.stringify(r.n) !== JSON.stringify(m.nutr || null)) {
          S.upsert('meals', { ...m, nutr: r.n, nutrSrc: r.src });
          n++;
        }
      }
      return toast(n ? `${n}개 끼니의 영양을 계산했어요` : '새로 계산할 끼니가 없어요');
    }
    case 'edit-purchase': {
      const p = S.getPurchase(btn.dataset.id);
      return p && p.stock ? openStock(p.id) : openPurchase(btn.dataset.id);
    }
    case 'close':
      return closeSheet();
    case 'day':
      state.date = T.addDays(state.date, n);
      if (state.date > T.today()) state.date = T.today();
      return render();
    case 'today':
      state.date = T.today();
      return render();
    case 'goto-day':
      state.date = btn.dataset.date;
      if (currentView() !== 'home') location.hash = '#home';
      return render();
    case 'month':
      state.month = T.addMonths(state.month, n);
      return render();
    case 'week':
      state.week = T.addDays(state.week, n * 7);
      return render();
    case 'filter':
      state.filter = btn.dataset.val;
      return render();
    case 'rate':
      F.d.rating = F.d.rating === n ? 0 : n;
      return refreshForm();
    case 'remove-photo':
      F.photoBlob = null;
      F.photoRemoved = true;
      return refreshForm();
    case 'add-ing':
      toggleIngPicker(true);
      return $('#pick-list', sheet).scrollIntoView({ block: 'nearest' });
    case 'ing-picker-close':
      return toggleIngPicker(false);
    case 'pick-ing': {
      const x = F.pickItems[Number(btn.dataset.k)];
      if (!x) return;
      const i = F.d.ingredients.findIndex((g) => (g.name || '').trim() === x.name && (g.size || '') === x.size);
      if (i >= 0) F.d.ingredients.splice(i, 1);
      else F.d.ingredients.push({ name: x.name, size: x.size, price: x.price, portion: 1, used: '' });
      renderIngList();
      renderPickList();
      return refreshForm();
    }
    case 'ing-manual':
      toggleIngPicker(false);
      F.d.ingredients.push({ name: '', price: 0, portion: 1 });
      renderIngList();
      refreshForm();
      return $$('#ing-list [data-ing="name"]', sheet).pop().focus();
    case 'del-ing':
      F.d.ingredients.splice(Number(btn.closest('.ing').dataset.i), 1);
      renderIngList();
      return refreshForm();
    case 'add-item':
      F.d.items.push({ name: '', size: '', price: 0 });
      renderItemList();
      refreshForm();
      return $$('#item-list [data-item="name"]', sheet).pop().focus();
    case 'paste-scan':
      return pasteFromClipboard();
    case 'profiles':
      return openProfiles();
    case 'use-profile': {
      const id = btn.dataset.id;
      if (id === S.activeId()) return closeSheet();
      closeSheet();
      await Sync.flush();
      S.switchProfile(id);
      state.date = T.today();
      state.month = T.today().slice(0, 7);
      Sync.sync().catch(() => {});
      return toast(`${S.activeProfile().name} 님으로 바꿨어요`);
    }
    case 'add-profile': {
      const input = $('#pf-new', sheet);
      const name = input.value.trim();
      if (!name) return input.focus();
      if (S.profiles().some((x) => x.name === name)) return toast('같은 이름의 사용자가 있어요');
      S.addProfile(name);
      Sync.schedule(500);
      return openProfiles();
    }
    case 'rename-profile': {
      const p = S.profiles().find((x) => x.id === btn.dataset.id);
      const name = p && prompt('새 이름', p.name);
      if (!name || !name.trim()) return;
      S.renameProfile(p.id, name);
      Sync.schedule(500);
      return openProfiles();
    }
    case 'remove-profile': {
      const p = S.profiles().find((x) => x.id === btn.dataset.id);
      if (!p || !confirm(`${p.name} 님을 목록에서 뺄까요? 이 기기에 있는 ${p.name} 님의 기록은 지워지고, 동기화 저장소에 올라간 기록 파일은 남아 있어요.`)) return;
      S.removeProfile(p.id);
      Sync.schedule(500);
      return openProfiles();
    }
    case 'tab-move': {
      S.setSettings({ ordersOrder: PL.moveKey(orderTabs().map(([k]) => k), btn.dataset.k, n) });
      render();
      // 다시 그린 뒤에도 같은 버튼에 포커스를 둬서 연달아 옮길 수 있게 해요
      const again = $(`[data-action="tab-move"][data-k="${btn.dataset.k}"][data-n="${n}"]`);
      if (again && !again.disabled) again.focus();
      return;
    }
    case 'tab-order-reset':
      S.setSettings({ ordersOrder: undefined }); // 저장할 때 빠져요
      return render();
    case 'set-design':
      S.setSettings({ design: btn.dataset.val });
      applyDesign();
      render();
      return toast(`${(DS.DESIGNS.find(([k]) => k === btn.dataset.val) || DS.DESIGNS[0])[1]}(으)로 바꿨어요`);
    case 'repeat-ok': {
      const t = T.today();
      const seen = Object.fromEntries(Object.entries(S.getSettings().repeatSeen || {}).filter(([, d]) => d >= T.addDays(t, -2)));
      S.setSettings({ repeatSeen: { ...seen, [btn.dataset.menu]: t } });
      return render();
    }
    case 'repeat-menu': {
      const m = (state.missed || [])[Number(btn.dataset.i)];
      if (!m) return;
      state.date = T.today();
      openMeal(null, { menu: m.menu, type: m.type });
      applyAutoDishes();
      return refreshForm();
    }
    case 'slot-batch': {
      // 빈 끼니 칸에서 만들어 둔 음식 한 끼를 바로 기록해요 (되돌리기 가능)
      const b = S.getBatch(btn.dataset.id);
      if (!b || b.closed) return;
      const meal = btn.dataset.meal;
      const now = DS.nowTime();
      const d = {
        date: T.today(),
        meal,
        ...(T.mealFromTime(now) === meal ? { time: now } : {}),
        type: 'home',
        menu: b.menu,
        batchId: b.id,
        ingredients: [],
        cost: Math.round(T.batchInfo(b).per),
        rating: 0,
        memo: '',
      };
      const nr = N.mealNutr(d);
      if (nr.n) Object.assign(d, { nutr: nr.n, nutrSrc: nr.src });
      const saved = S.upsert('meals', d);
      settleBatch(b.id);
      const left = T.batchInfo(S.getBatch(b.id)).left;
      return undoToast(`${meal}: '${b.menu}' 한 끼 기록 · ${left ? `남은 ${left}끼` : '다 먹었어요'}`, () => {
        S.remove('meals', saved.id);
        settleBatch(b.id);
        toast('되돌렸어요');
      });
    }
    case 'slot-fav':
    case 'quick-meal': {
      // 빠른 기록: 자주 먹은 끼니를 바로 저장해요 (되돌리기 가능). 빈 끼니 칸에서 누르면 그 끼니로.
      const fromSlot = a === 'slot-fav';
      const src = ((fromSlot ? state.slotFav : state.quick) || [])[Number(btn.dataset.i)];
      if (!src) return;
      const meal = fromSlot ? btn.dataset.meal : guessMeal();
      const now = DS.nowTime();
      const d = {
        date: fromSlot ? T.today() : state.date,
        meal,
        type: src.type,
        menu: src.menu,
        cost: Number(src.cost) || 0,
        ingredients: src.type === 'home' ? structuredClone(src.ingredients || []) : [],
        dishes: structuredClone(src.dishes || []),
        ...(src.nutrManual ? { nutrManual: { ...src.nutrManual } } : {}),
        ...((fromSlot ? T.mealFromTime(now) === meal : state.date === T.today()) ? { time: now } : {}),
        rating: 0,
        memo: '',
      };
      const nr = N.mealNutr(d);
      if (nr.n) Object.assign(d, { nutr: nr.n, nutrSrc: nr.src });
      const saved = S.upsert('meals', d);
      return undoToast(`${fromSlot ? `${meal}: ` : ''}'${src.menu}'을(를) 기록했어요`, () => {
        S.remove('meals', saved.id);
        toast('되돌렸어요');
      });
    }
    case 'goto-settings':
      closeSheet();
      location.hash = '#settings';
      return;
    case 'dock-fold':
      S.setSettings({ dockFolded: !S.getSettings().dockFolded });
      return render();
    case 'add-meal-menu':
      openMeal();
      return $('#f-menu', sheet)?.focus();
    case 'home-todo-fold':
      S.setSettings({ homeTodoFolded: !S.getSettings().homeTodoFolded });
      return render();
    case 'todo-filter':
      state.todoKind = btn.dataset.val || '';
      return render();
    case 'todo-fold-all': {
      const open = btn.dataset.val === '1';
      S.setSettings({ todoFold: Object.fromEntries(Object.keys(TODO_OPEN_DEFAULT).map((k) => [k, open])) });
      return render();
    }
    case 'goto-todo':
      e.preventDefault();
      state.ordersTab = 'todo';
      location.hash = '#orders';
      return render();
    case 'goto-pantry':
      state.ordersTab = 'pantry';
      location.hash = '#orders';
      return render();
    case 'use-batch':
      return useBatch(btn.dataset.id);
    case 'unuse-batch':
      delete F.d.batchId;
      F.d.cost = 0;
      return refreshMeal();
    case 'new-batch':
      if (F && F.kind === 'meal' && sheet.open && mealDirty() && !confirm('작성 중인 끼니 기록은 저장되지 않아요. 대량 조리 기록으로 넘어갈까요?')) return;
      return openBatch();
    case 'add-todo':
      return openTodo(null, { ...(btn.dataset.kind ? { kind: btn.dataset.kind } : {}), ...(btn.dataset.title ? { title: btn.dataset.title, date: T.today() } : {}) });
    case 'edit-todo':
      return openTodo(btn.dataset.id);
    case 'todo-done':
      return completeTodo(btn.dataset.id);
    case 'todo-undone': {
      const t = S.getTodo(btn.dataset.id);
      if (!t) return;
      // 매주 반복으로 만들어 둔 다음 할 일이 아직 안 끝났으면 함께 지워요 (같은 일이 두 개 생기지 않게)
      const next = t.nextId ? S.getTodo(t.nextId) : null;
      if (next && !next.done) S.remove('todos', next.id);
      const { nextId, ...rest } = t;
      S.upsert('todos', { ...rest, done: false, doneAt: '' });
      return;
    }
    case 'todo-batch': {
      // 밀프랩을 끝냈으면 대량 조리 기록으로 이어 가요. 저장하면 할 일도 끝낸 것으로 표시해요.
      const t = S.getTodo(btn.dataset.id);
      if (!t) return;
      // 밀프랩에 적은 재료로 대량 조리 재료를 채워요 (냉장고에 있는 건 가격·용량까지)
      const ings = Array.isArray(t.items) && t.items.length ? PL.prepIngredients(t.items) : [];
      return openBatch(null, { menu: prepMenu(t.title), kind: PL.batchKind({ menu: prepMenu(t.title) }), servings: Number(t.servings) || 4, memo: t.memo || '', ...(ings.length ? { ingredients: ings } : {}) }, t.id);
    }
    case 'todo-date':
      F.d.date = todoDate(btn.dataset.val);
      return refreshTodo();
    case 'open-requests':
      return openRequests();
    case 'req-done': {
      const r = S.requests().find((x) => x.id === btn.dataset.id);
      if (!r) return;
      S.upsert('requests', { ...r, done: !r.done });
      if (sheet.open && F && F.kind === 'request') $('#req-list', sheet).innerHTML = requestList();
      return;
    }
    case 'req-del': {
      const r = S.requests().find((x) => x.id === btn.dataset.id);
      if (!r) return;
      removeWithUndo('requests', r.id, '요청을 지웠어요');
      if (sheet.open && F && F.kind === 'request') $('#req-list', sheet).innerHTML = requestList();
      return;
    }
    case 'req-copy': {
      const open = S.requests().filter((x) => !x.done);
      if (!open.length) return toast('아직 안 된 요청이 없어요');
      const text = open.map((x, i) => `${i + 1}. [${reqLabel(x.type)}] ${x.text}`).join('\n');
      try {
        await navigator.clipboard.writeText(text);
        return toast(`요청 ${open.length}개를 복사했어요. Claude에게 붙여 넣어 주세요`);
      } catch {
        return toast('복사하지 못했어요. 길게 눌러 직접 복사해 주세요');
      }
    }
    case 'gap-shop': {
      const r = PL.addToShop(btn.dataset.val, T.today());
      if (r.dup) return toast(`${btn.dataset.val}은(는) 이미 ${dayTitle(r.todo)}에 있어요`);
      S.upsert('todos', r.todo);
      return toast(r.created ? `장보기 할 일을 만들고 ${btn.dataset.val}을(를) 넣었어요` : `'${r.todo.title}'에 ${btn.dataset.val}을(를) 넣었어요`);
    }
    case 'prep-shop': {
      // A 방식: 없는 재료를 장보기 목록에 한 번 복사해요
      const t = S.getTodo(btn.dataset.id);
      if (!t) return;
      const r = PL.prepToShop(t, T.today());
      if (!r.todo) return toast('없는 재료가 이미 장보기 목록에 있어요');
      const prev = r.created ? null : structuredClone(S.getTodo(r.todo.id));
      const saved = S.upsert('todos', r.todo);
      const where = r.created ? `${T.shortDay(saved.date)} 장보기를 만들어 ` : `'${saved.title}'에 `;
      return undoToast(`${where}${r.added.join('·')}을(를) 넣었어요`, () => {
        if (prev) S.upsert('todos', prev);
        else S.remove('todos', saved.id);
        toast('되돌렸어요');
      });
    }
    case 'td-item-add':
      return addTodoItems();
    case 'td-item-low':
      if (!dropDupes([btn.dataset.val]).length) return;
      F.d.items = PL.addItems(F.d.items, [btn.dataset.val]);
      // 밀프랩에서 온 재료는 어느 밀프랩인지 남겨 둬요 (B 방식 시험용)
      if (btn.dataset.from) F.d.items = F.d.items.map((it) => (it.name === btn.dataset.val && !it.from ? { ...it, from: btn.dataset.from } : it));
      return renderShopEdit();
    case 'ing-sug':
    case 'ing-sug-all': {
      const add = a === 'ing-sug-all' ? F.ingSug || [] : [(F.ingSug || [])[Number(btn.dataset.k)]].filter(Boolean);
      if (!add.length) return;
      F.d.ingredients = F.d.ingredients.filter((g) => String(g.name || '').trim() || Number(g.price)); // 빈 줄은 치우고
      for (const x of add) F.d.ingredients.push({ ...x });
      renderIngList();
      refreshForm();
      return a === 'ing-sug-all' ? toast(`지난번 재료 ${add.length}개를 넣었어요. 쓴 양을 확인해 주세요`) : undefined;
    }
    case 'ing-sug-off':
      F.ingSugOff = true;
      return renderIngSuggest();
    case 'batch-recipe': {
      // 지난번 재료를 그대로 넣되, 같은 품목을 다시 샀으면 최근 가격으로 바꿔요
      const r = F.batchRecipe;
      if (!r) return;
      const bought = T.purchasedItems();
      F.d.ingredients = r.ingredients.map((g) => {
        const now = bought.find((x) => x.name === g.name && (x.size || '') === (g.size || '') && x.price);
        return { name: g.name, size: g.size || '', price: now ? now.price : Number(g.price) || 0, portion: g.portion || 1, used: g.used || '' };
      });
      renderIngList();
      refreshBatch();
      return toast(`지난번 ${r.menu} 재료를 넣었어요. 쓴 양을 확인해 주세요`);
    }
    case 'td-recipe-all':
      if (!F.recipe) return;
      F.d.items = PL.addItems(F.d.items, F.recipe);
      return renderShopEdit();
    case 'td-toshop':
      F.toShop = btn.checked;
      return;
    case 'td-item-del':
      F.d.items = F.d.items.filter((_, i) => i !== Number(btn.dataset.i));
      return renderShopEdit();
    case 'shop-check': {
      const t = S.getTodo(btn.dataset.id);
      if (!t || t.done) return;
      const before = structuredClone(t);
      const next = PL.toggleItem(t, Number(btn.dataset.i));
      const pg = PL.shopProgress(next);
      S.upsert('todos', next);
      // 다 체크하면 할 일도 끝내요. 되돌리면 마지막 체크 전으로 돌아가요
      if (pg.total && pg.done === pg.total) {
        completeTodo(t.id, {}, true);
        const nx = S.getTodo(t.id)?.nextId;
        return undoToast('다 샀어요 · 할 일을 끝냈어요', () => {
          if (nx) S.remove('todos', nx);
          S.upsert('todos', before);
          toast('되돌렸어요');
        });
      }
      return;
    }
    case 'todo-shop': {
      // 장 본 것을 지출 기록으로 이어 가요. 체크한 것만 품목으로 채우고, 저장하면 할 일도 끝내요.
      const t = S.getTodo(btn.dataset.id);
      if (!t) return;
      const got = (t.items || []).filter((it) => it.done);
      return openPurchase(null, { title: t.title, items: got.map((it) => ({ name: it.name, size: '', price: 0 })) }, t.id);
    }
    case 'todo-idea': {
      const x = F.ideas && F.ideas[Number(btn.dataset.i)];
      if (!x) return;
      F.d.title = x.title;
      $('#td-title', sheet).value = x.title;
      return refreshTodo();
    }
    case 'td-serv':
      F.d.servings = Math.max(1, num(F.d.servings) + n);
      $('#td-serv', sheet).value = F.d.servings;
      return;
    case 'edit-batch':
      return openBatch(btn.dataset.id);
    case 'eat-batch': {
      const id = btn.dataset.id;
      openMeal();
      return useBatch(id);
    }
    case 'serv': {
      F.d.servings = Math.max(1, num(F.d.servings) + n);
      $('#b-serv', sheet).value = F.d.servings;
      return refreshBatch();
    }
    case 'batch-discard': {
      const b = S.getBatch(btn.dataset.id);
      if (!b) return;
      const info = T.batchInfo(b);
      if (!confirm(`${b.menu} 남은 ${info.left}끼를 버린 것으로 끝낼까요? 재료비는 실제로 먹은 ${info.eaten}끼에 나눠 계산돼요.`)) return;
      if (sheet.open) closeSheet();
      S.upsert('batches', { ...b, closed: 'discarded', closedAt: T.today() });
      settleBatch(b.id);
      return toast('끝냈어요');
    }
    case 'batch-reopen': {
      const b = S.getBatch(F.d.id);
      closeSheet();
      if (!b) return;
      const eaten = S.meals().filter((m) => m.batchId === b.id).length;
      S.upsert('batches', { ...b, closed: false, closedAt: '', servings: Math.max(Number(b.servings) || 1, eaten + 1) });
      settleBatch(b.id);
      return toast('다시 열었어요');
    }
    case 'orders-tab':
      return switchOrdersTab(btn.dataset.val);
    case 'lot-detail':
      return openLot(btn.dataset.pid, btn.dataset.i);
    case 'lot-cat': {
      setLotField(btn.dataset.pid, btn.dataset.i, { cat: btn.dataset.val });
      $$('[data-action="lot-cat"]', sheet).forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      return toast(`${N.groupLabel(btn.dataset.val)}(으)로 바꿨어요`);
    }
    case 'pantry-loc':
      state.pantryLoc = btn.dataset.val;
      return render();
    case 'lot-loc': {
      setLotField(btn.dataset.pid, btn.dataset.i, { loc: btn.dataset.val });
      $$('[data-action="lot-loc"]', sheet).forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      return toast(`${DS.LOCS.find(([k]) => k === btn.dataset.val)[1]}으로 옮겼어요`);
    }
    case 'pantry-pref': {
      S.setSettings({ pantry: { ...pantryPrefs(), [btn.dataset.k]: btn.dataset.val } });
      return render();
    }
    case 'pantry-done': {
      const p = S.getPurchase(btn.dataset.pid);
      const i = Number(btn.dataset.i);
      if (!p || !p.items || !p.items[i]) return;
      if (p.items[i].done) return toast('이미 다 쓴 것으로 표시했어요');
      // 재료 자세히 창에서 눌렀으면 창을 닫아요 (열린 채로 두면 한 번 더 눌러 되돌리기가 꼬여요)
      if (sheet.open && sheet.contains(btn)) closeSheet();
      const before = structuredClone(p);
      const items = p.items.map((it, k) => (k === i ? { ...it, done: true, doneAt: T.today() } : it));
      S.upsert('purchases', { ...p, items });
      return undoToast(`${p.items[i].name}을(를) 다 쓴 것으로 표시했어요`, () => {
        S.upsert('purchases', before);
        toast('되돌렸어요');
      });
    }
    case 'use-tpl': {
      const t = S.templates().find((x) => x.id === btn.dataset.id);
      if (!t || !F) return;
      // 재료 가격은 가장 최근에 산 가격으로 다시 채워요
      const latest = T.purchasedItems();
      F.d.menu = t.menu;
      F.d.type = t.type || 'home';
      F.d.ingredients = (t.ingredients || []).map((g) => {
        const hit = latest.find((x) => x.name === g.name && (x.size || '') === (g.size || '')) || latest.find((x) => x.name === g.name);
        return hit ? { ...g, price: hit.price, size: hit.size } : { ...g };
      });
      if (F.d.type !== 'home') F.d.cost = Number(t.cost) || 0;
      F.d.dishes = (t.dishes || []).map(({ auto, ...x }) => ({ ...x }));
      delete F.d.batchId; // 메뉴를 불러오면 대량 조리 한 끼가 아니라 그 메뉴 재료로 계산해요
      if (t.nutrManual && Number(t.nutrManual.kcal)) F.d.nutrManual = { ...t.nutrManual };
      else delete F.d.nutrManual;
      const nm = F.d.nutrManual;
      $$('[data-nm]', sheet).forEach((i) => (i.value = nm && nm[i.dataset.nm] !== undefined && nm[i.dataset.nm] !== '' ? String(nm[i.dataset.nm]) : ''));
      const det = $('#nutr-box details.nutr-manual', sheet) || $('details.nutr-manual', sheet);
      if (det && nm) det.open = true;
      F.tplUsed = true;
      clearTimeout(F.autoTimer);
      $('#f-menu', sheet).value = t.menu;
      renderIngList();
      refreshForm();
      return toast(`'${t.menu}'을(를) 불러왔어요`);
    }
    case 'del-tpl': {
      const t = S.templates().find((x) => x.id === btn.dataset.id);
      if (!t) return;
      return removeWithUndo('templates', t.id, `'${t.menu}'을(를) 뺐어요`);
    }
    case 'pick-store':
      F.d.store = (F.d.store || '').trim() === btn.dataset.val ? '' : btn.dataset.val;
      $('#p-store', sheet).value = F.d.store;
      return refreshPurchase();
    case 'del-item':
      F.d.items.splice(Number(btn.closest('.item-row').dataset.i), 1);
      renderItemList();
      return refreshForm();
    case 'delete': {
      const { kind, d } = F;
      const list = { meal: 'meals', batch: 'batches', workout: 'workouts', todo: 'todos' }[kind] || 'purchases';
      const batchId = kind === 'meal' ? (S.getMeal(d.id) || {}).batchId : null;
      if (kind === 'batch') {
        // 이 음식을 먹은 끼니가 있으면 알려 주고, 그 끼니는 원가·영양을 그대로 둔 채 연결만 풀어요
        const linked = S.meals().filter((m) => m.batchId === d.id);
        if (linked.length && !confirm(`이 음식을 먹은 끼니가 ${linked.length}개 있어요. 삭제해도 그 끼니의 원가와 영양은 그대로 남아요. 삭제할까요?`)) return;
        const before = linked.map((m) => structuredClone(m));
        closeSheet();
        return removeWithUndo(
          'batches',
          d.id,
          '삭제했어요',
          () =>
            linked.forEach(({ batchId: _b, ...m }) => {
              const keep = m.nutr && !(m.nutrManual && Number(m.nutrManual.kcal)) ? { nutrManual: { ...m.nutr }, nutrSrc: 'manual' } : {};
              S.upsert('meals', { ...m, ...keep });
            }),
          () => {
            before.forEach((m) => S.upsert('meals', m));
            settleBatch(d.id);
          },
        );
      }
      closeSheet();
      return removeWithUndo(list, d.id, '삭제했어요', () => batchId && settleBatch(batchId));
    }
    case 'card-save': {
      const file = await cardFile();
      download(file, file.name);
      return toast('이미지를 저장했어요');
    }
    case 'card-share': {
      const file = await cardFile();
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: '이번 주 식비 영수증' });
        } catch {}
      } else {
        toast('이 브라우저는 바로 공유를 지원하지 않아요. 이미지 저장을 이용해 주세요');
      }
      return;
    }
    case 'gh-connect': {
      const cfg = {
        owner: $('#g-owner').value.trim(),
        repo: $('#g-repo').value.trim(),
        branch: $('#g-branch').value.trim() || 'main',
        token: $('#g-token').value.trim(),
      };
      if (!cfg.owner || !cfg.repo || !cfg.token) return toast('계정 이름, 저장소 이름, 토큰을 모두 입력해 주세요');
      btn.disabled = true;
      try {
        const info = await Sync.testConnection(cfg);
        if (!info.canWrite) throw new Error('이 토큰으로는 저장소에 쓸 수 없어요');
        if (!info.private && !confirm('이 저장소는 공개 저장소예요. 기록과 사진을 누구나 볼 수 있게 돼요. 그래도 연결할까요?')) return;
        S.setSettings({ gh: cfg });
        await Sync.sync();
        toast('연결하고 동기화했어요');
      } catch (err) {
        toast(err.message || '연결하지 못했어요');
      } finally {
        btn.disabled = false;
        render();
      }
      return;
    }
    case 'gh-sync':
      try {
        await Sync.sync();
        toast('동기화했어요');
      } catch (err) {
        toast(err.message);
      }
      return render();
    case 'gh-disconnect': {
      const c = Sync.config();
      S.setSettings({ gh: { owner: c.owner, repo: c.repo, branch: c.branch } });
      toast('이 기기에서 연결을 해제했어요. 기록은 그대로 남아 있어요');
      return render();
    }
    case 'export-json': {
      const blob = new Blob([JSON.stringify(S.getData(), null, 1)], { type: 'application/json' });
      return download(blob, `food-ledger-backup-${T.today()}.json`);
    }
    case 'export-csv-meals': {
      const rows = [['날짜', '끼니', '유형', '메뉴', '금액', '재료', '별점', '메모', 'kcal', '탄수화물(g)', '단백질(g)', '지방(g)']];
      for (const m of [...S.meals()].sort((x, y) => (x.date < y.date ? -1 : 1)))
        rows.push([
          m.date,
          m.meal,
          TYPES[m.type]?.label || '',
          m.menu,
          m.cost || 0,
          (m.ingredients || []).map((i) => `${i.name}${i.used ? ` ${i.used}${sizeUnit(T.parseSize(i.size))}` : ''} ${Math.round(T.ingCost(i))}`).join(' / '),
          m.rating || '',
          m.memo,
          m.nutr ? m.nutr.kcal : '',
          m.nutr ? m.nutr.c : '',
          m.nutr ? m.nutr.p : '',
          m.nutr ? m.nutr.f : '',
        ]);
      return download(new Blob([csv(rows)], { type: 'text/csv' }), `food-ledger-meals-${T.today()}.csv`);
    }
    case 'export-csv-workouts': {
      const rows = [['날짜', '운동', '시간(분)', '강도', '거리(km)', '소모(kcal)', '메모']];
      for (const w of [...S.workouts()].sort((x, y) => (x.date < y.date ? -1 : 1)))
        rows.push([w.date, N.workoutName(w), w.min, N.LEVELS[(Number(w.level) || 2) - 1], w.km || '', N.burned(w) || '', w.memo || '']);
      return download(new Blob([csv(rows)], { type: 'text/csv' }), `food-ledger-workouts-${T.today()}.csv`);
    }
    case 'export-csv-spend': {
      const rows = [['날짜', '분류', '내용', '구매처', '금액', '출처']];
      for (const x of [...T.spendingEntries('')].reverse()) {
        const r = x.rec;
        rows.push([x.date, CATS[x.cat].label, x.kind === 'meal' ? r.menu : r.title, x.kind === 'meal' ? '' : r.store, x.amount, x.kind === 'meal' ? '끼니 기록' : '구매 기록']);
      }
      return download(new Blob([csv(rows)], { type: 'text/csv' }), `food-ledger-spending-${T.today()}.csv`);
    }
    case 'wipe': {
      const msg = Sync.isConfigured()
        ? '모든 기록을 삭제할까요? 동기화된 다른 기기에서도 지워지고 되돌릴 수 없어요.'
        : '이 기기의 모든 기록을 삭제할까요? 되돌릴 수 없어요.';
      if (!confirm(msg) || !confirm('정말 삭제할까요?')) return;
      const ids = S.meals().map((m) => m.photo).filter(Boolean);
      S.removeAll();
      await Promise.all(ids.map((id) => S.discardPhoto(id)));
      photoURLs.clear();
      return toast('모든 기록을 삭제했어요');
    }
  }
});

view.addEventListener('input', (e) => {
  if (e.target.dataset.search !== undefined) {
    state.q = e.target.value;
    clearTimeout(view._search);
    view._search = setTimeout(refreshSearch, 120);
    return;
  }
  const key = e.target.dataset.pref;
  if (!key) return;
  S.setPref(key, e.target.value, 'silent');
  clearTimeout(view._paint);
  view._paint = setTimeout(paintCard, 150);
});

view.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.dataset.batchSort !== undefined) {
    S.setSettings({ batchSort: el.value });
    return render();
  }
  if (el.dataset.pantrySort !== undefined) {
    S.setSettings({ pantry: { ...pantryPrefs(), sort: el.value } });
    return render();
  }
  if (el.dataset.body) {
    const k = el.dataset.body;
    const v = k === 'activity' ? Number(el.value) : dec(el.value) || '';
    S.setPref('body', { ...N.body(), [k]: v }, 'silent');
    return updateBodyHints();
  }
  if (el.dataset.target) {
    S.setPref('target', { ...N.targetPref(), kcal: num(el.value) || '' }, 'silent');
    updateBodyHints();
    return toast('목표를 저장했어요');
  }
  if (el.dataset.cardopt) {
    S.setPref('cardHealth', el.checked, 'silent');
    return paintCard();
  }
  if (el.dataset.setpref === 'budget') {
    S.setPref('budget', num(el.value));
    return toast('예산을 저장했어요');
  }
  if (el.dataset.change === 'import-json' && el.files && el.files[0]) {
    try {
      const obj = JSON.parse(await el.files[0].text());
      const changed = S.merge(obj, 'local');
      toast(changed ? '백업을 불러왔어요' : '새로 추가된 기록이 없어요');
    } catch {
      toast('백업 파일을 읽지 못했어요');
    }
    el.value = '';
  }
});

// 준비할 일 묶음을 접거나 펼치면 기억해 둬요
view.addEventListener(
  'toggle',
  (e) => {
    const d = e.target;
    if (d.matches && d.matches('details[data-keep]')) {
      const k = d.dataset.keep;
      if (keepOpen(k) !== d.open) {
        const ko = { ...(S.getSettings().keepOpen || {}) };
        if (d.open) ko[k] = true;
        else delete ko[k];
        S.setSettings({ keepOpen: ko });
      }
      return;
    }
    // 만들어 둔 음식 종류(밀프랩·반찬·국·찌개) 묶음
    if (d.matches && d.matches('details[data-bfold]')) {
      const k = d.dataset.bfold;
      if (batchFoldOpen(k) !== d.open) S.setSettings({ batchFold: { ...(S.getSettings().batchFold || {}), [k]: d.open } });
      return;
    }
    if (!d.matches || !d.matches('details[data-fold]')) return;
    const key = d.dataset.fold;
    if (isOpen(key) === d.open) return;
    S.setSettings({ todoFold: { ...todoFold(), [key]: d.open } });
    const all = $('[data-action="todo-fold-all"]');
    if (all) {
      const ds = $$('details[data-fold]', view);
      const allOpen = ds.every((x) => x.open);
      all.dataset.val = allOpen ? '0' : '1';
      all.textContent = allOpen ? '모두 접기' : '모두 펼치기';
    }
  },
  true,
);

// ---------- 내역 탭 넘기기 ----------
// 탭을 바꾸면 새 탭 내용이 넘긴 방향에서 살짝 밀려 들어와요
function switchOrdersTab(key, dir = 0) {
  const keys = orderTabs().map(([k]) => k);
  const now = curOrdersTab();
  if (!keys.includes(key) || key === now) return;
  if (!dir) dir = keys.indexOf(key) > keys.indexOf(now) ? 1 : -1;
  state.ordersTab = key;
  render();
  const body = $('#tab-body');
  if (body && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    body.classList.add(dir > 0 ? 'slide-from-right' : 'slide-from-left');
    body.addEventListener('animationend', () => body.classList.remove('slide-from-right', 'slide-from-left'), { once: true });
  }
  // 탭 줄이 화면 위로 지나갔으면 탭 줄이 보이게 올려 줘요
  const bar = $('.tabs3');
  if (bar && bar.getBoundingClientRect().top < 0) bar.scrollIntoView({ block: 'start' });
}

// 옆으로 밀기: 왼쪽으로 밀면 다음 탭, 오른쪽으로 밀면 이전 탭.
// 가로로 넘기는 줄(칩 목록·차트)이나 입력칸에서 시작했거나, 화면 가장자리(뒤로 가기 제스처)에서 시작하면 무시해요.
const NO_SWIPE = 'input, select, textarea, .scroll-line, .chart, .pantry-tools, [data-no-swipe]';
let swipe = null;
view.addEventListener(
  'touchstart',
  (e) => {
    swipe = null;
    if (currentView() !== 'orders' || e.touches.length !== 1 || sheet.open) return;
    const t = e.touches[0];
    if (t.clientX < 24 || t.clientX > window.innerWidth - 24) return;
    if (e.target.closest(NO_SWIPE)) return;
    swipe = { x: t.clientX, y: t.clientY, at: Date.now() };
  },
  { passive: true },
);
view.addEventListener(
  'touchend',
  (e) => {
    if (!swipe) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - swipe.x;
    const dy = t.clientY - swipe.y;
    const fast = Date.now() - swipe.at < 700;
    swipe = null;
    if (!fast || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const keys = orderTabs().map(([k]) => k);
    const i = Math.max(0, keys.indexOf(curOrdersTab()));
    const next = keys[i + (dx < 0 ? 1 : -1)];
    if (next) switchOrdersTab(next, dx < 0 ? 1 : -1);
  },
  { passive: true },
);
view.addEventListener('touchcancel', () => (swipe = null), { passive: true });

// 할 일 끌어서 옮기기: 손잡이를 누른 채 다른 묶음(오늘·내일·이번 주·나중에·날짜 없음) 위에 놓으면 날짜가 바뀌어요
let drag = null;
function dragOver(x, y) {
  const el = document.elementFromPoint(x, y);
  const g = el?.closest('.todo-group[data-drop]');
  const key = g ? g.dataset.drop : null;
  const z = g ? el.closest('[data-when-drop]') : null;
  const w = z ? z.dataset.whenDrop : null;
  if (key === drag.over && w === drag.overWhen) return;
  drag.box.querySelectorAll('.drop-over').forEach((x) => x.classList.remove('drop-over'));
  const moved = key !== drag.from || (w !== null && w !== drag.fromWhen);
  if (g && moved) (z || g).classList.add('drop-over');
  drag.over = key;
  drag.overWhen = w;
}
function dragScroll() {
  if (!drag) return;
  const edge = 90;
  const y = drag.y;
  const bottom = window.innerHeight - 150; // 아래 탭·빠른 기록 바에 가리지 않게
  const v = y < edge ? -Math.ceil((edge - y) / 6) : y > bottom ? Math.ceil((y - bottom) / 6) : 0;
  if (v) {
    window.scrollBy(0, v);
    dragOver(drag.x, drag.y);
  }
  drag.raf = requestAnimationFrame(dragScroll);
}
function endDrag(drop) {
  if (!drag) return;
  const d = drag;
  drag = null;
  cancelAnimationFrame(d.raf);
  d.ghost.remove();
  d.li.classList.remove('drag-src');
  d.box.classList.remove('dragging');
  d.box.querySelectorAll('.drop-over').forEach((el) => el.classList.remove('drop-over'));
  if (!drop || !d.over) return;
  const t = S.getTodo(d.id);
  if (!t) return;
  const date = d.over === d.from ? t.date || '' : PL.groupDate(d.over, T.today(), t.date || '');
  if (date === null) return;
  // 아침·언제든·저녁 자리에 놓으면 그때로 바꾸고, 다른 묶음에 놓으면 원래 때를 그대로 둬요
  const curWhen = t.when === 'am' || t.when === 'pm' ? t.when : '';
  const when = d.overWhen !== null && d.overWhen !== undefined ? d.overWhen : curWhen;
  if (date === (t.date || '') && when === curWhen) return;
  const before = structuredClone(t);
  const next = { ...t, date };
  if (when) next.when = when;
  else delete next.when;
  // 옮긴 묶음이 접혀 있으면 펼쳐서 바로 보이게 해요 (저장하면 바로 다시 그려서, 펼침 상태를 먼저 적어요)
  if (!isOpen(d.over)) S.setSettings({ todoFold: { ...todoFold(), [d.over]: true } });
  S.upsert('todos', next);
  const day = date ? (date === T.today() ? '오늘' : date === T.addDays(T.today(), 1) ? '내일' : T.shortDay(date)) : '날짜 없음';
  const label = when !== curWhen ? `${date === (t.date || '') ? '' : `${day} `}${PL.whenLabel(when) || '언제든'}` : day;
  undoToast(`${PL.withRo(label)} 옮겼어요`, () => {
    S.upsert('todos', before);
    toast('되돌렸어요');
  });
}
view.addEventListener('pointerdown', (e) => {
  const h = e.target.closest('.todo-drag');
  if (!h || e.button > 0 || drag) return;
  const li = h.closest('li.todo');
  const box = h.closest('.todo-groups');
  if (!li || !box) return;
  e.preventDefault();
  // 알림이 놓을 자리를 가리지 않게 닫아요
  clearTimeout(toastTimer);
  toastEl().classList.remove('show', 'has-undo');
  finishUndo();
  const r = li.getBoundingClientRect();
  const ghost = li.cloneNode(true);
  ghost.classList.add('todo-ghost');
  ghost.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px`;
  document.body.append(ghost);
  li.classList.add('drag-src');
  box.classList.add('dragging');
  const fromWhen = li.closest('[data-when-drop]')?.dataset.whenDrop ?? null;
  drag = { id: li.dataset.id, from: li.closest('.todo-group').dataset.fold, fromWhen, li, box, ghost, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, over: null, overWhen: null, raf: 0 };
  try {
    h.setPointerCapture(e.pointerId);
  } catch {}
  drag.raf = requestAnimationFrame(dragScroll);
});
view.addEventListener('pointermove', (e) => {
  if (!drag) return;
  drag.x = e.clientX;
  drag.y = e.clientY;
  drag.ghost.style.top = `${e.clientY - drag.dy}px`;
  dragOver(e.clientX, e.clientY);
});
view.addEventListener('pointerup', () => endDrag(true));
view.addEventListener('pointercancel', () => endDrag(false));
window.addEventListener('blur', () => endDrag(false));

// ---------- 데이터 변경 · 동기화 ----------
const FULL_MSG = '저장 공간이 가득 차 이 기기에 저장하지 못했어요. 설정 › 데이터에서 백업해 주세요.';
S.onChange((reason) => {
  if (reason === 'storage-full') {
    toast(Sync.isConfigured() ? `${FULL_MSG} (동기화 저장소에는 올라가요)` : FULL_MSG, 6000);
    return;
  }
  if (!['sync', 'switch', 'profiles', 'others'].includes(reason)) Sync.schedule();
  if (reason === 'switch') photoURLs.clear();
  if (reason !== 'silent') render();
  // 다른 기기에서 받아 온 예전 끼니도 지금 음식 목록으로 영양을 채워요
  if (reason === 'sync' || reason === 'switch') setTimeout(backfillMeals, 0);
});

/** 예전 끼니의 영양·열량을 지금 음식 표로 맞춰요 (새로 알게 된 음식은 채우고, 예전 표의 잘못된 짝은 고쳐요) */
function backfillMeals() {
  let n = 0;
  for (const m of S.meals()) {
    const patch = N.refreshMealNutr(m);
    if (!patch) continue;
    S.upsert('meals', { ...m, ...patch });
    n++;
  }
  if (n) toast(`예전 끼니 ${n}개의 영양·열량을 지금 음식 표로 다시 계산했어요`);
  return n;
}

let lastErr = '';
Sync.onStatus((st) => {
  const el = $('#sync-status');
  if (el) {
    el.textContent = syncStatusText();
    el.className = `sync-status ${st.state}`;
  }
  // 삭제 직후 '되돌리기' 알림이 떠 있으면 가리지 않아요 (실패 내용은 설정의 동기화 상태에 남아요)
  if (st.state === 'error' && st.message !== lastErr && !undoFn) toast(`동기화 실패: ${st.message}`);
  lastErr = st.state === 'error' ? st.message : '';
});

window.addEventListener('hashchange', () => {
  closeSheet();
  render();
  window.scrollTo(0, 0);
});

let lastToday = T.today();
function checkNewDay() {
  const t = T.today();
  if (t === lastToday) return false;
  if (state.date === lastToday) state.date = t;
  if (state.month === lastToday.slice(0, 7)) state.month = t.slice(0, 7);
  if (state.week === T.weekStart(lastToday)) state.week = T.weekStart(t);
  lastToday = t;
  if (state.date > t) state.date = t;
  return true;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (state.date > T.today()) state.date = T.today();
    if (checkNewDay() && !sheet.open) render();
    Sync.sync().catch(() => {});
  }
});
// 화면을 켜 둔 채 자정을 넘겨도 맞춰요 (입력 중이면 다시 그리지 않고 날짜만 바꿔 둬요)
setInterval(() => {
  if (document.visibilityState === 'visible' && checkNewDay() && !sheet.open) render();
}, 60000);

function applyDesign() {
  document.documentElement.dataset.design = DS.design();
}
applyDesign();
render();
backfillMeals();
if (S.storageStale())
  toast('기기 저장소를 열지 못해 예전 기록이 보일 수 있어요. 앱을 완전히 닫았다가 다시 열어 주세요. 지금 적는 기록은 다음에 합쳐져요.', 9000);
S.sweepPendingPhotos().finally(() => Sync.sync().catch(() => {}));
requestPersist();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const hadWorker = !!navigator.serviceWorker.controller; // 처음 설치할 때는 알리지 않아요
  navigator.serviceWorker
    .register('sw.js', { updateViaCache: 'none' })
    .then((reg) => {
      // 홈 화면 앱은 다시 열어도 새로 불러오지 않을 때가 있어서, 앱으로 돌아올 때마다 새 버전이 있는지 물어봐요
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    })
    .catch(() => {});
  let told = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadWorker || told) return;
    told = true;
    // 적던 내용이 있을 수 있어서 바로 새로 고치지 않고 물어봐요
    undoToast('새 버전이 있어요', () => location.reload(), null, '새로 고침', 20000);
  });
}
