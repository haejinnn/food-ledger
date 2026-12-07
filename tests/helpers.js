import './setup.js';
import * as S from '../js/store.js';

let n = 0;
/** 빈 기록으로 시작하도록 새 사용자를 만들어 그 사용자로 바꿉니다 */
export function freshUser() {
  const p = S.addProfile(`테스트${++n}`);
  S.switchProfile(p.id);
  return p.id;
}

/** 지난 날짜 기록 하나를 바로 넣습니다 (upsert는 고친 시각을 지금으로 찍어요) */
export const meal = (o) => S.upsert('meals', { date: '2026-12-05', meal: '점심', type: 'home', menu: '', cost: 0, ...o });
export const purchase = (o) => S.upsert('purchases', { date: '2026-12-03', category: 'grocery', store: '', title: '', items: [], amount: 0, ...o });
