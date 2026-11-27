'use client';
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { useBusinessNavigationPath } from '../lib/useBusinessNavigationPath';
import { franchiseItems, franchiseNavigation, signItems, type NavigationItem } from '../config/publicNavigation';

type Member = { displayName: string; loginId: string | null; memberType: 'general' | 'business' | null; roleCode: string; canManage: boolean };
export function MobileDrawer({ navigation, open, onClose, onRegister, account, sessionError, onLogout, loggingOut, logoutError }: { navigation: NavigationItem[]; open: boolean; onClose: (restoreFocus?: boolean) => void; onRegister: (event: MouseEvent<HTMLAnchorElement>) => void; account: Member | null | undefined; sessionError: boolean; onLogout: () => void; loggingOut: boolean; logoutError: string }) {
  const [mounted, setMounted] = useState(false);
  const layerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLElement>(null);
  const pathname = useBusinessNavigationPath();
  const [accordion, setAccordion] = useState<{ path: string; groups: Record<string, boolean> } | null>(null);

  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    menuRef.current?.querySelector<HTMLElement>('a[href], button')?.focus();
    return () => { document.body.style.overflow = previousOverflow; };
  }, [open]);

  // 열린 드로어에서만 초점을 순환시켜 배경 메뉴로 이동하지 않도록 한다.
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
    if (event.key !== 'Tab') return;
    const focusable = layerRef.current?.querySelectorAll<HTMLElement>('button, a[href]');
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  if (!mounted) return null;
  return createPortal(<div ref={layerRef} className={`mobile-drawer-layer ${open ? 'is-open' : ''}`} aria-hidden={!open} onKeyDown={open ? handleKeyDown : undefined}>
    <div className="mobile-drawer-overlay" onClick={() => onClose()} />
    <button type="button" className="mobile-drawer-close" aria-label="메뉴 닫기" onClick={() => onClose()}>×</button>
    <div id="mobile-navigation" className="mobile-drawer" role="dialog" aria-modal={open} aria-label="모바일 메뉴" inert={!open}>
      <nav ref={menuRef} className="mobile-drawer-menu" aria-label="주 메뉴">
        {navigation.map((item, index) => {
          const franchise = item.href === franchiseNavigation.href;
          const children = franchise ? franchiseItems : item.children ?? (item.href === '/signs' ? signItems : undefined);
          const matches = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
          const active = matches(item.href) || children?.some(child => matches(child.href));
          const activeChild = children?.reduce<NavigationItem | undefined>((best, child) =>
            matches(child.href) && (!best || child.href.length > best.href.length) ? child : best, undefined);
          const expanded = (accordion?.path === pathname ? accordion.groups[item.href] : undefined) ?? Boolean(active);
          const groupId = `mobile-menu-group-${index}`;
          const label = <>{item.label}{!!item.isEvent && <span className="navigation-event">EVENT</span>}</>;
          const className = `mobile-drawer-link ${active ? 'is-active' : ''}`;
          const links = children?.map(child => <a key={child.href} href={child.href} onClick={() => onClose(false)}
            aria-current={pathname === child.href ? 'page' : undefined}
            className={`mobile-drawer-link mobile-drawer-child ${activeChild?.href === child.href ? 'is-active' : ''}`}>
            {child.label}{!!child.isEvent && <span className="navigation-event">EVENT</span>}
          </a>);

          return <div key={item.href}>
            {children?.length ? <>
              <button type="button" className={`${className} mobile-drawer-toggle`} aria-expanded={expanded}
                aria-controls={groupId} onClick={() => setAccordion(current => ({
                  path: pathname, groups: { ...(current?.path === pathname ? current.groups : {}), [item.href]: !expanded },
                }))}>
                {label}
                <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6" /></svg>
              </button>
              <div id={groupId}>
                {expanded && <>
                  {!children.some(child => child.href === item.href) &&
                    <a href={item.href} onClick={() => onClose(false)} aria-current={pathname === item.href ? 'page' : undefined}
                      className={`mobile-drawer-link mobile-drawer-child ${active && !activeChild ? 'is-active' : ''}`}>{item.label} 전체보기</a>}
                  {links}
                </>}
              </div>
            </> : <>
              <a href={item.href} onClick={() => onClose(false)} aria-current={active ? 'page' : undefined} className={className}>{label}</a>
            </>}
          </div>;
        })}
      </nav>
      <div className="mobile-drawer-bottom">
        {account === null ? <div className="mobile-drawer-auth-actions">
          <div className="mobile-drawer-action-row">
            <a className="mobile-drawer-auth-link" href="/login" onClick={() => onClose(false)}>로그인</a>
            <a className="mobile-drawer-auth-link" href="/signup" onClick={() => onClose(false)}>회원가입</a>
          </div>
        </div> : account ? <div className="mobile-drawer-auth-actions">
          <div className="mobile-drawer-account">
            <strong>{account.displayName || account.loginId}</strong>
            <span>{account.roleCode === 'admin' ? '관리자' : account.memberType === 'business' ? '사업자회원' : '일반회원'}</span>
          </div>
          {account.canManage && <a className="mobile-drawer-auth-link" href="/mypage?tab=business" onClick={() => onClose(false)}>내 업체 관리</a>}
          <div className="mobile-drawer-action-row">
            {account.roleCode === 'admin' ? <a className="mobile-drawer-auth-link" href="/odadmin" target="_blank" rel="noopener noreferrer" onClick={() => onClose(false)}>관리자 페이지</a>
              : <a className="mobile-drawer-auth-link" href="/mypage" onClick={() => onClose(false)}>마이페이지</a>}
            <button type="button" className="mobile-drawer-auth-link" disabled={loggingOut} onClick={onLogout}>로그아웃</button>
          </div>
        </div> : <p className="mobile-drawer-auth-status" role="status">{sessionError ? '로그인 상태를 확인할 수 없습니다.' : '로그인 상태 확인 중…'}</p>}
        {logoutError && account && <p className="mobile-drawer-auth-status" role="alert">{logoutError}</p>}
        <div className="mobile-drawer-action-row">
          <a href="/mypage?tab=business&action=create" className="mobile-drawer-register" onClick={event => { onRegister(event); onClose(false); }}>무료 업체 등록</a>
          <a href="https://open.kakao.com/o/snTO8RCi" className="mobile-drawer-kakao" target="_blank" rel="noopener noreferrer"
            aria-label="카카오톡 문의 새 창 열기" onClick={() => onClose(false)}>
            <img src="/images/icons/icon-kakao.png" alt="카카오톡 문의 버튼" width={17} height={17} />카카오톡 문의
          </a>
        </div>
      </div>
    </div>
  </div>, document.body);
}
