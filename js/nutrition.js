// 영양(칼로리·탄단지)과 운동 계산
// 집밥은 재료와 쓴 양으로, 대량 조리는 한 끼 몫으로, 배달·외식은 고른 음식(1인분 기준)으로 추정합니다.
import { INGREDIENTS, DISHES, DB_VERSION } from './foods.js';
export { DB_VERSION };
import { foods, getBatch, prefs, workouts, water, steps } from './store.js';
import { parseSize, amountText, sum, mealsOn, mealsIn, addDays, daysInMonth, parse } from './stats.js';

const norm = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();
const r1 = (v) => Math.round((Number(v) || 0) * 10) / 10;

export const ZERO = () => ({ kcal: 0, c: 0, p: 0, f: 0 });
export const addN = (a, b, k = 1) => ({
  kcal: (a.kcal || 0) + (Number(b.kcal) || 0) * k,
  c: (a.c || 0) + (Number(b.c) || 0) * k,
  p: (a.p || 0) + (Number(b.p) || 0) * k,
  f: (a.f || 0) + (Number(b.f) || 0) * k,
});
export const roundN = (n) => (n ? { kcal: Math.round(n.kcal || 0), c: r1(n.c), p: r1(n.p), f: r1(n.f) } : null);
export const g = (v) => `${Math.round(Number(v) || 0)}g`;
export const kcalText = (v) => `${Math.round(Number(v) || 0).toLocaleString('ko-KR')}kcal`;
/** '약 520kcal · 탄 60 · 단 25 · 지 18' */
export const nutrText = (n, approx = true) =>
  n ? `${approx ? '약 ' : ''}${kcalText(n.kcal)} · 탄 ${Math.round(n.c)} · 단 ${Math.round(n.p)} · 지 ${Math.round(n.f)}` : '';

// ---- 음식 찾기 ----
// 1) 이름이 같으면 그것.
// 2) 상품명을 낱말로 나눠(용량·숫자는 빼고) 낱말 끝에 붙은 표의 이름을 찾아요. 한국어는 뒤가 중심이라
//    뒤 낱말, 긴 이름을 먼저 봐요 ('국산 깐마늘 1kg' → 마늘, '김치만두' → 만두, '바나나우유' → 우유).
// 3) 끝에 없으면 세 글자 이상 이름이 안에 들어 있을 때만 인정해요 ('삼겹살구이' → 삼겹살).
//    두 글자 이하가 중간에 든 건 다른 음식인 경우가 많아 고르지 않아요 ('콜라겐' ≠ 콜라, '고추기름' ≠ 고추).
const SIZE_RE = /\d+(?:[.,/]\d+)?\s*(?:kg|g|ml|l|개입|입|개|구|매|봉|팩|알|마리|장|단|인분|캔|병|묶음|망|통|송이|컵|포)?/gi;
const COOK_RE = /^(볶음|구이|조림|무침|찜|전|나물|채|튀김|절임|장아찌)$/;
function tokensOf(raw) {
  return String(raw || '')
    .replace(SIZE_RE, ' ')
    .split(/[\s,()[\]/·+×*_-]+/)
    .map(norm)
    .filter(Boolean);
}
// 끝 낱말이 이런 '먹는 형태'면 앞 낱말의 재료가 아니에요 ('버터 쿠키' ≠ 버터, '오트 라떼' ≠ 귀리)
const FORM_RE = /^(쿠키|케이크|라떼|스프레이|머핀|타르트|파이|음료|드링크|쉐이크|셰이크|스무디|바)$/;
// 단백질 파우더('프로틴')는 파우더라는 말이 있거나 다른 재료가 안 보일 때만 ('두유 프로틴', '셀렉스 프로틴 음료'는 음료예요)
const POWDER_RE = /파우더|분말|웨이|whey|wpi|wpc|아이솔레이트|카제인|스쿱/i;
const LIQUID_RE = /\d\s*ml|음료|드링크|우유|두유|밀크|쉐이크|셰이크|라떼/i;
function matchIn(list, q, raw) {
  for (const r of list) if (norm(r.name) === q || r.alias.some((a) => norm(a) === q)) return r;
  const toks = tokensOf(raw);
  if (!toks.length) toks.push(q);
  const joined = toks.join('');
  const last = toks.length - 1;
  const cands = [];
  for (const r of list) {
    let best = { s: 0, tok: -1 };
    for (const n of [r.name, ...r.alias]) {
      const k = norm(n);
      if (!k) continue;
      let s = 0;
      let tok = -1; // 어느 낱말 끝에서 찾았는지 (-1: 이어 붙인 이름 전체에서)
      // 여섯 글자 이상 긴 이름이 낱말을 이어 붙인 곳에 통째로 있으면 그게 먼저예요
      // ('아몬드브리즈 프로틴 190ml' → 아몬드브리즈프로틴, 낱말 끝 '프로틴'(단백질 파우더)이 아니라)
      if (k.length >= 6 && joined.includes(k)) s = 5000 + k.length;
      // 이어 붙인 이름이 세 글자 이상 이름으로 끝나면 그것 ('현미 프로틴 바' → 프로틴바)
      if (!s && k.length >= 3 && toks.length > 1 && joined.endsWith(k) && !toks[last].endsWith(k)) s = 2000 + k.length;
      for (let i = 0; i < toks.length; i++)
        if (toks[i].endsWith(k) && 1000 + i * 100 + k.length > s) {
          s = 1000 + i * 100 + k.length;
          tok = i;
        }
      // '양파볶음', '감자조림'처럼 재료 이름 뒤에 조리법만 붙은 것도 인정해요
      if (!s && k.length >= 2)
        for (let i = 0; i < toks.length; i++)
          if (toks[i].startsWith(k) && COOK_RE.test(toks[i].slice(k.length)) && 500 + k.length > s) {
            s = 500 + k.length;
            tok = i;
          }
      if (!s && k.length >= 3 && q.includes(k)) s = k.length;
      if (s > best.s) best = { s, tok };
    }
    if (best.s) cands.push({ r, ...best });
  }
  cands.sort((a, b) => b.s - a.s);
  for (const c of cands) {
    // 앞 낱말에서 찾았는데 끝 낱말이 '먹는 형태'면 그 재료가 아니에요
    if (c.tok >= 0 && c.tok < last && FORM_RE.test(toks[last])) continue;
    if (c.r.name === '프로틴' && !POWDER_RE.test(raw || q) && (cands.length > 1 || LIQUID_RE.test(raw || q))) continue;
    return c.r;
  }
  return null;
}

/** 재료 이름 → 영양 정보 (내가 적어 둔 것이 먼저) */
export function findFood(name) {
  const q = norm(name);
  if (!q) return null;
  const mine = foods().find((x) => norm(x.name) === q);
  if (mine) return { ...mine, kind: 'custom' };
  return matchIn(INGREDIENTS, q, name);
}

export const getDish = (name) => DISHES.find((d) => d.name === name) || null;

// ---- 냉장고 재료 종류: 이름으로 짐작하고, 모르면 영양 DB의 탄단지로 ----
export const FOOD_GROUPS = [
  ['veg', '채소·과일'],
  ['meat', '고기·생선·달걀'],
  ['dairy', '유제품·두부'],
  ['grain', '곡류·면·빵'],
  ['proc', '가공식품·소스'],
  ['etc', '기타'],
];
// 앞에서부터 맞춰요: 참치캔·떡갈비·라면처럼 가공식품을 먼저 거르고, 밀가루는 곡류, 카레가루는 소스로
const FG_RULES = [
  ['proc', /통조림|캔(?![가-힣])|(?:^|\s)햄(?![가-힣])|소시지|베이컨|스팸|어묵|맛살|너겟|돈[까가]스|만두|떡갈비|핫도그|라면|컵밥|즉석|볶음밥|도시락|밀키트/],
  // 소스·양념·음료는 채소·고기 이름이 들어 있어도(고추장·딸기잼·사과주스·치킨스톡·새우젓) 가공식품이에요
  ['proc', /소스|케첩|마요|드레싱|간장|고추장|된장|쌈장|식초|설탕|소금|후추|올리고당|물엿|(?:^|\s)꿀(?![가-힣])|벌꿀|잼(?![가-힣])|굴소스|맛술|미림|액젓|젓갈|(?:새우|멸치|명란|오징어|낙지|조개)젓|참기름|들기름|식용유|올리브유|오일|카레|짜장|분말|카레가루|고춧가루|다시다|육수|스톡|과자|초콜릿|아이스크림|음료|주스|콜라|사이다|커피|티백/],
  ['dairy', /우유|두유|치즈|요거트|요구르트|버터|생크림|휘핑|두부|아몬드\s?브리즈|오트\s?밀크/],
  ['meat', /닭|치킨|돼지|소고기|쇠고기|한우|삼겹|목살|앞다리|뒷다리|안심|등심|우둔|사태|양지|다짐육|갈비|오리|양고기|고기|생선|연어|고등어|참치|꽁치|삼치|갈치|대구|명태|동태|코다리|새우|오징어|문어|낙지|주꾸미|조개|바지락|홍합|(?:^|\s)굴(?![가-힣])|전복|관자|꽃게|멸치|북어|황태|명란|날치알|계란|달걀|메추리알/],
  ['grain', /쌀|현미|잡곡|찹쌀|흑미|귀리|오트|퀴노아|밀가루|부침가루|튀김가루|빵가루|빵|베이글|또띠아|(?:^|\s)떡|면(?![가-힣])|국수|소면|파스타|스파게티|마카로니|우동|당면|누룽지|햇반|시리얼|그래놀라|옥수수/],
  ['veg', /양파|마늘|대파|쪽파|(?:^|\s)파(?![가-힣])|배추|양배추|상추|깻잎|시금치|브로콜리|당근|감자|고구마|호박|오이|토마토|버섯|콩나물|숙주|(?:^|\s)무(?![가-힣])|가지|고추|파프리카|피망|양상추|케일|샐러드|부추|미나리|청경채|아보카도|생강|연근|우엉|비트|셀러리|나물|채소|야채|김치|깍두기|사과|(?:^|\s)배(?![가-힣])|바나나|귤|오렌지|한라봉|딸기|포도|샤인|레몬|라임|키위|블루베리|체리|복숭아|자두|망고|파인애플|수박|참외|멜론|과일/],
];
/** 재료 종류: 적어 둔 값 → 이름 → 영양 DB(가공식품 목록, 탄단지) */
export function foodGroup(name, set = '') {
  if (FOOD_GROUPS.some(([k]) => k === set)) return set;
  const n = String(name || '');
  for (const [k, re] of FG_RULES) if (re.test(n)) return k;
  const f = findFood(n);
  if (!f) return 'etc';
  if (f.product) return 'proc';
  if (f.p >= 12 && f.p >= f.c) return 'meat';
  if (f.c >= 40) return 'grain';
  if (f.kcal < 80) return 'veg';
  return 'etc';
}
export const groupLabel = (k) => (FOOD_GROUPS.find(([x]) => x === k) || FOOD_GROUPS[FOOD_GROUPS.length - 1])[1];

/**
 * 탄단지 표시: 100g에 가장 많이 든 영양소가 꽤 많을 때만 (탄 15g · 단 8g · 지 10g 이상)
 * 계란·두부는 '단', 쌀·감자는 '탄', 삼겹살·올리브유는 '지'. 채소·우유처럼 어느 것도 많지 않으면 비워요.
 */
export function macroTag(name) {
  const m = macroInfo(name);
  return m && m.strong ? m.k : '';
}

/**
 * 탄단지 표시 자세히: { k: 'c'|'p'|'f', strong, g } — 채소처럼 양이 적어도 가장 많이 든 영양소를 알려 줘요.
 * strong: 꽤 많이 든 것(진하게 표시, 거르기에 들어감) / 아니면 조금 든 것(연하게 표시)
 * 1g도 안 되면(물·소금 등) null
 */
export function macroInfo(name) {
  const f = findFood(name);
  if (!f) return null;
  const top = [['c', f.c, 15], ['p', f.p, 8], ['f', f.f, 10]].sort((a, b) => b[1] - a[1])[0];
  if (!(top[1] >= 1)) return null;
  return { k: top[0], strong: top[1] >= top[2], g: Math.round(top[1] * 10) / 10 };
}

/** 메뉴 이름으로 음식 추천: '김치찌개 백반' → 김치찌개, 공기밥 … */
export function suggestDishes(menu, limit = 4) {
  const q = norm(menu);
  if (!q) return [];
  const scored = [];
  for (const d of DISHES) {
    let s = 0;
    for (const n of [d.name, ...d.alias]) {
      const k = norm(n);
      if (k === q) s = Math.max(s, 100);
      else if (k.length >= 2 && q.includes(k)) s = Math.max(s, 50 + k.length);
      else if (q.length >= 2 && k.includes(q)) s = Math.max(s, 20 - k.length / 10);
    }
    if (s) scored.push([s, d]);
  }
  return scored
    .sort((a, b) => b[0] - a[0])
    .slice(0, limit)
    .map((x) => x[1]);
}

/**
 * 음식·재료·가공식품·내가 적은 영양 정보를 함께 찾아요 (끼니 기록의 '음식 찾아 더하기').
 * 이름이 검색어로 시작하는 것을 먼저, 그다음 이름 안에 들어 있는 것.
 * @returns {Array<{kind: 'dish'|'ing', name, unit, kcal, product?, custom?}>}
 */
export function searchFoods(text, limit = 12) {
  const q = norm(text);
  if (!q) return [];
  // 다른 이름으로 찾았으면 그 이름을 보여 줘요 ('올리브' → 올리브유, 표에서는 식용유와 같은 값)
  const match = (names) => {
    for (const [r, ok] of [
      [0, (k) => k === q],
      [1, (k) => k.startsWith(q)],
      [2, (k) => k.includes(q)],
    ]) {
      const hit = names.find((n) => ok(norm(n)));
      if (hit) return { r, shown: hit };
    }
    return null;
  };
  const out = [];
  const seen = new Set();
  for (const d of DISHES) {
    const m = match([d.name, ...d.alias]);
    if (m) out.push({ r: m.r, kind: 'dish', name: d.name, unit: `1${d.unit}`, kcal: d.kcal });
  }
  for (const f of foods()) {
    const m = match([f.name]);
    if (m && !seen.has(norm(f.name))) {
      seen.add(norm(f.name));
      out.push({ r: m.r, kind: 'ing', name: f.name, custom: true, ...portionInfo({ ...f, kind: 'custom' }) });
    }
  }
  for (const f of INGREDIENTS) {
    const m = match([f.name, ...f.alias]);
    if (!m || seen.has(norm(m.shown)) || out.some((x) => x.kind === 'dish' && x.name === m.shown)) continue;
    seen.add(norm(m.shown));
    out.push({ r: m.r, kind: 'ing', name: m.shown, product: !!f.product, ...portionInfo(f) });
  }
  return out
    .sort((a, b) => a.r - b.r || (a.kind === b.kind ? 0 : a.kind === 'dish' ? -1 : 1))
    .slice(0, limit)
    .map(({ r, ...x }) => x);
}

/** 재료를 음식처럼 더할 때 처음 넣을 양: 포장·1개 무게가 있으면 1개, 기름·견과처럼 진한 건 10g, 나머지는 100g */
export function defaultPortion(food) {
  if (food.kind === 'custom') return food.per === 'ea' ? { n: 1 } : { g: 100 };
  if (food.ea) return { g: food.ea };
  return { g: Number(food.kcal) >= 500 ? 10 : 100 };
}
function portionInfo(food) {
  const p = defaultPortion(food);
  if (p.n) return { unit: '1개', kcal: Number(food.kcal) || 0 };
  return { unit: food.ea ? `1개(${food.ea}g)` : `${p.g}g`, kcal: Math.round(((Number(food.kcal) || 0) * p.g) / 100) };
}

/** 더한 재료 한 줄({name, ing: true, g} 또는 {n})의 영양. 표에 없으면 null */
export function extraNutr(x) {
  const food = findFood(x.name);
  if (!food) return null;
  if (food.kind === 'custom' && food.per === 'ea') return addN(ZERO(), food, Number(x.n) || 1);
  if (food.kind === 'custom' && x.n) return null;
  return addN(ZERO(), food, (Number(x.g) || 0) / 100);
}

/** 더한 재료의 양 글자: 150g, 2개 */
export function extraAmount(x) {
  const food = findFood(x.name);
  if (x.n) return `${x.n}개`;
  if (food && food.ea && Number(x.g) % food.ea === 0) return `${Number(x.g) / food.ea}개`;
  return `${Math.round(Number(x.g) || 0)}g`;
}

/** 더한 재료의 양 바꾸기: 개수로 셀 수 있으면 1개씩, 적은 양은 5g, 많은 양은 50g씩 */
export function stepExtra(x, dir) {
  const food = findFood(x.name);
  if (x.n) return { ...x, n: Math.max(1, Math.min(20, (Number(x.n) || 1) + dir)) };
  const g = Number(x.g) || 0;
  const step = food && food.ea && g % food.ea === 0 ? food.ea : g < 50 || (g === 50 && dir < 0) ? 5 : 50;
  return { ...x, g: Math.max(5, Math.min(2000, g + dir * step)) };
}

/** 고른 음식의 양을 0.2씩 바꿔요 (0.2 ~ 10, 소수 한 자리로 맞춰 0.30000000000000004 같은 값이 생기지 않게) */
export const DISH_STEP = 0.2;
export function stepDishAmt(amt, dir) {
  const next = (Number(amt) || 1) + (dir > 0 ? DISH_STEP : -DISH_STEP);
  return Math.round(Math.max(DISH_STEP, Math.min(10, next)) * 10) / 10;
}

// ---- 메뉴 이름으로 음식 자동 고르기 ----
// 메뉴 이름에 음식 이름이 통째로 들어 있을 때만 골라요. 애매하면 고르지 않고 추천 칩만 보여 줘요.
// 줄임말·브랜드는 아래 짝으로 바꿔 읽어요.
const MENU_RULES = [
  [/(^|\s)(아아|뜨아)(\s|$)/, () => '아메리카노'],
  [/아바라/, () => '바닐라라떼'],
  [/(교촌|bbq|bhc|굽네|네네|처갓집|페리카나|노랑통닭|푸라닭|자담|60계|통닭)/i, (t) => (/양념|레드|매운/.test(t) ? '양념치킨' : '후라이드치킨')],
  [/(맥도날드|버거킹|롯데리아|맘스터치|노브랜드버거|빅맥|와퍼|쉑쉑)/, (t) => (/세트/.test(t) ? '햄버거세트' : '햄버거')],
];

/** '1/3' → 0.333, '1.5' → 1.5, '반' → 0.5 */
const amtNum = (s) => {
  if (s === '반') return 0.5;
  const [a, b] = String(s).split('/');
  const n = b ? Number(a) / Number(b) : Number(a);
  return n > 0 ? n : 0;
};

/** 메뉴 이름에 적힌 양: 곱빼기 1.5, '2줄·2개·2인분·2잔·1/2그릇' 그 숫자, '반 그릇'은 0.5 (모르면 1) */
export function menuQuantity(text, dish) {
  const t = String(text || '');
  if (/곱빼기/.test(t)) return 1.5;
  const m = t.match(/(\d+(?:\.\d+)?(?:\/\d+)?)\s*(줄|개|인분|그릇|잔|조각|공기|접시|마리|장|캔|병|봉|컵)/);
  if (m) {
    let n = amtNum(m[1]);
    if (m[2] === '마리' && dish && /반 마리/.test(dish.unit)) n *= 2; // 치킨은 '반 마리'가 1인분
    return Math.round(Math.max(0.2, Math.min(10, n)) * 10) / 10;
  }
  if (/(^|\s)반\s*(그릇|공기|인분|접시)?(\s|$)/.test(t)) return 0.5;
  return 1;
}

// 메뉴를 쉼표·+·와/과/랑/하고로 나눠요 ('그릭요거트 1컵, 바나나 1개', '토스트랑 커피')
// 붙어 있는 '랑·이랑·하고'도 나눠요. 붙은 '와·과'는 '사과'처럼 이름의 일부일 수 있어서 띄어 쓴 것만.
const MENU_SPLIT = /\s*[,+·&]\s*|\s+(?:와|과|랑|이랑|하고)\s+|(?<=[가-힣])(?:이랑|랑|하고)\s+/;
export const menuParts = (menu) =>
  String(menu || '')
    .split(MENU_SPLIT)
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * 메뉴 이름 → 자동으로 더할 음식 [{name, amt}] 또는 재료 [{name, ing: true, g}] (확실하지 않으면 빈 목록)
 * 예) '김치찌개 백반' → 김치찌개 + 공기밥, '짜장면 곱빼기' → 짜장면 1.5, '교촌 허니콤보' → 후라이드치킨,
 *     '그릭요거트 1컵, 바나나 1개' → 요거트 + 바나나 120g (나눈 조각마다 음식을 찾고, 없으면 재료로)
 */
export function autoDishes(menu) {
  const text = String(menu || '').trim();
  if (norm(text).length < 2) return [];
  const parts = menuParts(text);
  let out = [];
  for (const p of parts.length > 1 ? parts : [text]) for (const x of autoPart(p)) if (!out.some((y) => y.name === x.name)) out.push(x);
  out = out.slice(0, 6);
  // 백반·정식이면 공기밥도 (밥이 이미 들어간 음식이면 빼고)
  if (out.length && /백반|정식/.test(text) && !out.some((x) => /밥/.test(x.name))) out.push({ name: '공기밥', amt: 1 });
  return out;
}

// 메뉴 한 조각 → 음식(들), 음식이 없으면 재료. 음식에 안 들어간 낱말이 재료 이름과 같으면 그 재료도 더해요 ('그릭요거트 바나나')
function autoPart(text) {
  const q = norm(text);
  if (q.length < 2) return [];
  // 음식 이름이 통째로 들어 있는 곳을 긴 이름부터 겹치지 않게 골라요 ('순대국밥'은 국밥 하나, '김밥 라면'은 둘)
  const hits = [];
  for (const d of DISHES)
    for (const n of [d.name, ...d.alias]) {
      const k = norm(n);
      if (k.length < 2) continue;
      let from = q.indexOf(k);
      while (from >= 0) {
        hits.push({ d, start: from, end: from + k.length, len: k.length });
        from = q.indexOf(k, from + 1);
      }
    }
  hits.sort((a, b) => b.len - a.len || a.start - b.start);
  const taken = [];
  const picked = [];
  for (const h of hits) {
    if (taken.some(([a, b]) => h.start < b && a < h.end)) continue;
    taken.push([h.start, h.end]);
    if (!picked.includes(h.d)) picked.push(h.d);
  }
  const dishes = picked.slice(0, 3);
  if (!dishes.length) {
    for (const [re, to] of MENU_RULES)
      if (re.test(text)) {
        const d = getDish(to(text));
        if (d) return [{ name: d.name, amt: menuQuantity(text, d) }];
        break;
      }
    return menuIngredients(text);
  }
  const out = dishes.map((d) => ({ name: d.name, amt: dishes.length === 1 ? menuQuantity(text, d) : 1 }));
  // 음식 이름에 들어가지 않은 낱말 중 재료 이름과 똑같은 것 ('그릭요거트 바나나 1개' → 바나나)
  const covered = taken.map(([a, b]) => q.slice(a, b));
  const words = text.split(/\s+/);
  for (let i = 0; i < words.length; i++) {
    const m = words[i].match(AMT_RE);
    const w = norm(m ? words[i].replace(m[0], '') : words[i]);
    if (w.length < 2 || covered.some((k) => k.includes(w) || w.includes(k))) continue;
    const food = exactFood(w);
    if (!food || out.some((x) => x.name === food.name)) continue;
    // 양은 같은 낱말('바나나1개')이나 바로 뒤 낱말('바나나 1개')에서
    const am = m || ((words[i + 1] || '').match(AMT_RE) && words[i + 1].match(AMT_RE).index === 0 ? words[i + 1].match(AMT_RE) : null);
    out.push(ingPortion(food, am ? amtNum(am[1]) : 1, am ? am[2] : ''));
  }
  return out;
}

// ---- 메뉴 이름이 재료 이름 + 양일 때: '아보카도 1/3컵', '바나나 1개, 우유 200ml', '닭가슴살 150g' ----
// 음식으로 못 찾았을 때만, 양을 뺀 이름이 재료 표(또는 내가 적어 둔 음식)와 똑같은 것만 골라요.
// '닭가슴살 덮밥'처럼 다른 말이 붙어 있으면 고르지 않아요.
const AMT_RE = /(\d+(?:\.\d+)?(?:\/\d+)?|반)\s*(kg|g|ml|l|큰술|큰스푼|밥숟가락|숟가락|스푼|작은술|티스푼|컵|개|알|쪽|조각|장|송이|줄|모|봉지?|팩|캔)(?![a-z])/i;
function exactFood(name) {
  const q = norm(name);
  if (!q) return null;
  const mine = foods().find((x) => norm(x.name) === q);
  if (mine) return { ...mine, kind: 'custom' };
  return INGREDIENTS.find((r) => norm(r.name) === q || r.alias.some((a) => norm(a) === q)) || null;
}
/** 재료 하나와 적힌 양 → 더한 재료 한 줄 {name, ing: true, g} 또는 {n} */
function ingPortion(food, n, unit) {
  const name = food.name;
  if (!unit) return { name, ing: true, ...defaultPortion(food) };
  const u = unit.toLowerCase();
  const byEa = food.kind === 'custom' && food.per === 'ea';
  let g;
  if (u === 'kg') g = n * 1000;
  else if (u === 'g' || u === 'ml') g = n;
  else if (u === 'l') g = n * 1000;
  else if (/큰술|큰스푼|숟가락|^스푼/.test(u)) g = n * 15;
  else if (/작은술|티스푼/.test(u)) g = n * 5;
  else if (u === '컵') g = n * (foodGroup(name) === 'veg' ? 150 : 200); // 한 컵 200ml, 썬 채소·과일은 150g쯤
  else {
    // 개·알·쪽·조각 같은 개수
    if (byEa) return { name, ing: true, n: Math.max(1, Math.round(n)) };
    g = n * (Number(food.ea) || 100);
  }
  if (byEa) return { name, ing: true, n: 1 };
  return { name, ing: true, g: Math.max(1, Math.round(g)) };
}
export function menuIngredients(menu) {
  const out = [];
  for (const part of menuParts(menu)) {
    let name = part;
    let n = 1;
    let unit = '';
    const m = part.match(AMT_RE);
    if (m) {
      n = amtNum(m[1]);
      unit = m[2] || '';
      name = part.slice(0, m.index) + ' ' + part.slice(m.index + m[0].length);
    }
    name = name.replace(/약|정도|쯤/g, ' ').trim();
    const food = n > 0 ? exactFood(name) : null;
    if (!food || out.some((x) => x.name === food.name)) continue;
    out.push(ingPortion(food, n, unit));
  }
  return out.slice(0, 5);
}

export function searchDishes(text, limit = 8) {
  const q = norm(text);
  if (!q) return [];
  return DISHES.filter((d) => [d.name, ...d.alias].some((n) => norm(n).includes(q))).slice(0, limit);
}

// ---- 재료 · 끼니 영양 ----
/** 재료 한 줄의 영양. 양을 알 수 없거나 표에 없으면 null */
export function ingNutr(it) {
  const food = findFood(it.name);
  if (!food) return null;
  const s = parseSize(it.size);
  if (!s) {
    // 산 용량은 몰라도 쓴 양을 g으로 적었으면 그 무게로 계산해요
    const g = Number(it.used) || 0;
    if (g <= 0 || (food.kind === 'custom' && food.per === 'ea')) return null;
    return addN(ZERO(), food, g / 100);
  }
  const used = Number(it.used) || 0;
  const portion = Number(it.portion) || 1;
  const amount = used > 0 ? used : s.amount * portion;
  if (food.kind === 'custom') {
    if (food.per === 'ea') return s.kind === 'ea' ? addN(ZERO(), food, amount) : null;
    return s.kind === 'ea' ? null : addN(ZERO(), food, amount / 100);
  }
  if (s.kind === 'ea') return food.ea ? addN(ZERO(), food, (amount * food.ea) / 100) : null;
  return addN(ZERO(), food, amount / 100);
}

/** 재료 목록 합계와, 계산하지 못한 재료 이름들 */
export function ingredientsNutr(list) {
  let n = null;
  const unknown = [];
  for (const it of list || []) {
    const name = (it.name || '').trim();
    if (!name) continue;
    const x = ingNutr(it);
    if (x) n = addN(n || ZERO(), x);
    else unknown.push({ name, size: it.size || '', why: findFood(name) ? 'qty' : 'food' });
  }
  return { n: roundN(n), unknown };
}

/**
 * 만들어 둔 음식 한 끼 몫의 영양. 재료로 계산한 값이 먼저이고,
 * 재료를 안 적어서 계산할 수 없으면 이름으로 음식 표의 1인분을 써요 ('콩자반', '김치볶음' 등).
 */
export function batchServing(b) {
  if (!b) return null;
  if (b.nutr) return addN(ZERO(), b.nutr, 1 / Math.max(1, Number(b.servings) || 1));
  let n = null;
  for (const x of autoDishes(b.menu)) {
    const e = x.ing ? extraNutr(x) : getDish(x.name);
    if (e) n = addN(n || ZERO(), e, x.ing ? 1 : Number(x.amt) || 1);
  }
  return n;
}

/**
 * 끼니 한 번의 영양: 직접 적은 값 > (대량 조리 한 끼 몫 또는 재료 합계) + 고른 음식
 * @returns {{n: object|null, src: string, unknown: Array}}
 */
export function mealNutr(d) {
  const m = d.nutrManual;
  if (m && Number(m.kcal) > 0) return { n: roundN(m), src: 'manual', unknown: [] };
  let n = null;
  let unknown = [];
  let src = '';
  if (d.batchId) {
    const per = batchServing(getBatch(d.batchId));
    if (per) {
      n = per;
      src = 'batch';
    }
    // 곁들여 먹은 재료도 더해요
    const r = ingredientsNutr(d.ingredients);
    unknown = r.unknown;
    if (r.n) {
      n = addN(n || ZERO(), r.n);
      src = src || 'ing';
    }
  } else if (d.type === 'home') {
    const r = ingredientsNutr(d.ingredients);
    unknown = r.unknown;
    if (r.n) {
      n = r.n;
      src = 'ing';
    }
  }
  for (const x of d.dishes || []) {
    if (x.ing) {
      const e = extraNutr(x);
      if (!e) continue;
      n = addN(n || ZERO(), e);
      src = src || 'dish';
      continue;
    }
    const dish = getDish(x.name);
    if (!dish) continue;
    n = addN(n || ZERO(), dish, Number(x.amt) || 1);
    src = src || 'dish';
  }
  return { n: roundN(n), src, unknown };
}

/**
 * 음식 목록이 늘어난 뒤 예전 끼니 다시 보기: 그때 몰라서 비어 있던 영양을 채워요.
 * - 직접 적은 영양은 건드리지 않아요
 * - 고른 음식·재료가 없던 끼니는 메뉴 이름에서 음식을 찾아 넣어요 (기록할 때 자동 음식을 끈 끼니는 빼요)
 * - 이미 영양이 있으면 새로 알게 된 게 있어 열량이 늘어날 때만 바꿔요 (지운 내 음식 때문에 줄어들지 않게)
 * @returns {object|null} 바꿀 필드 { dishes?, nutr, nutrSrc } 또는 그대로면 null
 */
export function refreshMealNutr(m) {
  if (!m || m.deleted) return null;
  if (m.nutrSrc === 'manual' || (m.nutrManual && Number(m.nutrManual.kcal) > 0)) return null;
  // 더 새 음식 표로 계산한 끼니는 옛 표를 가진 앱이 건드리지 않아요
  if ((Number(m.nutrDb) || 0) > DB_VERSION) return null;
  let d = m;
  const named = (m.ingredients || []).some((it) => String(it.name || '').trim());
  if (!m.nutr && !m.noAuto && !m.batchId && !(m.dishes || []).length && !(m.type === 'home' && named)) {
    const auto = autoDishes(m.menu);
    if (auto.length) d = { ...m, dishes: auto };
  } else if (!m.noAuto && !m.batchId && (m.dishes || []).length && m.dishes.every((x) => x.auto)) {
    // 메뉴 이름으로 자동으로 넣은 음식만 있는데, 지금 읽으면 더 많이 찾는 경우 ('그릭요거트 1컵, 바나나 1개'의 바나나)
    const auto = autoDishes(m.menu);
    if (auto.length > m.dishes.length) d = { ...m, dishes: auto.map((x) => ({ ...x, auto: true })) };
  }
  const r = mealNutr(d);
  if (!r.n || !(Number(r.n.kcal) > 0)) return null;
  const was = m.nutr ? Number(m.nutr.kcal) || 0 : 0;
  const now = Number(r.n.kcal);
  if (m.nutr) {
    if (now === was && JSON.stringify(roundN(m.nutr)) === JSON.stringify(r.n)) return null;
    // 모든 재료·음식을 지금 표로 계산할 수 있으면 늘든 줄든 지금 값이 맞아요 (예전 표의 잘못된 짝을 고쳐요).
    // 일부를 계산할 수 없으면(내 음식을 지웠을 때 등) 늘 때만 바꿔요.
    if (!mealComplete(d) && !(now > was)) return null;
  }
  return { ...(d !== m ? { dishes: d.dishes } : {}), nutr: r.n, nutrSrc: r.src, nutrDb: DB_VERSION };
}

/** 끼니의 재료·고른 음식·만들어 둔 음식을 지금 표로 모두 계산할 수 있는지 */
function mealComplete(d) {
  if (d.batchId) {
    if (!batchServing(getBatch(d.batchId))) return false;
  }
  if (d.batchId || d.type === 'home') if (ingredientsNutr(d.ingredients).unknown.length) return false;
  for (const x of d.dishes || []) if (x.ing ? !extraNutr(x) : !getDish(x.name)) return false;
  return true;
}

/**
 * 끼니 영양이 어디서 왔는지 한 줄씩: 만들어 둔 음식 한 끼 몫, 재료, 고른 음식, 더한 재료.
 * 계산하지 못한 재료도 n: null과 이유(why)를 담아 돌려줘요.
 * @returns {Array<{name, src: 'batch'|'ing'|'dish'|'extra', amount, n, why?}>}
 */
export function mealBreakdown(d) {
  const out = [];
  if (d.batchId) {
    const b = getBatch(d.batchId);
    const per = batchServing(b);
    if (b) out.push({ name: b.menu, src: 'batch', amount: '1끼', n: roundN(per), why: per ? '' : 'food' });
  }
  if (d.batchId || d.type === 'home') {
    for (const it of d.ingredients || []) {
      const name = (it.name || '').trim();
      if (!name) continue;
      const s = parseSize(it.size);
      const used = Number(it.used) || 0;
      const amount = used > 0 ? (s ? `${used}${s.kind === 'ea' ? s.unit : s.kind}` : `${used}g`) : s ? `${it.size} 전부` : Number(it.portion) && Number(it.portion) !== 1 ? `${Math.round(Number(it.portion) * 100)}%` : '';
      const x = ingNutr(it);
      out.push({ name, src: 'ing', amount, n: x ? roundN(x) : null, why: x ? '' : findFood(name) ? 'qty' : 'food' });
    }
  }
  for (const x of d.dishes || []) {
    if (x.ing) {
      const e = extraNutr(x);
      out.push({ name: x.name, src: 'extra', amount: extraAmount(x), n: e ? roundN(e) : null, why: e ? '' : 'food' });
      continue;
    }
    const dish = getDish(x.name);
    if (!dish) continue;
    const amt = Number(x.amt) || 1;
    out.push({ name: dish.name, src: 'dish', amount: `${amt}${dish.unit}`, n: roundN(addN(ZERO(), dish, amt)) });
  }
  return out;
}

// ---- 몸 · 목표 ----
export const ACTIVITY = [
  [1.2, '거의 앉아 있어요'],
  [1.375, '가볍게 (주 1~3회 운동)'],
  [1.55, '보통 (주 3~5회)'],
  [1.725, '많이 (거의 매일)'],
];
export const RATIOS = [
  ['50:20:30', '균형'],
  ['40:30:30', '고단백'],
  ['30:30:40', '저탄수'],
];
export const GOAL_MODES = [
  ['keep', '유지', 0],
  ['lose', '감량', -400],
  ['gain', '증량', 300],
];

export const body = () => prefs().body || {};
export const targetPref = () => prefs().target || {};

/**
 * 가만히 있어도 쓰는 열량: 기초대사량(Mifflin-St Jeor)과, 평소 활동량을 곱한 하루 소모량.
 * 몸무게·키·나이가 없으면 null
 */
export function burnBase(b = body()) {
  const w = Number(b.weight);
  const h = Number(b.height);
  const a = Number(b.age);
  if (!w || !h || !a) return null;
  const bmr = 10 * w + 6.25 * h - 5 * a + (b.sex === 'm' ? 5 : b.sex === 'f' ? -161 : -78);
  return { bmr: Math.round(bmr), day: Math.round(bmr * (Number(b.activity) || 1.375)) };
}

/** 몸무게·키·나이로 하루 권장 열량을 추정합니다 (Mifflin-St Jeor × 활동량) */
export function suggestKcal(b = body(), mode = targetPref().mode) {
  const base = burnBase(b);
  if (!base) return 0;
  const add = (GOAL_MODES.find((x) => x[0] === mode) || GOAL_MODES[0])[2];
  return Math.round((base.bmr * (Number(b.activity) || 1.375) + add) / 50) * 50;
}

/**
 * 잔여 칼로리 = 먹은 열량 − (기초대사량 × 평소 활동량 + 기록한 운동).
 * 양수면 남은(쌓이는) 열량, 음수면 모자란 열량. 몸 정보가 없으면 null
 */
export function energyBalance(eaten, burn = 0, b = body()) {
  const base = burnBase(b);
  if (!base) return null;
  const spent = base.day + (Number(burn) || 0);
  return { eaten: Math.round(Number(eaten) || 0), bmr: base.bmr, life: base.day - base.bmr, burn: Math.round(Number(burn) || 0), spent, rest: Math.round((Number(eaten) || 0) - spent) };
}

/** 하루 목표 (열량과 탄단지 g). 정하지 않았으면 null */
export function target() {
  const t = targetPref();
  const kcal = Number(t.kcal) || suggestKcal();
  if (!kcal) return null;
  const ratio = (t.ratio || RATIOS[0][0]).split(':').map(Number);
  return { kcal, c: (kcal * ratio[0]) / 400, p: (kcal * ratio[1]) / 400, f: (kcal * ratio[2]) / 900, ratio, auto: !Number(t.kcal) };
}

// ---- 모자란 영양소 채우기 ----
export const MACRO_INFO = { c: { label: '탄수화물', per: 4 }, p: { label: '단백질', per: 4 }, f: { label: '지방', per: 9 } };

/** 탄단지가 열량에서 차지하는 비율 (0~1) */
export function energyShare(n) {
  if (!n) return null;
  const c = (Number(n.c) || 0) * 4;
  const p = (Number(n.p) || 0) * 4;
  const f = (Number(n.f) || 0) * 9;
  const e = c + p + f;
  return e ? { c: c / e, p: p / e, f: f / e } : null;
}

/**
 * 오늘 먹은 것의 탄단지 비율이 목표 비율보다 5%p 넘게 모자란 영양소 (많이 모자란 순).
 * 목표량(g)을 이미 채웠으면 빼요.
 */
export function macroGaps(n, t) {
  const sh = energyShare(n);
  if (!t || !sh) return [];
  const want = { c: t.ratio[0] / 100, p: t.ratio[1] / 100, f: t.ratio[2] / 100 };
  return ['p', 'c', 'f']
    .map((k) => ({ k, label: MACRO_INFO[k].label, have: sh[k], want: want[k], short: want[k] - sh[k], need: Math.max(0, t[k] - (Number(n[k]) || 0)) }))
    .filter((x) => x.short >= 0.05 && x.need >= 3)
    .sort((a, b) => b.short - a.short);
}

// 냉장고에 알맞은 게 없을 때 권하는 음식과 한 번 먹는 양(g)
const IDEAS = {
  p: [['닭가슴살', 100], ['계란', 110, '2개'], ['두부', 150, '반 모'], ['참치', 100, '1캔'], ['그릭요거트', 150, '1컵'], ['고등어', 100]],
  c: [['밥', 210, '1공기'], ['고구마', 150, '1개'], ['바나나', 120, '1개'], ['오트밀', 40], ['식빵', 80, '2장']],
  f: [['견과', 25, '한 줌'], ['아보카도', 75, '반 개'], ['치즈', 20, '1장'], ['땅콩', 20]],
};

const r5 = (v) => Math.round(v / 5) * 5;
// 한 번 먹어서 이만큼은 채워야 권해요 (양배추 200g으로 단백질 4g처럼 별 도움 안 되는 건 빼요)
const MIN_ADD = { p: 7, c: 15, f: 5 };

/** 재료 하나로 그 영양소를 채울 양: 1개 무게가 있으면 개수로, 아니면 g로 (적당한 한 번 양 안에서) */
function portionFor(food, k, need, left, kind) {
  const per = Number(food[k]) || 0;
  if (!per) return null;
  let g = (need / per) * 100;
  const maxKcal = 300; // 한 번에 권하는 양은 300kcal까지
  g = Math.min(g, (maxKcal / Math.max(1, Number(food.kcal) || 1)) * 100);
  if (food.ea && (kind === 'ea' || kind === 'pt' || !kind)) {
    let pcs = Math.max(1, Math.min(3, Math.round(g / food.ea)));
    if (kind === 'ea' && left) pcs = Math.min(pcs, Math.floor(left) || 1);
    return { grams: pcs * food.ea, text: `${pcs}개` };
  }
  g = Math.max(30, Math.min(200, r5(g)));
  if ((kind === 'g' || kind === 'ml') && left) g = Math.min(g, r5(left) || left);
  return { grams: g, text: kind === 'ml' ? `${g}ml` : `${g}g` };
}

/**
 * 모자란 영양소를 채울 음식: 냉장고(재료·만들어 둔 음식)에서 2개, 그 밖의 음식에서 1개를 권해요.
 * 냉장고에 알맞은 게 모자라면 그만큼 일반 음식으로 채워요.
 * 그 영양소 비율이 지금 먹은 것보다 확실히 높은 것만 골라요.
 * @returns {Array<{name, src: 'batch'|'fridge'|'idea', amount, add, kcal, id?}>}
 */
export function gapFoods(gap, { lots = [], batches = [] } = {}, limit = 3, fromFridge = 2) {
  const k = gap.k;
  const rich = (n) => (energyShare(n) || {})[k] || 0;
  const good = (n) => rich(n) >= Math.max(gap.want, gap.have + 0.1);
  const out = [];
  for (const b of batches) {
    const left = b.info ? b.info.left : 0;
    const per = batchServing(b);
    if (!per || !left) continue;
    if (!good(per) || per[k] < MIN_ADD[k]) continue;
    out.push({ name: b.menu, src: 'batch', id: b.id, amount: '1끼', add: Math.round(per[k]), kcal: Math.round(per.kcal), score: rich(per), age: b.info.age || 0 });
  }
  const seen = new Set();
  for (const l of lots) {
    const food = findFood(l.name);
    if (!food || seen.has(food.name)) continue;
    if (!good(food)) continue;
    const pf = portionFor(food, k, gap.need, l.left, l.kind);
    if (!pf) continue;
    seen.add(food.name);
    const m = pf.grams / 100;
    if (food[k] * m < MIN_ADD[k]) continue;
    out.push({ name: l.name, src: 'fridge', amount: pf.text, left: amountText(l.left, l.kind, l.unit), add: Math.round(food[k] * m), kcal: Math.round(food.kcal * m), score: rich(food), age: l.age || 0 });
  }
  // 그 영양소가 풍부한 순, 같으면 오래된 것부터
  out.sort((a, b) => b.score - a.score || b.age - a.age);
  const picked = out.slice(0, Math.min(fromFridge, limit)).map(({ score, age, ...x }) => x);
  // 냉장고에 있는 것과 같은 재료는 '다른 음식'으로 또 권하지 않아요
  const have = new Set(picked.map((x) => (x.src === 'fridge' ? (findFood(x.name) || {}).name : x.name)));
  for (const [name, grams, text] of IDEAS[k]) {
    if (picked.length >= limit) break;
    const food = matchIn(INGREDIENTS, norm(name));
    if (!food || !good(food) || have.has(food.name)) continue;
    const m = grams / 100;
    picked.push({ name, src: 'idea', amount: text || `${grams}g`, add: Math.round(food[k] * m), kcal: Math.round(food.kcal * m) });
  }
  return picked;
}

// ---- 운동 ----
// 강도별 MET (가볍게 · 보통 · 힘들게). 소모 열량 = MET × 몸무게(kg) × 시간(h)
export const WORKOUTS = [
  ['걷기', [2.8, 3.5, 5], true],
  ['러닝', [7, 9.8, 11.5], true],
  ['헬스', [3.5, 5, 6]],
  ['자전거', [4, 6.8, 10], true],
  ['수영', [5.8, 8.3, 10]],
  ['요가·필라테스', [2.5, 3, 4]],
  ['홈트', [3.5, 5, 8]],
  ['등산', [5.3, 6.5, 8], true],
  ['줄넘기', [8.8, 11.8, 12.3]],
  ['기타', [3, 4.5, 6.5]],
];
export const LEVELS = ['가볍게', '보통', '힘들게'];
export const hasDistance = (kind) => !!(WORKOUTS.find((x) => x[0] === kind) || [])[2];
export const workoutName = (w) => (w.kind === '기타' ? (w.name || '').trim() || '운동' : w.kind);

export function workoutKcal(w, weight = Number(body().weight)) {
  if (!weight) return 0;
  const k = WORKOUTS.find((x) => x[0] === w.kind) || WORKOUTS[WORKOUTS.length - 1];
  const met = k[1][Math.min(2, Math.max(0, (Number(w.level) || 2) - 1))];
  return Math.round((met * weight * (Number(w.min) || 0)) / 60);
}
/** 직접 적은 값이 있으면 그것, 아니면 지금 몸무게로 계산 */
export const burned = (w) => (w.kcalManual ? Number(w.kcal) || 0 : workoutKcal(w) || Number(w.kcal) || 0);

export const workoutsOn = (date) => workouts().filter((w) => w.date === date).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
export const workoutsIn = (month) => workouts().filter((w) => (w.date || '').startsWith(month));

/** 페이스: 30분 5km → 6'00"/km */
export function pace(w) {
  const km = Number(w.km);
  const min = Number(w.min);
  if (!km || !min || !['러닝', '걷기'].includes(w.kind)) return '';
  // 초까지 반올림한 뒤 분·초로 나눠요 (5분 59.9초가 5'60"이 되지 않게)
  const sec = Math.round((min / km) * 60);
  return `${Math.floor(sec / 60)}'${String(sec % 60).padStart(2, '0')}"/km`;
}

// ---- 하루 · 한 주 · 한 달 ----
// ---- 물 · 걸음 ----
// 한 잔 크기·하루 목표 잔 수·걸음 기준(이만큼은 '평소 활동량'에 이미 들어 있다고 봐요)
export const DAILY_DEFAULT = { cup: 250, goal: 8, stepBase: 5000 };
export const dailyPref = () => ({ ...DAILY_DEFAULT, ...(prefs().daily || {}) });
export const CUP_SIZES = [200, 250, 300, 500];
/** 그날 마신 물 ml */
export const waterOn = (date) => Number((water().find((r) => r.date === date) || {}).ml) || 0;
/** 그날 걸음 수 */
export const stepsOn = (date) => Number((steps().find((r) => r.date === date) || {}).steps) || 0;
/** 몸무게로 추천하는 하루 물 (몸무게 × 30ml, 잔 수로 반올림) */
export function waterSuggest(b = body(), cup = dailyPref().cup) {
  const w = Number(b.weight);
  return w ? Math.max(4, Math.round((w * 30) / cup)) : 0;
}
/**
 * 걸음으로 더 쓴 열량: 기준 걸음을 넘은 만큼 × 몸무게 × 0.0005 (70kg이면 1만 보 = 약 350kcal 중 기준 넘은 몫)
 * 평소 활동량에 이미 하루 움직임이 들어 있어서, 기준을 넘은 걸음만 더해요.
 */
export function stepKcal(n, weight = Number(body().weight), base = dailyPref().stepBase) {
  if (!weight || !n) return 0;
  return Math.round(Math.max(0, Number(n) - (Number(base) || 0)) * weight * 0.0005);
}
/**
 * 하루 걸음 정리: 걸음 수, 더 쓴 열량, 운동 소모에 넣었는지.
 * 걷기·러닝처럼 거리를 재는 운동을 기록한 날은 걸음과 겹치니 걸음 열량은 참고로만 보여 줘요.
 */
export function dayStepBurn(date, ws = workoutsOn(date)) {
  const n = stepsOn(date);
  const kcal = stepKcal(n);
  const overlap = ws.some((w) => hasDistance(w.kind));
  return { steps: n, kcal, counted: !!kcal && !overlap, overlap };
}
/** 기간 물·걸음 요약: 기록한 날 평균, 목표 채운 날, 1만 보 넘은 날 */
export function rangeDaily(start, end) {
  const p = dailyPref();
  const goalMl = p.goal * p.cup;
  const ws = water().filter((r) => r.date >= start && r.date <= end && Number(r.ml) > 0);
  const ss = steps().filter((r) => r.date >= start && r.date <= end && Number(r.steps) > 0);
  return {
    waterDays: ws.length,
    waterAvg: ws.length ? sum(ws, (r) => r.ml) / ws.length : 0,
    waterGoalDays: ws.filter((r) => Number(r.ml) >= goalMl).length,
    stepDays: ss.length,
    stepAvg: ss.length ? sum(ss, (r) => r.steps) / ss.length : 0,
    step10k: ss.filter((r) => Number(r.steps) >= 10000).length,
  };
}

export function dayNutr(date) {
  const list = mealsOn(date);
  let n = ZERO();
  let known = 0;
  for (const m of list)
    if (m.nutr) {
      n = addN(n, m.nutr);
      known++;
    }
  const ws = workoutsOn(date);
  const st = dayStepBurn(date, ws);
  // 운동 소모 = 운동 기록 + 기준을 넘은 걸음 (걷기·러닝을 기록한 날은 걸음 열량을 빼요)
  return { n: roundN(n), known, missing: list.length - known, count: list.length, burn: sum(ws, burned) + (st.counted ? st.kcal : 0), workouts: ws, steps: st, water: waterOn(date) };
}

function weeksOf(month) {
  const weeks = [];
  const dim = daysInMonth(month);
  for (let day = 1; day <= dim; day++) {
    const date = `${month}-${String(day).padStart(2, '0')}`;
    if (day === 1 || parse(date).getDay() === 1) weeks.push({ label: `${weeks.length + 1}주`, start: date, min: 0, kcal: 0, n: 0 });
    weeks[weeks.length - 1].end = date;
  }
  return weeks;
}

const GROUPS = [
  ['home', '집밥', (m) => m.type === 'home'],
  ['delivery', '배달', (m) => m.type === 'delivery'],
  ['dineout', '외식', (m) => m.type === 'dineout'],
  ['etc', '편의점·카페', (m) => m.type === 'store' || m.type === 'cafe'],
];

export function monthNutr(month) {
  const list = mealsIn(month);
  const byDay = new Map();
  for (const m of list) {
    if (!m.nutr) continue;
    byDay.set(m.date, addN(byDay.get(m.date) || ZERO(), m.nutr));
  }
  const days = [...byDay.values()];
  const tot = days.reduce((a, x) => addN(a, x), ZERO());
  const nd = days.length;
  const avg = nd ? roundN({ kcal: tot.kcal / nd, c: tot.c / nd, p: tot.p / nd, f: tot.f / nd }) : null;
  const energy = tot.c * 4 + tot.p * 4 + tot.f * 9;
  const share = energy ? [(tot.c * 4) / energy, (tot.p * 4) / energy, (tot.f * 9) / energy].map((x) => Math.round(x * 100)) : null;
  const t = target();
  const proteinDays = t ? days.filter((x) => x.p >= t.p * 0.9).length : 0;
  const cost = GROUPS.map(([k, label, fn]) => {
    const ms = list.filter((m) => fn(m) && m.nutr && Number(m.cost) > 0);
    const c = sum(ms, (m) => m.cost);
    const p = sum(ms, (m) => m.nutr.p);
    const kcal = sum(ms, (m) => m.nutr.kcal);
    return { k, label, n: ms.length, per10p: p ? (c / p) * 10 : 0, per1000: kcal ? (c / kcal) * 1000 : 0 };
  }).filter((x) => x.n);
  return { days: nd, avg, share, proteinDays, known: list.filter((m) => m.nutr).length, count: list.length, cost, target: t };
}

export function monthWorkouts(month) {
  const list = workoutsIn(month);
  const weeks = weeksOf(month);
  const kinds = {};
  for (const w of list) {
    const wk = weeks.find((x) => w.date >= x.start && w.date <= x.end);
    if (wk) {
      wk.min += Number(w.min) || 0;
      wk.kcal += burned(w);
      wk.n++;
    }
    const name = workoutName(w);
    kinds[name] = (kinds[name] || 0) + 1;
  }
  return {
    count: list.length,
    days: new Set(list.map((w) => w.date)).size,
    min: sum(list, (w) => w.min),
    kcal: sum(list, burned),
    km: sum(list, (w) => w.km),
    weeks,
    kinds: Object.entries(kinds).sort((a, b) => b[1] - a[1]),
  };
}

/** 인스타 카드용 한 주 요약 */
export function weekHealth(ws) {
  let tot = ZERO();
  let days = 0;
  let min = 0;
  let count = 0;
  for (let i = 0; i < 7; i++) {
    const date = addDays(ws, i);
    const ms = mealsOn(date).filter((m) => m.inCard !== false && m.nutr);
    if (ms.length) {
      days++;
      for (const m of ms) tot = addN(tot, m.nutr);
    }
    for (const w of workoutsOn(date)) {
      min += Number(w.min) || 0;
      count++;
    }
  }
  return { kcal: days ? tot.kcal / days : 0, p: days ? tot.p / days : 0, days, min, count };
}

/** 기간 요약 (홈 화면용): 기록한 날 기준 하루 평균 영양, 운동 시간·횟수·소모 열량 */
export function rangeHealth(start, end) {
  let tot = ZERO();
  const days = new Set();
  let min = 0;
  let count = 0;
  let kcal = 0;
  for (let date = start; date <= end; date = addDays(date, 1)) {
    for (const m of mealsOn(date))
      if (m.nutr) {
        tot = addN(tot, m.nutr);
        days.add(date);
      }
    for (const w of workoutsOn(date)) {
      min += Number(w.min) || 0;
      kcal += burned(w);
      count++;
    }
  }
  const n = days.size;
  return { avg: n ? roundN({ kcal: tot.kcal / n, c: tot.c / n, p: tot.p / n, f: tot.f / n }) : null, days: n, min, count, kcal };
}

// ---- 온라인 가공식품 찾기 (Open Food Facts, 무료 공개 DB) ----
// 검색어만 보내요. 해외 제품이 대부분이라 한국 제품은 영어 이름으로 찾으면 더 잘 나와요.
const OFF_URL = 'https://search.openfoodfacts.org/search';
export async function searchOnline(text, limit = 8) {
  const q = String(text || '').trim();
  if (!q) return [];
  const url = `${OFF_URL}?q=${encodeURIComponent(q)}&page_size=${limit}&fields=product_name,product_name_ko,brands,nutriments,quantity`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`온라인 검색에 실패했어요 (${res.status})`);
  const data = await res.json();
  return (data.hits || data.products || [])
    .map((h) => {
      const n = h.nutriments || {};
      const kcal = Number(n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : NaN));
      const name = String(h.product_name_ko || h.product_name || '').trim();
      const brand = Array.isArray(h.brands) ? h.brands.join(', ') : String(h.brands || '');
      return {
        name,
        brand: brand.replace(/^xx:/, '').replace(/-/g, ' '),
        quantity: String(h.quantity || ''),
        kcal: Math.round(kcal),
        c: r1(n.carbohydrates_100g),
        p: r1(n.proteins_100g),
        f: r1(n.fat_100g),
      };
    })
    .filter((x) => x.name && Number.isFinite(x.kcal) && x.kcal >= 0);
}
