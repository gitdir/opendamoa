'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import './login.css';
import { PublicLoadingOverlay } from '../../../components/PublicLoadingOverlay';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const savedIdKey = 'opendamoa.savedLoginId';
function loginDestination(account: { roleCode?: string; memberType?: string | null }, returnTo: string | null): string {
  // 복귀 경로는 실제 회원 화면만 허용해 외부 URL과 권한 없는 관리자 경로 이동을 막는다.
  if (returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//') && !/[\\\u0000-\u001f]/.test(returnTo)) {
    try {
      const url = new URL(returnTo, window.location.origin);
      if (url.origin === window.location.origin && (url.pathname === '/mypage' || (account.memberType === 'business' && url.pathname === '/partner'))) return `${url.pathname}${url.search}${url.hash}`;
    } catch { /* 잘못된 복귀 URL은 기본 경로로 이동한다. */ }
  }
  return account.roleCode === 'admin' || account.memberType === 'business' ? '/' : '/partner';
}

function UserIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="8" r="4" /><path d="M4.5 21c0-4.1 3.3-7.4 7.5-7.4s7.5 3.3 7.5 7.4" /></svg>; }
function LockIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /><circle cx="12" cy="15.5" r="1" /></svg>; }
function EyeIcon({ visible }: { visible: boolean }) { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{visible && <path d="M3 21 21 3" />}</svg>; }
function KakaoBubbleIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3C6.75 3 2.5 6.28 2.5 10.34c0 2.62 1.77 4.92 4.44 6.22l-1.08 3.9 4.23-2.65c.62.09 1.26.14 1.91.14 5.25 0 9.5-3.28 9.5-7.61C21.5 6.28 17.25 3 12 3Z" /></svg>; }

export default function LoginPage() {
  const router = useRouter();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [saveId, setSaveId] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [socialProviders, setSocialProviders] = useState({ kakao: false, naver: false });
  const [memberType, setMemberType] = useState<'general' | 'business'>('general');
  const [signupComplete, setSignupComplete] = useState(false);

  useEffect(() => {
    const selected = new URLSearchParams(window.location.search).get('type');
    setMemberType(selected === 'business' ? 'business' : 'general');
    setSignupComplete(new URLSearchParams(window.location.search).get('signup') === 'complete');
    const socialStatus = new URLSearchParams(window.location.search).get('social');
    if (socialStatus === 'expired') setError('간편 인증이 만료되었습니다. 다시 로그인해 주세요.');
    if (socialStatus === 'failed' || socialStatus === 'canceled') setError('간편 인증에 실패했습니다. 다시 시도해 주세요.');
    try { const saved = window.localStorage.getItem(savedIdKey); if (saved) { setLoginId(saved); setSaveId(true); } } catch { /* 저장소를 사용할 수 없어도 로그인은 계속 가능하다. */ }
    const controller = new AbortController();
    void fetch(`${api}/account/social/providers`, { signal: controller.signal })
      .then(async response => { if (response.ok && !controller.signal.aborted) setSocialProviders(await response.json() as { kakao: boolean; naver: boolean }); })
      .catch(() => undefined);
    void fetch(`${api}/account/auth/me`, { credentials: 'include', signal: controller.signal })
      .then(async response => { if (response.ok && !controller.signal.aborted) { const account = await response.json() as { memberType?: string | null; roleCode?: string }; router.replace(loginDestination(account, new URLSearchParams(window.location.search).get('returnTo'))); } })
      .catch(() => undefined);
    return () => controller.abort();
  }, [router]);

  function changeSaveId(checked: boolean) {
    setSaveId(checked);
    if (!checked) try { window.localStorage.removeItem(savedIdKey); } catch { /* 저장소 접근이 차단되어도 선택 상태를 유지한다. */ }
  }

  function startSocialLogin(provider: 'kakao' | 'naver') {
    const returnTo = new URLSearchParams(window.location.search).get('returnTo');
    window.location.assign(`${api}/account/social/${provider}/start${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ''}`);
  }

  function chooseType(type: 'general' | 'business') {
    setMemberType(type); setError(''); setPassword('');
    const url = new URL(window.location.href); url.searchParams.set('type', type); window.history.replaceState(null, '', `${url.pathname}${url.search}`);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const response = await fetch(`${api}/account/auth/login`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ loginId: loginId.trim(), password, memberType }) });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { message?: string } | null;
        throw new Error(typeof result?.message === 'string' ? result.message : '로그인에 실패했습니다. 다시 시도해 주세요.');
      }
      // 명시적으로 선택한 경우에만 아이디를 저장하며 비밀번호는 브라우저 저장소에 쓰지 않는다.
      try { if (saveId) window.localStorage.setItem(savedIdKey, loginId.trim()); else window.localStorage.removeItem(savedIdKey); } catch { /* 저장 실패는 로그인 성공에 영향을 주지 않는다. */ }
      setPassword('');
      const account = await response.json() as { displayName: string; loginId: string; roleCode?: string; memberType: 'general' | 'business' | null };
      window.dispatchEvent(new CustomEvent('opendamoa:login-succeeded', { detail: account }));
      router.replace(loginDestination(account, new URLSearchParams(window.location.search).get('returnTo')));
    } catch (cause) { setError(cause instanceof Error ? cause.message : '로그인에 실패했습니다. 다시 시도해 주세요.'); }
    finally { setSubmitting(false); }
  }

  return <main className="member-login-page"><PublicLoadingOverlay active={submitting} /><section className="member-login-card" aria-labelledby="member-login-title">
    <div className="member-login-tabs" role="tablist" aria-label="회원 유형"><button type="button" role="tab" aria-selected={memberType === 'general'} className={memberType === 'general' ? 'is-active' : ''} onClick={() => chooseType('general')}>일반회원</button><button type="button" role="tab" aria-selected={memberType === 'business'} className={memberType === 'business' ? 'is-active' : ''} onClick={() => chooseType('business')}>사업자회원</button></div>
    <h1 id="member-login-title">{memberType === 'business' ? '사업자 로그인' : '로그인'}</h1>
    <p className="member-login-welcome">오픈다모아에 오신 것을 환영합니다.</p>
    {signupComplete && <p className="member-login-notice" role="status">회원가입이 완료되었습니다. 로그인해 주세요.</p>}
    <form onSubmit={submit} className="member-login-form">
      <label htmlFor="member-login-id">아이디</label>
      <div className="member-login-input"><UserIcon /><input id="member-login-id" name="loginId" type="text" autoComplete="username" required value={loginId} onChange={event => setLoginId(event.target.value)} placeholder="아이디를 입력하세요" /></div>
      <label htmlFor="member-login-password">비밀번호</label>
      <div className="member-login-input"><LockIcon /><input id="member-login-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} placeholder="비밀번호를 입력하세요" /><button type="button" className="member-login-visibility" aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 표시'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}><EyeIcon visible={showPassword} /></button></div>
      <div className="member-login-options"><label className="member-login-save"><input type="checkbox" checked={saveId} onChange={event => changeSaveId(event.target.checked)} />아이디 저장</label><a href="/account-recovery" className="member-login-recovery">아이디/비밀번호 찾기</a></div>
      {error && <p className="member-login-error" role="alert">{error}</p>}
      <button type="submit" className="member-login-submit" disabled={submitting}>{submitting ? '로그인 중…' : '로그인'}</button>
      <a href={memberType === 'business' ? '/signup/business' : '/signup'} className="member-login-signup">{memberType === 'business' ? '사업자회원 가입' : '일반회원 가입'}</a>
    </form>
    {memberType === 'general' && <div className="member-login-social" aria-label="간편 로그인">
      <p className="member-login-social-divider"><span>또는 간편 로그인</span></p>
      <button type="button" className="member-login-social-button member-login-kakao" disabled={!socialProviders.kakao} title={socialProviders.kakao ? '카카오 계정으로 로그인' : '카카오 로그인 준비 중'} onClick={() => startSocialLogin('kakao')}><span className="member-login-social-label"><KakaoBubbleIcon />카카오로 시작하기</span>{!socialProviders.kakao && <span className="member-login-social-status">준비 중</span>}</button>
      <button type="button" className="member-login-social-button member-login-naver" disabled={!socialProviders.naver} title={socialProviders.naver ? '네이버 계정으로 로그인' : '네이버 로그인 준비 중'} onClick={() => startSocialLogin('naver')}><span className="member-login-social-label"><span className="member-login-naver-icon" aria-hidden="true">N</span>네이버로 시작하기</span>{!socialProviders.naver && <span className="member-login-social-status">준비 중</span>}</button>
    </div>}
    <p className="member-login-notice"><span aria-hidden="true">ⓘ</span>{memberType === 'business' ? '업체 관리 권한은 관리자 승인과 업체 연결 후 부여됩니다.' : '일반회원과 사업자회원은 가입 유형에 맞는 탭에서 로그인합니다.'}</p>
  </section></main>;
}
