// 영수증·주문 내역 캡처에서 품목과 금액을 읽어 옵니다.
// 글자 인식(Tesseract.js)은 이 기기 브라우저 안에서만 돌아갑니다. 이미지는 어디에도 올라가지 않아요.
// 처음 한 번은 인식 프로그램과 한글 데이터(약 10MB)를 내려받고, 그다음부터는 브라우저에 저장된 것을 씁니다.

const TESS_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

let workerP = null;
let progressCb = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (window.Tesseract) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.crossOrigin = 'anonymous';
    s.onload = resolve;
    s.onerror = () => reject(new Error('글자 인식 도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요'));
    document.head.appendChild(s);
  });
}

function getWorker() {
  if (!workerP) {
    workerP = (async () => {
      await loadScript(TESS_URL);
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
    const { data } = await worker.recognize(canvas);
    return data.text || '';
  } finally {
    progressCb = null;
  }
}

// ---------- 글자 → 품목 ----------
const UNIT = '(?:k?g|ml|m?l|L|개입|입|팩|봉|매|구|cm|mm|%|인분)';
// 1,980 / 11.980 / 3980원 같은 금액 (3kg, 500g 같은 용량은 빼고)
const PRICE_RE = new RegExp(`(\\d{1,3}(?:[,.]\\d{3})+|\\d{3,7})(?!\\s*${UNIT})(\\s*[원윈웬])?`, 'g');
const QTY_RE = /(?:^|[\s·,x×*])(\d{1,3})\s*개(?!입)/;

const SKIP_RE =
  /상품명|단\s*가|수\s*량|배송\s*완료|도착|문앞|전달|장바구니|담기|주문\s*상세|주문\s*내역|배송\s*조회|교환|반품|리뷰|구매\s*확정|바로\s*구매|부가세|과세|면세|거스름|받은\s*돈|포인트|적립|승인|카드\s*번호|사업자|전화|대표|주소|영수증|POS|일시불|할부|쿠폰|회원/;
const TOTAL_RE = /합\s*계|총\s*액|총\s*결제|결제\s*금액|받을\s*금액|판매\s*총액|총\s*금액|결제하신|최종/;
const BADGE_RE = /로켓\s*(?:프레시|배송|와우|직구)|판매자\s*로켓|새벽\s*도착|샛별\s*배송|무료\s*배송|오늘\s*출발|N\s*배송/g;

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

// 쇼핑몰 상품명은 '이름, 용량, 수량' 꼴이라 이름과 제대로 읽힌 용량만 남깁니다.
const SPEC_RE = /^\d+(?:\.\d+)?\s*(?:kg|g|ml|l|L|개입|입|팩|봉|구|매)$/i;
function cleanName(s) {
  const tidy = (x) =>
    x
      .replace(/[^가-힣a-zA-Z0-9.%()/+&\- ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const parts = s
    .replace(BADGE_RE, ' ')
    .replace(/\[[^\]]*\]|【[^】]*】|\([^)]*(?:할인|증정|특가|행사)[^)]*\)/g, ' ')
    .split(/\s*,\s*/);
  // 앞쪽에 붙은 사진 잡음(한글 없는 짧은 조각)을 떼어 냅니다
  let name = tidy(parts[0])
    .replace(/^(?:[^가-힣\s]{1,3}\s+)+/, '')
    .replace(/\s\d{1,3}\s*개$/, '')
    .trim();
  const specs = parts.slice(1).map(tidy).filter((x) => SPEC_RE.test(x));
  if (specs.length) name += ' ' + specs.join(' ');
  return name.slice(0, 40);
}

/** 인식한 글자 → { store, date, items:[{name, price, qty}], total } */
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
    if (SKIP_RE.test(line) || /할인|배송비|결제|현금|카드|합\s*계|소\s*계/.test(line)) {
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
    let name = hangul(before) >= 3 || !pending.length ? before : pending.join(' ');
    name = cleanName(name);
    pending = [];
    if (!name || hangul(name) < 1) continue;
    res.items.push({ name, price, qty });
  }
  return res;
}
