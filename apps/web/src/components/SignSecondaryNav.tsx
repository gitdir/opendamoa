'use client';

import { usePathname } from 'next/navigation';
import { Container } from './Container';

const items = [{ label: '업체 리스트', href: '/signs' }, { label: '포트폴리오', href: '/signs/portfolio' }];

export function SignSecondaryNav() {
  const pathname = usePathname();
  const isBusinessDetail = /^\/business\/[A-Za-z0-9]{12}$/.test(pathname);
  if (pathname !== '/signs' && !pathname.startsWith('/signs/') && !isBusinessDetail) return null;
  return <nav className="sign-secondary-nav" aria-label="간판집 메뉴"><Container className="sign-secondary-inner">{items.map(item => { const selected = pathname === item.href || (isBusinessDetail && item.href === '/signs'); return <a key={item.href} href={item.href} aria-current={pathname === item.href ? 'page' : selected ? 'location' : undefined} className={`sign-secondary-link ${selected ? 'is-active' : ''}`}>{item.label}</a>; })}</Container></nav>;
}
