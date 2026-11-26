'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { SignupAgreements, type SignupConsentVersions } from '../../../../components/SignupAgreements';
import { SignupEmailVerification } from '../../../../components/SignupEmailVerification';
import '../../login/login.css';
import '../signup.css';
import './social.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Pending = { provider: 'kakao' | 'naver'; suggestedName: string | null; suggestedEmail: string | null };
type LocalAccount = { loginId: string | null; displayName: string };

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
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [documentVersions, setDocumentVersions] = useState<SignupConsentVersions>({ terms: null, privacy: null, marketing: null });
  const [linkMode, setLinkMode] = useState(false);
  const [localLoginId, setLocalLoginId] = useState('');
  const [localPassword, setLocalPassword] = useState('');
  const [localAccount, setLocalAccount] = useState<LocalAccount | null>(null);
  const [signedInAccount, setSignedInAccount] = useState<LocalAccount | null>(null);
  const [working, setWorking] = useState(false);
  const [signupStatus, setSignupStatus] = useState<'checking' | 'available' | 'blocked' | 'error'>('checking');
  const signupAvailable = signupStatus === 'available';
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
      })
      .catch(error => { if (controller.signal.aborted) return; if (error instanceof Error && error.message === 'expired') router.replace('/login?social=expired'); else setPendingError('간편 인증 상태를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`${api}/account/social/signup-status`, { cache:'no-store', signal:controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const value = await response.json();
        if (!controller.signal.aborted) setSignupStatus(value.available === true ? 'available' : 'blocked');
      })
      .catch(() => { if (!controller.signal.aborted) setSignupStatus('error'); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    void fetch(`${api}/account/auth/me`, { credentials: 'include', cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(value => { if (value?.memberType === 'general' && value.roleCode !== 'admin') setSignedInAccount(value); })
      .catch(() => undefined);
  }, []);

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working || !pending) return;
    if (displayName.trim().length < 2 || displayName.trim().length > 20) { window.alert('닉네임은 2~20자로 입력해 주세요.'); return; }
    if (email.trim() && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.trim().length > 255)) { window.alert('올바른 이메일 주소를 입력해 주세요.'); return; }
    if (email.trim() && !emailVerified) { window.alert('이메일 인증을 완료해 주세요.'); return; }
    if (!terms || !privacy) { window.alert('필수 약관에 동의해 주세요.'); return; }
    if (!documentVersions.terms || !documentVersions.privacy) { window.alert('게시된 필수 약관을 확인해 주세요.'); return; }
    if (!signupAvailable) { window.alert('필수 약관 문서가 준비되지 않아 회원가입할 수 없습니다.'); return; }
    setWorking(true);
    try {
      const returnTo = new URLSearchParams(window.location.search).get('returnTo');
      const account = await post<LocalAccount & { returnTo?: string }>('/account/social/register', { displayName: displayName.trim(), email: email.trim(), termsAccepted: terms, privacyAccepted: privacy, marketingAccepted: marketing, consentVersions: documentVersions, returnTo });
      window.dispatchEvent(new CustomEvent('opendamoa:login-succeeded', { detail: { ...account, memberType: 'general' } }));
      router.replace(account.returnTo ?? '/partner');
    } catch (error) { window.alert(error instanceof Error ? error.message : '회원가입에 실패했습니다.'); }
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
    if (working || !(localAccount || signedInAccount)) return;
    setWorking(true); setMessage('');
    try {
      const returnTo = new URLSearchParams(window.location.search).get('returnTo');
      const result = await post<{ returnTo?: string }>('/account/social/link', { confirm: true, returnTo });
      router.replace(result.returnTo ?? '/partner');
    }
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
        <label htmlFor="social-signup-name">닉네임 <span className="signup-required">*</span></label>
        <div className="member-login-input"><FieldIcon /><input id="social-signup-name" required minLength={2} maxLength={20} value={displayName} onChange={event => setDisplayName(event.target.value)} placeholder="표시할 닉네임" /></div>
        <details className="social-signup-optional-email" open><summary>이메일 추가 (선택)</summary><p>이메일을 입력하면 인증 후 연락·복구용으로 저장됩니다. 나중에 마이페이지에서도 추가할 수 있습니다.</p><SignupEmailVerification id="social-signup-email" email={email} onEmailChange={setEmail} onVerifiedChange={setEmailVerified} purpose="social" optional /></details>
        <SignupAgreements terms={terms} privacy={privacy} marketing={marketing} onDocumentsChange={setDocumentVersions} onAllChange={checked => { setTerms(checked); setPrivacy(checked); setMarketing(checked); }} onChange={(key, checked) => { if (key === 'terms') setTerms(checked); else if (key === 'privacy') setPrivacy(checked); else setMarketing(checked); }} />
        {message && <p className="member-login-error" role="alert">{message}</p>}
        {signupStatus === 'blocked' && <p className="member-login-error" role="status">현재 간편 신규 가입이 비활성화되어 있습니다.</p>}
        {signupStatus === 'error' && <p className="member-login-error" role="status">가입 가능 여부를 확인하지 못했습니다. 새로고침 후 다시 시도해 주세요.</p>}
        <button className="member-login-submit" type="submit" disabled={working || !signupAvailable || !terms || !privacy}>{working ? '처리 중…' : '가입 완료'}</button>
      </form>
      <div className="social-signup-link"><p>이미 오픈다모아 계정이 있으신가요?</p><button type="button" onClick={() => { setLinkMode(true); setMessage(''); }}>기존 계정에 연결하기</button></div>
    </> : <div className="social-signup-link-flow">
      {localAccount || signedInAccount ? <><p><strong>{(localAccount || signedInAccount)?.displayName}</strong> 계정에 {providerLabel} 계정을 연결합니다.</p><p>연결 후에도 기존 업체 관리 권한은 그대로 유지됩니다.</p><button className="member-login-submit" type="button" disabled={working} onClick={confirmLink}>이 계정에 연결 확인</button></> : <form className="member-login-form" onSubmit={authenticateExisting}><label htmlFor="social-link-id">기존 계정 아이디</label><div className="member-login-input"><FieldIcon /><input id="social-link-id" autoComplete="username" required value={localLoginId} onChange={event => setLocalLoginId(event.target.value)} /></div><label htmlFor="social-link-password">비밀번호</label><div className="member-login-input"><FieldIcon kind="lock" /><input id="social-link-password" type="password" autoComplete="current-password" required value={localPassword} onChange={event => setLocalPassword(event.target.value)} /></div><button className="member-login-submit" disabled={working}>기존 계정 확인</button></form>}
      {message && <p className="member-login-error" role="alert">{message}</p>}
      <button className="social-signup-back" type="button" onClick={() => { setLinkMode(false); setMessage(''); }}>간편 회원가입으로 돌아가기</button>
    </div>}
  </section></main>;
}
