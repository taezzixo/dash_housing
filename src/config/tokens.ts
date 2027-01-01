import type { ReceiptStatus } from '../lib/filters.ts';
import type { Notice } from '../types.ts';

// 지도 마커·범례 색 (디자인 명세 v2): 공급 구분 4종. 접수 상태는 마커 2단째 문구와 목록 배지로 표현한다.
export type MapKind = 'public' | 'private' | 'remndr' | 'rent';
export const KIND_COLOR: Record<MapKind, string> = {
  public: '#3B82F6', // 공공분양
  private: '#1E3A8A', // 민간분양
  remndr: '#8B5CF6', // 무순위·줍줍
  rent: '#F59E0B', // 임대
};
export const KIND_LABEL: Record<MapKind, string> = {
  public: '공공분양',
  private: '민간분양',
  remndr: '무순위·줍줍',
  rent: '임대',
};
export const CLUSTER_BG = '#263963';

export function mapKind(n: Pick<Notice, 'category' | 'subType'>): MapKind {
  switch (n.category) {
    case 'REMNDR':
    case 'OPT':
      return 'remndr';
    case 'PBL_PVT_RENT':
    case 'YOUTH':
      return 'rent';
    case 'LH':
      return /분양/.test(n.subType ?? '') ? 'public' : 'rent';
    case 'APT':
      return /국민|공공/.test(n.subType ?? '') ? 'public' : 'private';
    default:
      return 'private';
  }
}

// 색 토큰 (F5): 색 하나에 의미 하나. 지도 마커·범례·캘린더 막대가 모두 이 값을 쓴다.
// 상태 색은 접수 상태만 뜻한다. 판정(충족·추가확인·불충족)은 색이 아니라 ✓ △ ✗ 배지로 표현한다.
export const STATUS_COLOR: Record<ReceiptStatus, string> = {
  upcoming: '#2563eb', // 접수예정: 파랑
  open: '#059669', // 접수중: 초록
  waiting: '#7c3aed', // 발표·계약 대기: 보라
  closed: '#64748b', // 지난 공고: 회색
  unknown: '#0891b2', // 일정확인: 청록
};
export const STATUS_SHORT: Record<ReceiptStatus, string> = {
  upcoming: '접수예정',
  open: '접수중',
  waiting: '계약 대기',
  closed: '지난 공고',
  unknown: '일정확인',
};
