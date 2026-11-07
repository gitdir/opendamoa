'use client';
import { useEffect, useState } from 'react';
import { businessInfo } from '../config/businessInfo';
import { publicNavigation } from '../config/publicNavigation';
import { Container } from './Container';

const text = (value: string | null) => value ?? '정보 준비 중';
const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type DailyStats = { uv: number; pv: number };
type SiteStats = { yesterday: DailyStats; today: DailyStats };

export function Footer() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [stats, setStats] = useState<SiteStats | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function loadAdminStats() {
      try {
        const session = await fetch(`${api}/admin/auth/me`, { credentials: 'include', signal: controller.signal });
        if (!session.ok || controller.signal.aborted) return;
        setIsAdmin(true);
        const response = await fetch(`${api}/admin/site-stats`, { credentials: 'include', signal: controller.signal });
        if (response.ok && !controller.signal.aborted) setStats(await response.json() as SiteStats);
      } catch { /* 연결 오류 시 관리자 정보와 통계를 표시하지 않는다. */ }
    }
    void loadAdminStats();
    return () => controller.abort();
  }, []);

  return <footer className="site-footer">
    <Container className="footer-inner">
      <div className="footer-top">
        <div className="footer-identity"><a className="footer-brand" href="/">오픈<span>다모아</span></a><p className="footer-tagline">매장 오픈에 필요한 업체를 한곳에서</p></div>
        <nav className="footer-nav" aria-label="푸터 메뉴">{publicNavigation.map(item => <a key={item.href} href={item.href}>{item.label}</a>)}{isAdmin && <a href="/odadmin">Admin</a>}</nav>
        <div className="footer-contact"><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none"><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h13A2.5 2.5 0 0 1 21 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11Z" stroke="currentColor" strokeWidth="1.6"/><path d="m4 6 8 6 8-6" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"/></svg><span>{text(businessInfo.email)}</span></div>
      </div>
      <nav className="footer-policy" aria-label="정책 안내"><a href="/privacy">개인정보처리방침</a><a href="/terms">이용약관</a></nav>
      {isAdmin && stats && <p className="footer-site-stats">어제 UV : {stats.yesterday.uv} · 어제 PV : {stats.yesterday.pv} · 오늘 UV : {stats.today.uv} · 오늘 PV : {stats.today.pv}</p>}
      <div className="footer-bottom">
        <div className="footer-business-info">
          <span>상호: {text(businessInfo.companyName)}</span><span>대표자: {text(businessInfo.representativeName)}</span><span>사업자등록번호: {text(businessInfo.registrationNumber)}</span><span>주소: {text(businessInfo.address)}</span><span>연락처: {text(businessInfo.contact)}</span>
          {businessInfo.ecommerceRegistrationNumber && <span>통신판매업 신고번호: {businessInfo.ecommerceRegistrationNumber}</span>}
        </div>
        <p className="footer-copyright">© OpenDamoa. All rights reserved.</p>
      </div>
    </Container>
  </footer>;
}
