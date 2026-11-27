export const franchiseNavigation = { label: '프랜차이즈', href: '/franchise' } as const;

export const fixedNavigation = [
  franchiseNavigation,
  { label: '홈페이지 · 랜딩 제작', href: '/websites' },
  { label: '스토리', href: '/stories' },
] as const;

export type NavigationItem = { label: string; href: string; isEvent?: number; children?: NavigationItem[] };
export const signItems: NavigationItem[] = [
  { label: '업체 리스트', href: '/signs' },
  { label: '포트폴리오', href: '/signs/portfolio' },
];
export const franchiseItems: NavigationItem[] = [
  { label: '전체 브랜드', href: '/franchise' },
  { label: '카페 창업비용 비교', href: '/franchise/cafe-cost' },
  { label: '치킨 창업비용 비교', href: '/franchise/chicken-cost' },
  { label: '1억 원 이하 창업', href: '/franchise/under-100m' },
];
export const categoryHref = (code: string) => `/${code}`;
