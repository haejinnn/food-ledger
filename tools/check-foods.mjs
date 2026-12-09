// 동기화된 기록에서 음식 표(js/foods.js)가 모르는 끼니·음식·재료를 찾아요. 기록은 읽기만 해요.
//   node tools/check-foods.mjs <기록 저장소 폴더>        (food-ledger-data를 받아 둔 폴더)
//   node tools/check-foods.mjs <기록 저장소 폴더> --json
// 찾은 이름을 js/foods.js에 넣고(또는 다른 이름으로 덧붙이고) DB_VERSION을 올리면,
// 앱을 열 때 예전 끼니의 영양도 새 표로 다시 계산돼요.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = process.argv[2];
const asJson = process.argv.includes('--json');
if (!dataDir || !fs.existsSync(path.join(dataDir, 'data'))) {
  console.error('쓰는 법: node tools/check-foods.mjs <food-ledger-data 폴더> [--json]');
  process.exit(2);
}
await import(path.join(app, 'tests/setup.js'));
const S = await import(path.join(app, 'js/store.js'));
const N = await import(path.join(app, 'js/nutrition.js'));

const files = [path.join(dataDir, 'data/ledger.json')];
for (const d of fs.readdirSync(path.join(dataDir, 'data')))
  if (d.startsWith('u-') && fs.existsSync(path.join(dataDir, 'data', d, 'ledger.json'))) files.push(path.join(dataDir, 'data', d, 'ledger.json'));

const found = { menus: new Map(), batches: new Map(), dishes: new Map(), ingredients: new Map() };
const add = (m, name, where) => {
  const k = String(name || '').trim();
  if (!k) return;
  if (!m.has(k)) m.set(k, new Set());
  m.get(k).add(where);
};
for (const f of files) {
  if (!fs.existsSync(f)) continue;
  const p = S.addProfile(`점검${Math.random()}`);
  S.switchProfile(p.id);
  S.merge(JSON.parse(fs.readFileSync(f, 'utf8')));
  for (const b of S.batches()) {
    for (const u of N.ingredientsNutr(b.ingredients).unknown) if (u.why === 'food') add(found.ingredients, u.name, `만들어 둔 음식 '${b.menu}'`);
    if (!N.batchServing(b)) add(found.batches, b.menu, '재료 없이 만든 음식');
  }
  for (const m of S.meals()) {
    for (const u of N.ingredientsNutr(m.ingredients).unknown) if (u.why === 'food') add(found.ingredients, u.name, `끼니 '${m.menu}'`);
    for (const x of m.dishes || []) if (x.ing ? !N.extraNutr(x) : !N.getDish(x.name)) add(found.dishes, x.name, `끼니 '${m.menu}'`);
    const manual = m.nutrManual && Number(m.nutrManual.kcal) > 0;
    if (!manual && !m.batchId && !(m.dishes || []).length && !N.mealNutr(m).n && !N.autoDishes(m.menu).length) add(found.menus, m.menu, m.type);
  }
}
const list = (m) => [...m].map(([name, where]) => ({ name, where: [...where].slice(0, 3) }));
const out = {
  dbVersion: N.DB_VERSION,
  menus: list(found.menus),
  batches: list(found.batches),
  dishes: list(found.dishes),
  ingredients: list(found.ingredients),
};
const total = out.menus.length + out.batches.length + out.dishes.length + out.ingredients.length;
if (asJson) console.log(JSON.stringify({ ...out, total }, null, 2));
else {
  const show = (title, xs) => {
    if (!xs.length) return;
    console.log(`\n${title} (${xs.length})`);
    for (const x of xs) console.log(`- ${x.name}  ← ${x.where.join(', ')}`);
  };
  console.log(`음식 표 DB_VERSION ${out.dbVersion}: 표에 없는 이름 ${total}개`);
  show('영양을 못 찾은 끼니 메뉴', out.menus);
  show('영양을 못 찾은 만들어 둔 음식', out.batches);
  show('표에 없는 고른 음식', out.dishes);
  show('표에 없는 재료', out.ingredients);
}
process.exit(total ? 1 : 0);
