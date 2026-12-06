// GitHub 비공개 저장소와 기록 동기화 (선택 기능)
// - 기록: data/ledger.json 한 파일
// - 사진: data/photos/<id>.jpg
// 토큰은 이 기기의 브라우저에만 저장되고, 기록 파일에는 들어가지 않습니다.
import { getData, merge, getSettings, setSettings, meals, getPhoto, putPhoto } from './store.js';

const API = 'https://api.github.com';
const DATA_PATH = 'data/ledger.json';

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

// 연결 확인: 저장소 접근 가능 여부 + 쓰기 권한 + 비공개 여부
export async function testConnection(c = config()) {
  const res = await fetch(repoUrl(c), { headers: headers(c), cache: 'no-store' });
  if (!res.ok) throw await apiError(res);
  const repo = await res.json();
  return { private: !!repo.private, canWrite: repo.permissions ? !!repo.permissions.push : true, fullName: repo.full_name };
}

let running = null;
export function sync() {
  if (!isConfigured()) return Promise.resolve(false);
  if (!running) running = doSync().finally(() => (running = null));
  return running;
}

async function doSync() {
  const c = config();
  setStatus('syncing', '동기화 중…');
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const file = await getFile(c, DATA_PATH);
      let remoteText = '';
      if (file) {
        remoteText = new TextDecoder().decode(await fileBytes(c, DATA_PATH, file));
        try {
          merge(JSON.parse(remoteText));
        } catch {
          throw new Error('저장소의 기록 파일을 읽을 수 없어요.');
        }
      }
      const localText = JSON.stringify(getData(), null, 1);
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
    await pushPhotos(c);
    setSettings({ lastSync: Date.now() });
    setStatus('ok', '동기화 완료');
    return true;
  } catch (e) {
    setStatus('error', e.message || '동기화에 실패했어요.');
    throw e;
  }
}

async function pushPhotos(c) {
  const done = new Set(getSettings().photoSynced || []);
  for (const m of meals()) {
    if (!m.photo || done.has(m.photo)) continue;
    const blob = await getPhoto(m.photo);
    if (!blob) continue;
    const b64 = bytesToB64(new Uint8Array(await blob.arrayBuffer()));
    try {
      await putFile(c, `data/photos/${m.photo}.jpg`, b64, null, '사진 추가');
    } catch (e) {
      if (e.status !== 422) throw e; // 422 = 이미 올라가 있음
    }
    done.add(m.photo);
    setSettings({ photoSynced: [...done] });
  }
}

// 다른 기기에서 찍은 사진을 처음 볼 때 받아옵니다
export async function fetchPhoto(id) {
  if (!isConfigured()) return null;
  const c = config();
  const path = `data/photos/${id}.jpg`;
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
