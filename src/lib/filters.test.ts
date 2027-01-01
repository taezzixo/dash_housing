import { test } from 'node:test';
import assert from 'node:assert/strict';
import { receiptStatus, matchArea, matchPrice, AREA_BUCKETS, PRICE_BUCKETS, recentlyChanged, inBounds, closingIn, closingFirst, closingRank, formatPriceRange } from './filters.ts';
import { groupByComplex } from './related.ts';
import { criteriaFor, CRITERIA_VERSIONS } from '../config/criteria.ts';
import { mapKind } from '../config/tokens.ts';
import type { Notice } from '../types.ts';

const n = (o: Partial<Notice>): Notice => ({ id: 'x', source: 'applyhome', category: 'APT', name: 'n', dates: {}, ...o });

test('접수 상태: 예정/중/마감', () => {
  const x = n({ dates: { specialStart: '2026-11-16', rank2End: '2026-11-19' } });
  assert.equal(receiptStatus(x, '2026-11-10'), 'upcoming');
  assert.equal(receiptStatus(x, '2026-11-17'), 'open');
  assert.equal(receiptStatus(x, '2026-11-20'), 'closed');
  assert.equal(receiptStatus(n({ status: '접수중' }), '2026-11-20'), 'open');
});

test('면적·가격 필터', () => {
  const x = n({ models: [{ type: '59', area: 59.9, priceMax: 45000 }, { type: '84', area: 84.9, priceMax: 62000 }] });
  assert.ok(matchArea(x, AREA_BUCKETS[1]));
  assert.ok(matchArea(x, AREA_BUCKETS[2]));
  assert.ok(!matchArea(x, AREA_BUCKETS[3]));
  assert.ok(matchPrice(x, PRICE_BUCKETS[2]));
  assert.ok(!matchPrice(x, PRICE_BUCKETS[1]));
  assert.ok(matchArea(n({}), AREA_BUCKETS[0]));
});

test('지도 영역·최근 변경', () => {
  assert.ok(inBounds(n({ lat: 37.5, lng: 127 }), { south: 37, north: 38, west: 126, east: 128 }));
  assert.ok(!inBounds(n({}), { south: 37, north: 38, west: 126, east: 128 }));
  assert.ok(recentlyChanged(n({ changes: [{ at: '2026-11-05', field: 'winner' }] }), '2026-11-09'));
  assert.ok(!recentlyChanged(n({ changes: [{ at: '2026-10-01', field: 'winner' }] }), '2026-11-09'));
});

test('판정 기준 버전: 모집공고일로 선택', () => {
  const v2 = { ...CRITERIA_VERSIONS[0], id: 'next', effectiveFrom: '2027-03-01' };
  const vs = [v2, ...CRITERIA_VERSIONS];
  assert.equal(criteriaFor('2027-04-01', vs).id, 'next');
  assert.equal(criteriaFor('2026-11-01', vs).id, CRITERIA_VERSIONS[0].id);
  assert.equal(criteriaFor(undefined, vs).id, 'next');
});

test('마감 임박: 오늘~3일 이내, 접수 전·접수중만', () => {
  const end = (receiptEnd: string, o: Partial<Notice> = {}) => n({ dates: { receiptEnd }, ...o });
  const t = '2026-12-27';
  assert.equal(closingIn(end('2026-12-27'), t), 0);
  assert.equal(closingIn(end('2026-12-30'), t), 3);
  assert.equal(closingIn(end('2026-12-31'), t), undefined);
  assert.equal(closingIn(end('2026-12-26'), t), undefined);
  assert.equal(closingIn(end('2026-12-26', { status: '접수중' }), t), undefined);
  assert.equal(closingIn(end('2026-12-28', { status: '접수마감' }), t), undefined);
  assert.equal(closingIn(end('2026-12-28', { removedAt: '2026-12-26' }), t), undefined);
  assert.equal(closingIn(n({ dates: { receiptStart: '2026-12-28', receiptEnd: '2026-12-28' } }), t), 1); // 하루만 받는 무순위
  assert.equal(closingIn(n({}), t), undefined);
});

test('마감 임박 공고를 맨 위로, 나머지는 원래 순서 유지', () => {
  const mk = (id: string, receiptEnd?: string) => n({ id, dates: { receiptEnd } });
  const list = [mk('a', '2027-01-20'), mk('b', '2026-12-30'), mk('c'), mk('d', '2026-12-27'), mk('e', '2026-12-30'), mk('f', '2027-01-05')];
  assert.deepEqual(closingFirst(list, (x) => x, '2026-12-27').map((x) => x.id), ['d', 'b', 'e', 'a', 'c', 'f']);
  assert.equal(list[0].id, 'a');
});

test('같은 단지 묶음에 가려진 마감 임박 공고도 대표가 되어 맨 위로', () => {
  const t = '2026-12-27';
  const mk = (id: string, name: string, announce: string, receiptEnd: string) => n({ id, name, dates: { announce, receiptEnd } });
  const list = [
    mk('a', '가나다 아파트', '2026-12-20', '2027-01-20'),
    mk('new', '라마바 아파트', '2026-12-22', '2027-01-15'),
    mk('soon', '라마바 아파트 무순위', '2026-12-10', '2026-12-28'),
    mk('f', '사아자 아파트', '2026-12-01', '2027-01-05'),
  ];
  const groups = closingFirst(groupByComplex(list, (x) => closingRank(x, t, 0)), (g) => g.lead, t);
  assert.deepEqual(groups.map((g) => g.lead.id), ['soon', 'a', 'f']);
  assert.deepEqual(groups[0].others.map((x) => x.id), ['new']);
  // 임박 공고가 없으면 대표 선정은 기존 순위 그대로
  assert.deepEqual(groupByComplex(list, (x) => closingRank(x, '2026-12-01', 0)).map((g) => g.lead.id), ['a', 'new', 'f']);
});

test('간결 분양가 범위 표기(카드·지도 마커 공용)', () => {
  assert.equal(formatPriceRange({ models: [] }), null);
  assert.equal(formatPriceRange({ models: [{ type: '59A', priceMax: 50000 }] }), '5억');
  assert.equal(formatPriceRange({ models: [{ type: '59A', priceMax: 54000 }, { type: '84A', priceMax: 156000 }] }), '5.4억~15.6억');
  assert.equal(formatPriceRange({ models: [{ type: '26A', priceMax: 8500 }] }), '8,500만');
});

test('지도 공급 유형 분류(공공·민간·무순위·임대)', () => {
  assert.equal(mapKind({ category: 'APT', subType: '국민' }), 'public');
  assert.equal(mapKind({ category: 'APT', subType: '민영' }), 'private');
  assert.equal(mapKind({ category: 'LH', subType: '분양주택' }), 'public');
  assert.equal(mapKind({ category: 'LH', subType: '행복주택' }), 'rent');
  assert.equal(mapKind({ category: 'REMNDR', subType: '무순위' }), 'remndr');
  assert.equal(mapKind({ category: 'OPT', subType: '임의공급' }), 'remndr');
  assert.equal(mapKind({ category: 'YOUTH', subType: '청년안심주택 · 민간' }), 'rent');
});
