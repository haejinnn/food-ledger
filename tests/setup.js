// 브라우저에만 있는 localStorage와 IndexedDB를 테스트용으로 흉내 냅니다.
// 앱 모듈(store.js 등)보다 먼저 import 해야 해요.

class MemoryStorage {
  #m = new Map();
  /** 이 값이 true면 setItem이 '저장 공간 부족' 오류를 냅니다 */
  failWrites = false;
  get length() {
    return this.#m.size;
  }
  key(i) {
    return [...this.#m.keys()][i] ?? null;
  }
  getItem(k) {
    return this.#m.has(k) ? this.#m.get(k) : null;
  }
  setItem(k, v) {
    if (this.failWrites) throw new DOMException('저장 공간 부족', 'QuotaExceededError');
    this.#m.set(k, String(v));
  }
  removeItem(k) {
    this.#m.delete(k);
  }
  clear() {
    this.#m.clear();
  }
}

/** 가짜 IndexedDB: 데이터베이스 이름 → (저장소 이름 → Map) */
const dbs = new Map();
const storeOf = (db, name) => {
  if (!dbs.has(db)) dbs.set(db, new Map());
  const d = dbs.get(db);
  if (!d.has(name)) d.set(name, new Map());
  return d.get(name);
};

/** 사진 저장소(IndexedDB 'food-ledger'의 photos)의 내용: id → Blob */
export const photos = storeOf('food-ledger', 'photos');
/** 기록 보관함(IndexedDB 'food-ledger-records'의 records)의 내용: 키 → 기록 */
export const records = storeOf('food-ledger-records', 'records');
/** 이 값이 true면 IndexedDB 쓰기가 '저장 공간 부족'으로 실패합니다 */
export const idb = { failWrites: false };

const clone = (v) => {
  try {
    return structuredClone(v);
  } catch {
    return v; // 복사할 수 없는 값(일부 Blob 등)은 그대로
  }
};

function makeDb(name) {
  return {
    objectStoreNames: { contains: (s) => dbs.has(name) && dbs.get(name).has(s) },
    createObjectStore: (s) => storeOf(name, s),
    close() {},
    transaction(storeName, mode = 'readonly') {
      let failed = false;
      const m = storeOf(name, storeName);
      const write = (fn) => {
        if (mode !== 'readwrite') throw new DOMException('read only', 'ReadOnlyError');
        if (idb.failWrites) failed = true;
        else fn();
        return {};
      };
      const store = {
        // 진짜 IndexedDB처럼 넣는 순간 값을 복사해요
        put: (v, k) => write(() => m.set(k, clone(v))),
        delete: (k) => write(() => m.delete(k)),
        clear: () => write(() => m.clear()),
        get: (k) => ({ result: m.has(k) ? clone(m.get(k)) : undefined }),
      };
      const t = { objectStore: () => store, error: null };
      setTimeout(() => {
        if (failed) {
          t.error = new DOMException('저장 공간 부족', 'QuotaExceededError');
          if (t.onerror) t.onerror();
          if (t.onabort) t.onabort();
        } else if (t.oncomplete) t.oncomplete();
      });
      return t;
    },
  };
}

globalThis.localStorage = new MemoryStorage();
globalThis.indexedDB = {
  open(name) {
    const req = {};
    setTimeout(() => {
      const isNew = !dbs.has(name);
      req.result = makeDb(name);
      if (isNew && req.onupgradeneeded) req.onupgradeneeded();
      dbs.has(name) || dbs.set(name, new Map());
      req.onsuccess();
    });
    return req;
  },
};

/** IndexedDB 작업이 끝날 때까지 잠깐 기다립니다 */
export const settle = () => new Promise((r) => setTimeout(r, 10));
