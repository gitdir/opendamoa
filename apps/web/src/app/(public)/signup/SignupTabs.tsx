'use client';

import { useRouter } from 'next/navigation';

export function SignupTabs({ selected }: { selected: 'general' | 'business' }) {
  const router = useRouter();
  return <div className="member-login-tabs" role="tablist" aria-label="회원 유형">
    <button type="button" role="tab" aria-selected={selected === 'general'} className={selected === 'general' ? 'is-active' : ''} onClick={() => router.push('/signup')}>일반회원</button>
    <button type="button" role="tab" aria-selected={selected === 'business'} className={selected === 'business' ? 'is-active' : ''} onClick={() => router.push('/signup/business')}>사업자회원</button>
  </div>;
}
