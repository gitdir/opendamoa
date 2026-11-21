'use client';

import { type ReactNode } from 'react';
import { phoneHref } from '../lib/businessApi';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export function BusinessPhoneLink({ code, phone, className, children, source = 'business_list' }: { code: string; phone: string; className: string; children: ReactNode; source?: 'business_list' | 'business_detail' | 'portfolio_detail' | 'minihome' }) {
  const href = phoneHref(phone);
  if (!href) return <span className={className}>{children}</span>;
  function record() {
    const url = `${api}/businesses/${code}/events`;
    const body = new URLSearchParams({ eventType: 'phone_click', source, eventId: crypto.randomUUID() });
    // tel: 전환으로 페이지가 중단되어도 전송할 수 있도록 Beacon을 우선 사용한다.
    try { if (navigator.sendBeacon?.(url, body)) return; }
    catch { /* 전송 대기 실패 시 keepalive 요청으로 재시도 */ }
    void fetch(url, {
      method: 'POST', credentials: 'include', keepalive: true,
      body,
    }).catch(() => undefined);
  }
  return <a href={href} onClick={record} className={className}>{children}</a>;
}
