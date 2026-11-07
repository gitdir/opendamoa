'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { SignupAgreements, requiredPolicyDocumentsAvailable } from '../../../components/SignupAgreements';
import { SignupEmailVerification } from '../../../components/SignupEmailVerification';
import { SignupFeedback, type SignupFeedbackStatus } from '../../../components/SignupFeedback';
import '../login/login.css';
import './signup.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const loginIdPattern = /^[a-z][a-z0-9_]{3,39}$/;

function FieldIcon({ kind }: { kind: 'user' | 'lock' | 'email' }) {
  const paths = {
    user: <><circle cx="12" cy="8" r="4" /><path d="M4.5 21c0-4.1 3.3-7.4 7.5-7.4s7.5 3.3 7.5 7.4" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
    email: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[kind]}</svg>;
}

function EyeIcon({ visible }: { visible: boolean }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{visible && <path d="M3 21 21 3" />}</svg>;
}

export default function SignupPage() {
  const router = useRouter();
  const [loginId, setLoginId] = useState('');
  const [checkedLoginId, setCheckedLoginId] = useState('');
  const [checkingId, setCheckingId] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmationVisible, setConfirmationVisible] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [error, setError] = useState('');
  const [idMessage, setIdMessage] = useState('');
  const [idStatus, setIdStatus] = useState<SignupFeedbackStatus>('neutral');
  const idCheckRequest = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`${api}/account/auth/me`, { credentials: 'include', signal: controller.signal })
      .then(response => { if (response.ok && !controller.signal.aborted) router.replace('/partner'); })
      .catch(() => undefined);
    return () => controller.abort();
  }, [router]);

  async function checkLoginId() {
    setIdMessage('');
    const normalized = loginId.trim().toLowerCase();
    if (!loginIdPattern.test(normalized)) { setIdStatus('neutral'); setIdMessage('영문자로 시작하고 영문 소문자, 숫자, 밑줄을 사용한 4–40자로 입력해 주세요.'); return; }
    const requestId = ++idCheckRequest.current;
    setCheckingId(true);
    try {
      const response = await fetch(`${api}/account/auth/login-id-availability?loginId=${encodeURIComponent(normalized)}`, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const result = await response.json() as { available: boolean };
      if (typeof result.available !== 'boolean') throw new Error();
      if (requestId !== idCheckRequest.current) return;
      if (result.available) { setCheckedLoginId(normalized); setIdStatus('success'); setIdMessage('사용할 수 있는 아이디입니다.'); }
      else { setCheckedLoginId(''); setIdStatus('error'); setIdMessage('이미 사용 중인 아이디입니다.'); }
    } catch { if (requestId === idCheckRequest.current) { setCheckedLoginId(''); setIdStatus('error'); setIdMessage('중복확인을 완료하지 못했습니다. 다시 시도해 주세요.'); } }
    finally { setCheckingId(false); }
  }

  function setAllAgreements(checked: boolean) { setTerms(checked); setPrivacy(checked); setMarketing(checked); }


  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError('');
    const normalized = loginId.trim().toLowerCase();
    if (!loginIdPattern.test(normalized)) { setError('아이디는 영문자로 시작하는 영문 소문자, 숫자, 밑줄 4–40자여야 합니다.'); return; }
    if (checkedLoginId !== normalized) { setError('아이디 중복확인을 완료해 주세요.'); return; }
    if (password.length < 8 || password.length > 20) { setError('비밀번호는 8–20자로 입력해 주세요.'); return; }
    if (password !== confirmation) { setError('비밀번호 확인이 일치하지 않습니다.'); return; }
    if (!displayName.trim() || displayName.trim().length > 100) { setError('표시할 이름 또는 닉네임을 100자 이내로 입력해 주세요.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.trim().length > 255) { setError('올바른 이메일 주소를 입력해 주세요.'); return; }
    if (!emailVerified) { setError('이메일 인증을 완료해 주세요.'); return; }
    if (!terms || !privacy) { setError('필수 약관에 동의해 주세요.'); return; }
    if (!requiredPolicyDocumentsAvailable) { setError('이용약관과 개인정보 수집·이용 동의 문서가 준비되지 않아 회원가입을 진행할 수 없습니다.'); return; }
    setSubmitting(true);
    try {
      const response = await fetch(`${api}/account/auth/register`, { method:'POST', credentials:'include', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ loginId:normalized, password, confirmPassword:confirmation, displayName:displayName.trim(), email:email.trim(), termsAccepted:terms, privacyAccepted:privacy, marketingAccepted:marketing, memberType:'general' }) });
      if (!response.ok) { const result = await response.json().catch(() => null) as { message?: string } | null; throw new Error(typeof result?.message === 'string' ? result.message : '가입에 실패했습니다. 다시 시도해 주세요.'); }
      router.replace('/login?signup=complete');
    } catch (cause) { setError(cause instanceof Error ? cause.message : '가입에 실패했습니다.'); }
    finally { setSubmitting(false); }
  }

  return <main className="member-login-page signup-page"><section className="member-login-card signup-card" aria-labelledby="signup-title">
    <h1 id="signup-title">회원가입</h1>
    <p className="member-login-welcome">오픈다모아의 다양한 정보를 이용하려면<br />회원가입 후 시작하세요.</p>
    <form className="member-login-form signup-form" onSubmit={submit} noValidate>
      <label htmlFor="signup-id">아이디 <span className="signup-required">*</span></label>
      <div className="signup-id-row"><div className="member-login-input"><FieldIcon kind="user" /><input id="signup-id" autoComplete="username" required value={loginId} onChange={event => { idCheckRequest.current++; setLoginId(event.target.value); setCheckedLoginId(''); setIdMessage(''); }} placeholder="아이디(영문, 숫자, 밑줄, 4~40자)" /></div><button type="button" className="signup-check-button" disabled={checkingId} onClick={checkLoginId}>{checkingId ? '확인 중' : '중복확인'}</button></div>
      {idMessage && <SignupFeedback className="signup-field-message" status={idStatus}>{idMessage}</SignupFeedback>}

      <label htmlFor="signup-password">비밀번호 <span className="signup-required">*</span></label>
      <div className="member-login-input"><FieldIcon kind="lock" /><input id="signup-password" type={passwordVisible ? 'text' : 'password'} autoComplete="new-password" required minLength={8} maxLength={20} value={password} onChange={event => setPassword(event.target.value)} placeholder="비밀번호(8~20자)" /><button type="button" className="member-login-visibility" aria-label={passwordVisible ? '비밀번호 숨기기' : '비밀번호 표시'} aria-pressed={passwordVisible} onClick={() => setPasswordVisible(value => !value)}><EyeIcon visible={passwordVisible} /></button></div>
      <label htmlFor="signup-confirmation">비밀번호 확인 <span className="signup-required">*</span></label>
      <div className="member-login-input"><FieldIcon kind="lock" /><input id="signup-confirmation" type={confirmationVisible ? 'text' : 'password'} autoComplete="new-password" required value={confirmation} onChange={event => setConfirmation(event.target.value)} placeholder="비밀번호를 다시 입력하세요" /><button type="button" className="member-login-visibility" aria-label={confirmationVisible ? '비밀번호 확인 표시 숨기기' : '비밀번호 확인 표시'} aria-pressed={confirmationVisible} onClick={() => setConfirmationVisible(value => !value)}><EyeIcon visible={confirmationVisible} /></button></div>
      {confirmation && <SignupFeedback className="signup-password-message" status={password === confirmation ? 'success' : 'error'}>{password === confirmation ? '비밀번호가 일치합니다.' : '비밀번호가 일치하지 않습니다.'}</SignupFeedback>}
      <label htmlFor="signup-name">이름(닉네임) <span className="signup-required">*</span></label>
      <div className="member-login-input"><FieldIcon kind="user" /><input id="signup-name" autoComplete="nickname" required maxLength={100} value={displayName} onChange={event => setDisplayName(event.target.value)} placeholder="표시할 이름 또는 닉네임" /></div>
      <SignupEmailVerification id="signup-email" email={email} onEmailChange={setEmail} onVerifiedChange={setEmailVerified} purpose="general" />
      <SignupAgreements terms={terms} privacy={privacy} marketing={marketing} onAllChange={setAllAgreements} onChange={(key, checked) => { if (key === 'terms') setTerms(checked); else if (key === 'privacy') setPrivacy(checked); else setMarketing(checked); }} />
      {error && <p className="member-login-error" role="alert">{error}</p>}
      <button type="submit" className="member-login-submit" disabled={!requiredPolicyDocumentsAvailable || !terms || !privacy || submitting}>{submitting ? '가입 중...' : '회원가입'}</button>
    </form>
    <p className="signup-login-link">이미 계정이 있으신가요? <a href="/login">로그인</a></p>
  </section></main>;
}
