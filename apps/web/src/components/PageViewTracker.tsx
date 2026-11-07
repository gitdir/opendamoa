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
    // 같은 렌더링 경로의 중복 Effect는 건너뛰고, 실제 경로·검색조건 변경과 새로고침은 기록한다.
    if (lastNavigation.current === route) return;
    lastNavigation.current = route;
    void fetch(`${api}/visits`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: pathname, navigationId: crypto.randomUUID() }) }).catch(() => undefined);
  }, [pathname, route]);

  return null;
}
