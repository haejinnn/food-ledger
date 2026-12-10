// 설정 · 사용자 바꾸기
import * as S from './store.js';
import { TYPES } from './store.js';
import * as Sync from './sync.js';
import * as N from './nutrition.js';
import * as DS from './design.js';
import { $, P, avatar, esc, fmt, svg, won } from './ui.js';
import { orderTabs } from './orders.js';
import { openSheet } from './forms.js';
import { currentView } from './app.js';

// ---------- 설정 ----------
// 물 · 걸음 설정: 한 잔 크기, 하루 목표 잔 수(몸무게 × 30ml 추천), 걸음 기준
function dailySettings(b) {
  const p = N.dailyPref();
  const sug = N.waterSuggest(b, p.cup);
  return `<fieldset><legend>물 한 잔</legend><div class="seg cols4">${N.CUP_SIZES.map(
    (v) => `<button class="chip" data-action="set-daily" data-k="cup" data-val="${v}" aria-pressed="${p.cup === v}">${v}ml</button>`,
  ).join('')}</div></fieldset>
    <div class="grid2">
      <div class="field"><label for="d-goal">하루 물 목표 (잔)</label><input id="d-goal" class="input num" inputmode="numeric" data-daily="goal" value="${p.goal}"></div>
      <div class="field"><label for="d-base">걸음 기준 (보)</label><input id="d-base" class="input num" inputmode="numeric" data-daily="stepBase" value="${fmt(p.stepBase)}"></div>
    </div>
    <p class="hint">물 목표 ${p.goal}잔 = ${+((p.goal * p.cup) / 1000).toFixed(2)}L${sug ? ` · 몸무게로 추천 ${sug}잔` : ''}. 걸음은 기준을 넘은 만큼만 운동 소모에 더해요(기준까지는 평소 활동량에 들어 있어요). 걷기·러닝을 기록한 날은 걸음 열량을 참고로만 보여 줘요.</p>`;
}

export function syncStatusText() {
  const st = Sync.getStatus();
  if (!Sync.isConfigured()) return '연결 안 됨 · 이 기기에만 저장 중';
  if (st.state === 'syncing') return '동기화 중…';
  if (st.state === 'error') return `동기화 실패: ${st.message}`;
  const last = S.getSettings().lastSync;
  return last ? `연결됨 · 마지막 동기화 ${new Date(last).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '연결됨';
}

export const targetHint = (sug) => (sug ? `비워 두면 추천값 ${fmt(sug)}kcal를 써요.` : '몸무게·키·나이를 적으면 추천값을 계산해 드려요.');
export const targetSum = (t) => (t ? `하루 목표: <b>${fmt(t.kcal)}kcal</b> · 탄수화물 ${fmt(t.c)}g · 단백질 ${fmt(t.p)}g · 지방 ${fmt(t.f)}g` : '');
// 입력 중에는 화면을 다시 그리지 않고 추천값 글자만 바꿔요 (다음 칸으로 넘어갈 때 포커스 유지)
export function updateBodyHints() {
  const sug = N.suggestKcal();
  const k = $('#t-kcal');
  if (!k) return;
  k.placeholder = sug ? `추천 ${fmt(sug)}` : '예) 1,800';
  $('#t-hint').textContent = targetHint(sug);
  $('#t-sum').innerHTML = targetSum(N.target());
}

export function bodySection() {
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
    ${dailySettings(b)}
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

export function tabOrderSection() {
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
export const SETTING_PAGES = {
  design: '디자인 시안',
  budget: '가계부',
  tpl: '자주 먹는 메뉴',
  tabs: '내역 탭 순서',
  body: '몸 · 영양 목표',
  sync: '기기 간 동기화 · GitHub',
  backup: '백업',
  data: '데이터',
};
export const settingsPage = () => {
  const k = location.hash.slice(1).split('/')[1] || '';
  return SETTING_PAGES[k] ? k : '';
};

export function settingsSection(k) {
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
  </section>
  ${
    on
      ? `<section class="card form-card">
    <h2 class="h-sm">걸음 수 자동으로 넣기 · 아이폰 단축어</h2>
    <p class="hint">아이폰 단축어가 정해 둔 시각(예: 오후 3시·8시)에 건강 앱의 오늘 걸음 수를 기록 저장소에 올리면, 앱이 동기화할 때 가져와요. 만드는 법은 안내 문서를 보세요.</p>
    <div class="field"><label for="inbox-url">단축어 '주소'에 넣을 앞부분 <small class="muted">(이 사용자 전용)</small></label>
      <input id="inbox-url" class="input" readonly value="${esc(Sync.inboxUrl())}" spellcheck="false">
    </div>
    <div class="grid2">
      <button class="btn ghost" data-action="copy-inbox-url">주소 복사</button>
      <a class="btn ghost" href="https://github.com/haejinnn/food-ledger/blob/main/docs/steps-shortcut.md" target="_blank" rel="noopener">만드는 법 보기</a>
    </div>
  </section>`
      : ''
  }`;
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

export const setRow = (k, title, meta = '', right = '') =>
  `<a class="gi" href="#settings/${k}"><span class="grow"><b>${title}</b>${meta ? `<small>${meta}</small>` : ''}</span>${right ? `<span class="muted small num">${right}</span>` : ''}<span class="chev" aria-hidden="true">›</span></a>`;

export function renderSettings() {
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
export const LOCAL_LIMIT = 5 * 1024 * 1024; // localStorage에 저장할 때의 대략적인 한도
export let persisted = null;
export let quota = null; // { usage, quota } (지원하는 브라우저만)
export const bytesText = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))}KB` : n < 1024 ** 3 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${(n / 1024 ** 3).toFixed(1)}GB`);
export function storageNote() {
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
export async function requestPersist() {
  try {
    if (navigator.storage && navigator.storage.persist) persisted = (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    persisted = null;
  }
  await refreshQuota();
}
export async function refreshQuota() {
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

export function csv(rows) {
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

// ---------- 사용자 바꾸기 ----------
export function openProfiles() {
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
