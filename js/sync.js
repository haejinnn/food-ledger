// GitHub 비공개 저장소와 기록 동기화 (선택 기능)
// - 사용자 목록: data/profiles.json
// - 기록: 처음 사용자는 data/ledger.json, 추가한 사용자는 data/u-<id>/ledger.json
// - 사진: 같은 폴더 아래 photos/<id>.jpg
// - 받은 편지함: 같은 폴더 아래 inbox/steps-<날짜>-<시각>.json (아이폰 단축어가 올린 걸음 수. 가져온 뒤 지워요)
// 토큰은 이 기기의 브라우저에만 저장되고, 기록 파일에는 들어가지 않습니다.
import { stripSamples } from './sample.js';
import { getData, merge, getSettings, setSettings, meals, getPhoto, putPhoto, activeId, allProfiles, mergeProfiles, profiles, mergeInto, notify, upsert, steps as stepRecords, stepsId } from './store.js';

const API = 'https://api.github.com';
const PROFILES_PATH = 'data/profiles.json';
const baseDir = (pid) => (pid === 'main' ? 'data' : `data/u-${pid}`);
const dataPath = (pid) => `${baseDir(pid)}/ledger.json`;
const photoPath = (pid, id) => `${baseDir(pid)}/photos/${id}.jpg`;
const inboxDir = (pid) => `${baseDir(pid)}/inbox`;

const statusListeners = new Set();
let status = { state: 'idle', message: '' };

export function onStatus(fn) {
  statusListeners.add(fn);
}
export const getStatus = () => status;
function setStatus(state, message = '') {
  status = { state, message };
  statusListeners.forEach((fn) => fn(status));
}

export function config() {
  return getSettings().gh || {};
}
export function isConfigured() {
  const c = config();
  return !!(c.owner && c.repo && c.token);
}

function headers(c, accept = 'application/vnd.github+json') {
  return { Authorization: `Bearer ${c.token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28' };
}
const repoUrl = (c) => `${API}/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}`;
const contentUrl = (c, path) => `${repoUrl(c)}/contents/${path}`;
const branch = (c) => c.branch || 'main';

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function apiError(res) {
  let detail = '';
  try {
    detail = (await res.json()).message || '';
  } catch {}
  const messages = {
    401: '토큰이 올바르지 않거나 만료됐어요.',
    403: '토큰 권한이 부족해요. 저장소의 Contents 읽기·쓰기 권한을 확인하세요.',
    404: '저장소를 찾을 수 없어요. 계정 이름, 저장소 이름, 토큰 권한을 확인하세요.',
  };
  return new ApiError(res.status, messages[res.status] || `GitHub 오류 (${res.status}) ${detail}`.trim());
}

// ---- base64 ----
function bytesToB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function b64ToBytes(b64) {
  const s = atob(b64.replace(/\s/g, ''));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
const textToB64 = (text) => bytesToB64(new TextEncoder().encode(text));

// ---- contents API ----
async function getFile(c, path) {
  const res = await fetch(`${contentUrl(c, path)}?ref=${encodeURIComponent(branch(c))}`, { headers: headers(c), cache: 'no-store' });
  if (res.status === 404) return null;
  if (!res.ok) throw await apiError(res);
  return res.json();
}

async function fileBytes(c, path, file) {
  if (file.content && file.encoding === 'base64') return b64ToBytes(file.content);
  // 1MB가 넘는 파일은 raw로 받아옵니다
  const res = await fetch(`${contentUrl(c, path)}?ref=${encodeURIComponent(branch(c))}`, {
    headers: headers(c, 'application/vnd.github.raw+json'),
    cache: 'no-store',
  });
  if (!res.ok) throw await apiError(res);
  return new Uint8Array(await res.arrayBuffer());
}

async function deleteFile(c, path, sha, message) {
  const res = await fetch(contentUrl(c, path), {
    method: 'DELETE',
    headers: { ...headers(c), 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, sha, branch: branch(c) }),
  });
  if (!res.ok && res.status !== 404) throw await apiError(res);
}

async function putFile(c, path, b64, sha, message) {
  const body = { message, content: b64, branch: branch(c) };
  if (sha) body.sha = sha;
  const res = await fetch(contentUrl(c, path), {
    method: 'PUT',
    headers: { ...headers(c), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await apiError(res);
  return res.json();
}

// ---- 아이폰 단축어로 올린 걸음 수 ----
// 단축어가 inbox/steps-2026-12-10-1500.json 같은 파일을 올려요. 내용은 { "date", "steps" } 또는 숫자만('8,423 걸음'도 돼요).
const STEP_FILE = /^steps-(\d{4}-\d{2}-\d{2})(?:-\d{2,6})?\.(?:json|txt)$/;
/** 단축어 파일 → { date, steps } (읽을 수 없으면 null) */
export function parseStepFile(name, text) {
  const m = String(name || '').match(STEP_FILE);
  if (!m) return null;
  let date = m[1];
  let raw = text;
  try {
    const o = JSON.parse(text);
    if (o && typeof o === 'object') {
      raw = o.steps;
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(o.date || ''))) date = o.date;
    } else raw = o;
  } catch {}
  const t = String(raw ?? '').replace(/,/g, '').match(/\d+(?:\.\d+)?/);
  if (!t) return null;
  return { date, steps: Math.round(Number(t[0])) };
}
/** 단축어 '주소' 칸에 넣을 앞부분: 여기에 '날짜-시각.json'을 붙여요 */
export const inboxUrl = (c = config(), pid = activeId()) => `${contentUrl(c, inboxDir(pid))}/steps-`;

/**
 * 받은 편지함의 걸음 수를 기록에 넣고 파일은 지워요. 같은 날은 더 큰 수를 남겨요
 * (하루 걸음은 늘기만 해서, 오후 3시·8시에 올라오면 8시 것이, 직접 더 큰 수를 적었으면 그게 남아요).
 */
async function pullInbox(c, pid) {
  const list = await getFile(c, inboxDir(pid));
  if (!Array.isArray(list)) return false;
  let changed = false;
  for (const f of list.filter((x) => x && x.type === 'file' && STEP_FILE.test(x.name)).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (activeId() !== pid) return changed;
    const file = await getFile(c, f.path);
    if (!file) continue;
    const x = parseStepFile(f.name, new TextDecoder().decode(await fileBytes(c, f.path, file)));
    if (!x) continue; // 읽을 수 없는 파일은 남겨 둬요 (단축어를 고친 뒤 확인할 수 있게)
    const cur = stepRecords().find((r) => r.date === x.date);
    if (!cur || Number(cur.steps) < x.steps) {
      upsert('steps', { id: stepsId(x.date), date: x.date, steps: x.steps, src: 'shortcut' });
      changed = true;
    }
    await deleteFile(c, f.path, file.sha || f.sha, '걸음 수 가져옴');
  }
  return changed;
}

// 연결 확인: 저장소 접근 가능 여부 + 쓰기 권한 + 비공개 여부
export async function testConnection(c = config()) {
  const res = await fetch(repoUrl(c), { headers: headers(c), cache: 'no-store' });
  if (!res.ok) throw await apiError(res);
  const repo = await res.json();
  return { private: !!repo.private, canWrite: repo.permissions ? !!repo.permissions.push : true, fullName: repo.full_name };
}

let running = null;
let again = false;
export function sync() {
  if (!isConfigured()) return Promise.resolve(false);
  if (running) {
    // 이미 올리는 중이면 그 사이 고친 기록을 놓치지 않게, 끝난 뒤 한 번 더 돌아요
    again = true;
    return running;
  }
  running = (async () => {
    let r;
    do {
      again = false;
      r = await doSync();
    } while (again && isConfigured());
    return r;
  })().finally(() => {
    running = null;
    again = false;
  });
  return running;
}

// 다른 사용자로 바꾸기 전에 지금 사용자의 기록을 마저 올리고, 진행 중인 동기화가 끝나길 기다립니다
export async function flush() {
  clearTimeout(timer);
  // 진행 중이던 동기화가 실패해도 마지막 기록은 한 번 더 올려 봐요
  try {
    if (running) await running;
  } catch {}
  try {
    if (isConfigured()) await sync();
  } catch {}
}

async function syncProfiles(c) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const file = await getFile(c, PROFILES_PATH);
    let remoteText = '';
    if (file) {
      remoteText = new TextDecoder().decode(await fileBytes(c, PROFILES_PATH, file));
      try {
        mergeProfiles(JSON.parse(remoteText).profiles);
      } catch {}
    }
    const list = allProfiles().map(({ id, name, updatedAt, deleted }) => ({ id, name, updatedAt: updatedAt || 0, ...(deleted ? { deleted } : {}) }));
    const localText = JSON.stringify({ profiles: list }, null, 1);
    if (localText === remoteText) return;
    if (!file && list.length === 1 && list[0].id === 'main' && !list[0].updatedAt) return; // 사용자를 추가·변경한 적 없으면 파일을 만들지 않아요
    try {
      await putFile(c, PROFILES_PATH, textToB64(localText), file && file.sha, '사용자 목록 동기화');
      return;
    } catch (e) {
      if ((e.status === 409 || e.status === 422) && attempt < 2) continue;
      throw e;
    }
  }
}

async function doSync() {
  const c = config();
  const pid = activeId();
  const DATA_PATH = dataPath(pid);
  setStatus('syncing', '동기화 중…');
  try {
    await syncProfiles(c);
    // 아이폰 단축어가 올린 걸음 수를 먼저 넣어 두면, 아래에서 함께 올라가요
    await pullInbox(c, pid).catch(() => {});
    for (let attempt = 0; attempt < 3; attempt++) {
      const file = await getFile(c, DATA_PATH);
      if (activeId() !== pid) throw new Error('사용자가 바뀌어 동기화를 멈췄어요. 다시 시도해 주세요.');
      let remoteText = '';
      if (file) {
        remoteText = new TextDecoder().decode(await fileBytes(c, DATA_PATH, file));
        try {
          merge(JSON.parse(remoteText));
        } catch {
          throw new Error('저장소의 기록 파일을 읽을 수 없어요.');
        }
      }
      const localText = JSON.stringify(stripSamples(getData()), null, 1); // 로컬 예시 기록은 올리지 않아요
      if (localText === remoteText) break;
      try {
        await putFile(c, DATA_PATH, textToB64(localText), file && file.sha, `기록 동기화 ${new Date().toISOString().slice(0, 16)}`);
        break;
      } catch (e) {
        // 다른 기기가 그 사이 저장했으면 다시 받아서 합칩니다
        if ((e.status === 409 || e.status === 422) && attempt < 2) continue;
        throw e;
      }
    }
    await pushPhotos(c, pid);
    await trashPhotos(c, pid);
    await pullOthers(c, pid);
    setSettings({ lastSync: Date.now() });
    setStatus('ok', '동기화 완료');
    return true;
  } catch (e) {
    setStatus('error', e.message || '동기화에 실패했어요.');
    throw e;
  }
}

// 다른 사용자의 기록도 받아 둡니다 (리포트의 '우리 집 전체'용). 1분에 한 번만.
let lastPull = 0;
async function pullOthers(c, pid) {
  const others = profiles().filter((p) => p.id !== pid);
  if (!others.length || Date.now() - lastPull < 60000) return;
  lastPull = Date.now();
  let changed = false;
  for (const p of others) {
    if (activeId() !== pid) return;
    try {
      const path = dataPath(p.id);
      const file = await getFile(c, path);
      if (file && mergeInto(p.id, JSON.parse(new TextDecoder().decode(await fileBytes(c, path, file))))) changed = true;
    } catch {}
  }
  if (changed) notify('others');
}

async function pushPhotos(c, pid) {
  const done = new Set(getSettings().photoSynced || []);
  for (const m of meals()) {
    if (activeId() !== pid) return;
    if (!m.photo || done.has(m.photo)) continue;
    const blob = await getPhoto(m.photo);
    if (!blob) continue;
    const b64 = bytesToB64(new Uint8Array(await blob.arrayBuffer()));
    try {
      await putFile(c, photoPath(pid, m.photo), b64, null, '사진 추가');
    } catch (e) {
      if (e.status !== 422) throw e; // 422 = 이미 올라가 있음
    }
    done.add(m.photo);
    setSettings({ photoSynced: [...done] });
  }
}

// 이 기기에서 지운 사진을 저장소에서도 지웁니다. 실패하면 목록에 남겨 두고 다음 동기화 때 다시 해요.
async function trashPhotos(c, pid) {
  const trash = getSettings().photoTrash || [];
  for (const t of trash) {
    if (activeId() !== pid) return;
    const valid = t && /^[a-z0-9]+$/i.test(String(t.id)) && /^[a-z0-9]+$/i.test(String(t.pid));
    // 그 사이 되살린 기록이 이 사진을 다시 쓰고 있으면 지우지 않아요
    const inUse = valid && t.pid === pid && meals().some((m) => m.photo === t.id);
    if (valid && !inUse) {
      const path = photoPath(t.pid, t.id);
      const file = await getFile(c, path);
      if (file && file.sha) await deleteFile(c, path, file.sha, '사진 삭제');
    }
    const s = getSettings();
    setSettings({
      photoTrash: (s.photoTrash || []).filter((x) => !(x.id === t.id && x.pid === t.pid)),
      photoSynced: (s.photoSynced || []).filter((x) => x !== t.id),
    });
  }
}

// 다른 기기에서 찍은 사진을 처음 볼 때 받아옵니다
export async function fetchPhoto(id) {
  if (!isConfigured()) return null;
  const c = config();
  const path = photoPath(activeId(), id);
  const file = await getFile(c, path);
  if (!file) return null;
  const blob = new Blob([await fileBytes(c, path, file)], { type: 'image/jpeg' });
  await putPhoto(id, blob);
  const done = new Set(getSettings().photoSynced || []);
  done.add(id);
  setSettings({ photoSynced: [...done] });
  return blob;
}

// 저장할 때마다 바로 올리지 않고 잠깐 모아서 올립니다
let timer = null;
export function schedule(delay = 4000) {
  if (!isConfigured()) return;
  clearTimeout(timer);
  timer = setTimeout(() => sync().catch(() => {}), delay);
}
