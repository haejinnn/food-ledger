// 월간 리포트 · 인스타 카드
import * as S from './store.js';
import { CATS, TYPES } from './store.js';
import * as T from './stats.js';
import * as N from './nutrition.js';
import * as DS from './design.js';
import { drawWeekCard, ensureFonts } from './card.js';
import { $, P, SLOT_ICON, avatar, esc, fmt, gearBtn, profileColor, state, stepper, svg, won } from './ui.js';
import { MACROS, reportCompareA, weekChartCard } from './home.js';

// ---------- 월간 리포트 ----------
// 이 달의 대량 조리 요약
// 끼니별 정리: 횟수 · 평균 먹은 시간 · 1끼 평균 · 지출 비중, 아침 거른 날 · 밤 9시 이후 · 밖에서 쓴 돈이 큰 끼니
export function mealPatternReport(month) {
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

export function batchReport(month, deliveryAvg) {
  const made = S.batches().filter((b) => (b.date || '').startsWith(month));
  const eaten = T.mealsIn(month).filter((m) => m.batchId);
  if (!made.length && !eaten.length) return '';
  const avg = eaten.length ? T.sum(eaten, (m) => m.cost) / eaten.length : 0;
  const save = deliveryAvg > 0 && avg > 0 ? deliveryAvg - avg : 0;
  const wasted = made.filter(T.batchWasted).length;
  return `<section class="card">
    <h2 class="h-sm">대량 조리</h2>
    <div class="kv"><span>만든 횟수</span><span><b>${made.length}번</b>${wasted ? ` <small class="muted">(남겨서 버림 ${wasted}번)</small>` : ''}</span></div>
    <div class="kv"><span>나눠 먹은 끼니</span><span><b>${eaten.length}끼</b> · 한 끼 평균 <b class="num">${won(avg)}</b></span></div>
    ${save > 0 ? `<div class="kv last"><span>배달 1회 평균과 비교</span><span>한 끼에 <b class="num" style="color:var(--accent)">${won(save)}</b> 아꼈어요</span></div>` : ''}
  </section>`;
}

export function nutritionReport(month) {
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

// 물 · 걸음: 기록한 날 평균, 목표 채운 날, 1만 보 넘은 날
export function dailyReport(month) {
  const end = `${month}-${String(T.daysInMonth(month)).padStart(2, '0')}`;
  const x = N.rangeDaily(`${month}-01`, end < T.today() ? end : T.today());
  if (!x.waterDays && !x.stepDays) return '';
  const p = N.dailyPref();
  return `<section class="card">
    <h2 class="h-sm">물 · 걸음</h2>
    ${x.waterDays ? `<div class="kv"><span>물 하루 평균</span><span><b class="num">${+(x.waterAvg / 1000).toFixed(2)}L</b> <small class="muted">${+(x.waterAvg / p.cup).toFixed(1)}잔 · ${x.waterDays}일</small></span></div>
    <div class="kv"><span>목표(${p.goal}잔) 채운 날</span><span><b>${x.waterGoalDays}일</b> / ${x.waterDays}일</span></div>` : ''}
    ${x.stepDays ? `<div class="kv"><span>걸음 하루 평균</span><span><b class="num">${fmt(x.stepAvg)}보</b> <small class="muted">${x.stepDays}일</small></span></div>
    <div class="kv last"><span>1만 보 넘은 날</span><span><b>${x.step10k}일</b></span></div>` : ''}
  </section>`;
}

export function workoutReport(month) {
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
export function householdSection(month) {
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
export const fmtRatio = (r) => (r >= 1.5 ? Math.round(r) : r.toFixed(1));
export function todaySummary(homeAvg, budget) {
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

export function renderReport() {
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

  ${dailyReport(month)}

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
export function renderCard() {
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

export let paintToken = 0;
export async function paintCard() {
  const token = ++paintToken;
  const w = T.weekCard(state.week);
  const p = S.prefs();
  await ensureFonts(['이번 주 식비 영수증 합계 끼 1끼 평균 집밥 비율 최저 한 끼 다음 주 목표 기록 없음 외식 배달 카페 편의점 월화수목금토일 하루 열량 단백질 운동 분 회', p.goal || '목표를 적어 보세요']);
  const canvas = $('#card-canvas');
  if (!canvas || token !== paintToken) return;
  drawWeekCard(canvas, w, { goal: p.goal, handle: p.handle, health: p.cardHealth ? N.weekHealth(state.week) : null });
}

export function cardFile() {
  return new Promise((resolve) =>
    $('#card-canvas').toBlob((blob) => resolve(new File([blob], `food-receipt-${state.week}.png`, { type: 'image/png' })), 'image/png'),
  );
}
