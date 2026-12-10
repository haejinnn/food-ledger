// 기록 저장소: 기록과 사진은 IndexedDB에, 사용자 목록과 이 기기 설정은 localStorage에 저장합니다.
// 기록은 앱을 열 때 모두 메모리로 읽어 두고, 고칠 때마다 IndexedDB에 저장해요.
// (예전에는 기록도 localStorage에 있었어요. 처음 열 때 옮기고, 예전 것은 비상용으로 그대로 둬요.)
// IndexedDB를 쓸 수 없는 브라우저에서는 예전처럼 localStorage에 저장합니다.
// 삭제는 "삭제 표시(tombstone)"로 남겨서 다른 기기와 동기화할 때도 지워지게 합니다.

const SETTINGS_KEY = 'fl.settings.v1';
const PROFILES_KEY = 'fl.profiles.v1';
// 사용자마다 기록을 따로 저장합니다. 처음 사용자('main')는 예전 저장 위치를 그대로 써요.
const dataKey = (id) => (id === 'main' ? 'fl.data.v1' : `fl.data.v1.${id}`);

export const MEALS = ['아침', '점심', '저녁', '간식'];

// 분류 색: 버튼·진행(초록)과 경고(호박색)와 겹치지 않게 분류마다 따로 정해요
export const TYPES = {
  home: { label: '집밥', bg: '#DDF1EE', fg: '#0F6B63' },
  delivery: { label: '배달', bg: '#F3E6F6', fg: '#8A3B9E' },
  dineout: { label: '외식', bg: '#E2EAF6', fg: '#2B5FA8' },
  store: { label: '편의점', bg: '#EFEAE0', fg: '#5F5545' },
  cafe: { label: '카페', bg: '#F1E7DC', fg: '#7A4E22' },
};

export const CATS = {
  grocery: { label: '장보기', color: '#7C8F2A', bg: '#EEF1DC', fg: '#5B6B1F' },
  delivery: { label: '배달', color: '#A75BB8', bg: '#F3E6F6', fg: '#8A3B9E' },
  dineout: { label: '외식', color: '#6E9BD6', bg: '#E2EAF6', fg: '#2B5FA8' },
  cafe: { label: '카페·편의점', color: '#8B5E34', bg: '#F1E7DC', fg: '#7A4E22' },
  etc: { label: '기타', color: '#B8B2A5', bg: '#EFECE5', fg: '#4A4740' },
};

// 끼니 유형 → 가계부 지출 분류 (집밥은 장보기로 이미 지출된 것이므로 제외)
export const TYPE_TO_CAT = { delivery: 'delivery', dineout: 'dineout', store: 'cafe', cafe: 'cafe' };

function read(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}

// localStorage는 5MB 안팎이라 가득 차면 저장이 실패해요. 앱이 멈추지 않게 false를 돌려줍니다.
function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// 마지막으로 기록을 저장할 때 실패했는지 (설정 화면 경고용)
let dataWriteFailed = false;
export const storageFull = () => dataWriteFailed;

// ---- 기록 보관함 (IndexedDB) ----
// 사진과 다른 데이터베이스를 써요. 같은 데이터베이스의 버전을 올리면, 예전 버전 앱이 열린 탭이 있을 때 열리지 않거든요.
const RECORDS_DB = 'food-ledger-records';
let recDb = null; // 열려 있으면 기록을 여기에 저장
const cache = new Map(); // 사용자 id → 기록

function openRecords() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(RECORDS_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('records');
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close(); // 나중에 새 버전이 열리려 하면 비켜 줘요
      resolve(db);
    };
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('blocked'));
  });
}

function recTx(mode, fn) {
  return new Promise((resolve, reject) => {
    const t = recDb.transaction('records', mode);
    const r = fn(t.objectStore('records'));
    t.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('abort'));
  });
}

function withTimeout(p, ms) {
  let timer;
  const t = new Promise((_, rej) => (timer = setTimeout(() => rej(new Error('timeout')), ms)));
  return Promise.race([p, t]).finally(() => clearTimeout(timer));
}

/** 앱을 열 때 모든 사용자의 기록을 읽어 둡니다. 예전 localStorage 기록은 처음 한 번 옮겨요. */
// IndexedDB로 옮긴 뒤에 IndexedDB가 열리지 않으면(드물게 iOS 등) localStorage에는 옮기기 전 기록만 남아 있어요.
// 그때는 '예전 기록을 보고 있다'고 알리고, 그동안 적은 기록은 표시해 두었다가 다음에 IndexedDB가 열리면 합쳐요.
let stale = false;
export const storageStale = () => stale;
const STALE_KEY = 'fl.staleWrites.v1';
const staleIds = () => read(STALE_KEY, []) || [];

const IDB_WAIT = globalThis.__flIdbWait || [4000, 8000]; // 테스트에서만 짧게 바꿔요
async function openWithRetry() {
  try {
    return await withTimeout(openRecords(), IDB_WAIT[0]);
  } catch {
    return withTimeout(openRecords(), IDB_WAIT[1]); // 한 번 더, 조금 더 기다려 봐요
  }
}

async function loadAll(ids) {
  try {
    if (typeof indexedDB === 'undefined') throw new Error('no indexedDB');
    recDb = await openWithRetry();
    for (const id of ids) {
      let d = await recTx('readonly', (st) => st.get(dataKey(id)));
      if (d === undefined) {
        const old = read(dataKey(id), null);
        if (old) {
          d = old;
          await recTx('readwrite', (st) => st.put(old, dataKey(id)));
        }
      }
      cache.set(id, normalize(d));
    }
    // 지난번에 IndexedDB가 안 열려 localStorage에 적어 둔 기록을 합쳐요 (고친 시각이 더 나중인 쪽이 남아요)
    for (const id of staleIds()) {
      const local = read(dataKey(id), null);
      if (!local) continue;
      const target = cache.get(id) || normalize(null);
      mergeCore(local, target);
      cache.set(id, target);
      await recTx('readwrite', (st) => st.put(target, dataKey(id)));
    }
    try {
      localStorage.removeItem(STALE_KEY);
      localStorage.setItem('fl.inIdb.v1', '1');
    } catch {}
  } catch {
    recDb = null; // IndexedDB를 못 쓰면 예전처럼 localStorage에서 읽고 써요
    cache.clear();
    stale = read('fl.inIdb.v1', null) === 1; // 전에 IndexedDB로 옮겼으면 localStorage 기록은 예전 것이에요
  }
}

/** 그 사용자의 기록 (메모리에 없으면 비어 있는 기록) */
function loadCached(id) {
  if (!cache.has(id)) cache.set(id, normalize(recDb ? null : read(dataKey(id), null)));
  return cache.get(id);
}

/** 기록을 보관합니다. 저장했으면 true */
function persist(id, d) {
  if (!recDb) {
    if (stale && !staleIds().includes(id)) write(STALE_KEY, [...staleIds(), id]);
    return Promise.resolve(write(dataKey(id), d));
  }
  try {
    // put은 부르는 순간 값을 복사하므로, 그 뒤에 기록을 고쳐도 섞이지 않아요
    return recTx('readwrite', (st) => st.put(d, dataKey(id))).then(
      () => true,
      () => false,
    );
  } catch {
    return Promise.resolve(false);
  }
}

/** 기록을 어디에 저장하고 있는지: 'idb' 또는 'local' */
export const storageMode = () => (recDb ? 'idb' : 'local');

/** 이 기기에 저장된 기록의 대략적인 크기(바이트) */
export function dataBytes() {
  let n = 0;
  for (const d of cache.values()) n += JSON.stringify(d).length * 2;
  return n;
}

function normalize(d) {
  const out = d && typeof d === 'object' ? d : {};
  return {
    meals: Array.isArray(out.meals) ? out.meals : [],
    purchases: Array.isArray(out.purchases) ? out.purchases : [],
    templates: Array.isArray(out.templates) ? out.templates : [],
    batches: Array.isArray(out.batches) ? out.batches : [],
    workouts: Array.isArray(out.workouts) ? out.workouts : [],
    foods: Array.isArray(out.foods) ? out.foods : [],
    todos: Array.isArray(out.todos) ? out.todos : [],
    requests: Array.isArray(out.requests) ? out.requests : [],
    water: Array.isArray(out.water) ? out.water : [], // 하루 한 줄 { id: 'wa-날짜', date, ml }
    steps: Array.isArray(out.steps) ? out.steps : [], // 하루 한 줄 { id: 'st-날짜', date, steps, src }
    prefs: {
      budget: 300000,
      handle: '',
      goal: '',
      updatedAt: 0,
      ...(out.prefs && typeof out.prefs === 'object' ? out.prefs : {}),
    },
  };
}

// ---- 사용자(프로필) ----
// 목록은 이 기기에 저장하고, 동기화할 때 저장소의 data/profiles.json과 합칩니다.
function readProfiles() {
  const p = read(PROFILES_KEY, null) || {};
  const list = Array.isArray(p.list) ? p.list.filter((x) => x && x.id) : [];
  if (!list.some((x) => x.id === 'main')) list.unshift({ id: 'main', name: '나', updatedAt: 0 });
  const active = list.some((x) => x.id === p.active && !x.deleted) ? p.active : 'main';
  return { list, active };
}
let prof = readProfiles();
const saveProfiles = () => write(PROFILES_KEY, prof);

export const profiles = () => prof.list.filter((x) => !x.deleted);
export const allProfiles = () => prof.list;
export const activeId = () => prof.active;
export const activeProfile = () => prof.list.find((x) => x.id === prof.active);

export function addProfile(name) {
  const p = { id: uid(), name: String(name).trim().slice(0, 12), updatedAt: Date.now() };
  prof.list.push(p);
  saveProfiles();
  listeners.forEach((fn) => fn('profiles'));
  return p;
}

export function renameProfile(id, name) {
  const p = prof.list.find((x) => x.id === id);
  if (!p) return;
  p.name = String(name).trim().slice(0, 12) || p.name;
  p.updatedAt = Date.now();
  saveProfiles();
  listeners.forEach((fn) => fn('profiles'));
}

// 목록에서만 빼요. 저장소에 올라간 그 사용자의 기록 파일은 남아 있어요.
export function removeProfile(id) {
  const p = prof.list.find((x) => x.id === id);
  if (!p || id === 'main' || id === prof.active) return;
  p.deleted = true;
  p.updatedAt = Date.now();
  saveProfiles();
  cache.delete(id);
  try {
    localStorage.removeItem(dataKey(id));
  } catch {}
  if (recDb) recTx('readwrite', (st) => st.delete(dataKey(id))).catch(() => {});
  listeners.forEach((fn) => fn('profiles'));
}

export function switchProfile(id) {
  if (!profiles().some((x) => x.id === id) || id === prof.active) return false;
  prof.active = id;
  saveProfiles();
  data = loadCached(id);
  listeners.forEach((fn) => fn('switch'));
  return true;
}

/** 저장소의 사용자 목록과 합칩니다. 바뀌었으면 true */
export function mergeProfiles(remote) {
  let changed = false;
  for (const r of Array.isArray(remote) ? remote : []) {
    if (!r || !r.id) continue;
    const local = prof.list.find((x) => x.id === r.id);
    if (!local) {
      prof.list.push({ id: r.id, name: String(r.name || '').slice(0, 12), updatedAt: r.updatedAt || 0, ...(r.deleted ? { deleted: true } : {}) });
      changed = true;
    } else if ((r.updatedAt || 0) > (local.updatedAt || 0)) {
      Object.assign(local, { name: String(r.name || local.name).slice(0, 12), updatedAt: r.updatedAt, deleted: !!r.deleted });
      if (!r.deleted) delete local.deleted;
      changed = true;
    }
  }
  let switched = false;
  if (!profiles().some((x) => x.id === prof.active)) {
    // 지금 쓰던 사용자가 다른 기기에서 빠졌으면 처음 사용자로 돌아가요
    prof.active = 'main';
    data = loadCached('main');
    switched = true;
  }
  if (changed) {
    saveProfiles();
    listeners.forEach((fn) => fn(switched ? 'switch' : 'profiles'));
  }
  return changed;
}

await loadAll(prof.list.filter((x) => !x.deleted).map((x) => x.id));
let data = loadCached(prof.active);
const listeners = new Set();

export function onChange(fn) {
  listeners.add(fn);
}

/** 마지막 저장이 끝날 때까지 기다립니다 (테스트·사용자 바꾸기 전) */
let lastSave = Promise.resolve();
export const saved = () => lastSave;

function save(reason = 'local') {
  cache.set(prof.active, data);
  const p = persist(prof.active, data).then((ok) => {
    dataWriteFailed = !ok;
    // 화면에는 그대로 보이지만 이 기기에 남지 않았어요. 앱에서 알리고, 동기화가 켜져 있으면 저장소에는 올라가요.
    if (!ok) listeners.forEach((fn) => fn('storage-full'));
  });
  lastSave = lastSave.then(() => p);
  listeners.forEach((fn) => fn(reason));
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export const getData = () => data;
export const prefs = () => data.prefs;
export const meals = () => data.meals.filter((m) => !m.deleted);
export const purchases = () => data.purchases.filter((p) => !p.deleted);
export const templates = () => data.templates.filter((t) => !t.deleted);
export const batches = () => data.batches.filter((b) => !b.deleted);
export const getBatch = (id) => batches().find((b) => b.id === id);
export const workouts = () => data.workouts.filter((w) => !w.deleted);
export const getWorkout = (id) => workouts().find((w) => w.id === id);
export const foods = () => data.foods.filter((f) => !f.deleted);
export const getMeal = (id) => meals().find((m) => m.id === id);
export const getPurchase = (id) => purchases().find((p) => p.id === id);
export const todos = () => data.todos.filter((t) => !t.deleted);
export const getTodo = (id) => todos().find((t) => t.id === id);
// 앱에 바라는 점(추가·수정 요청)
export const requests = () => data.requests.filter((r) => !r.deleted);
// 물·걸음: 하루 한 줄. id가 날짜로 정해져 있어서 기기마다 따로 만들어도 같은 줄로 합쳐져요
export const water = () => data.water.filter((r) => !r.deleted);
export const steps = () => data.steps.filter((r) => !r.deleted);
export const waterId = (date) => `wa-${date}`;
export const stepsId = (date) => `st-${date}`;

// 준비할 일 종류
// 종류마다 색과 아이콘이 달라요 (목록에서 한눈에 구분되게)
export const TODO_KINDS = {
  prep: { label: '밀프랩', hint: '여러 끼를 한 번에 만들어 두기', bg: '#FBE7F0', fg: '#9C2E62', icon: 'pot' },
  ready: { label: '손질·준비', short: '손질', hint: '채소 손질, 해동, 도시락 싸기', bg: '#DDF1EE', fg: '#0F6B63', icon: 'knife' },
  shop: { label: '장보기', hint: '사러 갈 것', bg: '#EEF1DC', fg: '#5B6B1F', icon: 'cart' },
  etc: { label: '기타', hint: '', bg: '#EFECE5', fg: '#4A4740', icon: 'checklist' },
};

export function upsert(kind, rec) {
  const list = data[kind];
  const now = Date.now();
  const next = { ...rec, updatedAt: now };
  if (!next.id) {
    next.id = uid();
    next.createdAt = now;
  }
  const i = list.findIndex((r) => r.id === next.id);
  if (i >= 0) list[i] = next;
  else list.push(next);
  save();
  return next;
}

export function remove(kind, id) {
  const list = data[kind];
  const i = list.findIndex((r) => r.id === id);
  if (i < 0) return;
  list[i] = { id, createdAt: list[i].createdAt, deleted: true, updatedAt: Date.now() };
  save();
}

export function removeAll() {
  const now = Date.now();
  for (const kind of ['meals', 'purchases', 'batches', 'workouts', 'todos', 'requests', 'water', 'steps']) {
    data[kind] = data[kind].map((r) => (r.deleted ? r : { id: r.id, createdAt: r.createdAt, deleted: true, updatedAt: now }));
  }
  save();
}

// reason 'silent': 저장은 하되 화면 전체를 다시 그리지 않음 (입력 중 포커스 유지)
export function setPref(key, value, reason = 'local') {
  const now = Date.now();
  data.prefs = { ...data.prefs, [key]: value, _t: { ...prefStamps(data.prefs), [key]: now }, updatedAt: now };
  save(reason);
}

// 설정 항목마다 고친 시각. 예전 기록(항목별 시각이 없던 때)은 모든 항목을 전체 수정 시각으로 봐요.
function prefStamps(p) {
  if (p && p._t && typeof p._t === 'object') return { ...p._t };
  const t = {};
  for (const k of Object.keys(p || {})) if (k !== '_t' && k !== 'updatedAt') t[k] = Number(p.updatedAt) || 0;
  return t;
}

/** 설정 합치기: 기기마다 다른 항목을 고쳤어도 서로 덮어쓰지 않게 항목별로 더 최근 것을 남겨요 */
export function mergePrefs(local, remote) {
  const lt = prefStamps(local);
  const rt = prefStamps(remote);
  const out = { ...local };
  const t = { ...lt };
  let changed = false;
  for (const k of Object.keys(remote || {})) {
    if (k === '_t' || k === 'updatedAt') continue;
    if ((rt[k] || 0) > (lt[k] || 0)) {
      out[k] = remote[k];
      t[k] = rt[k];
      changed = true;
    }
  }
  if (!changed) return { prefs: local, changed: false };
  out._t = t;
  out.updatedAt = Math.max(Number(local.updatedAt) || 0, Number(remote.updatedAt) || 0);
  return { prefs: out, changed: true };
}

// 다른 기기(또는 백업 파일)의 기록과 합치기: 같은 기록은 더 최근에 고친 쪽을 남깁니다.
export function merge(incoming, reason = 'sync') {
  const changed = mergeCore(incoming);
  if (changed) save(reason);
  return changed;
}

// 다른 사용자의 기록을 잠깐 꺼내 계산할 때 (리포트의 '우리 집 전체')
export function peek(id, fn) {
  if (id === prof.active) return fn();
  const keep = data;
  data = loadCached(id);
  try {
    return fn();
  } finally {
    data = keep;
  }
}

// 다른 사용자의 기록을 저장소에서 받아 이 기기에 합쳐 둡니다 (올리지는 않아요)
export function mergeInto(id, incoming) {
  if (id === prof.active) return merge(incoming);
  const keep = data;
  data = loadCached(id);
  try {
    const changed = mergeCore(incoming);
    if (changed) persist(id, data);
    return changed;
  } finally {
    data = keep;
  }
}

export function notify(reason) {
  listeners.forEach((fn) => fn(reason));
}

function mergeCore(incoming, target = data) {
  const data = target; // 다른 보관 기록에 합칠 때도 같은 규칙을 써요
  const r = normalize(incoming);
  let changed = false;
  const dropped = []; // 다른 기기에서 지웠거나 바꾼 끼니 사진 → 이 기기에서도 정리
  for (const kind of ['meals', 'purchases', 'templates', 'batches', 'workouts', 'foods', 'todos', 'requests', 'water', 'steps']) {
    const map = new Map(data[kind].map((x) => [x.id, x]));
    for (const rec of r[kind]) {
      if (!rec || !rec.id) continue;
      const local = map.get(rec.id);
      if (!local || (rec.updatedAt || 0) > (local.updatedAt || 0)) {
        if (kind === 'meals' && local && !local.deleted && local.photo && (rec.deleted || rec.photo !== local.photo)) dropped.push(local.photo);
        map.set(rec.id, rec);
        changed = true;
      }
    }
    data[kind] = [...map.values()];
  }
  if (dropped.length) {
    const used = new Set(data.meals.filter((m) => !m.deleted && m.photo).map((m) => m.photo));
    dropped.filter((id) => !used.has(id)).forEach((id) => deletePhoto(id));
  }
  const mp = mergePrefs(data.prefs, r.prefs);
  if (mp.changed) {
    data.prefs = mp.prefs;
    changed = true;
  }
  return changed;
}

// 이 기기에만 저장되는 설정 (동기화 토큰 등은 절대 기록 파일에 넣지 않습니다)
export function getSettings() {
  return read(SETTINGS_KEY, {});
}

export function setSettings(patch) {
  const next = { ...getSettings(), ...patch };
  write(SETTINGS_KEY, next);
  return next;
}

// ---- 사진 (IndexedDB) ----
let dbPromise;
function idb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open('food-ledger', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('photos');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function tx(mode, fn) {
  return idb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction('photos', mode);
        const result = fn(t.objectStore('photos'));
        t.oncomplete = () => resolve(result && 'result' in result ? result.result : undefined);
        t.onerror = () => reject(t.error);
      }),
  );
}

export const putPhoto = (id, blob) => tx('readwrite', (s) => s.put(blob, id));
export const getPhoto = (id) => tx('readonly', (s) => s.get(id)).catch(() => null);
export const deletePhoto = (id) => tx('readwrite', (s) => s.delete(id)).catch(() => {});
export const clearPhotos = () => tx('readwrite', (s) => s.clear()).catch(() => {});

// 사용자가 이 기기에서 지운 사진: 기기에서 지우고, 동기화 때 저장소에서도 지우도록 적어 둡니다.
export function discardPhoto(id, pid = prof.active) {
  if (!id) return Promise.resolve();
  const trash = (getSettings().photoTrash || []).filter((x) => !(x.id === id && x.pid === pid));
  setSettings({ photoTrash: [...trash, { pid, id }] });
  return deletePhoto(id);
}

// 지운 끼니의 사진은 '되돌리기'를 누를 수 있는 동안 남겨 둡니다.
// 그 사이 앱을 닫아도 다음에 열 때 정리하도록 적어 둬요.
const pendingOf = () => (getSettings().photoPending || []).filter((x) => x && x.id);
export function holdPhoto(id, pid = prof.active) {
  if (!id) return;
  setSettings({ photoPending: [...pendingOf().filter((x) => !(x.id === id && x.pid === pid)), { pid, id }] });
}
/** 붙잡아 둔 사진을 놓아줍니다. discard면 아무 끼니도 쓰지 않을 때 지워요 */
export function releasePhoto(id, discard, pid = prof.active) {
  setSettings({ photoPending: pendingOf().filter((x) => !(x.id === id && x.pid === pid)) });
  if (discard && !peek(pid, () => meals().some((m) => m.photo === id))) return discardPhoto(id, pid);
  return Promise.resolve();
}
/** 앱을 열 때: 지난번에 정리하지 못한 사진을 정리합니다 */
export async function sweepPendingPhotos() {
  for (const x of pendingOf()) {
    const exists = !x.pid || x.pid === 'main' || prof.list.some((p) => p.id === x.pid && !p.deleted);
    await releasePhoto(x.id, true, exists ? x.pid : prof.active);
  }
}

// 사진은 긴 변 1080px JPEG로 줄여서 저장합니다 (용량 절약 + 동기화 속도).
export async function resizeImage(file, max = 1080, quality = 0.82) {
  let source;
  try {
    source = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    source = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }
  const w = source.width;
  const h = source.height;
  const scale = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}
