'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { Container } from './Container';
// import { SearchModal } from './SearchModal';
import { MobileDrawer } from './MobileDrawer';
import { publicNavigation } from '../config/publicNavigation';
export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // const [searchOpen, setSearchOpen] = useState(false);
  const [signupOpen, setSignupOpen] = useState(false);
  const signupRef = useRef<HTMLDivElement>(null);
  // const searchTrigger = useRef<HTMLButtonElement>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  // function closeSearch() { setSearchOpen(false); requestAnimationFrame(() => searchTrigger.current?.focus()); }
  function closeMenu(restoreFocus = true) { setOpen(false); if (restoreFocus) requestAnimationFrame(() => menuTrigger.current?.focus()); }
  const registrationChecking = useRef(false);
  async function openBusinessRegistration(event: ReactMouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    if (registrationChecking.current) return;
    registrationChecking.current = true;
    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'}/account/auth/me`, { credentials: 'include', cache: 'no-store' });
      if (response.ok) window.location.assign('/register-business');
      else if (response.status === 401) window.location.assign('/login?type=business');
      else window.alert('로그인 상태를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    } catch {
      window.alert('로그인 상태를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    } finally { registrationChecking.current = false; }
  }
  useEffect(() => {
    function close(event: MouseEvent) { if (signupRef.current && !signupRef.current.contains(event.target as Node)) setSignupOpen(false); }
    function escape(event: globalThis.KeyboardEvent) { if (event.key === 'Escape') setSignupOpen(false); }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', escape); };
  }, []);
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`) || (href === '/signs' && /^\/business\/[A-Za-z0-9]{12}$/.test(pathname));
  return <header className="site-header">
    <Container className="header-inner">
      <a href="/" className="header-logo" aria-label="오픈다모아 홈">오픈<span className="header-logo-muted">다모아</span></a>
      <nav aria-label="주 메뉴" className="header-nav">
        {publicNavigation.map(item => <a key={item.href} href={item.href} aria-current={pathname === item.href ? 'page' : active(item.href) ? 'location' : undefined} className={`header-nav-link ${active(item.href) ? 'is-active' : ''}`}>{item.label}</a>)}
      </nav>
      <div className="header-actions">
        {/* <button ref={searchTrigger} type="button" className="header-search" aria-label="업체 검색 열기" onClick={() => setSearchOpen(true)}><SearchIcon /></button> */}
        <a href="/login" className="header-auth">로그인</a>
        <div ref={signupRef} className="header-signup-menu"><button type="button" className="header-auth" aria-expanded={signupOpen} aria-controls="header-signup-options" onClick={() => setSignupOpen(value => !value)}>회원가입</button><div id="header-signup-options" className="header-signup-options" hidden={!signupOpen}><a href="/signup" onClick={() => setSignupOpen(false)}>일반회원 가입</a><a href="/signup/business" onClick={() => setSignupOpen(false)}>사업자회원 가입</a></div></div>
        <a href="/register-business" className="header-register" onClick={openBusinessRegistration}>업체 등록</a>
      </div>
      <div className="header-mobile-actions">{/* <button type="button" className="header-search" aria-label="업체 검색 열기" onClick={event => { searchTrigger.current = event.currentTarget; setSearchOpen(true); }}><SearchIcon /></button> */}<button ref={menuTrigger} type="button" aria-label="메뉴 열기" aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(true)} className="header-menu-button">☰</button></div>
    </Container>
    <MobileDrawer open={open} onClose={closeMenu} onRegister={openBusinessRegistration} />
    {/* {searchOpen && <SearchModal onClose={closeSearch} />} */}
  </header>;
}

/* function SearchIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" width="24" height="24"><circle cx="10.8" cy="10.8" r="7.2" stroke="currentColor" strokeWidth="1.8" /><path d="m16.3 16.3 4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>; } */
