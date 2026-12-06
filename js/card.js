// 인스타 주간 식비 영수증 카드 (1080×1350, 4:5)
import { won } from './stats.js';

export const CARD_W = 1080;
export const CARD_H = 1350;

const INK = '#1B1A17';
const MUTED = '#6B675F';
const PAPER = '#FFFDF8';
const KR = '"Noto Sans KR", "Apple SD Gothic Neo", sans-serif';
const NUM = '"Space Grotesk", "Noto Sans KR", sans-serif';

export async function ensureFonts(texts) {
  if (!document.fonts || !document.fonts.load) return;
  const sample = texts.join('');
  const loads = [
    document.fonts.load(`900 64px "Noto Sans KR"`, sample),
    document.fonts.load(`700 32px "Noto Sans KR"`, sample),
    document.fonts.load(`400 26px "Noto Sans KR"`, sample),
    document.fonts.load(`700 64px "Space Grotesk"`, '₩0123456789,.'),
    document.fonts.load(`500 20px "Space Grotesk"`, 'FOOD LEDGER WEEK 0123456789'),
  ];
  await Promise.race([Promise.allSettled(loads), new Promise((r) => setTimeout(r, 3000))]);
}

function fit(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxWidth) t = t.slice(0, -1);
  return t + '…';
}

function dashed(ctx, x1, x2, y) {
  ctx.save();
  ctx.strokeStyle = '#CFC9BC';
  ctx.lineWidth = 3;
  ctx.setLineDash([9, 7]);
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {object} w  stats.weekCard() 결과
 * @param {{goal:string, handle:string, accent:string, ground:string}} opt
 */
export function drawWeekCard(canvas, w, opt) {
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d');
  const accent = opt.accent || '#2E7D4F';

  ctx.fillStyle = opt.ground || '#E9E3D6';
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const x0 = 150;
  const x1 = 930;
  const L = 214;
  const R = 866;
  const hy = opt.health ? 96 : 0;
  const paperH = 990 + hy;
  const y0 = Math.round((CARD_H - paperH - 16) / 2);

  // 종이 + 아래쪽 톱니 모양
  ctx.save();
  ctx.shadowColor = 'rgba(27, 26, 23, 0.14)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y0);
  ctx.lineTo(x1, y0 + paperH);
  const tooth = 22;
  for (let x = x1; x > x0; x -= tooth) {
    ctx.lineTo(Math.max(x0, x - tooth / 2), y0 + paperH + 12);
    ctx.lineTo(Math.max(x0, x - tooth), y0 + paperH);
  }
  ctx.lineTo(x0, y0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 머리말
  ctx.save();
  if ('letterSpacing' in ctx) ctx.letterSpacing = '5px';
  text(ctx, `FOOD LEDGER · WEEK ${w.week}`, CARD_W / 2, y0 + 76, `500 20px ${NUM}`, MUTED, 'center');
  ctx.restore();
  text(ctx, '이번 주 식비 영수증', CARD_W / 2, y0 + 152, `900 64px ${KR}`, INK, 'center');
  const range = `${w.start.replace(/-/g, '.')} – ${w.end.slice(5).replace('-', '.')}`;
  text(ctx, range, CARD_W / 2, y0 + 194, `400 24px ${NUM}`, MUTED, 'center');
  dashed(ctx, L, R, y0 + 228);

  // 요일별 내역
  let y = y0 + 276;
  for (const d of w.days) {
    const color = d.hasDelivery ? '#9A4510' : INK;
    text(ctx, d.label, L, y, `700 26px ${NUM}`, INK);
    ctx.font = `400 26px ${KR}`;
    const detail = d.count ? d.detail : '기록 없음';
    text(ctx, fit(ctx, detail, 330), L + 140, y, `400 26px ${KR}`, MUTED);
    text(ctx, d.count ? won(d.total) : '–', R, y, `700 26px ${NUM}`, d.count ? color : MUTED, 'right');
    y += 50;
  }
  dashed(ctx, L, R, y0 + 608);

  // 합계
  text(ctx, '합계', L, y0 + 684, `700 32px ${KR}`, INK);
  ctx.font = `700 32px ${KR}`;
  const hw = ctx.measureText('합계').width;
  text(ctx, ` · ${w.count}끼`, L + hw, y0 + 684, `400 32px ${KR}`, MUTED);
  text(ctx, won(w.total), R, y0 + 690, `700 64px ${NUM}`, INK, 'right');

  // 요약 칸 3개
  const boxes = [
    ['1끼 평균', w.count ? won(w.avg) : '–', INK],
    ['집밥 비율', w.count ? `${Math.round(w.homeRatio * 100)}%` : '–', accent],
    ['최저 한 끼', w.cheapest ? won(w.cheapest.cost) : '–', INK],
  ];
  const gap = 12;
  const bw = (R - L - gap * 2) / 3;
  boxes.forEach(([k, v, c], i) => {
    const bx = L + i * (bw + gap);
    ctx.fillStyle = '#F3EFE6';
    roundRect(ctx, bx, y0 + 718, bw, 100, 16);
    ctx.fill();
    text(ctx, k, bx + 18, y0 + 756, `400 20px ${KR}`, MUTED);
    text(ctx, v, bx + 18, y0 + 800, `700 34px ${NUM}`, c);
  });
  // 영양·운동 (선택)
  if (opt.health) {
    const h = opt.health;
    const hb = [
      ['하루 평균 열량', h.days ? `${Math.round(h.kcal).toLocaleString('ko-KR')}kcal` : '–'],
      ['하루 평균 단백질', h.days ? `${Math.round(h.p)}g` : '–'],
      ['운동', h.count ? `${h.min}분 · ${h.count}회` : '–'],
    ];
    hb.forEach(([k, v], i) => {
      const bx = L + i * (bw + gap);
      ctx.fillStyle = '#EEF5F0';
      roundRect(ctx, bx, y0 + 832, bw, 84, 16);
      ctx.fill();
      text(ctx, k, bx + 18, y0 + 864, `400 19px ${KR}`, MUTED);
      ctx.font = `700 28px ${NUM}`;
      text(ctx, fit(ctx, v, bw - 30), bx + 18, y0 + 902, `700 28px ${NUM}`, i === 2 ? accent : INK);
    });
  }
  dashed(ctx, L, R, y0 + 848 + hy);

  // 다음 주 목표 + 바코드 + 계정
  const fy = y0 + hy;
  text(ctx, '다음 주 목표', L, fy + 892, `400 22px ${KR}`, MUTED);
  ctx.font = `700 34px ${KR}`;
  text(ctx, fit(ctx, opt.goal || '목표를 적어 보세요', 430), L, fy + 938, `700 34px ${KR}`, opt.goal ? INK : '#B8B2A5');
  const pattern = [3, 4, 1, 4, 5, 3, 2, 3, 1, 2, 4, 3, 1, 4, 3, 2, 5, 3, 1, 3, 2, 4, 1, 3, 3, 2, 1, 4, 2, 3, 4, 2, 1, 3, 2, 3];
  let bx = R - 180;
  ctx.fillStyle = INK;
  [...pattern, ...pattern].forEach((width, i) => {
    if (i % 2 === 0 && bx + width <= R) ctx.fillRect(bx, fy + 866, width, 56);
    bx += width;
  });
  if (opt.handle) {
    const handle = opt.handle.startsWith('@') ? opt.handle : '@' + opt.handle;
    ctx.font = `500 20px ${NUM}`;
    text(ctx, fit(ctx, handle, 260), R, fy + 952, `500 20px ${NUM}`, MUTED, 'right');
  }
}
