'use client';
import { useEffect, useState } from 'react';
import type { PublicSiteSettings } from '../lib/siteSettings';
import type { NavigationItem } from '../config/publicNavigation';
import { Container } from './Container';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type DailyStats = { uv: number; pv: number };
type SiteStats = { yesterday: DailyStats; today: DailyStats };

export function Footer({ settings, navigation }: { settings: PublicSiteSettings; navigation: NavigationItem[] }) {
  const [isAdmin, setIsAdmin] = useState(false);
  const [stats, setStats] = useState<SiteStats | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function loadAdminStats(event: Event) {
      if (!(event as CustomEvent<boolean>).detail) { setIsAdmin(false); setStats(null); return; }
      try {
        // 헤더가 서버에서 관리자 역할을 확인한 뒤에만 통계를 요청한다.
        const response = await fetch(`${api}/admin/site-stats`, { credentials: 'include', signal: controller.signal });
        if (response.ok && !controller.signal.aborted) { setIsAdmin(true); setStats(await response.json() as SiteStats); }
      } catch { /* 연결 오류 시 관리자 정보와 통계를 표시하지 않는다. */ }
    }
    const onAdminSession = (event: Event) => { void loadAdminStats(event); };
    window.addEventListener('opendamoa:admin-session', onAdminSession);
    return () => { controller.abort(); window.removeEventListener('opendamoa:admin-session', onAdminSession); };
  }, []);

  return <footer className="site-footer">
    <Container className="footer-inner">
      <div className="footer-top">
        <div className="footer-identity"><a className="footer-brand" href="/">오픈<span>다모아</span></a><p className="footer-tagline">매장 오픈에 필요한 업체를 한곳에서</p></div>
        <nav className="footer-nav" aria-label="푸터 메뉴">{navigation.map(item => <a key={item.href} href={item.href}>{item.label}</a>)}{isAdmin && <a href="/odadmin">Admin</a>}</nav>
        {settings.businessEmail && <div className="footer-contact"><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none"><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h13A2.5 2.5 0 0 1 21 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11Z" stroke="currentColor" strokeWidth="1.6"/><path d="m4 6 8 6 8-6" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/></svg><span>{settings.businessEmail}</span></div>}
      </div>
      <nav className="footer-policy" aria-label="정책 안내"><a href="/privacy">개인정보처리방침</a><a href="/terms">이용약관</a></nav>
      {isAdmin && stats && <p className="footer-site-stats">어제 UV : {stats.yesterday.uv} · 어제 PV : {stats.yesterday.pv} · 오늘 UV : {stats.today.uv} · 오늘 PV : {stats.today.pv}</p>}
      <div className="footer-bottom">
        <div className="footer-business-info">
          {settings.businessCompanyName && <span>상호: {settings.businessCompanyName}</span>}{settings.businessRepresentativeName && <span>대표자: {settings.businessRepresentativeName}</span>}{settings.businessRegistrationNumber && <span>사업자등록번호: {settings.businessRegistrationNumber}</span>}{settings.mailOrderBusinessNumber && <span>통신판매업 신고번호: {settings.mailOrderBusinessNumber}</span>}{settings.businessAddress && <span>주소: {settings.businessAddress}</span>}{settings.businessContact && <span>연락처: {settings.businessContact}</span>}{settings.businessEmail && <span>이메일: <a href={`mailto:${settings.businessEmail}`}>{settings.businessEmail}</a></span>}
        </div>
        <p className="footer-copyright">© OpenDamoa. All rights reserved.</p>
      </div>
    </Container>
  </footer>;
}
