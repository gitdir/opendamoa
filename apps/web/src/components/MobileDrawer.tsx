'use client';
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { publicNavigation } from '../config/publicNavigation';

export function MobileDrawer({ open, onClose, onRegister }: { open: boolean; onClose: (restoreFocus?: boolean) => void; onRegister: (event: MouseEvent<HTMLAnchorElement>) => void }) {
  const [mounted, setMounted] = useState(false);
  const [account, setAccount] = useState<{ displayName: string } | null | undefined>(undefined);
  const [authError, setAuthError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const layerRef = useRef<HTMLDivElement>(null);
  const firstLink = useRef<HTMLAnchorElement>(null);
  const pathname = usePathname();

  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    if (!open) { setAccount(undefined); setAuthError(''); return; }
    const controller = new AbortController();
    const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
    void fetch(`${api}/account/auth/me`, { credentials: 'include', cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (controller.signal.aborted) return;
        if (response.status === 401) { setAccount(null); setAuthError(''); return; }
        if (!response.ok) throw new Error();
        setAccount(await response.json() as { displayName: string }); setAuthError('');
      })
      .catch(() => { if (!controller.signal.aborted) { setAccount(undefined); setAuthError('로그인 상태를 확인할 수 없습니다.'); } });
    return () => controller.abort();
  }, [open]);
  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true); setAuthError('');
    try {
      const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
      const response = await fetch(`${api}/account/auth/logout`, { method: 'POST', credentials: 'include' });
      if (!response.ok) throw new Error();
      setAccount(null); onClose(false); window.location.assign('/');
    } catch { setAuthError('로그아웃하지 못했습니다. 다시 시도해 주세요.'); }
    finally { setLoggingOut(false); }
  }
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    firstLink.current?.focus();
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
      <nav className="mobile-drawer-menu" aria-label="주 메뉴">{publicNavigation.map((item, index) => <a ref={index === 0 ? firstLink : undefined} key={item.href} href={item.href} onClick={() => onClose(false)} aria-current={pathname === item.href || pathname.startsWith(`${item.href}/`) ? 'page' : undefined} className={`mobile-drawer-link ${pathname === item.href || pathname.startsWith(`${item.href}/`) ? 'is-active' : ''}`}>{item.label}</a>)}</nav>
      <div className="mobile-drawer-bottom">{account === null ? <div className="mobile-drawer-auth-actions"><a className="mobile-drawer-auth-link" href="/login" onClick={() => onClose(false)}>로그인</a><a className="mobile-drawer-auth-link" href="/signup" onClick={() => onClose(false)}>일반회원 가입</a><a className="mobile-drawer-auth-link" href="/signup/business" onClick={() => onClose(false)}>사업자회원 가입</a></div> : account ? <div className="mobile-drawer-auth-actions"><a className="mobile-drawer-auth-link" href="/mypage" onClick={() => onClose(false)}>마이페이지</a><button type="button" className="mobile-drawer-auth-link" disabled={loggingOut} onClick={logout}>로그아웃</button></div> : <p className="mobile-drawer-auth-status" role="status">{authError || '로그인 상태 확인 중…'}</p>}
        {authError && account !== undefined && <p className="mobile-drawer-auth-status" role="alert">{authError}</p>}
        <a href="/register-business" className="mobile-drawer-register" onClick={event => { onRegister(event); onClose(false); }}>업체 등록</a></div>
    </div>
  </div>, document.body);
}
