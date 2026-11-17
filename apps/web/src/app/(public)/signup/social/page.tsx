'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { SignupAgreements } from '../../../../components/SignupAgreements';
import { SignupEmailVerification } from '../../../../components/SignupEmailVerification';
import '../../login/login.css';
import '../signup.css';
import './social.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const loginIdPattern = /^[a-z][a-z0-9_]{3,39}$/;
type Pending = { provider: 'kakao' | 'naver'; suggestedName: string | null; suggestedEmail: string | null };
type LocalAccount = { loginId: string; displayName: string };

function FieldIcon({ kind = 'user' }: { kind?: 'user' | 'email' | 'lock' }) {
  const paths = {
    user: <><circle cx="12" cy="8" r="4" /><path d="M4.5 21c0-4.1 3.3-7.4 7.5-7.4s7.5 3.3 7.5 7.4" /></>,
    email: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[kind]}</svg>;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${api}${path}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!response.ok) {
    const result = await response.json().catch(() => null) as { message?: unknown } | null;
    throw new Error(typeof result?.message === 'string' ? result.message : '요청을 처리하지 못했습니다. 다시 시도해 주세요.');
  }
  return response.json() as Promise<T>;
}

export default function SocialSignupPage() {
  const router = useRouter();
  const [pending, setPending] = useState<Pending | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingError, setPendingError] = useState('');
  const [loginId, setLoginId] = useState('');
  const [checkedLoginId, setCheckedLoginId] = useState('');
  const [checkingId, setCheckingId] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [linkMode, setLinkMode] = useState(false);
  const [localLoginId, setLocalLoginId] = useState('');
  const [localPassword, setLocalPassword] = useState('');
  const [localAccount, setLocalAccount] = useState<LocalAccount | null>(null);
  const [working, setWorking] = useState(false);
  const [signupAvailable, setSignupAvailable] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`${api}/account/social/pending`, { credentials: 'include', cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (response.status === 401) throw new Error('expired');
        if (!response.ok) throw new Error('unavailable');
        const result = await response.json() as Pending;
        if (controller.signal.aborted) return;
        setPending(result);
        setDisplayName(result.suggestedName ?? '');
        setEmail(result.suggestedEmail ?? '');
      })
      .catch(error => { if (controller.signal.aborted) return; if (error instanceof Error && error.message === 'expired') router.replace('/login?social=expired'); else setPendingError('간편 인증 상태를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [router]);

  useEffect(() => { void fetch(`${api}/account/social/signup-status`, { cache:'no-store' }).then(response => response.ok ? response.json() : null).then(value => setSignupAvailable(value?.available === true)).catch(() => undefined); }, []);

  async function checkLoginId() {
    setMessage('');
    const normalized = loginId.trim().toLowerCase();
    if (!loginIdPattern.test(normalized)) { setMessage('아이디는 영문자로 시작하는 영문 소문자, 숫자, 밑줄 4–40자여야 합니다.'); return; }
    setCheckingId(true);
    try {
      const response = await fetch(`${api}/account/auth/login-id-availability?loginId=${encodeURIComponent(normalized)}`, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const result = await response.json() as { available: boolean };
      if (result.available) { setCheckedLoginId(normalized); setMessage('사용할 수 있는 아이디입니다.'); }
      else { setCheckedLoginId(''); setMessage('이미 사용 중인 아이디입니다.'); }
    } catch { setCheckedLoginId(''); setMessage('아이디 중복확인을 완료하지 못했습니다.'); }
    finally { setCheckingId(false); }
  }

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working || !pending) return;
    setMessage('');
    const normalized = loginId.trim().toLowerCase();
    if (checkedLoginId !== normalized) { setMessage('아이디 중복확인을 완료해 주세요.'); return; }
    if (!displayName.trim() || displayName.trim().length > 100) { setMessage('닉네임을 100자 이내로 입력해 주세요.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.trim().length > 255) { setMessage('올바른 이메일 주소를 입력해 주세요.'); return; }
    if (!emailVerified) { setMessage('이메일 인증을 완료해 주세요.'); return; }
    if (!terms || !privacy) { setMessage('필수 약관에 동의해 주세요.'); return; }
    if (!signupAvailable) { setMessage('필수 약관 문서가 준비되지 않아 회원가입할 수 없습니다.'); return; }
    setWorking(true);
    try {
      await post('/account/social/register', { loginId: normalized, displayName: displayName.trim(), email: email.trim(), termsAccepted: terms, privacyAccepted: privacy, marketingAccepted: marketing });
      router.replace('/partner');
    } catch (error) { setMessage(error instanceof Error ? error.message : '회원가입에 실패했습니다.'); }
    finally { setWorking(false); }
  }

  async function authenticateExisting(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    setWorking(true); setMessage('');
    try {
      const account = await post<LocalAccount>('/account/auth/login', { loginId: localLoginId.trim(), password: localPassword });
      setLocalAccount(account);
      setLocalPassword('');
    } catch { setMessage('기존 계정의 아이디와 비밀번호를 확인해 주세요.'); }
    finally { setWorking(false); }
  }

  async function confirmLink() {
    if (working || !localAccount) return;
    setWorking(true); setMessage('');
    try { await post('/account/social/link', { confirm: true }); router.replace('/partner'); }
    catch (error) { setMessage(error instanceof Error ? error.message : '계정 연결에 실패했습니다.'); }
    finally { setWorking(false); }
  }

  if (loading || !pending) return <main className="member-login-page signup-page"><div className="social-signup-pending" role="status"><p>{pendingError || '간편 인증을 확인하고 있습니다…'}</p>{pendingError && <a href="/login">로그인으로 돌아가기</a>}</div></main>;

  const providerLabel = pending.provider === 'kakao' ? '카카오' : '네이버';
  return <main className="member-login-page signup-page"><section className="member-login-card signup-card social-signup-card" aria-labelledby="social-signup-title">
    <h1 id="social-signup-title">간편 회원가입</h1>
    <p className="member-login-welcome">오픈다모아에서 사용할 정보를 입력해주세요.</p>
    <p className={`social-signup-provider social-signup-provider-${pending.provider}`}>{providerLabel} 계정 인증 완료</p>
    {!linkMode ? <>
      <form className="member-login-form signup-form" onSubmit={register} noValidate>
        <label htmlFor="social-signup-id">아이디 <span className="signup-required">*</span></label>
        <div className="signup-id-row"><div className="member-login-input"><FieldIcon /><input id="social-signup-id" autoComplete="username" required value={loginId} onChange={event => { setLoginId(event.target.value); setCheckedLoginId(''); setMessage(''); }} placeholder="아이디(영문, 숫자, 밑줄, 4~40자)" /></div><button type="button" className="signup-check-button" disabled={checkingId} onClick={checkLoginId}>중복확인</button></div>
        <label htmlFor="social-signup-name">닉네임 <span className="signup-required">*</span></label>
        <div className="member-login-input"><FieldIcon /><input id="social-signup-name" required maxLength={100} value={displayName} onChange={event => setDisplayName(event.target.value)} placeholder="표시할 닉네임" /></div>
        <SignupEmailVerification id="social-signup-email" email={email} onEmailChange={setEmail} onVerifiedChange={setEmailVerified} purpose="social" />
        <SignupAgreements terms={terms} privacy={privacy} marketing={marketing} onAllChange={checked => { setTerms(checked); setPrivacy(checked); setMarketing(checked); }} onChange={(key, checked) => { if (key === 'terms') setTerms(checked); else if (key === 'privacy') setPrivacy(checked); else setMarketing(checked); }} />
        {message && <p className="member-login-error" role="alert">{message}</p>}
        <button className="member-login-submit" type="submit" disabled={working || !signupAvailable || !terms || !privacy}>{working ? '처리 중…' : '가입 완료'}</button>
      </form>
      <div className="social-signup-link"><p>이미 오픈다모아 계정이 있으신가요?</p><button type="button" onClick={() => { setLinkMode(true); setMessage(''); }}>기존 계정에 연결하기</button></div>
    </> : <div className="social-signup-link-flow">
      {localAccount ? <><p><strong>{localAccount.loginId}</strong> 계정에 {providerLabel} 계정을 연결합니다.</p><p>연결 후에도 기존 업체 관리 권한은 그대로 유지됩니다.</p><button className="member-login-submit" type="button" disabled={working} onClick={confirmLink}>이 계정에 연결 확인</button></> : <form className="member-login-form" onSubmit={authenticateExisting}><label htmlFor="social-link-id">기존 계정 아이디</label><div className="member-login-input"><FieldIcon /><input id="social-link-id" autoComplete="username" required value={localLoginId} onChange={event => setLocalLoginId(event.target.value)} /></div><label htmlFor="social-link-password">비밀번호</label><div className="member-login-input"><FieldIcon kind="lock" /><input id="social-link-password" type="password" autoComplete="current-password" required value={localPassword} onChange={event => setLocalPassword(event.target.value)} /></div><button className="member-login-submit" disabled={working}>기존 계정 확인</button></form>}
      {message && <p className="member-login-error" role="alert">{message}</p>}
      <button className="social-signup-back" type="button" onClick={() => { setLinkMode(false); setMessage(''); }}>간편 회원가입으로 돌아가기</button>
    </div>}
  </section></main>;
}
