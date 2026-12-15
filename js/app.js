import * as S from './store.js';
import { MEALS, TYPES, CATS } from './store.js';
import * as T from './stats.js';
import * as Sync from './sync.js';
import { ensureSamples, stripSamples } from './sample.js';
import { drawWeekCard, ensureFonts } from './card.js';
import * as N from './nutrition.js';
import * as PL from './plan.js';
import * as DS from './design.js';
import { $, $$, F, dec, download, esc, finishUndo, fmt, hydrate, num, photoURLs, removeWithUndo, setF, sheet, state, toast, toastEl, toastTimer, undoExpire, undoFn, undoToast, view } from './ui.js';
import { renderHome } from './home.js';
import { TODO_OPEN_DEFAULT, addTodoItems, completeTodo, dayTitle, dropDupes, isOpen, openTodo, prepMenu, refreshTodo, renderShopEdit, saveTodo, todoDate, todoFold } from './todo.js';
import { curOrdersTab, orderTabs, refreshSearch, renderOrders, renderSearch } from './orders.js';
import { batchFoldOpen, batchSort, keepOpen, openLot, pantryPrefs, setLotField } from './pantry.js';
import { cardFile, paintCard, renderCard, renderReport } from './report.js';
import { csv, openProfiles, refreshQuota, renderSettings, requestPersist, syncStatusText, updateBodyHints } from './settings.js';
import { allRequests, applyAutoDishes, closeSheet, growText, ingLeftHint, guessMeal, ingCostText, mealDirty, openBatch, openLeftover, openMeal, openPurchase, openRequests, openStock, openWorkout, refreshBatch, refreshMeal, refreshPurchase, refreshRequest, refreshWorkout, renderDishResults, renderFoodNew, renderIngList, renderIngSuggest, renderItemList, renderNutr, renderPickList, reqLabel, requestList, rescueToast, saveBatch, saveMeal, savePurchase, saveRequest, saveStock, saveWorkout, settleBatch, sizeUnit, toggleIngPicker, useBatch } from './forms.js';

const VIEWS = { home: renderHome, orders: renderOrders, report: renderReport, card: renderCard, settings: renderSettings, search: renderSearch };
export const currentView = () => {
  const v = location.hash.slice(1).split('/')[0];
  return VIEWS[v] ? v : 'home';
};

// ---- 세부 창 제목 옆 '⋯' 메뉴 닫기 ----
function closeSheetMenu(menu) {
  menu.hidden = true;
  const b = menu.previousElementSibling;
  if (b) b.setAttribute('aria-expanded', 'false');
}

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

export function render() {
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

sheet.addEventListener('close', () => {
  // 닫자마자 다른 창을 다시 열었으면(닫힘 알림이 늦게 오면) 새 창을 지우지 않아요
  if (sheet.open) return;
  if (F && F.photoURL) URL.revokeObjectURL(F.photoURL);
  if (F && F.scans) F.scans.forEach((s) => URL.revokeObjectURL(s.url));
  setF(null);
  rescueToast();
  sheet.innerHTML = '';
});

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
  if (e.target.matches('textarea.grow')) growText(e.target); // 메모 칸은 적는 만큼 늘어나요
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
    const lf = row.querySelector('[data-left]');
    if (lf) {
      const h = ingLeftHint(it);
      lf.textContent = h.text;
      lf.hidden = !h.text;
      lf.classList.toggle('warn', h.warn);
      lf.classList.toggle('none', h.none);
    }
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
    // 이름·용량을 고치면 다른 품목이 되니 쓴 양 안내는 숨겨요
    if (el.dataset.item !== 'price') {
      const ul = row.querySelector('[data-itemleft]');
      if (ul) ul.hidden = true;
    }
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
    }
    refreshForm();
    if (F.kind === 'meal' && groupBtn.dataset.group === 'type') applyAutoDishes();
    return;
  }
  // 열린 '⋯' 메뉴는 바깥을 누르거나 메뉴 항목을 고르면 닫혀요
  const openMenu = document.querySelector('.sheet-menu:not([hidden])');
  if (openMenu && (!e.target.closest('.sheet-more') || e.target.closest('[role="menuitem"]'))) closeSheetMenu(openMenu);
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
    case 'water': {
      // 그날 줄의 ml를 한 잔씩 바꿔요 (0 아래로는 안 내려가요)
      const date = btn.dataset.date || T.today();
      const ml = Math.max(0, N.waterOn(date) + Number(btn.dataset.n) * N.dailyPref().cup);
      S.upsert('water', { id: S.waterId(date), date, ml });
      return;
    }
    case 'copy-inbox-url': {
      try {
        await navigator.clipboard.writeText(Sync.inboxUrl());
        return toast('주소를 복사했어요. 단축어의 URL 칸에 붙여 넣어 주세요');
      } catch {
        $('#inbox-url')?.select();
        return toast('주소를 길게 눌러 복사해 주세요');
      }
    }
    case 'set-daily': {
      S.setPref('daily', { ...(S.prefs().daily || {}), [btn.dataset.k]: Number(btn.dataset.val) });
      return;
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
      else {
        // 전에 일부를 쓰고 남은 재료는 쓴 양을 남은 만큼으로 채워요 (비워 두면 산 양 전부로 계산돼서 재료비·영양이 부풀어요)
        const used = x.partial ? Math.round(x.left * 10) / 10 : '';
        F.d.ingredients.push({ name: x.name, size: x.size, price: x.price, portion: 1, used });
        if (used) toast(`${x.name} 남은 ${T.amountText(x.left, x.kind, x.unit)}만큼으로 넣었어요. 쓴 양을 확인해 주세요`);
      }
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
        time: now,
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
        time: now,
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
      const open = allRequests().filter((x) => !x.done);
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
    case 'batch-leftover':
      return openLeftover(btn.dataset.id);
    case 'batch-reopen': {
      const b = S.getBatch(F.d.id);
      closeSheet();
      if (!b) return;
      const eaten = S.meals().filter((m) => m.batchId === b.id).length;
      const { leftover, ...rest } = b; // 정리해 둔 남은 끼니도 지워요
      S.upsert('batches', { ...rest, closed: false, closedAt: '', servings: Math.max(Number(b.servings) || 1, eaten + 1) });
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
    case 'sheet-menu': {
      const menu = btn.nextElementSibling;
      if (!menu.hidden) return closeSheetMenu(menu);
      menu.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      return menu.querySelector('[role="menuitem"]')?.focus({ preventScroll: true });
    }
    case 'pick-store':
      F.d.store = (F.d.store || '').trim() === btn.dataset.val ? '' : btn.dataset.val;
      $('#p-store', sheet).value = F.d.store;
      $('#p-store-f', sheet).hidden = true;
      return refreshPurchase();
    case 'store-own': {
      // 목록에 없는 구매처는 '직접 입력'을 눌러 적어요
      $('#p-store-f', sheet).hidden = false;
      if ($$('[data-action="pick-store"]', sheet).some((b) => b.dataset.val === (F.d.store || '').trim())) {
        F.d.store = '';
        $('#p-store', sheet).value = '';
        refreshPurchase();
      }
      return $('#p-store', sheet).focus();
    }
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
      const blob = new Blob([JSON.stringify(stripSamples(S.getData()), null, 1)], { type: 'application/json' }); // 로컬 예시 기록은 빼요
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
  if (el.dataset.steps !== undefined) {
    // 걸음 수: 적으면 그날 줄을 만들거나 고치고, 비우면 지워요
    const date = el.dataset.date || T.today();
    const n = num(el.value);
    if (n) S.upsert('steps', { id: S.stepsId(date), date, steps: n, src: 'manual' });
    else if (N.stepsOn(date)) S.remove('steps', S.stepsId(date));
    return;
  }
  if (el.dataset.daily) {
    const v = num(el.value);
    S.setPref('daily', { ...(S.prefs().daily || {}), [el.dataset.daily]: v || N.DAILY_DEFAULT[el.dataset.daily] }, 'silent');
    return toast('저장했어요');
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
export let drag = null;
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
  ensureSamples({ configured: Sync.isConfigured() }); // 로컬 예시 기록도 새 날짜 기준으로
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
// 로컬(localhost)에서 볼 때는 예시 기록을 오늘 기준으로 채워 둬요 (동기화를 연결하지 않았을 때만)
ensureSamples({ configured: Sync.isConfigured() });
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
