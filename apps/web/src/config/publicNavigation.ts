export const franchiseNavigation = { label: '프랜차이즈', href: '/franchise' } as const;

export const fixedNavigation = [
  franchiseNavigation,
  { label: '홈페이지 · 랜딩 제작', href: '/websites' },
  { label: '스토리', href: '/stories' },
] as const;

export type NavigationItem = { label: string; href: string; isEvent?: number; children?: NavigationItem[] };
export const categoryHref = (code: string) => code === 'signs' || code === 'pos' ? `/${code}` : `/categories/${code}`;
export const publicNavigation = [
  { label: '간판집', href: '/signs' },
  { label: 'POS · 키오스크', href: '/pos' },
  ...fixedNavigation,
] as const;
