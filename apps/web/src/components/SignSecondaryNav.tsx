'use client';

import { usePathname } from 'next/navigation';
import { useRef } from 'react';
import { Container } from './Container';
import { openBusinessRegistration } from './openBusinessRegistration';
import type { NavigationItem } from '../config/publicNavigation';

const items: NavigationItem[] = [{ label: '업체 리스트', href: '/signs' }, { label: '포트폴리오', href: '/signs/portfolio' }];

export function SignSecondaryNav({ navigation }: { navigation: NavigationItem[] }) {
  const pathname = usePathname();
  const registrationChecking = useRef(false);
  const isBusinessDetail = /^\/business\/[A-Za-z0-9]{12}$/.test(pathname);
  const parent = navigation.find(item => pathname === item.href || pathname.startsWith(`${item.href}/`) || item.children?.some(child => pathname === child.href || pathname.startsWith(`${child.href}/`)) || (isBusinessDetail && item.href === '/signs'));
  const children = parent?.children !== undefined ? parent.children : parent?.href === '/signs' ? items : [];
  const activeChild = children.filter(item => pathname === item.href || pathname.startsWith(`${item.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
  const activeHref = activeChild?.href ?? (isBusinessDetail ? '/signs' : null);
  return <nav className={`sign-secondary-nav ${children.length ? '' : 'is-empty'}`} aria-label={`${parent?.label ?? '보조'} 메뉴`}><Container className="sign-secondary-inner"><div className="sign-secondary-links">{children.map(item => { const selected = item.href === activeHref; return <a key={item.href} href={item.href} aria-current={pathname === item.href ? 'page' : selected ? 'location' : undefined} className={`sign-secondary-link ${selected ? 'is-active' : ''}`}>{item.label}{!!item.isEvent && <span className="navigation-event">EVENT</span>}</a>; })}</div><div className="sign-secondary-actions"><a href="/mypage?tab=business&action=create" className="header-register sign-secondary-register" onClick={event => { void openBusinessRegistration(event, registrationChecking); }}>무료 업체 등록</a><a href="https://open.kakao.com/o/snTO8RCi" target="_blank" rel="noopener noreferrer" className="sign-secondary-kakao" aria-label="카카오톡 문의 새 창 열기"><img src="/images/icons/icon-kakao.png" alt="카카오톡 문의 버튼" style={{ width: 30, height: 'auto' }} />카카오톡 문의</a></div></Container></nav>;
}
