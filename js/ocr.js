// 영수증·주문 내역 캡처에서 품목과 금액을 읽어 옵니다.
// 글자 인식(Tesseract.js)은 이 기기 브라우저 안에서만 돌아갑니다. 이미지는 어디에도 올라가지 않아요.
// 처음 한 번은 인식 프로그램과 한글 데이터(약 10MB)를 내려받고, 그다음부터는 브라우저에 저장된 것을 씁니다.

import { INGREDIENTS, DISHES } from './foods.js';

const TESS_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
// 받은 파일이 이 버전 그대로인지 브라우저가 확인해요 (중간에 바뀐 파일은 실행하지 않아요)
const TESS_SRI = 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F';

let workerP = null;
let progressCb = null;

function loadScript(src, integrity) {
  return new Promise((resolve, reject) => {
    if (window.Tesseract) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.crossOrigin = 'anonymous';
    if (integrity) s.integrity = integrity;
    s.onload = resolve;
    s.onerror = () => reject(new Error('글자 인식 도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요'));
    document.head.appendChild(s);
  });
}

function getWorker() {
  if (!workerP) {
    workerP = (async () => {
      await loadScript(TESS_URL, TESS_SRI);
      const w = await window.Tesseract.createWorker(['kor', 'eng'], 1, {
        logger: (m) => progressCb && progressCb(m),
      });
      await w.setParameters({ preserve_interword_spaces: '1' });
      return w;
    })();
    workerP.catch(() => (workerP = null));
  }
  return workerP;
}

// 작은 캡처는 키우고 흑백으로 바꿔 인식률을 올립니다.
async function prepare(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.max(1, Math.min(3, 1400 / bmp.width));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close && bmp.close();
  const img = ctx.getImageData(0, 0, w, h);
  const p = img.data;
  for (let i = 0; i < p.length; i += 4) {
    const g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
    p[i] = p[i + 1] = p[i + 2] = g;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** 이미지 파일 → 인식한 글자. onProgress(0~1, 안내 문구) */
export async function readImage(file, onProgress) {
  progressCb = (m) => {
    if (!onProgress) return;
    if (m.status === 'recognizing text') onProgress(0.3 + m.progress * 0.7, '글자 읽는 중');
    else if (/load|initializ/i.test(m.status)) onProgress(Math.min(0.3, (m.progress || 0) * 0.3), '인식 도구 준비 중 (처음 한 번만 오래 걸려요)');
  };
  try {
    onProgress && onProgress(0, '인식 도구 준비 중');
    const worker = await getWorker();
    const canvas = await prepare(file);
    await worker.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '' });
    const { data } = await worker.recognize(canvas);
    if (!data.lines || !data.lines.length) return data.text || '';
    progressCb = null;
    onProgress && onProgress(0.98, '숫자 다시 확인하는 중');
    return await reread(worker, canvas, data.lines);
  } finally {
    progressCb = null;
  }
}

// 금액과 용량은 한 글자만 틀려도 크게 어긋나서, 의심스러운 부분만 잘라 숫자 위주로 한 번 더 읽습니다.
// (쉼표가 7로, '원'이 2로, g가 8로 읽히는 일을 줄여 줘요)
const digits = (t) => String(t).replace(/[^\d]/g, '');
// 제대로 읽힌 금액(1,980 원)은 그대로 두고, 쉼표 없는 긴 숫자처럼 어색한 것만 다시 봅니다
const isOddPrice = (t) => /^\d{4,7}[원윈웬]?$/.test(t) || /^\d{1,3}(\.\d{3})+[원윈웬]?$/.test(t) || /^\d{1,3}(,\d{3})+2$/.test(t);
const isOddSpec = (t) => t.length <= 6 && !/^\d{1,2}$/.test(t) && /[\dSO]/.test(t) && !/^\d+(\.\d+)?(kg|g|ml|L|개|입|봉|구)$/i.test(t) && /^[\dSsOo<][\dSsOo<.]*[a-zA-Z<{}가-힣\d]{0,3}$/.test(t);

// 다시 읽은 값이 처음 값과 '한 글자 차이'일 때만 믿습니다 (엉뚱하게 바뀌는 것 방지)
function closeEnough(orig, next) {
  if (orig === next) return true;
  if (orig.length !== next.length + 1) return false;
  for (let i = 0; i < orig.length; i++) if (orig.slice(0, i) + orig.slice(i + 1) === next) return true;
  return false;
}

async function reread(worker, canvas, lines) {
  const jobs = [];
  for (const line of lines) {
    const lt = line.text || '';
    const priceLine = /[원윈웬]|장바구니|담기/.test(lt);
    const nameLine = !priceLine && /,/.test(lt);
    let afterComma = false;
    for (const w of line.words || []) {
      const t = w.text.replace(/,$/, '');
      if (priceLine && isOddPrice(t)) jobs.push({ w, line, kind: 'price' });
      else if (nameLine && afterComma && isOddSpec(t)) jobs.push({ w, line, kind: 'spec' });
      if (/,$/.test(w.text)) afterComma = true;
    }
  }
  const run = async (kind, whitelist) => {
    const list = jobs.filter((j) => j.kind === kind).slice(0, 40);
    if (!list.length) return;
    await worker.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: whitelist });
    for (const j of list) {
      const b = j.w.bbox;
      const h = b.y1 - b.y0;
      const pad = Math.round(h * 0.3);
      const left = Math.max(0, b.x0 - pad);
      const top = Math.max(0, b.y0 - pad);
      const rectangle = { left, top, width: Math.min(canvas.width - left, b.x1 - b.x0 + pad * 2), height: Math.min(canvas.height - top, h + pad * 2) };
      try {
        const { data } = await worker.recognize(canvas, { rectangle });
        j.text = (data.text || '').replace(/\s+/g, '');
      } catch {}
    }
  };
  try {
    await run('price', '0123456789,원');
    await run('spec', '0123456789.kgmlL개입봉구');
  } finally {
    await worker.setParameters({ tessedit_pageseg_mode: '6', tessedit_char_whitelist: '' });
  }
  const fixed = new Map();
  for (const j of jobs) {
    const orig = j.w.text.replace(/,$/, '');
    let rep = '';
    if (j.kind === 'price') {
      const m = (j.text || '').match(/^(\d{1,3}(?:,\d{3})+|\d{3,7})/);
      if (m && closeEnough(digits(orig), digits(m[1]))) rep = `${Number(digits(m[1])).toLocaleString('en-US')} 원`;
      else if (/^\d{1,3}(\.\d{3})+[원윈웬]?$/.test(orig)) rep = `${orig.replace(/[^\d.]/g, '').replace(/\./g, ',')} 원`;
    } else {
      const m = (j.text || '').replace(/[.,]+$/, '').match(/^(\d+(?:\.\d+)?)(kg|g|ml|l|L|개입|입|개|봉|구)$/);
      if (m) rep = m[1] + m[2];
    }
    if (rep) fixed.set(j.w, rep + (/,$/.test(j.w.text) ? ',' : ''));
  }
  // 줄 글자 안에서 해당 단어 자리만 바꿔 끼웁니다 (한글 띄어쓰기는 그대로)
  return lines
    .map((line) => {
      let t = line.text || '';
      let from = 0;
      for (const w of line.words || []) {
        const i = t.indexOf(w.text, from);
        if (i < 0) continue;
        const rep = fixed.get(w);
        if (rep) {
          t = t.slice(0, i) + rep + t.slice(i + w.text.length);
          from = i + rep.length;
        } else from = i + w.text.length;
      }
      return t.replace(/\n/g, ' ');
    })
    .join('\n');
}

// ---------- 글자 → 품목 ----------
const UNIT = '(?:k?g|ml|m?l|L|개입|입|팩|봉|매|구|cm|mm|%|인분)';
// 1,980 / 11.980 / 3980원 같은 금액 (3kg, 500g 같은 용량은 빼고)
const PRICE_RE = new RegExp(`(\\d{1,3}(?:[,.]\\d{3})+|\\d{3,7})(?!\\s*${UNIT})(\\s*[원윈웬])?`, 'g');
const QTY_RE = /(?:^|[\s·,x×*])(\d{1,3})\s*개(?!입)/;

const SKIP_RE =
  /상품명|단\s*가|수\s*량|배송\s*완료|도착|문앞|전달|장바구니|담기|주문\s*상세|주문\s*내역|배송\s*조회|교환|반품|리뷰|구매\s*확정|바로\s*구매|부가세|과세|면세|거스름|받은\s*돈|포인트|적립|승인|카드\s*번호|사업자|전화|대표|주소|영수증|POS|일시불|할부|쿠폰|회원/;
const TOTAL_RE = /합\s*계|총\s*액|총\s*결제|결제\s*금액|받을\s*금액|판매\s*총액|총\s*금액|결제하신|최종/;
const BADGE_RE = /로켓\s*(?:프레시|배송|와우|직구|내일)|판매자\s*로켓|새벽\s*도착|샛별\s*배송|무료\s*배송|오늘\s*출발|N\s*배송/g;

const STORES = [
  { re: /쿠팡|로켓\s*(?:프레시|배송|와우)|coupang/i, name: '쿠팡' },
  { re: /컬리|kurly|샛별\s*배송/i, name: '컬리' },
  { re: /네이버|naver|스마트\s*스토어|N\s*pay|N페이/i, name: '네이버' },
  { re: /이마트\s*24|GS\s*25|\bCU\b|세븐\s*일레븐|미니스톱|편의점/i, name: '편의점' },
  { re: /이마트|홈플러스|롯데\s*마트|노브랜드|트레이더스|코스트코|하나로\s*마트|마트/, name: '마트' },
];

const hangul = (s) => (s.match(/[가-힣]/g) || []).length;
const toNum = (s) => parseInt(String(s).replace(/[^\d]/g, ''), 10) || 0;

function normalize(line) {
  return line
    .replace(/[|｜¦]/g, ' ')
    .replace(/[，]/g, ',')
    .replace(/원(\s*원)+/g, '원')
    .replace(/\s+/g, ' ')
    .trim();
}

function prices(line) {
  const out = [];
  for (const m of line.matchAll(PRICE_RE)) {
    const v = toNum(m[1]);
    const grouped = /[,.]/.test(m[1]);
    // 쉼표가 없는 숫자는 '원'이 붙어 있을 때만 금액으로 봐요 (상품 번호·수량 오인 방지)
    if (v >= 100 && v <= 5_000_000 && (grouped || m[2])) out.push({ v, index: m.index, end: m.index + m[0].length });
  }
  return out;
}

// 쇼핑몰 상품명은 '이름, 용량, 수량' 꼴이라 이름과 용량(무게·개수)을 따로 나눕니다.
// 인식이 자주 틀리는 꼴도 바로잡아요: 1<8 → 1kg, 7008 → 700g, Ske → 5kg
function fixSpec(x) {
  const t = x.replace(/\s+/g, '').replace(/[.,]+$/, '');
  let m;
  if ((m = t.match(/^(\d+(?:\.\d+)?)(kg|g|ml|l|L)$/i))) return { kind: 'w', text: m[1] + m[2].replace(/^L$/, 'L').toLowerCase().replace(/^l$/, 'L') };
  if ((m = t.match(/^([\dSs]+(?:\.\d+)?)[<kK][8gqe9]$/))) return { kind: 'w', text: m[1].replace(/[Ss]/g, '5') + 'kg' };
  if ((m = t.match(/^([1-9]\d*0)[89q]$/))) return { kind: 'w', text: m[1] + 'g' };
  if ((m = t.match(/^(\d+)(개입|입|구|매|팩|봉|개|알|마리|장|단)$/))) return { kind: /개$|봉|팩/.test(m[2]) && m[2] !== '개입' ? 'q' : 'c', n: +m[1], text: m[1] + m[2] };
  return null;
}

function cleanName(s) {
  const tidy = (x) =>
    x
      .replace(/[^가-힣a-zA-Z0-9.%()/+&\- ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const base = s
    .replace(BADGE_RE, ' ')
    .replace(/\[[^\]]*\]|【[^】]*】/g, ' ')
    .replace(/^[^가-힣]*,\s*/, '');
  // 괄호 안 개수(6입내 등)는 용량으로 챙기고 이름에서는 뺍니다
  const inParen = [...base.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]).join(',');
  const parts = base.replace(/\([^)]*\)?/g, ' ').split(/\s*,\s*/);
  let name = tidy(parts[0])
    .replace(/^(?:[^가-힣\s]{1,3}\s+)+/, '')
    .replace(/\s\d{1,3}\s*개$/, '')
    .trim();
  let weight = '';
  let count = '';
  let qty = 1;
  for (const seg of [...parts.slice(1), ...inParen.split(',')]) {
    const f = fixSpec(seg.replace(/[^\w.<가-힣]/g, '').replace(/내$/, ''));
    if (!f) continue;
    if (f.kind === 'w' && !weight) weight = f.text;
    else if (f.kind === 'c' && !count) count = f.text;
    else if (f.kind === 'q' && f.n > 1) qty = f.n;
  }
  // 이름 끝에 붙은 용량·개수(서울우유 1L, 대파 1단, 믹스넛 20봉)도 따로 뺍니다
  const tail = name.match(/\s(\d+(?:\.\d+)?\s*(?:kg|g|ml|L|l|개입|입|봉|팩|구|단|개))$/i);
  if (tail) {
    const f = fixSpec(tail[1]);
    if (f && f.kind === 'w' && !weight) weight = f.text;
    else if (f && f.kind !== 'w' && !count && f.n > 1) count = f.text;
    else if (f && f.kind === 'q' && f.n > 1) qty = Math.max(qty, f.n);
    name = name.slice(0, tail.index).trim();
  }
  return { name: name.slice(0, 40), size: weight || count, qty };
}

// 상품명에서 핵심 단어만 남깁니다: '광식이농장 줄기째 수확해 더 신선한 토마토' → '토마토'
// 한국어 상품명은 대개 마지막 단어가 품목이라, 끝의 등급·포장 말을 건너뛰고 마지막 단어를 고른 뒤
// 앞에 붙은 수식어(햇·통·국산·유기농 등)를 떼어 냅니다.
const TAIL_SKIP = /^(특|특품|특대|대|중|소|대용량|실속|가정용|벌크|세트|기획|증정|행사|한정|선물|못난이|정품|상품|외|등|포함|로얄과|특과|대과|중과|소과|꼬마|알뜰|소포장)$/;
const PREFIX = /^(국내산|국산|수입산|유기농|무농약|친환경|무항생제|냉동|냉장|손질|세척|햇|통|생)(?=[가-힣]{2,})/;
// 마지막 낱말이 재료·음식 이름이 아니면(부산어묵 바른사각), 앞쪽에서 재료·음식 이름으로 끝나는 낱말을 골라요
let KNOWN = null;
const knownFood = (w) => {
  if (!KNOWN) KNOWN = [...new Set([...INGREDIENTS, ...DISHES].map((x) => x.name.replace(/\s+/g, '')))];
  // 한 글자 이름(귤·무·배)은 짧은 낱말 끝에서만 봐요 (감귤 ○, 바른사각의 '각' ×)
  return KNOWN.some((n) => (n.length >= 2 ? w.endsWith(n) : w.length <= 3 && w.endsWith(n)));
};
export function coreName(name) {
  const words = String(name || '')
    .replace(/[()\[\]]/g, ' ')
    .split(/\s+/)
    .filter((w) => /[가-힣a-zA-Z]/.test(w));
  while (words.length > 1 && TAIL_SKIP.test(words[words.length - 1])) words.pop();
  if (words.length > 1 && !knownFood(words[words.length - 1])) {
    const i = words.findLastIndex((x) => knownFood(x));
    if (i >= 0) words.length = i + 1;
  }
  let w = words[words.length - 1] || String(name || '');
  for (let i = 0; i < 2; i++) w = w.replace(PREFIX, '');
  return w.slice(0, 20);
}

// ---------- 쇼핑몰 주문 화면: 품목마다 '상품명 → 옵션명 → 금액' 묶음으로 나오는 꼴 (컬리·네이버 등) ----------
// 앱 주문 상세: [배송 안내] → 상품명(길면 …) → 옵션명: 상품명 | 1개 (-할인) → 낸 금액 [원래 금액] → 상품주문번호 · 취소요청
// 웹 주문 내역: 상품명 → 옵션명: 상품명 | 1개 → 금액 (품목 사이에 다른 줄이 없어요)
// 마트 영수증처럼 읽으면 할인 금액(-1,500원)이나 원래 금액을 가격으로, 배송 안내 줄을 이름으로 잘못 읽어서 따로 읽습니다.
// '옵션명'은 을션명·올션명·음션명으로, 짧게는 'BUY:'·'24%:'처럼 엉뚱하게 읽히기도 해요.
const OPT_LABEL_RE = /[옵을올음움읍]\s*션\s*명?[^가-힣[(]{0,3}/g;
const ORDER_RE = /[옵을올음움읍]\s*션\s*명|옵\s*션\s*[:：]|상품\s*주문\s*번호/;
// 묶음이 끝나는 줄: 주문 번호, 취소·교환 버튼, 결제·배송 상태, '12. 8.(화) 07:00까지 배송' 같은 배송 안내
const ORDER_END_RE = /주문\s*번호|취소\s*요청|교환|반품|결제\s*완료|배송\s*완료|배송\s*중|구매\s*확정|상품\s*준비|\d{1,2}\s*:\s*\d{2}\s*까지|까지\s*배송|도착\s*예정|주문\s*상세|주문\s*일자|주문\s*일시/;
// 금액 줄이지만 품목이 아닌 것
const ORDER_SKIP_RE = /할인|배송비|적립|쿠폰|포인트|상품\s*금액|주문\s*금액|금액\s*합계|소\s*계/;
// 할인 금액: (-1,500원), 줄 끝의 '(-' (다음 줄로 넘어간 할인), 줄 앞의 '500원)' (넘어온 할인)
const DISCOUNT_RE = /\(\s*-\s*[\d,.]+\s*원?\s*\)?|\(\s*-?\s*$/g;
const DISCOUNT_TAIL_RE = /^\s*-?\s*[\d,.]+\s*원?\s*\)\s*$/;
// 옵션 끝의 수량: 1개, 2개 (1개가 17·17H·171·174·[17]로 읽히기도 해요)
const ORDER_QTY_RE = /\s*(?:(\d{1,2})\s*개(?!입)|\[?\s*1\s*7\s*[H4l1]?\s*\]?\)?)\s*$/;
const QTY_LINE_RE = /^수\s*량\s*[:：]?\s*(\d{1,3})\s*개?$/;
// '양파 1.5kg 외 6건'처럼 품목을 접어 둔 줄
const FOLDED_RE = /외\s*\d+\s*(?:건|개)/;

// 캡처 왼쪽 상품 사진이 글자로 읽힌 부분(줄 앞 짧은 덩어리 + 큰 공백)을 떼어 냅니다
function dropThumb(raw) {
  const m = raw.match(/^\s*(.{1,6}?)\s{2,}(?=\S)/);
  if (m && m[1].replace(/\s/g, '').length <= 5 && hangul(m[1]) <= 1) return raw.slice(m[0].length);
  return raw;
}

// 옵션 줄이면 옵션 글자를, 아니면 null (명찰을 잘못 읽은 'BUY:' 꼴은 상품명 다음 줄일 때만 옵션으로 봐요)
function optionText(body, afterTitle) {
  let last = null;
  for (const m of body.matchAll(OPT_LABEL_RE)) last = m;
  if (last) return body.slice(last.index + last[0].length).replace(/^[\s:;,.|：]+/, '').trim();
  const m = afterTitle && body.match(/^[^\s가-힣]{1,5}\s*[:;：]\s*/);
  return m ? body.slice(m[0].length).trim() : null;
}

// 상품 이름을 용량·개수와 함께 다듬어요
// - 3009 → 300g, 1<0 → 1kg, 1.569 → 1.5kg (g·kg를 잘못 읽은 것), 240g X 3 → 240g 3개, '콩나물300g' → '콩나물 300g'
// - 잘려 읽힌 브랜드 괄호(6365] …)와 말줄임(…)은 뺍니다
function orderName(s) {
  const t = s
    .replace(/(?:\.{2,}|…)\s*$/, '')
    .replace(/^[^가-힣[]*\]\s*/, '')
    .replace(/(\d{2,4}0)[9q](?=[\s,.xX×)]|$)/g, '$1g')
    .replace(/(\d+\.\d+)\s*[6b][9g](?=[\s,.xX×)]|$)/g, '$1kg')
    .replace(/(\d+(?:\.\d+)?)\s*[<kK][8gqe90]/g, '$1kg')
    .replace(/(\d+(?:\.\d+)?)\s*(kg|g|ml|L)\s*[xX×]\s*(\d{1,2})(?!\d)/gi, '$1$2, $3개')
    .replace(/([가-힣])(\d)/g, '$1 $2');
  return cleanName(t);
}

// 글자 그대로 적힌 무게·부피(1.5kg, 300g, 1L)
function literalSize(s) {
  const m = String(s || '').match(/(\d+(?:\.\d+)?)\s*(kg|g|ml|L)(?![a-zA-Z])/i);
  const f = m && fixSpec(m[1] + m[2]);
  return f && f.kind === 'w' ? f.text : '';
}

// 상품명 줄과 옵션 줄 중 나은 쪽을 골라 품목 하나로 만듭니다
function orderItem(b) {
  const tText = b.title.join(' ');
  const oText = b.option || '';
  const named = (x) => x && /(?:^|[^\d가-힣])[가-힣]/.test(x.name);
  // 상품명이 잘렸으면(…) 옵션을, 아니면 상품명을 먼저 봐요. 재료·음식 이름으로 읽힌 쪽이 있으면 그쪽을 써요
  const order = /(?:\.{2,}|…)\s*$/.test(tText) ? [oText, tText] : [tText, oText];
  const cands = order.filter(Boolean).map(orderName).filter(named);
  if (!cands.length) return null;
  const c = cands.find((x) => knownFood(coreName(x.name))) || cands[0];
  // 무게: 글자 그대로 적힌 값 → 고쳐 읽은 값. 점 하나만 빠진 값(15kg ↔ 1.5kg)이 같이 있으면 점 있는 쪽을 믿어요
  const weights = [literalSize(oText), literalSize(tText), ...cands.map((x) => (/(?:k?g|ml|L)$/.test(x.size) ? x.size : ''))].filter(Boolean);
  let size = weights[0] || c.size || cands.map((x) => x.size).find(Boolean) || '';
  const dotted = weights.find((w) => w.includes('.') && w.replace('.', '') === size.replace('.', ''));
  if (dotted) size = dotted;
  const qty = Math.max(b.qty, ...cands.map((x) => x.qty));
  return { name: coreName(c.name), full: c.name, size: qty > 1 ? (size ? `${size}×${qty}` : `${qty}개`) : size, price: b.price, qty };
}

function parseOrderBlocks(lines) {
  const items = [];
  let folded = 0; // 접힌 줄(외 N건)의 금액: 품목은 모르지만 결제 금액으로 써요
  let b = null;
  const start = () => (b = { title: [], option: '', inOption: false, price: 0, qty: 1, folded: false });
  const finish = () => {
    if (b && b.price) {
      if (b.folded) folded += b.price;
      else {
        const it = orderItem(b);
        if (it) items.push(it);
      }
    }
    b = null;
  };
  for (const raw of lines) {
    const line = normalize(dropThumb(raw));
    if (!line) continue;
    if (ORDER_END_RE.test(line) || TOTAL_RE.test(line) || ORDER_SKIP_RE.test(line)) {
      finish();
      continue;
    }
    if (!b) start();
    const ql = line.match(QTY_LINE_RE);
    if (ql) {
      b.qty = Math.max(1, +ql[1]);
      continue;
    }
    if (DISCOUNT_TAIL_RE.test(line)) continue; // 윗줄에서 넘어온 할인 금액
    const body = line.replace(DISCOUNT_RE, ' ').replace(/\s+/g, ' ').trim();
    if (!body) continue;
    const ps = prices(body);
    const rest = ps.length ? body.slice(0, ps[0].index) + body.slice(ps[ps.length - 1].end) : body;
    // 금액만 있는 줄 = 낸 금액이고 이 품목의 끝. 원래 금액(줄 그은 값)이 같이 읽히면 작은 쪽이 낸 금액이에요
    if (ps.length && hangul(rest.replace(/원|개/g, '')) <= 1) {
      const m = rest.match(/(\d{1,3})\s*개/);
      if (m) b.qty = Math.max(b.qty, +m[1]);
      b.price = Math.min(...ps.map((p) => p.v));
      finish();
      continue;
    }
    if (FOLDED_RE.test(body)) b.folded = true;
    const opt = optionText(body, b.title.length > 0 && !b.option);
    if (opt !== null) {
      b.inOption = true;
      b.option = opt;
    } else if (b.inOption) {
      // 옵션이 다음 줄로 넘어간 부분: 글자나 용량(gX3)이 있으면 이어 붙여요 (줄바꿈은 낱말 중간에서도 일어나서 붙여 써요)
      if (hangul(body) >= 1 || /^[a-zA-Z]{1,3}\s*[xX×\d]/.test(body)) b.option += body;
      else continue;
    } else if (hangul(body) >= 2) b.title.push(body);
    else continue;
    const qm = b.option.match(ORDER_QTY_RE);
    if (qm && qm.index > 0) {
      if (qm[1]) b.qty = Math.max(1, +qm[1]);
      b.option = b.option.slice(0, qm.index).trim();
    }
  }
  finish();
  return { items, folded };
}

/** 인식한 글자 → { store, date, items:[{name, size, price, qty}], total } */
export function parseReceipt(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map(normalize)
    .filter(Boolean);
  const res = { store: '', date: '', items: [], total: 0 };

  const all = lines.join('\n');
  for (const s of STORES) {
    const m = all.match(s.re);
    if (m) {
      res.store = s.name === '마트' && /[가-힣]{2,}/.test(m[0]) && m[0] !== '마트' ? m[0].replace(/\s/g, '') : s.name;
      break;
    }
  }
  const dm = all.match(/(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/);
  if (dm) {
    const [y, mo, d] = [+dm[1], +dm[2], +dm[3]];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) res.date = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  // 쇼핑몰 주문 상세 화면이면 블록 단위로 읽어요 (사진 칸 공백을 보려고 다듬기 전 줄을 넘겨요)
  if (ORDER_RE.test(all)) {
    const rawLines = String(text || '').split(/\r?\n/);
    const { items, folded } = parseOrderBlocks(rawLines);
    if (items.length || folded) {
      res.items = items;
      for (const l of lines) if (TOTAL_RE.test(l)) {
        const ps = prices(l);
        if (ps.length) res.total = Math.max(res.total, ps[ps.length - 1].v);
      }
      // 품목을 접어 둔 캡처(외 N건)는 품목 대신 결제 금액만 채워요
      if (!res.total && folded) res.total = folded;
      return res;
    }
  }

  let pending = [];
  for (const raw of lines) {
    const ps = prices(raw);
    if (TOTAL_RE.test(raw)) {
      if (ps.length) res.total = Math.max(res.total, ps[ps.length - 1].v);
      pending = [];
      continue;
    }
    // 품목 줄 끝에 붙어 읽힌 버튼 글자는 지우고 봅니다
    const line = raw.replace(/장바구니\s*담기|바로\s*구매|리뷰\s*쓰기|배송\s*조회/g, ' ').trim();
    if (!line) continue;
    if (SKIP_RE.test(line) && !ps.length) {
      pending = [];
      continue;
    }
    if (!ps.length) {
      if (hangul(line) >= 2 && !SKIP_RE.test(line)) pending.push(line);
      if (pending.length > 3) pending.shift();
      continue;
    }
    if (SKIP_RE.test(line) || /할인|배송비|결제|현금|카드|합\s*계|소\s*계|상품\s*금액|주문\s*금액/.test(line)) {
      pending = [];
      continue;
    }
    const before = line.slice(0, ps[0].index);
    const price = ps[ps.length - 1].v;
    let qty = 1;
    const qm = line.slice(ps[0].index).match(QTY_RE);
    if (qm) qty = Math.max(1, +qm[1]);
    // 마트 영수증: 이름 단가 수량 금액 이 한 줄에 있을 때
    if (ps.length >= 2) {
      const mid = line.slice(ps[0].end, ps[ps.length - 1].index).match(/^\s*(\d{1,2})\s*$/);
      if (mid) qty = Math.max(1, +mid[1]);
    }
    // 한 줄에 이름과 금액이 같이 있으면(마트 영수증) 그 이름을, 아니면(쇼핑몰 캡처) 윗줄 이름을 씁니다
    const nameText = hangul(before) >= 3 || !pending.length ? before : pending.join(' ');
    pending = [];
    // '양파 1.5kg 외 6건'처럼 품목을 접어 둔 줄은 품목이 아니라 그 주문의 결제 금액이에요
    if (FOLDED_RE.test(nameText)) {
      res.total += price;
      continue;
    }
    const c = cleanName(nameText);
    if (!c.name || hangul(c.name) < 1) continue;
    qty = Math.max(qty, c.qty);
    const size = qty > 1 ? (c.size ? `${c.size}×${qty}` : `${qty}개`) : c.size;
    res.items.push({ name: coreName(c.name), full: c.name, size, price, qty });
  }
  return res;
}
