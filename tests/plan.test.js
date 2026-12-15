import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshUser, purchase } from './helpers.js';
import * as S from '../js/store.js';
import * as PL from '../js/plan.js';

const TODAY = '2026-12-09'; // 수요일
const todo = (o) => S.upsert('todos', { title: '할 일', kind: 'prep', done: false, ...o });

test('이번 주말: 평일이면 그 주 토요일, 주말이면 그날', () => {
  assert.equal(PL.weekendOf('2026-12-09'), '2026-12-12');
  assert.equal(PL.weekendOf('2026-12-12'), '2026-12-12');
  assert.equal(PL.weekendOf('2026-12-13'), '2026-12-13');
});

test('할 일 묶기: 지난 일 · 오늘 · 내일 · 이번 주 · 나중에 · 날짜 없음, 끝낸 일은 따로', () => {
  freshUser();
  todo({ title: '지난', date: '2026-12-07' });
  todo({ title: '오늘', date: TODAY });
  todo({ title: '내일', date: '2026-12-10' });
  todo({ title: '주말', date: '2026-12-12' });
  todo({ title: '다음 달', date: '2027-01-05' });
  todo({ title: '언젠가', date: '' });
  todo({ title: '끝낸 일', date: TODAY, done: true, doneAt: 5 });
  const { groups, done, openCount } = PL.todoGroups(TODAY);
  assert.deepEqual(
    groups.map((g) => [g.key, g.items.map((t) => t.title)]),
    [
      ['overdue', ['지난']],
      ['today', ['오늘']],
      ['tomorrow', ['내일']],
      ['week', ['주말']],
      ['later', ['다음 달']],
      ['someday', ['언젠가']],
    ],
  );
  assert.equal(openCount, 6);
  assert.deepEqual(done.map((t) => t.title), ['끝낸 일']);
});

test('홈 화면: 모레까지 할 일과 날짜 없는 일만, 날짜 순으로', () => {
  freshUser();
  todo({ title: '모레', date: '2026-12-11' });
  todo({ title: '글피', date: '2026-12-12' });
  todo({ title: '어제', date: '2026-12-08' });
  todo({ title: '언젠가', date: '' });
  const r = PL.upcomingTodos(TODAY, 2);
  assert.deepEqual(r.items.map((t) => t.title), ['어제', '모레']);
  assert.equal(r.more, 1);
  assert.equal(r.total, 4);
});

test('매주 반복: 다음 주 같은 요일로, 한참 지나서 끝내면 앞으로 오는 같은 요일로', () => {
  const t = { id: 'x', title: '밀프랩', kind: 'prep', date: '2026-12-06', repeat: 'weekly', done: false, batchId: 'b', createdAt: 1, updatedAt: 1 };
  assert.deepEqual(PL.nextRepeat(t, '2026-12-06'), { title: '밀프랩', kind: 'prep', date: '2026-12-13', repeat: 'weekly', done: false });
  assert.equal(PL.nextRepeat(t, '2026-12-30').date, '2027-01-03');
  assert.equal(PL.nextRepeat({ ...t, repeat: '' }, TODAY), null);
});

test('할 일 추천: 오래된 재료, 거의 다 쓴 재료, 이미 적은 일은 빼요', () => {
  freshUser();
  const lots = [
    { name: '양배추', age: 8, left: 800, amount: 1000 },
    { name: '우유', age: 1, left: 100, amount: 1000 },
  ];
  const prep = PL.todoIdeas('prep', { lots, batches: [], list: [] });
  assert.equal(prep[0].title, '양배추로 밀프랩');
  assert.equal(PL.todoIdeas('prep', { lots: [{ name: '계란', age: 9, left: 5, amount: 30 }], batches: [], list: [] })[0].title, '계란으로 밀프랩');
  assert.ok(prep.length <= 6);
  // 거의 다 쓴 재료는 장보기 목록의 '살 것' 추천으로 보여요
  assert.deepEqual(PL.lowItems(lots), ['우유']);
  assert.equal(PL.todoIdeas('shop', { lots, batches: [], list: [] })[0].title, '장보기');
  const again = PL.todoIdeas('prep', { lots, batches: [], list: [{ title: '양배추로 밀프랩', done: false }] });
  assert.ok(!again.some((x) => x.title === '양배추로 밀프랩'));
  const ending = PL.todoIdeas('prep', { lots: [], batches: [{ info: { left: 1 } }], list: [] });
  assert.equal(ending[0].title, '다음 밀프랩 준비');
});

test('할 일도 다른 기기와 합쳐지고, 모든 기록 삭제 때 함께 지워져요', () => {
  freshUser();
  const a = todo({ title: '내 할 일' });
  S.merge({ todos: [{ id: 'remote', title: '다른 기기 할 일', kind: 'shop', createdAt: 1, updatedAt: 1 }] });
  assert.deepEqual(S.todos().map((t) => t.title).sort(), ['내 할 일', '다른 기기 할 일']);
  S.merge({ todos: [{ id: a.id, deleted: true, updatedAt: a.updatedAt + 1 }] });
  assert.deepEqual(S.todos().map((t) => t.title), ['다른 기기 할 일']);
  S.removeAll();
  assert.equal(S.todos().length, 0);
});

test('냉장고 재료로 할 일 추천을 만들 때 실제 냉장고 계산을 써요', () => {
  freshUser();
  purchase({ date: '2026-11-01', items: [{ name: '양파', size: '1kg', price: 3000 }] });
  const ideas = PL.todoIdeas('ready');
  assert.equal(ideas[0].title, '양파 손질해 두기');
});

test('조사: 받침에 따라 로/으로', () => {
  assert.equal(PL.withRo('두부'), '두부로');
  assert.equal(PL.withRo('계란'), '계란으로');
  assert.equal(PL.withRo('쌀'), '쌀로');
  assert.equal(PL.withRo('Spam'), 'Spam(으)로');
});

test('탭 순서: 저장한 순서를 쓰고, 모르는 키는 빼고, 새 탭은 뒤에 붙여요', () => {
  const def = ['todo', 'pantry', 'list', 'price'];
  assert.deepEqual(PL.applyOrder(def, undefined), def);
  assert.deepEqual(PL.applyOrder(def, ['price', 'list']), ['price', 'list', 'todo', 'pantry']);
  assert.deepEqual(PL.applyOrder(def, ['old', 'list', 'list']), ['list', 'todo', 'pantry', 'price']);
});

test('탭 옮기기: 한 칸씩, 끝을 넘지 않아요', () => {
  const l = ['a', 'b', 'c'];
  assert.deepEqual(PL.moveKey(l, 'c', -1), ['a', 'c', 'b']);
  assert.deepEqual(PL.moveKey(l, 'a', -1), ['a', 'b', 'c']);
  assert.deepEqual(PL.moveKey(l, 'a', 1), ['b', 'a', 'c']);
  assert.deepEqual(PL.moveKey(l, 'x', 1), ['a', 'b', 'c']);
  assert.deepEqual(l, ['a', 'b', 'c']);
});

test('설정에서 값을 undefined로 주면 지워져요 (탭 순서 기본값으로 되돌리기)', () => {
  S.setSettings({ ordersOrder: ['list'] });
  S.setSettings({ ordersOrder: undefined });
  assert.equal('ordersOrder' in S.getSettings(), false);
});

test('끌어서 옮기기: 묶음별 새 날짜, 이미 맞는 날짜면 그대로', () => {
  // TODAY = 2026-12-09 수요일
  assert.equal(PL.groupDate('today', TODAY, ''), TODAY);
  assert.equal(PL.groupDate('tomorrow', TODAY, ''), '2026-12-10');
  assert.equal(PL.groupDate('week', TODAY, ''), '2026-12-12');
  assert.equal(PL.groupDate('week', TODAY, '2026-12-13'), '2026-12-13');
  assert.equal(PL.groupDate('week', '2026-12-11', ''), '2026-12-13'); // 금요일: 내일이 토요일이면 모레
  assert.equal(PL.groupDate('later', TODAY, ''), '2026-12-16');
  assert.equal(PL.groupDate('later', TODAY, '2026-12-30'), '2026-12-30');
  assert.equal(PL.groupDate('someday', TODAY, TODAY), '');
  assert.equal(PL.groupDate('overdue', TODAY, ''), null);
  assert.equal(PL.groupDate('done', TODAY, ''), null);
});

test('장보기 목록: 한 번에 여러 개 넣기, 체크, 진행', () => {
  assert.deepEqual(PL.splitItems(['우유, 계란', '두부·양파,, 우유', '- 대파'].join('\n')),['우유', '계란', '두부', '양파', '대파']);
  assert.deepEqual(PL.splitItems('  '), []);
  let items = PL.addItems([], ['우유', '계란']);
  items = PL.addItems(items, ['계란', '두부']);
  assert.deepEqual(items.map((x) => x.name), ['우유', '계란', '두부']);
  const t = { title: '장보기', kind: 'shop', items };
  assert.deepEqual(PL.shopProgress(t), { done: 0, total: 3 });
  const t2 = PL.toggleItem(t, 1);
  assert.deepEqual(PL.shopProgress(t2), { done: 1, total: 3 });
  assert.equal(t.items[1].done, false); // 원래 할 일은 그대로
  assert.deepEqual(PL.shopProgress(PL.toggleItem(t2, 1)), { done: 0, total: 3 });
  assert.deepEqual(PL.shopProgress({ title: '냉장고 정리' }), { done: 0, total: 0 });
});

test('장보기 목록: 매주 반복하면 체크를 풀고 다시 넣어요', () => {
  const t = { id: 'x', title: '장보기', kind: 'shop', date: TODAY, repeat: 'weekly', done: true, purchaseId: 'p1', items: [{ name: '우유', done: true }, { name: '계란', done: false }] };
  const nx = PL.nextRepeat(t, TODAY);
  assert.equal(nx.date, '2026-12-16');
  assert.deepEqual(nx.items, [{ name: '우유', done: false }, { name: '계란', done: false }]);
  assert.equal(nx.purchaseId, undefined);
});

test('장보기에 하나 넣기: 가장 빠른 장보기 할 일에 더하고, 없으면 새로 만들어요', () => {
  const none = PL.addToShop('두부', TODAY, []);
  assert.equal(none.created, true);
  assert.equal(none.todo.kind, 'shop');
  assert.deepEqual(none.todo.items, [{ name: '두부', done: false }]);
  const list = [
    { id: 'a', title: '주말 장보기', kind: 'shop', date: '2026-12-12', done: false, items: [{ name: '우유', done: false }] },
    { id: 'b', title: '장보기', kind: 'shop', date: '2026-12-10', done: false },
    { id: 'c', title: '끝난 장보기', kind: 'shop', date: '2026-12-01', done: true },
  ];
  const r = PL.addToShop('두부', TODAY, list);
  assert.equal(r.todo.id, 'b');
  assert.deepEqual(r.todo.items, [{ name: '두부', done: false }]);
  assert.equal(PL.addToShop('우유', TODAY, [list[0]]).dup, true);
});

test('밀프랩 재료: 냉장고에 있는 것과 사야 할 것을 나눠요', () => {
  const lots = [
    { name: '하림 닭가슴살 1kg', left: 600, amount: 1000, kind: 'g', unit: '', age: 2 },
    { name: '브로콜리', left: 1, amount: 1, kind: 'pt', unit: '', age: 6 },
    { name: '현미', left: 2000, amount: 4000, kind: 'g', unit: '', age: 20 },
  ];
  assert.equal(PL.findLots('닭가슴살', lots).length, 1); // 이름 일부만 맞아도
  assert.equal(PL.findLots('브로 콜리', lots).length, 1); // 띄어쓰기는 무시
  assert.equal(PL.findLots('소', lots).length, 0); // 한 글자는 일부 맞춤으로 찾지 않아요
  const r = PL.prepStock([{ name: '닭가슴살' }, { name: '브로콜리' }, { name: '양파' }], lots);
  assert.deepEqual(r.list.map((x) => [x.name, x.have]), [['닭가슴살', true], ['브로콜리', true], ['양파', false]]);
  assert.equal(r.have, 2);
  assert.equal(r.need, 1);
  assert.deepEqual(PL.pantryNames(lots), ['현미', '브로콜리', '하림 닭가슴살 1kg']); // 오래된 것부터
});

test('A 방식: 밀프랩의 없는 재료를 장보기 목록에 한 번 복사해요', () => {
  const lots = [{ name: '계란', left: 10, amount: 30, kind: 'ea', unit: '개', age: 3, size: '30구', price: 8900 }];
  const prep = { id: 'p1', title: '주말 밀프랩', kind: 'prep', date: '2026-12-12', done: false, items: [{ name: '계란' }, { name: '닭가슴살' }, { name: '브로콜리' }] };
  // 장보기 할 일이 없으면 밀프랩 전날로 새로 만들어요
  const r1 = PL.prepToShop(prep, TODAY, [prep], lots);
  assert.equal(r1.created, true);
  assert.equal(r1.todo.date, '2026-12-11');
  assert.deepEqual(r1.todo.items, [{ name: '닭가슴살', done: false, from: 'p1' }, { name: '브로콜리', done: false, from: 'p1' }]);
  // 밀프랩 날까지 있는 장보기 중 가장 빠른 것에 넣고, 이미 있는 이름은 빼요
  const shopA = { id: 's1', title: '장보기', kind: 'shop', date: '2026-12-10', done: false, items: [{ name: '닭가슴살', done: false }] };
  const shopLate = { id: 's2', title: '다음 주 장보기', kind: 'shop', date: '2026-12-20', done: false };
  const r2 = PL.prepToShop(prep, TODAY, [prep, shopA, shopLate], lots);
  assert.equal(r2.todo.id, 's1');
  assert.deepEqual(r2.added, ['브로콜리']);
  // 다시 눌러도 더 넣을 게 없으면 아무것도 바꾸지 않아요
  const r3 = PL.prepToShop(prep, TODAY, [prep, r2.todo], lots);
  assert.equal(r3.todo, null);
  // 지난 밀프랩이면 오늘 날짜로 만들어요
  assert.equal(PL.prepToShop({ ...prep, date: '2026-12-01' }, TODAY, [], lots).todo.date, TODAY);
  // 다 있으면 넣을 게 없어요
  assert.equal(PL.prepToShop({ ...prep, items: [{ name: '계란' }] }, TODAY, [], lots).todo, null);
});

test('만들었어요: 밀프랩 재료로 대량 조리 재료를 채워요', () => {
  const lots = [
    { name: '하림 닭가슴살 1kg', size: '1kg', price: 12900, left: 1000, amount: 1000, kind: 'g', age: 9 },
    { name: '하림 닭가슴살 1kg', size: '1kg', price: 11900, left: 1000, amount: 1000, kind: 'g', age: 1 },
  ];
  assert.deepEqual(PL.prepIngredients([{ name: '닭가슴살' }, { name: '양파' }], lots), [
    { name: '하림 닭가슴살 1kg', size: '1kg', price: 12900, portion: 1, used: '' },
    { name: '양파', size: '', price: 0, portion: 1, used: '' },
  ]);
});

test('지출 기록의 품목과 같은 이름은 장보기 목록에서 체크해요', () => {
  const made = new Date(2026, 11, 8, 10).getTime(); // 12월 8일에 만든 장보기
  const shop = { id: 's1', title: '장보기', kind: 'shop', date: '2026-12-09', done: false, createdAt: made, items: [{ name: '우유', done: false }, { name: '계란', done: false }, { name: '두부', done: true }] };
  const other = { id: 's2', title: '주말 장보기', kind: 'shop', date: '2026-12-12', done: false, createdAt: made, items: [{ name: '양파', done: false }] };
  const prep = { id: 'p1', title: '밀프랩', kind: 'prep', done: false, items: [{ name: '우유' }] };
  const p = { date: '2026-12-09', items: [{ name: '서울우유 1L' }, { name: '바나나' }] };
  const r = PL.shopMatches(p, [shop, other, prep]);
  assert.equal(r.length, 1);
  assert.equal(r[0].todo.id, 's1');
  assert.deepEqual(r[0].checked, ['우유']);
  assert.deepEqual(r[0].todo.items.map((i) => i.done), [true, false, true]);
  assert.equal(r[0].all, false);
  assert.equal(shop.items[0].done, false); // 원래 할 일은 그대로
  // 남은 것까지 사면 다 체크돼요
  const all = PL.shopMatches({ date: '2026-12-09', items: [{ name: '우유' }, { name: '구운 계란 10구' }] }, [shop]);
  assert.equal(all[0].all, true);
  // 장보기를 만들기 전 날짜의 지출, 끝낸 장보기, '장봤어요'로 이어 온 장보기는 맞추지 않아요
  assert.equal(PL.shopMatches({ date: '2026-12-07', items: [{ name: '우유' }] }, [shop]).length, 0);
  assert.equal(PL.shopMatches(p, [{ ...shop, done: true }]).length, 0);
  assert.equal(PL.shopMatches(p, [shop], 's1').length, 0);
  // 두 목록에 같은 품목이 있으면 산 하나로는 날짜가 빠른 목록 하나만 체크해요
  const later = { ...other, id: 's3', items: [{ name: '우유', done: false }] };
  const one = PL.shopMatches({ date: '2026-12-09', items: [{ name: '우유' }] }, [later, shop]);
  assert.deepEqual(one.map((h) => h.todo.id), ['s1']);
  const two = PL.shopMatches({ date: '2026-12-09', items: [{ name: '우유' }, { name: '우유 1L' }] }, [later, shop]);
  assert.deepEqual(two.map((h) => h.todo.id).sort(), ['s1', 's3']);
  // 품목 없이 내용만 적었으면 내용으로 맞춰요
  assert.deepEqual(PL.shopMatches({ date: '2026-12-09', title: '양파 한 망', items: [] }, [other])[0].checked, ['양파']);
});

test('장보기 추천: 밀프랩에 적었는데 냉장고에도 장보기에도 없는 재료', () => {
  const lots = [{ name: '계란', left: 10, amount: 30, kind: 'ea', unit: '개', age: 3 }];
  const list = [
    { id: 'p2', title: '다음 주 밀프랩', kind: 'prep', date: '2026-12-19', done: false, items: [{ name: '브로콜리' }, { name: '현미' }] },
    { id: 'p1', title: '주말 밀프랩', kind: 'prep', date: '2026-12-12', done: false, items: [{ name: '계란' }, { name: '닭가슴살' }, { name: '브로콜리' }, { name: '양파' }] },
    { id: 'p0', title: '끝낸 밀프랩', kind: 'prep', date: '2026-12-05', done: true, items: [{ name: '연어' }] },
    { id: 's1', title: '장보기', kind: 'shop', date: '2026-12-10', done: false, items: [{ name: '양파', done: false }] },
  ];
  assert.deepEqual(PL.prepNeeds(list, lots), [
    { name: '닭가슴살', from: 'p1', title: '주말 밀프랩' },
    { name: '브로콜리', from: 'p1', title: '주말 밀프랩' },
    { name: '현미', from: 'p2', title: '다음 주 밀프랩' },
  ]);
});

test('장보기 목록끼리 같은 품목이 겹치지 않아요', () => {
  const a = { id: 'a', title: '장보기', kind: 'shop', date: '2026-12-09', done: false, items: [{ name: '두부', done: false }, { name: '우유', done: true }] };
  const b = { id: 'b', title: '주말 장보기', kind: 'shop', date: '2026-12-12', done: false, items: [{ name: '양파', done: false }] };
  const list = [a, b];
  // b에 넣을 때: a에 있는 두부(띄어쓰기 달라도)는 빼고, 이미 산(체크한) 우유는 넣어요
  const r = PL.splitDupes(['두 부', '우유', '대파'], list, 'b');
  assert.deepEqual(r.add, ['우유', '대파']);
  assert.deepEqual(r.dup, ['두 부']);
  assert.equal(r.where('두부').id, 'a');
  // 자기 목록은 빼고 봐요 (고칠 때)
  assert.deepEqual(PL.splitDupes(['두부'], list, 'a').dup, []);
  // 모자란 영양소 '장보기에 추가'도 어느 목록에든 있으면 넣지 않아요
  const g = PL.addToShop('양파', TODAY, list);
  assert.equal(g.dup, true);
  assert.equal(g.todo.id, 'b');
  // 한 목록 안에서도 띄어쓰기만 다른 이름은 하나로
  assert.deepEqual(PL.addItems([{ name: '닭가슴살', done: false }], ['닭 가슴살', '현미']).map((x) => x.name), ['닭가슴살', '현미']);
});

test('매일 반복: 다음 날로, 밀린 걸 끝내면 오늘로', () => {
  const t = { id: 'x', title: '물 2L', kind: 'etc', date: '2026-12-07', repeat: 'daily', done: true };
  assert.equal(PL.nextRepeat(t, '2026-12-07').date, '2026-12-08');
  assert.equal(PL.nextRepeat(t, '2026-12-10').date, '2026-12-10');
  assert.equal(PL.repeatLabel(t), '매일');
});

test('요일 고르기: 월·수·금이면 그다음 고른 요일로', () => {
  // 2026-12-07 월, 12-09 수, 12-11 금
  const t = { id: 'x', title: '도시락', kind: 'prep', date: '2026-12-07', repeat: 'weekly', days: [1, 3, 5], done: true };
  assert.equal(PL.nextRepeat(t, '2026-12-07').date, '2026-12-09');
  assert.equal(PL.nextRepeat({ ...t, date: '2026-12-11' }, '2026-12-11').date, '2026-12-14');
  // 한참 지나서 끝내면 오늘이나 그 뒤의 고른 요일로
  assert.equal(PL.nextRepeat(t, '2026-12-10').date, '2026-12-11');
  assert.equal(PL.repeatLabel(t), '매주 월·수·금');
  assert.equal(PL.repeatLabel({ ...t, days: [1, 2, 3, 4, 5] }), '평일');
  assert.equal(PL.repeatLabel({ ...t, days: [6, 0] }), '주말');
  assert.equal(PL.repeatLabel({ ...t, days: undefined }), '매주');
});

test('반복 값 맞추기: 일곱 요일이면 매일, 요일이 없으면 날짜의 요일', () => {
  assert.deepEqual(PL.normalizeRepeat({ repeat: 'weekly', days: [0, 1, 2, 3, 4, 5, 6] }), { repeat: 'daily', days: undefined });
  assert.deepEqual(PL.normalizeRepeat({ repeat: 'weekly', days: [], date: '2026-12-09' }), { repeat: 'weekly', days: [3] });
  assert.deepEqual(PL.normalizeRepeat({ repeat: 'weekly', days: [5, 1, 1, 9] }), { repeat: 'weekly', days: [1, 5] });
  assert.deepEqual(PL.normalizeRepeat({ repeat: 'monthly', days: [1] }), { repeat: '', days: undefined });
});

test('아침·저녁: 하루 안에서 아침 → 언제든 → 저녁 순서로, 고른 게 없으면 나누지 않아요', () => {
  const list = [
    { id: 'a', title: '저녁 설거지', date: TODAY, when: 'pm', createdAt: 1 },
    { id: 'b', title: '언제든', date: TODAY, createdAt: 2 },
    { id: 'c', title: '아침 약', date: TODAY, when: 'am', createdAt: 3 },
    { id: 'd', title: '내일 아침', date: '2026-12-10', when: 'am', createdAt: 0 },
  ];
  const g = PL.todoGroups(TODAY, list);
  const today = g.groups.find((x) => x.key === 'today').items;
  assert.deepEqual(today.map((t) => t.id), ['c', 'b', 'a']);
  assert.deepEqual(PL.splitWhen(today).map((s) => [s.label, s.items.map((t) => t.id)]), [['아침', ['c']], ['언제든', ['b']], ['저녁', ['a']]]);
  assert.deepEqual(PL.splitWhen([list[1]]), [{ key: '', label: '', items: [list[1]] }]);
  assert.equal(PL.whenLabel('am'), '아침');
  // 반복하면 아침·저녁도 그대로 이어져요
  assert.equal(PL.nextRepeat({ ...list[2], repeat: 'daily' }, TODAY).when, 'am');
});

test('같은 날·같은 때 안에서는 종류순, 종류별 남은 수', () => {
  const list = [
    { id: 'e', title: '기타', kind: 'etc', date: TODAY, createdAt: 1 },
    { id: 's', title: '장보기', kind: 'shop', date: TODAY, createdAt: 2 },
    { id: 'p', title: '밀프랩', kind: 'prep', date: TODAY, createdAt: 3 },
    { id: 'pm', title: '저녁 밀프랩', kind: 'prep', date: TODAY, when: 'pm', createdAt: 0 },
    { id: 'x', title: '끝낸 장보기', kind: 'shop', date: TODAY, done: true },
  ];
  const today = PL.todoGroups(TODAY, list).groups.find((g) => g.key === 'today').items;
  assert.deepEqual(today.map((t) => t.id), ['p', 's', 'e', 'pm']);
  assert.deepEqual(PL.kindCounts(list).map((c) => `${c.kind}:${c.n}`), ['prep:2', 'ready:0', 'shop:1', 'etc:1']);
});

test('끝낸 일: 끝낸 시각과 예정일 비교', () => {
  const at = (d, h, m) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8), h, m).getTime();
  // TODAY = 2026-12-09
  assert.deepEqual(PL.doneLabel({ date: TODAY, doneAt: at(TODAY, 14, 32) }, TODAY), { when: '오늘 14:32', diff: '' });
  assert.deepEqual(PL.doneLabel({ date: '2026-12-07', doneAt: at('2026-12-08', 9, 5) }, TODAY), { when: '어제 09:05', diff: '하루 늦게' });
  assert.deepEqual(PL.doneLabel({ date: '2026-12-12', doneAt: at('2026-12-05', 18, 0) }, TODAY), { when: '12.05 토 18:00', diff: '7일 일찍' });
  assert.deepEqual(PL.doneLabel({ date: '2026-12-07', doneAt: at(TODAY, 8, 0) }, TODAY).diff, '이틀 늦게');
  assert.deepEqual(PL.doneLabel({ date: '', doneAt: at(TODAY, 8, 0) }, TODAY).diff, ''); // 날짜 없는 일
  assert.deepEqual(PL.doneLabel({ date: TODAY }, TODAY), { when: '', diff: '' }); // 끝낸 시각이 없으면 비워요
});

test('끝낸 일: 오늘 · 어제 · 이번 주 · 그 전으로 묶고 최근 것부터', () => {
  const at = (d, h) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8), h).getTime();
  const done = [
    { title: '그전', doneAt: at('2026-11-20', 9) },
    { title: '오늘 아침', doneAt: at(TODAY, 8) },
    { title: '오늘 저녁', doneAt: at(TODAY, 20) },
    { title: '어제', doneAt: at('2026-12-08', 12) },
    { title: '이번 주', doneAt: at('2026-12-04', 12) },
  ];
  assert.deepEqual(
    PL.doneGroups(done, TODAY).map((g) => [g.label, g.items.map((t) => t.title)]),
    [
      ['오늘', ['오늘 저녁', '오늘 아침']],
      ['어제', ['어제']],
      ['이번 주', ['이번 주']],
      ['그 전', ['그전']],
    ],
  );
});

test('끝낸 시각 칸: datetime-local 값과 시각을 서로 바꿔요', () => {
  const ms = new Date(2026, 11, 8, 7, 5).getTime();
  assert.equal(PL.toLocalInput(ms), '2026-12-08T07:05');
  assert.equal(PL.fromLocalInput('2026-12-08T07:05'), ms);
  assert.equal(PL.fromLocalInput(''), 0);
  assert.equal(PL.toLocalInput(0), '');
});

test('예전에 만든 음식: 메뉴 이름으로 그때 쓴 재료를 찾아요', () => {
  const list = [
    { id: 'b1', menu: '카레', date: '2026-11-20', servings: 4, ingredients: [{ name: '감자' }, { name: '당근' }, { name: '카레가루' }] },
    { id: 'b2', menu: '카레', date: '2026-12-01', servings: 4, ingredients: [{ name: '감자' }, { name: '양파' }, { name: '감자' }, { name: '' }] },
    { id: 'b3', menu: '닭가슴살 카레', date: '2026-12-05', servings: 4, ingredients: [{ name: '닭가슴살' }] },
    { id: 'm1', menu: '된장찌개', date: '2026-12-06', type: 'home', ingredients: [{ name: '두부' }, { name: '애호박' }] },
    { id: 'm2', menu: '김치볶음밥', date: '2026-12-07', type: 'home', ingredients: [] },
  ];
  // 이름이 같은 것 중 최근 것, 같은 재료는 한 번만
  const r = PL.pastRecipe('카레', { list });
  assert.equal(r.id, 'b2');
  assert.deepEqual(r.names, ['감자', '양파']);
  // 이름이 같은 게 없으면 한쪽이 다른 쪽을 품는 것
  assert.equal(PL.pastRecipe('된장찌개 끓이기', { list }).id, 'm1');
  // 지금 고치는 기록은 빼고, 재료가 없는 기록·짧은 이름은 찾지 않아요
  assert.equal(PL.pastRecipe('카레', { list, exceptId: 'b2' }).id, 'b1');
  assert.equal(PL.pastRecipe('김치볶음밥', { list }), null);
  assert.equal(PL.pastRecipe('밥', { list }), null);
});

test('끼니 재료 추천은 이름이 같은 기록만 (품는 이름은 빼요)', () => {
  const list = [
    { id: 'b1', menu: '닭가슴살 카레', date: '2026-12-05', ingredients: [{ name: '닭가슴살' }] },
    { id: 'm1', menu: '된장 찌개', date: '2026-12-06', type: 'home', ingredients: [{ name: '두부' }] },
  ];
  assert.equal(PL.pastRecipe('카레', { list, exact: true }), null);
  assert.equal(PL.pastRecipe('카레', { list })?.id, 'b1');
  assert.equal(PL.pastRecipe('된장찌개', { list, exact: true })?.id, 'm1');
});

test('만들어 둔 음식 종류: 적어 둔 값, 없으면 이름으로 짐작', () => {
  assert.equal(PL.batchKind({ menu: '어묵볶음', kind: 'prep' }), 'prep');
  assert.equal(PL.batchKind({ menu: '어묵볶음' }), 'side');
  assert.equal(PL.batchKind({ menu: '닭가슴살 볶음밥' }), 'prep');
  assert.equal(PL.batchKind({ menu: '김치찌개' }), 'soup');
  assert.equal(PL.batchKind({ menu: '소고기 미역국' }), 'soup');
  assert.equal(PL.batchKind({ menu: '시금치나물' }), 'side');
  assert.equal(PL.batchKind({ menu: '카레' }), 'prep');
  assert.equal(PL.batchKind({ menu: '닭가슴살' }), 'prep');
});

test('같은 재료 맞추기: 낱말 끝에 붙을 때만 (고추장으로 고추가 체크되지 않게)', () => {
  assert.equal(PL.sameFood('우유', '서울우유 1L'), true);
  assert.equal(PL.sameFood('닭가슴살', '하림 닭가슴살 1kg'), true);
  assert.equal(PL.sameFood('마늘', '깐마늘'), true);
  assert.equal(PL.sameFood('계란', '구운 계란 10구'), true);
  assert.equal(PL.sameFood('브로 콜리', '브로콜리'), true);
  assert.equal(PL.sameFood('무', '무 1kg'), true);
  assert.equal(PL.sameFood('고추', '고추장'), false);
  assert.equal(PL.sameFood('파', '양파'), false);
  assert.equal(PL.sameFood('무', '무농약 콩나물'), false);
  assert.equal(PL.shopMatches({ date: TODAY, items: [{ name: '고추장' }] }, [{ id: 's', kind: 'shop', title: '장', date: TODAY, done: false, items: [{ name: '고추', done: false }] }]).length, 0);
});

test('매주 반복하는 장보기를 끝낸 날 지출을 적어도, 방금 생긴 다음 회차는 체크하지 않아요', () => {
  const done = { id: 'a', title: '장보기', kind: 'shop', date: TODAY, repeat: 'weekly', done: true, nextId: 'b', items: [{ name: '우유', done: true }] };
  const AT = new Date(`${TODAY}T12:00:00`).getTime(); // 만든 시각도 TODAY로 고정 (실제 오늘 날짜에 따라 결과가 바뀌지 않게)
  const next = { ...PL.nextRepeat(done, TODAY), id: 'b', createdAt: AT };
  assert.deepEqual(PL.shopMatches({ date: TODAY, items: [{ name: '서울우유 1L' }] }, [done, next]), []);
  // 반복과 상관없는 다른 장보기는 그대로 맞춰요
  const other = { id: 'c', title: '장보기', kind: 'shop', date: TODAY, done: false, createdAt: AT, items: [{ name: '우유', done: false }] };
  assert.equal(PL.shopMatches({ date: TODAY, items: [{ name: '서울우유 1L' }] }, [done, next, other])[0].todo.id, 'c');
});

test('냉장고 남은 양: 이름으로 찾아 글자로, 재료 줄 안내(남음·없음·모자람)', () => {
  const lots = [
    { name: '닭가슴살', kind: 'g', unit: '', left: 600, amount: 1000 },
    { name: '닭가슴살', kind: 'g', unit: '', left: 200, amount: 500 },
    { name: '서울우유', kind: 'ml', unit: '', left: 900, amount: 900 },
    { name: '계란', kind: 'ea', unit: '구', left: 24, amount: 30 },
  ];
  assert.equal(PL.leftText('닭가슴살', lots), '800g'); // 같은 단위는 합쳐요
  assert.equal(PL.leftText('우유', lots), '900ml'); // 한쪽이 다른 쪽을 품으면 같은 재료
  assert.equal(PL.leftText('계란', lots), '24구');
  assert.equal(PL.leftText('두부', lots), '');
  assert.equal(PL.ingLeft({ name: '닭가슴살', size: '1kg' }, lots).text, '냉장고 남은 800g'); // 쓴 양을 안 적었으면 남은 양만
  assert.equal(PL.ingLeft({ name: '닭가슴살', size: '1kg', used: 300 }, lots).text, '냉장고 남은 800g → 쓰고 나면 500g');
  assert.equal(PL.ingLeft({ name: '닭가슴살', size: '1kg', used: 300 }, lots, { saved: true }).text, '이 기록 전 냉장고 800g → 쓰고 나면 500g');
  assert.equal(PL.ingLeft({ name: '닭가슴살', size: '1kg', used: 800 }, lots).text, '냉장고 남은 800g → 다 써요');
  const warn = PL.ingLeft({ name: '닭가슴살', size: '1kg', used: 900 }, lots);
  assert.equal(warn.warn, true);
  assert.equal(warn.text, '냉장고에는 800g만 남았어요');
  assert.equal(PL.ingLeft({ name: '닭가슴살', size: '1kg', used: 900 }, lots, { saved: true }).text, '이 기록 전 냉장고에는 800g만 있었어요');
  assert.equal(PL.ingLeft({ name: '두부', size: '300g' }, lots).none, true);
  assert.equal(PL.ingLeft({ name: '두부' }, []).text, ''); // 냉장고가 비어 있으면 안내하지 않아요
  assert.equal(PL.ingLeft({ name: '' }, lots).text, '');
});
