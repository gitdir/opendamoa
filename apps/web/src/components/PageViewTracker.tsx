'use client';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export function PageViewTracker() {
  const pathname = usePathname();
  const search = useSearchParams();
  const lastNavigation = useRef<string | null>(null);
  const route = `${pathname}?${search.toString()}`;

  useEffect(() => {
    // 관리자 경로와 공개 통계 대상이 아닌 경로는 요청 자체를 보내지 않는다.
    if (!(new Set(['/', '/match', '/search', '/signs', '/signs/portfolio', '/pos', '/privacy', '/terms', '/websites', '/stories']).has(pathname)
      || /^\/business\/[A-Za-z0-9]{12}$/.test(pathname)
      || /^\/(?:pages|boards|categories)\/[a-z0-9][a-z0-9-]{0,79}(?:\/[a-z0-9][a-z0-9-]{0,79})?$/.test(pathname))) return;
    // 같은 렌더링 경로의 중복 Effect는 건너뛰고, 실제 경로·검색조건 변경과 새로고침은 기록한다.
    if (lastNavigation.current === route) return;
    lastNavigation.current = route;
    // 유입 주소의 도메인만 보내고 검색어·경로 등 민감한 referrer 값은 전송하지 않는다.
    let referrerDomain = '';
    try { referrerDomain = new URL(document.referrer).hostname; } catch { /* 직접 방문 */ }
    void fetch(`${api}/visits`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: pathname, navigationId: crypto.randomUUID(), referrerDomain }) }).catch(() => undefined);
  }, [pathname, route]);

  return null;
}
