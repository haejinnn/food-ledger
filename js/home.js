// 홈 화면 (기본 · 시안 A · B · C): 먹은 것(끼니별), 영양, 할 일, 운동
import * as S from './store.js';
import { CATS, TYPES } from './store.js';
import * as T from './stats.js';
import * as N from './nutrition.js';
import * as DS from './design.js';
import { P, SLOT_ICON, badge, esc, fmt, gearBtn, safeId, state, svg, won } from './ui.js';
import { homeTodos } from './todo.js';
import { oldPantryNote } from './orders.js';
import { guessMeal } from './forms.js';

// ---------- 홈 ----------
export function renderHome() {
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

export function homeHeader(c, title) {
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
export const MAIN_SLOTS = ['아침', '점심', '저녁'];
// 지금 시각에 해당하는 큰 끼니 자리 (간식 시간이면 다음 끼니, 밤이면 저녁)
export function slotNow() {
  const [h, m] = DS.nowTime().split(':').map(Number);
  const t = h * 60 + m;
  return t >= 5 * 60 && t < 10 * 60 + 30 ? 0 : t >= 5 * 60 && t < 14 * 60 + 30 ? 1 : 2;
}
// 빈 끼니 칸에서 바로 기록: 만들어 둔 음식(오래된 것 먼저) · 그 끼니에 자주 먹은 메뉴
export function slotPicks(meal) {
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
export function homeMealSlots(c) {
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
export function objJosa(word) {
  const ch = String(word).trim().slice(-1).charCodeAt(0);
  if (!(ch >= 0xac00 && ch <= 0xd7a3)) return '을(를)';
  return (ch - 0xac00) % 28 ? '을' : '를';
}
export function repeatNote(c) {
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
export function homeMeals(c) {
  return `<section class="sec">
    <div class="section-h"><h2>${c.dayWord} 먹은 것${c.ms.count ? ` <small class="muted num">${won(c.ms.total)}</small>` : ''}</h2><button class="link-btn" data-action="add-meal">+ 기록하기</button></div>
    ${
      c.list.length || c.isToday
        ? homeMealSlots(c) + repeatNote(c)
        : `<div class="empty">아직 기록이 없어요.<br>사진 한 장과 금액만 남겨도 충분해요.<div><button class="btn" data-action="add-meal">${svg(P.plus, 18, 2.2)}끼니 기록하기</button></div></div>`
    }
  </section>`;
}
export function homeWorkouts(c) {
  return `<section class="sec">
    <div class="section-h"><h2>${c.dayWord} 운동</h2><button class="link-btn" data-action="add-workout">+ 운동 기록</button></div>
    ${c.wsToday.length ? `<ul class="list">${c.wsToday.map(workoutItem).join('')}</ul>` : `<p class="hint">기록한 운동이 없어요.</p>`}
  </section>`;
}

// ---------- 시안 A: 차분한 대시보드 ----------
// 지난달 같은 날까지와 비교하는 칩, 최근 4달 막대
export function compareChip(cmp) {
  if (!cmp.before && !cmp.cur) return '';
  if (!cmp.before) return `<span class="delta">지난달 기록 없음</span>`;
  const more = cmp.diff > 0;
  return `<span class="delta ${more ? 'up' : ''}">지난달보다 ${won(Math.abs(cmp.diff))} ${more ? '더 썼어요' : '적어요'}</span>`;
}
export function monthBars(months, curMonth) {
  const max = Math.max(...months.map((x) => x.total), 1);
  return `<div class="mbars">${months
    .map((x) => `<div class="mb ${x.month === curMonth ? 'now' : ''}"><i style="height:${Math.max(4, Math.round((x.total / max) * 100))}%"></i><span>${T.monthLabel(x.month)}</span></div>`)
    .join('')}</div>`;
}
export function homeA(c) {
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
export function reportCompareA(month) {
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
export function homeB(c) {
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
export function homeC(c) {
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
export function weekChartCard(d) {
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
export const MACROS = [
  ['탄수화물', 'c', '#D9A441'],
  ['단백질', 'p', '#4C8BD9'],
  ['지방', 'f', '#A07DD1'],
];
export function healthCard(d, dayWord, isToday) {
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
    ${dailyRow(d, x)}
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

// 물 · 걸음: 한 잔씩 누르고, 걸음은 워치·건강 앱에서 본 숫자를 적어요 (아이폰 단축어로 자동으로 들어오기도 해요)
export function dailyRow(d, x) {
  const p = N.dailyPref();
  const ml = x.water || 0;
  const cups = ml / p.cup;
  const cupsText = Number.isInteger(cups) ? cups : cups.toFixed(1);
  const st = x.steps || { steps: 0, kcal: 0 };
  const stepNote = st.kcal
    ? st.counted
      ? `기준 넘은 걸음 약 ${fmt(st.kcal)}kcal`
      : `약 ${fmt(st.kcal)}kcal · 걷기 운동과 겹쳐 참고만`
    : st.steps > p.stepBase && !Number(N.body().weight)
      ? '몸무게를 적으면 걸음 열량도 계산해요'
      : st.steps
        ? `기준 ${fmt(p.stepBase)}보까지는 평소 활동량에 들어 있어요`
        : '워치·건강 앱에서 본 걸음';
  return `<div class="daily-row">
    <div class="dw ${ml >= p.goal * p.cup ? 'full' : ''}">
      <span class="dk">${svg(P.cup, 16)}물</span>
      <span class="cups" aria-hidden="true">${Array.from({ length: p.goal }, (_, i) => `<i class="${i < Math.floor(cups) ? 'on' : i < cups ? 'half' : ''}"></i>`).join('')}</span>
      <b class="num">${cupsText}<small>/${p.goal}잔 · ${+(ml / 1000).toFixed(2)}L</small></b>
      <span class="dw-btns"><button type="button" class="icon-btn sm" data-action="water" data-n="-1" data-date="${d}" aria-label="물 한 잔 빼기" ${ml ? '' : 'disabled'}>−</button><button type="button" class="icon-btn sm plus" data-action="water" data-n="1" data-date="${d}" aria-label="물 한 잔(${p.cup}ml) 더하기">+</button></span>
    </div>
    <div class="ds">
      <label class="dk" for="steps-in">${svg(P.pulse, 16)}걸음</label>
      <input id="steps-in" class="input num" inputmode="numeric" data-steps data-date="${d}" value="${st.steps ? fmt(st.steps) : ''}" placeholder="0" aria-label="걸음 수">
      <small class="muted">${stepNote}</small>
    </div>
  </div>`;
}

// 목표 비율보다 모자란 영양소를 채울 음식: 냉장고(재료·만들어 둔 음식) 2개 + 다른 음식 1개를 작은 칩으로
export const SRC_LABEL = { batch: '만든 음식', fridge: '냉장고', idea: '추천' };
export const sharePct = (v) => Math.round(v * 100);
export function gapBox(gaps, ok) {
  const lots = gaps.length ? T.pantry() : [];
  const batches = gaps.length ? T.openBatches() : [];
  const okLine = ok
    ? `<p class="gap-ok">${svg(P.check, 12, 3)}탄단지 비율이 목표에 맞아요 <small class="muted">탄 ${sharePct(ok.share.c)} : 단 ${sharePct(ok.share.p)} : 지 ${sharePct(ok.share.f)} · 목표 ${ok.want.join(':')}</small></p>`
    : '';
  const chip = (f, g) => {
    const body = `<i>${SRC_LABEL[f.src]}</i>${esc(f.name)} ${esc(f.amount)}${f.left ? ` <small class="lf">/ 남은 ${esc(f.left)}</small>` : ''} <small>+${f.add}g</small>`;
    const title = `${f.name} ${f.amount}${f.left ? ` (냉장고 남은 ${f.left})` : ''} · ${g.label} +${f.add}g · ${fmt(f.kcal)}kcal`;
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

export function workoutItem(w) {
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

export function mealItem(m, { slot = false } = {}) {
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
