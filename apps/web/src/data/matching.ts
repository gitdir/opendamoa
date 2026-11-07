import type { Business } from './businesses';

export const businessTypes = ['카페', '음식점', '미용실', '네일샵', '병원', '학원', '소매점', '기타'] as const;
export const districtsByRegion: Record<string, string[]> = {
  서울: ['구로구'], 경기: ['수원시', '성남시'], 인천: ['부평구'], 대전: ['유성구'], 광주: ['서구'], 전북: ['전주시', '완주군'], 충남: ['천안시'],
};
export type MatchSelection = { businessType: string; region: string; district: string; openType: 'new' | 'renewal' };

// 업종별 기존 임시 분야 규칙을 적용하되 위치는 실제 공개 업체 주소와 대조한다.
export function matchBusinesses(selection: MatchSelection, businesses: Business[]) {
  const categories: Business['category'][] = ['카페', '음식점', '소매점', '기타'].includes(selection.businessType) ? ['signs', 'pos'] : ['signs'];
  return businesses.filter(business => categories.includes(business.category) && business.location.startsWith(selection.region) && (!selection.district || business.location.includes(selection.district)));
}
