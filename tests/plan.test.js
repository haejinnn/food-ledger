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
  const shop = PL.todoIdeas('shop', { lots, batches: [], list: [] });
  assert.equal(shop[0].title, '우유 사기');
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
