import type { Notice, NoticeModel } from '../types.ts';
import { dday } from './schedule.ts';

// 접수 상태 (D1)
// waiting: 접수는 끝났지만 당첨자 발표·계약이 남은 공고 (신청자에게는 아직 진행 중)
export type ReceiptStatus = 'upcoming' | 'open' | 'waiting' | 'closed' | 'unknown';
export const RECEIPT_LABEL: Record<ReceiptStatus, string> = {
  upcoming: '접수예정',
  open: '접수중',
  waiting: '발표·계약 대기',
  closed: '지난 공고',
  unknown: '일정확인',
};

function addDays(ymd: string, n: number) {
  const t = new Date(ymd + 'T00:00:00Z');
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

export function receiptWindow(n: Notice): { start?: string; end?: string } {
  const d = n.dates;
  const starts = [d.specialStart, d.rank1Start, d.receiptStart, d.rank2Start].filter(Boolean) as string[];
  const ends = [d.receiptEnd, d.rank2End, d.rank1End, d.specialEnd].filter(Boolean) as string[];
  return { start: starts.sort()[0], end: ends.sort().pop() };
}

export function receiptStatus(n: Notice, today: string): ReceiptStatus {
  const st = rawStatus(n, today);
  if (st !== 'closed') return st;
  // 접수 마감 후에도 당첨 발표·계약이 남아 있으면 진행 중으로 본다
  const d = n.dates;
  const after = [d.winner, d.contractStart, d.contractEnd].filter(Boolean) as string[];
  return after.some((x) => x >= today) ? 'waiting' : 'closed';
}

function rawStatus(n: Notice, today: string): ReceiptStatus {
  if (n.status) {
    if (/접수중/.test(n.status)) return 'open';
    if (/마감|완료/.test(n.status)) return 'closed';
  }
  const { start, end } = receiptWindow(n);
  if (!start && !end) {
    // 일정 정보가 없으면 공고일로 판단 (60일 지나면 지난 공고)
    return n.dates.announce && addDays(n.dates.announce, 60) < today ? 'closed' : 'unknown';
  }
  if (start && today < start) return 'upcoming';
  if (end && today > end) return 'closed';
  if (!start && end) return today <= end ? 'open' : 'closed';
  if (start && !end) {
    // 마감일 미제공 (청년안심주택 등): 신청일 당일은 접수중, 14일 지나면 지난 공고
    if (today === start) return 'open';
    return addDays(start, 14) < today ? 'closed' : 'unknown';
  }
  return 'open';
}

/** 완전히 끝난 공고 (접수·발표·계약 모두 지남) */
export function isPast(n: Notice, today: string): boolean {
  return receiptStatus(n, today) === 'closed';
}

/** 접수 마감 임박 기준 (일): 오늘 마감(0)부터 3일 남은 공고까지 */
export const SOON_DAYS = 3;

/** 마감 임박 공고면 남은 일수(0 = 오늘 마감), 아니면 undefined. 접수 전·접수중 공고만 해당하고 취소·삭제 의심 공고는 제외 */
export function closingIn(n: Notice, today: string): number | undefined {
  const { end } = receiptWindow(n);
  if (!end || n.removedAt) return undefined;
  const st = receiptStatus(n, today);
  if (st !== 'open' && st !== 'upcoming') return undefined;
  const left = dday(end, today);
  return left >= 0 && left <= SOON_DAYS ? left : undefined;
}

/** 같은 단지 묶음의 대표 순위: 마감 임박 공고가 먼저(가까운 순), 나머지는 기존 순위(base, 0 이상) 그대로 */
export function closingRank(n: Notice, today: string, base: number): number {
  return closingIn(n, today) ?? SOON_DAYS + 1 + base;
}

/** 마감 임박 항목을 마감이 가까운 순으로 맨 위에 올린다. 마감일이 같거나 임박하지 않은 항목은 원래 순서 유지 */
export function closingFirst<T>(list: T[], notice: (x: T) => Notice, today: string): T[] {
  const left = new Map(list.map((x) => [x, closingIn(notice(x), today) ?? Infinity]));
  return [...list].sort((a, b) => {
    const [x, y] = [left.get(a)!, left.get(b)!];
    return x === y ? 0 : x - y;
  });
}

type Bucket = { key: string; label: string; min?: number; max?: number };

// 면적 구간 (전용·공급 면적 중 주택형 값, ㎡)
export const AREA_BUCKETS: Bucket[] = [
  { key: '', label: '전체 면적' },
  { key: 'lt60', label: '60㎡ 이하', min: 0, max: 60 },
  { key: '60to85', label: '60~85㎡', min: 60, max: 85 },
  { key: 'gt85', label: '85㎡ 초과', min: 85, max: Infinity },
];

// 가격 구간 (분양최고금액, 만원)
export const PRICE_BUCKETS: Bucket[] = [
  { key: '', label: '전체 가격' },
  { key: 'lt3', label: '3억 이하', min: 0, max: 30000 },
  { key: '3to6', label: '3~6억', min: 30000, max: 60000 },
  { key: '6to9', label: '6~9억', min: 60000, max: 90000 },
  { key: 'gt9', label: '9억 초과', min: 90000, max: Infinity },
];

/**
 * 전용면적(㎡). 청약홈 주택형 코드('084.9904A')의 숫자가 전용면적이고, models.area 는 공급면적이다.
 * 면적 구간·예치금 기준은 모두 전용면적 기준이므로 코드에서 읽을 수 있으면 그 값을 쓴다.
 */
export function exclusiveArea(m: NoticeModel): number | undefined {
  const t = m.type?.match(/^0*(\d{2,3}\.\d{2,})/);
  return t ? parseFloat(t[1]) : m.area;
}

/** 주택형 중 하나라도 구간에 들면 통과. 주택형 정보가 없는 공고(LH 등)는 필터 적용 시 제외 */
export function matchArea(n: Notice, b: Bucket): boolean {
  if (b.min === undefined) return true;
  const areas = (n.models ?? []).map(exclusiveArea);
  return areas.some((a) => a !== undefined && a > b.min! && a <= b.max!) || (b.min === 0 && areas.some((a) => a === 0));
}

export function matchPrice(n: Notice, b: Bucket): boolean {
  if (b.min === undefined) return true;
  return (n.models ?? []).some((m) => !!m.priceMax && m.priceMax > b.min! && m.priceMax <= b.max!);
}

export interface Bounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

export function inBounds(n: Notice, b: Bounds): boolean {
  return n.lat !== undefined && n.lng !== undefined && n.lat >= b.south && n.lat <= b.north && n.lng >= b.west && n.lng <= b.east;
}

/** 최근 14일 안에 일정 변경이 감지된 공고 */
export function recentlyChanged(n: Notice, today: string, days = 14): boolean {
  if (!n.changes?.length) return false;
  const t = new Date(today + 'T00:00:00Z');
  t.setUTCDate(t.getUTCDate() - days);
  const from = t.toISOString().slice(0, 10);
  return n.changes.some((c) => c.at >= from);
}

/** 간결 분양가 범위 표기 (예: '5.4억~15.6억', '3.8억') */
export function formatPriceRange(n: Pick<Notice, 'models'>): string | null {
  const ps = (n.models ?? []).map((m) => m.priceMax).filter((p): p is number => typeof p === 'number' && p > 0);
  if (!ps.length) return null;
  const fmt = (man: number) => (man >= 10000 ? `${(man / 10000).toFixed(1).replace(/\.0$/, '')}억` : `${man.toLocaleString()}만`);
  const min = Math.min(...ps);
  const max = Math.max(...ps);
  return min === max ? fmt(max) : `${fmt(min)}~${fmt(max)}`;
}
