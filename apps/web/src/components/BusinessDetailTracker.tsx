'use client';

import { useEffect, useRef } from 'react';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export function BusinessDetailTracker({ code }: { code: string }) {
  const sent = useRef(false);
  useEffect(() => {
    // Strict Mode의 Effect 재실행은 건너뛰고 새 페이지 진입과 새로고침은 각각 기록한다.
    if (sent.current) return;
    sent.current = true;
    void fetch(`${api}/businesses/${code}/events`, {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventType: 'detail_view', source: 'business_detail', eventId: crypto.randomUUID() }),
    }).catch(() => undefined);
  }, [code]);
  return null;
}
