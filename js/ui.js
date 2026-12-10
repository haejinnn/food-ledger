// 화면들이 함께 쓰는 도구: $ · esc · 아이콘 · 알림(되돌리기) · 사진 표시 · 화면 상태 · 열려 있는 폼(F)
import * as S from './store.js';
import * as T from './stats.js';
import * as Sync from './sync.js';
import { settleBatch } from './forms.js';

// ---------- 공통 도구 ----------
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const num = (v) => {
  const m = String(v ?? '').replace(/,/g, '').match(/\d+(?:\.\d+)?/);
  const n = m ? Math.round(parseFloat(m[0])) : 0;
  return Number.isFinite(n) ? n : 0;
};
// 소수까지 읽는 숫자 칸(영양 g, 몸무게, km 등): '1,200' → 1200, 빈칸·글자는 NaN
export const dec = (v) => {
  const m = String(v ?? '').replace(/,/g, '').match(/\d+(?:\.\d+)?|\.\d+/);
  return m ? parseFloat(m[0]) : NaN;
};
export const fmt = (n) => (Number(n) ? Math.round(Number(n)).toLocaleString('ko-KR') : '');
export const won = T.won;
export const safeId = (id) => /^[a-z0-9]+$/i.test(String(id || ''));

export const svg = (d, size = 22, sw = 1.8) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const P = {
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  inbox: '<path d="M4 5h16v11h-8l-5 4v-4H4z"/><path d="M8.5 9.5h7M8.5 12.5h4"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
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
export const SLOT_ICON = { 아침: 'sunrise', 점심: 'sun', 저녁: 'moon', 간식: 'cookie' };
export const STAR =
  '<svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" stroke="#C9A227" stroke-width="1.5" stroke-linejoin="round"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/></svg>';
export const CAT_ICON = { grocery: 'cart', delivery: 'bag', dineout: 'fork', cafe: 'cup', etc: 'tag' };
export const PORTIONS = [
  [1, '전부'],
  [0.5, '1/2'],
  [1 / 3, '1/3'],
  [0.25, '1/4'],
  [0.2, '1/5'],
  [0.1, '1/10'],
];

export let toastTimer;
export let undoFn = null; // 알림의 '되돌리기' 버튼을 누르면 실행할 일
export let undoExpire = null; // 되돌리지 않고 시간이 지나면 실행할 일 (사진 정리 등)
export function finishUndo() {
  const fn = undoExpire;
  undoFn = null;
  undoExpire = null;
  if (fn) fn();
}
export function toastEl() {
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
export function toast(msg, ms = 2600) {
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
export function undoToast(msg, onUndo, onExpire, label = '되돌리기', ms = 6000) {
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
export function removeWithUndo(kind, id, msg, after, onUndo) {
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

export function download(blob, name) {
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
export const photoURLs = new Map();
export async function photoURL(id) {
  if (!safeId(id)) return null;
  if (photoURLs.has(id)) return photoURLs.get(id);
  let blob = await S.getPhoto(id);
  if (!blob) blob = await Sync.fetchPhoto(id).catch(() => null);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  photoURLs.set(id, url);
  return url;
}
export function setBg(el, url) {
  el.style.backgroundImage = `url("${url}")`;
  el.classList.add('has');
}
export function hydrate(root) {
  $$('[data-photo]', root).forEach(async (el) => {
    const url = await photoURL(el.dataset.photo);
    if (url && el.dataset.photo) setBg(el, url);
  });
}

// ---------- 상태 & 라우팅 ----------
export const state = {
  date: T.today(),
  month: T.today().slice(0, 7),
  filter: 'all',
  todoKind: '', // 할 일 탭 종류 필터 ('' 전체)
  ordersTab: null, // 처음엔 첫 번째 탭
  week: T.weekStart(T.today()),
  q: '',
};
export const view = $('#view');
export const sheet = $('#sheet');
export const stepper = (action, label, prevLabel, nextLabel, nextDisabled) => `
  <div class="stepper">
    <button class="icon-btn plain" data-action="${action}" data-n="-1" aria-label="${prevLabel}">${svg(P.left, 18, 2)}</button>
    <span class="step-label">${label}</span>
    <button class="icon-btn plain" data-action="${action}" data-n="1" aria-label="${nextLabel}" ${nextDisabled ? 'disabled' : ''}>${svg(P.right, 18, 2)}</button>
  </div>`;

// 지금 쓰는 사람: 이름 첫 글자 동그라미. 누르면 사용자 바꾸기
export const PROFILE_COLORS = ['#2E7D4F', '#C2562B', '#2B5FA8', '#7A4E22', '#5E4592', '#9A4510'];
export const profileColor = (id) => PROFILE_COLORS[Math.max(0, S.allProfiles().findIndex((x) => x.id === id)) % PROFILE_COLORS.length];
export const avatar = (p, cls = '') => `<span class="avatar ${cls}" style="background:${profileColor(p.id)}" aria-hidden="true">${esc([...(p.name || '?')][0])}</span>`;
export const userBtn = () => {
  const p = S.activeProfile();
  return `<button class="user-btn" data-action="profiles" aria-label="지금 사용자 ${esc(p.name)} · 사용자 바꾸기">${avatar(p)}</button>`;
};
// 오른쪽 위: 사용자(누르면 사용자 바꾸기·설정)와 찾기 두 개만
export const gearBtn = () =>
  `${userBtn()}<button type="button" class="icon-btn" data-action="open-requests" aria-label="추가·수정 요청" title="추가·수정 요청">${svg(P.inbox, 20)}</button><a class="icon-btn" href="#search" aria-label="기록 찾기">${svg(P.search, 20)}</a>`;

export const badge = (t) => `<span class="badge" style="background:${t.bg};color:${t.fg}">${t.label}</span>`;

// ---------- 끼니 기록 폼 ----------
export let F = null; // 열려 있는 폼의 상태
// 다른 파일에서도 폼을 열 수 있게, 바꿀 때는 setF로 (가져온 변수는 직접 바꿀 수 없어요)
export const setF = (v) => (F = v);
