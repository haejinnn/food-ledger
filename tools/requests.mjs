// 앱의 '추가·수정 요청'을 기록 저장소(food-ledger-data)에서 모아 보고, 처리한 요청에 표시를 남겨요.
//   node tools/requests.mjs <기록 저장소 폴더>                       아직 안 된 요청(검토 중 포함) 보기
//   node tools/requests.mjs <기록 저장소 폴더> --all                 반영된 것까지 모두
//   node tools/requests.mjs <기록 저장소 폴더> --json                기계가 읽을 모양으로
//   node tools/requests.mjs <기록 저장소 폴더> --done <id> --reply "v74에서 반영했어요"
//   node tools/requests.mjs <기록 저장소 폴더> --hold <id> --reply "큰 기능이라 결정이 필요해요: …"
// 표시는 그 요청 한 줄만 고치고 updatedAt을 지금으로 올려요. 앱이 다음에 동기화하면 기기에도 '반영됨'·답글이 보여요.
// 고친 뒤에는 기록 저장소에서 git commit · push 해야 앱에 전해져요.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const dir = args[0];
const opt = (k) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : undefined;
};
if (!dir || !fs.existsSync(path.join(dir, 'data'))) {
  console.error('쓰는 법: node tools/requests.mjs <food-ledger-data 폴더> [--all] [--json] [--done|--hold <id> --reply "답글"]');
  process.exit(2);
}

const profFile = path.join(dir, 'data/profiles.json');
const profs = fs.existsSync(profFile) ? JSON.parse(fs.readFileSync(profFile, 'utf8')).profiles || [] : [{ id: 'main', name: '나' }];
const fileOf = (id) => path.join(dir, 'data', id === 'main' ? '' : `u-${id}`, 'ledger.json');

const rows = [];
for (const p of profs) {
  const f = fileOf(p.id);
  if (!fs.existsSync(f)) continue;
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const r of d.requests || []) if (!r.deleted) rows.push({ ...r, who: p.name || p.id, profile: p.id, deletedProfile: !!p.deleted, file: f });
}
rows.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

const id = opt('--done') || opt('--hold');
if (id) {
  const hit = rows.find((r) => r.id === id);
  if (!hit) {
    console.error(`요청 ${id}을(를) 찾지 못했어요`);
    process.exit(1);
  }
  const d = JSON.parse(fs.readFileSync(hit.file, 'utf8'));
  const reply = opt('--reply') || '';
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
  d.requests = d.requests.map((r) => {
    if (r.id !== id) return r;
    const next = { ...r, updatedAt: Date.now() };
    if (opt('--done')) Object.assign(next, { done: true, hold: false, doneDate: today });
    else Object.assign(next, { hold: true });
    if (reply) next.reply = reply;
    return next;
  });
  fs.writeFileSync(hit.file, JSON.stringify(d, null, 1));
  console.log(`${opt('--done') ? '반영됨' : '검토 중'}으로 표시했어요: [${hit.who}] ${hit.text}`);
  process.exit(0);
}

const show = args.includes('--all') ? rows : rows.filter((r) => !r.done);
if (args.includes('--json')) {
  console.log(JSON.stringify(show.map(({ file, ...r }) => r), null, 1));
} else if (!show.length) {
  console.log('아직 안 된 요청이 없어요.');
} else {
  for (const r of show)
    console.log(`${r.done ? '[반영됨]' : r.hold ? '[검토 중]' : '[대기]'} ${r.date || ''} ${r.who}${r.deletedProfile ? '(지운 사용자)' : ''} · ${r.type === 'fix' ? '고쳐 주세요' : '추가해 주세요'} · ${r.id}\n    ${r.text}${r.reply ? `\n    ↳ ${r.reply}` : ''}`);
}
