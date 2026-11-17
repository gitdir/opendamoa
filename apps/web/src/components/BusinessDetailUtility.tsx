'use client';

import { useEffect, useState } from 'react';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export function BusinessDetailUtility({ businessCode, businessName, listHref }: { businessCode: string; businessName: string; listHref: string }) {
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
  </div>;
}
