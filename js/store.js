// 기록 저장소: 기록(JSON)은 localStorage, 사진은 IndexedDB에 저장합니다.
// 삭제는 "삭제 표시(tombstone)"로 남겨서 다른 기기와 동기화할 때도 지워지게 합니다.

const DATA_KEY = 'fl.data.v1';
const SETTINGS_KEY = 'fl.settings.v1';

export const MEALS = ['아침', '점심', '저녁', '간식'];

export const TYPES = {
  home: { label: '집밥', bg: '#E4F1E8', fg: '#22663F' },
  delivery: { label: '배달', bg: '#FBE9DC', fg: '#9A4510' },
  dineout: { label: '외식', bg: '#E2EAF6', fg: '#2B5FA8' },
  store: { label: '편의점', bg: '#ECE6F5', fg: '#5E4592' },
  cafe: { label: '카페', bg: '#F1E7DC', fg: '#7A4E22' },
};

export const CATS = {
  grocery: { label: '장보기', color: '#2E7D4F', bg: '#E4F1E8', fg: '#22663F' },
  delivery: { label: '배달', color: '#E8975A', bg: '#FBE9DC', fg: '#9A4510' },
  dineout: { label: '외식', color: '#8DB3E2', bg: '#E2EAF6', fg: '#2B5FA8' },
  cafe: { label: '카페·편의점', color: '#6B4423', bg: '#F1E7DC', fg: '#7A4E22' },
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

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function normalize(d) {
  const out = d && typeof d === 'object' ? d : {};
  return {
    meals: Array.isArray(out.meals) ? out.meals : [],
    purchases: Array.isArray(out.purchases) ? out.purchases : [],
    prefs: {
      budget: 300000,
      handle: '',
      goal: '',
      updatedAt: 0,
      ...(out.prefs && typeof out.prefs === 'object' ? out.prefs : {}),
    },
  };
}

let data = normalize(read(DATA_KEY, null));
const listeners = new Set();

export function onChange(fn) {
  listeners.add(fn);
}

function save(reason = 'local') {
  write(DATA_KEY, data);
  listeners.forEach((fn) => fn(reason));
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export const getData = () => data;
export const prefs = () => data.prefs;
export const meals = () => data.meals.filter((m) => !m.deleted);
export const purchases = () => data.purchases.filter((p) => !p.deleted);
export const getMeal = (id) => meals().find((m) => m.id === id);
export const getPurchase = (id) => purchases().find((p) => p.id === id);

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
  for (const kind of ['meals', 'purchases']) {
    data[kind] = data[kind].map((r) => (r.deleted ? r : { id: r.id, createdAt: r.createdAt, deleted: true, updatedAt: now }));
  }
  save();
}

// reason 'silent': 저장은 하되 화면 전체를 다시 그리지 않음 (입력 중 포커스 유지)
export function setPref(key, value, reason = 'local') {
  data.prefs = { ...data.prefs, [key]: value, updatedAt: Date.now() };
  save(reason);
}

// 다른 기기(또는 백업 파일)의 기록과 합치기: 같은 기록은 더 최근에 고친 쪽을 남깁니다.
export function merge(incoming, reason = 'sync') {
  const r = normalize(incoming);
  let changed = false;
  for (const kind of ['meals', 'purchases']) {
    const map = new Map(data[kind].map((x) => [x.id, x]));
    for (const rec of r[kind]) {
      if (!rec || !rec.id) continue;
      const local = map.get(rec.id);
      if (!local || (rec.updatedAt || 0) > (local.updatedAt || 0)) {
        map.set(rec.id, rec);
        changed = true;
      }
    }
    data[kind] = [...map.values()];
  }
  if ((r.prefs.updatedAt || 0) > (data.prefs.updatedAt || 0)) {
    data.prefs = r.prefs;
    changed = true;
  }
  if (changed) save(reason);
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
