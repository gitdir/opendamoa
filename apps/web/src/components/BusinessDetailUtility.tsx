'use client';

import { useEffect, useState } from 'react';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export function BusinessDetailUtility({ businessCode, businessName, listHref, miniHomeCode }: { businessCode: string; businessName: string; listHref: string; miniHomeCode?: string | null }) {
  const [authorizedCode, setAuthorizedCode] = useState<string | null>(null);
  const canManage = authorizedCode === businessCode;
  useEffect(() => {
    // 관리 업체 목록은 서버 세션과 연결 권한으로만 결정하며, 업체 코드만 아는 방문자에게 등록 링크를 노출하지 않는다.
    const controller = new AbortController();
    void fetch(`${api}/partner/businesses`, { credentials: 'include', cache: 'no-store', signal: controller.signal })
      .then(response => response.ok ? response.json() as Promise<Array<{ businessCode: string }>> : [])
      .then(rows => { if (!controller.signal.aborted) setAuthorizedCode(rows.some(row => row.businessCode === businessCode) ? businessCode : null); })
      .catch(() => { if (!controller.signal.aborted) setAuthorizedCode(null); });
    return () => controller.abort();
  }, [businessCode]);
  return <div className="business-detail-utility">
    {canManage && <a href={`/mypage?tab=business&action=edit&business=${encodeURIComponent(businessCode)}`} aria-label={`${businessName} 업체 정보 수정`}>수정</a>}
    <a href={listHref}>목록</a>
    {canManage && <a href={`/mypage?tab=portfolio&action=create&business=${encodeURIComponent(businessCode)}`} aria-label={`${businessName} 포트폴리오 등록을 위해 관리 화면으로 이동`}>포트폴리오 등록</a>}
    {miniHomeCode && <a href={`/minihome/${encodeURIComponent(miniHomeCode)}`} target="_blank" rel="noopener noreferrer" className="business-detail-mini-home">
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1zM9 21v-8h6v8" /></svg>
      미니홈
    </a>}
  </div>;
}
