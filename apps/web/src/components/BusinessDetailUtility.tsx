'use client';

import { useEffect, useState } from 'react';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export function BusinessDetailUtility({ businessCode, businessName }: { businessCode: string; businessName: string }) {
  const [canManage, setCanManage] = useState(false);
  useEffect(() => {
    // 관리 업체 목록은 서버 세션과 연결 권한으로만 결정하며, 업체 코드만 아는 방문자에게 등록 링크를 노출하지 않는다.
    const controller = new AbortController();
    void fetch(`${api}/partner/businesses`, { credentials: 'include', signal: controller.signal })
      .then(response => response.ok ? response.json() as Promise<Array<{ businessCode: string }>> : [])
      .then(rows => { if (!controller.signal.aborted) setCanManage(rows.some(row => row.businessCode === businessCode)); })
      .catch(() => undefined);
    return () => controller.abort();
  }, [businessCode]);
  if (!canManage) return null;
  return <div className="business-detail-utility"><a href="/partner" aria-label={`${businessName} 시공후기 등록을 위해 관리 화면으로 이동`}>시공후기등록</a></div>;
}
