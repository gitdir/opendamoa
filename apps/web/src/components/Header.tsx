'use client';
import { usePathname } from 'next/navigation';
import { useBusinessNavigationPath } from '../lib/useBusinessNavigationPath';
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { Container } from './Container';
// import { SearchModal } from './SearchModal';
import { MobileDrawer } from './MobileDrawer';
import { openBusinessRegistration as checkBusinessRegistration } from './openBusinessRegistration';
import type { NavigationItem } from '../config/publicNavigation';
type Member = { displayName: string; loginId: string | null; memberType: 'general' | 'business' | null; roleCode: string; canManage: boolean };
const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
export function Header({ navigation }: { navigation: NavigationItem[] }) {
  const pathname = usePathname();
  const navigationPath = useBusinessNavigationPath();
  const [open, setOpen] = useState(false);
  // const [searchOpen, setSearchOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [account, setAccount] = useState<Member | null | undefined>(undefined);
  const [sessionError, setSessionError] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  // const searchTrigger = useRef<HTMLButtonElement>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  // function closeSearch() { setSearchOpen(false); requestAnimationFrame(() => searchTrigger.current?.focus()); }
  function closeMenu(restoreFocus = true) { setOpen(false); if (restoreFocus) requestAnimationFrame(() => menuTrigger.current?.focus()); }
  const registrationChecking = useRef(false);
  const confirmedAccount = useRef<Member | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    let requestVersion = 0;
    async function loadAccount() {
      const version = ++requestVersion;
      const current = () => active && version === requestVersion;
      try {
        const response = await fetch(`${api}/account/auth/me`, { credentials: 'include', cache: 'no-store' });
        if (!response.ok) { if (current()) { confirmedAccount.current = response.status === 401 ? null : undefined; setAccount(confirmedAccount.current); setSessionError(response.status !== 401); } return; }
        const member = await response.json() as Omit<Member, 'canManage'>;
        if (!current()) return;
        confirmedAccount.current = { ...member, canManage: member.roleCode === 'admin' };
        setAccount(confirmedAccount.current);
        setSessionError(false);
        // 확인된 관리자 세션에서만 공개 푸터의 관리자 통계를 요청한다.
        window.dispatchEvent(new CustomEvent('opendamoa:admin-session', { detail: member.roleCode === 'admin' }));
        // 업체 관리 링크는 계정 유형만으로 표시하지 않고 서버의 실제 관리 가능 목록으로 확인한다.
        if (member.memberType === 'business' || member.memberType === 'general') {
          try {
            const businesses = await fetch(`${api}/partner/businesses`, { credentials: 'include', cache: 'no-store' });
            if (businesses.ok) {
              const rows = await businesses.json() as unknown;
              if (current()) setAccount({ ...member, canManage: Array.isArray(rows) && rows.length > 0 });
            }
          } catch { /* 관리 업체 조회 실패는 확인된 로그인 상태를 바꾸지 않습니다. */ }
        }
      } catch { if (current()) { setAccount(undefined); setSessionError(true); } }
    }
    function loginSucceeded(event: Event) {
      const member = (event as CustomEvent<Pick<Member, 'displayName' | 'loginId' | 'memberType'> & { roleCode?: string }>).detail;
      if (!member || (member.loginId !== null && typeof member.loginId !== 'string') || typeof member.displayName !== 'string') return;
      // 로그인 API가 확정한 계정을 즉시 표시하고, 이전 세션 조회 응답은 무시합니다.
      requestVersion++;
      confirmedAccount.current = { ...member, roleCode: member.roleCode ?? (member.memberType === 'business' ? 'partner' : 'user'), canManage: false };
      setAccount(confirmedAccount.current);
      setSessionError(false);
      window.dispatchEvent(new CustomEvent('opendamoa:admin-session', { detail: member.roleCode === 'admin' }));
      void loadAccount();
    }
    void loadAccount();
    const restoreAccount = (event: PageTransitionEvent) => { if (event.persisted) void loadAccount(); };
    // 확인된 비로그인 상태의 포커스 복귀는 401을 반복시키지 않는다. 로그인 세션은 계속 재검사한다.
    const checkOnFocus = () => { if (confirmedAccount.current !== null) void loadAccount(); };
    window.addEventListener('focus', checkOnFocus);
    window.addEventListener('pageshow', restoreAccount);
    window.addEventListener('opendamoa:login-succeeded', loginSucceeded);
    return () => {
      active = false;
      window.removeEventListener('focus', checkOnFocus);
      window.removeEventListener('pageshow', restoreAccount);
      window.removeEventListener('opendamoa:login-succeeded', loginSucceeded);
    };
  }, []);
  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true); setLogoutError('');
    try {
      const response = await fetch(`${api}/account/auth/logout`, { method: 'POST', credentials: 'include' });
      if (!response.ok) throw new Error();
      confirmedAccount.current = null; setAccount(null); setAccountOpen(false); setOpen(false); window.dispatchEvent(new CustomEvent('opendamoa:admin-session', { detail: false })); window.location.assign('/');
    } catch { setLogoutError('로그아웃하지 못했습니다. 다시 시도해 주세요.'); }
    finally { setLoggingOut(false); }
  }
  function openBusinessRegistration(event: ReactMouseEvent<HTMLAnchorElement>) { void checkBusinessRegistration(event, registrationChecking); }
  useEffect(() => {
    function close(event: MouseEvent) { if (accountRef.current && !accountRef.current.contains(event.target as Node)) setAccountOpen(false); }
    function escape(event: globalThis.KeyboardEvent) { if (event.key === 'Escape') setAccountOpen(false); }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', escape); };
  }, []);
  useEffect(() => { setAccountOpen(false); }, [pathname]);
  const active = (href: string) => navigationPath === href || navigationPath.startsWith(`${href}/`);
  const navigationActive = (item: NavigationItem) => active(item.href) || !!item.children?.some(child => active(child.href));
  return <header className="site-header">
    <Container className="header-inner">
      <a href="/" className="header-logo" aria-label="오픈다모아 홈">오픈<span className="header-logo-muted">다모아</span></a>
      <nav aria-label="주 메뉴" className="header-nav">
        {navigation.map(item => <a key={item.href} href={item.href} aria-current={pathname === item.href ? 'page' : navigationActive(item) ? 'location' : undefined} className={`header-nav-link ${navigationActive(item) ? 'is-active' : ''}`}>{item.label}{!!item.isEvent && <span className="navigation-event">이벤트</span>}</a>)}
      </nav>
      <div className="header-actions">
        {/* <button ref={searchTrigger} type="button" className="header-search" aria-label="업체 검색 열기" onClick={() => setSearchOpen(true)}><SearchIcon /></button> */}
        <div className="header-auth-slot">{account === null && <><a href="/login" className="header-auth">로그인</a>
        <a href="/signup" className="header-auth">회원가입</a></>}
        {account && <div ref={accountRef} className="header-account-menu"><button type="button" className="header-account-trigger" aria-expanded={accountOpen} aria-controls="header-account-options" onClick={() => setAccountOpen(value => !value)}><ProfileIcon /><span className="header-account-name">{account.displayName || account.loginId}</span><ChevronIcon open={accountOpen} /></button><div id="header-account-options" className="header-account-options" hidden={!accountOpen}><div className="header-account-summary"><strong>{account.displayName || account.loginId}</strong><span>{account.roleCode === 'admin' ? '관리자' : account.memberType === 'business' ? '사업자회원' : '일반회원'}</span></div>{account.roleCode === 'admin' ? <a href="/odadmin" target="_blank" rel="noopener noreferrer" onClick={() => setAccountOpen(false)}>관리자 페이지</a> : <a href="/mypage" onClick={() => setAccountOpen(false)}>마이페이지</a>}{account.canManage && <a href="/mypage?tab=business" onClick={() => setAccountOpen(false)}>내 업체 관리</a>}<button type="button" disabled={loggingOut} onClick={logout}>로그아웃</button>{logoutError && <p role="alert">{logoutError}</p>}</div></div>}</div>
      </div>
      <div className="header-mobile-actions">{/* <button type="button" className="header-search" aria-label="업체 검색 열기" onClick={event => { searchTrigger.current = event.currentTarget; setSearchOpen(true); }}><SearchIcon /></button> */}<button ref={menuTrigger} type="button" aria-label="메뉴 열기" aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(true)} className="header-menu-button">☰</button></div>
    </Container>
    <MobileDrawer navigation={navigation} open={open} onClose={closeMenu} onRegister={openBusinessRegistration} account={account} sessionError={sessionError} onLogout={logout} loggingOut={loggingOut} logoutError={logoutError} />
    {/* {searchOpen && <SearchModal onClose={closeSearch} />} */}
  </header>;
}

function ProfileIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="3.5" /><path d="M5 20c0-3.7 3.1-6 7-6s7 2.3 7 6" /></svg>; }
function ChevronIcon({ open }: { open: boolean }) { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={open ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} /></svg>; }

/* function SearchIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" width="24" height="24"><circle cx="10.8" cy="10.8" r="7.2" stroke="currentColor" strokeWidth="1.8" /><path d="m16.3 16.3 4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>; } */
