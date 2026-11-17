'use client';

import { type ReactNode } from 'react';
import { phoneHref } from '../lib/businessApi';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export function BusinessPhoneLink({ code, phone, className, children, source = 'business_list' }: { code: string; phone: string; className: string; children: ReactNode; source?: 'business_list' | 'business_detail' | 'portfolio_detail' | 'minihome' }) {
  const href = phoneHref(phone);
  if (!href) return <span className={className}>{children}</span>;
  function record() {
    // 실제 전화 링크 조작에만 이벤트를 보내고 통화 성공 여부는 기록하지 않는다.
    void fetch(`${api}/businesses/${code}/events`, {
      method: 'POST', credentials: 'include', keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventType: 'phone_click', source, eventId: crypto.randomUUID() }),
    }).catch(() => undefined);
  }
  return <a href={href} onClick={record} className={className}>{children}</a>;
}
