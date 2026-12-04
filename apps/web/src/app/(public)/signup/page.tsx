'use client';
import { PublicLoadingOverlay } from '../../../components/PublicLoadingOverlay';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { SignupAgreements, type SignupConsentVersions } from '../../../components/SignupAgreements';
import { SignupEmailVerification } from '../../../components/SignupEmailVerification';
import { SignupFeedback, type SignupFeedbackStatus } from '../../../components/SignupFeedback';
import '../login/login.css';
import './signup.css';
import { SignupTabs } from './SignupTabs';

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
  const [signupStatus, setSignupStatus] = useState({ available: false, draftMode: false });
  const [submitting, setSubmitting] = useState(false);
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [documentVersions, setDocumentVersions] = useState<SignupConsentVersions>({ terms: null, privacy: null, marketing: null });
  const [error, setError] = useState('');
  const [idMessage, setIdMessage] = useState('');
  const [idStatus, setIdStatus] = useState<SignupFeedbackStatus>('neutral');
  const idCheckRequest = useRef(0);
  const submittingRef = useRef(false);
  const alertingRef = useRef(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function clearField(key: string) { setFieldErrors(current => ({ ...current, [key]: '' })); }
  function showFieldError(key: string, message: string, target: string) {
    if (key === 'loginId') { setIdStatus('error'); setIdMessage(message); }
    else setFieldErrors(current => ({ ...current, [key]: message }));
    showAlert(message, target);
  }
  function showAlert(message: string, target: string) {
    if (alertingRef.current) return;
    alertingRef.current = true;
    window.alert(message);
    window.requestAnimationFrame(() => {
      const element = document.getElementById(target);
      element?.focus(); element?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      window.setTimeout(() => { alertingRef.current = false; }, 500);
    });
  }

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`${api}/account/auth/me`, { credentials: 'include', signal: controller.signal })
      .then(response => { if (response.ok && !controller.signal.aborted) router.replace('/partner'); })
      .catch(() => undefined);
    return () => controller.abort();
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(`${api}/account/auth/signup-status`, { cache: 'no-store', signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(value => { if (!controller.signal.aborted) setSignupStatus({ available: value?.available === true, draftMode: value?.draftMode === true }); })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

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

  function setAllAgreements(checked: boolean) { setTerms(checked); setPrivacy(checked); setMarketing(checked); if (checked) clearField('agreements'); }


  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || alertingRef.current) return;
    setError('');
    const normalized = loginId.trim().toLowerCase();
    if (!loginIdPattern.test(normalized)) { showFieldError('loginId', '아이디는 영문자로 시작하는 영문 소문자, 숫자, 밑줄 4–40자여야 합니다.', 'signup-id'); return; }
    if (checkedLoginId !== normalized) { showFieldError('loginId', '아이디 중복확인을 완료해 주세요.', 'signup-id'); return; }
    if (password.length < 8 || password.length > 20) { showFieldError('password', '비밀번호는 8–20자로 입력해 주세요.', 'signup-password'); return; }
    if (!confirmation || password !== confirmation) { showFieldError('confirmation', '비밀번호 확인이 일치하지 않습니다.', 'signup-confirmation'); return; }
    if (!displayName.trim() || displayName.trim().length > 100) { showFieldError('displayName', '표시할 이름 또는 닉네임을 100자 이내로 입력해 주세요.', 'signup-name'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.trim().length > 255) { showFieldError('email', '올바른 이메일 주소를 입력해 주세요.', 'signup-email'); return; }
    if (!emailVerified) { showFieldError('email', '이메일 인증을 완료해 주세요.', 'signup-email'); return; }
    if (!terms || !privacy) { showFieldError('agreements', '필수 약관에 동의해 주세요.', 'signup-agreement-terms'); return; }
    if (!documentVersions.terms || !documentVersions.privacy) { showFieldError('agreements', '게시된 필수 약관을 확인해 주세요.', 'signup-agreement-terms'); return; }
    if (!signupStatus.available) { const message = '가입 설정 또는 필수 약관 상태를 확인해 주세요.'; setError(message); showAlert(message, 'signup-agreement-terms'); return; }
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const response = await fetch(`${api}/account/auth/register`, { method:'POST', credentials:'include', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ loginId:normalized, password, confirmPassword:confirmation, displayName:displayName.trim(), email:email.trim(), termsAccepted:terms, privacyAccepted:privacy, marketingAccepted:marketing, consentVersions:documentVersions, memberType:'general' }) });
      if (!response.ok) { const result = await response.json().catch(() => null) as { message?: string } | null; throw new Error(response.status < 500 && typeof result?.message === 'string' ? result.message : '가입에 실패했습니다. 다시 시도해 주세요.'); }
      router.replace('/login?signup=complete');
    } catch (cause) { const message = cause instanceof Error ? cause.message : '가입에 실패했습니다.'; setError(message); showAlert(message, 'signup-id'); }
    finally { submittingRef.current = false; setSubmitting(false); }
  }

  return <main className="member-login-page signup-page"><PublicLoadingOverlay active={submitting} /><section className="member-login-card signup-card" aria-labelledby="signup-title">
    <SignupTabs selected="general" />
    <h1 id="signup-title">회원가입</h1>
    <p className="member-login-welcome">오픈다모아의 다양한 정보를 이용하려면<br />회원가입 후 시작하세요.</p>
    <form className="member-login-form signup-form" onSubmit={submit} noValidate>
      <label htmlFor="signup-id">아이디 <span className="signup-required">*</span></label>
      <div className="signup-id-row"><div className="member-login-input"><FieldIcon kind="user" /><input id="signup-id" autoComplete="username" required value={loginId} onChange={event => { idCheckRequest.current++; setLoginId(event.target.value); setCheckedLoginId(''); setIdMessage(''); }} placeholder="아이디(영문, 숫자, 밑줄, 4~40자)" /></div><button type="button" className="signup-check-button" disabled={checkingId} onClick={checkLoginId}>{checkingId ? '확인 중' : '중복확인'}</button></div>
      {idMessage && <SignupFeedback className="signup-field-message" status={idStatus}>{idMessage}</SignupFeedback>}

      <label htmlFor="signup-password">비밀번호 <span className="signup-required">*</span></label>
      <div className="member-login-input"><FieldIcon kind="lock" /><input id="signup-password" type={passwordVisible ? 'text' : 'password'} autoComplete="new-password" required minLength={8} maxLength={20} value={password} onChange={event => { setPassword(event.target.value); clearField('password'); clearField('confirmation'); }} placeholder="비밀번호(8~20자)" /><button type="button" className="member-login-visibility" aria-label={passwordVisible ? '비밀번호 숨기기' : '비밀번호 표시'} aria-pressed={passwordVisible} onClick={() => setPasswordVisible(value => !value)}><EyeIcon visible={passwordVisible} /></button></div>
      {fieldErrors.password && <SignupFeedback className="signup-field-message" status="error">{fieldErrors.password}</SignupFeedback>}
      <label htmlFor="signup-confirmation">비밀번호 확인 <span className="signup-required">*</span></label>
      <div className="member-login-input"><FieldIcon kind="lock" /><input id="signup-confirmation" type={confirmationVisible ? 'text' : 'password'} autoComplete="new-password" required value={confirmation} onChange={event => { setConfirmation(event.target.value); clearField('confirmation'); }} placeholder="비밀번호를 다시 입력하세요" /><button type="button" className="member-login-visibility" aria-label={confirmationVisible ? '비밀번호 확인 표시 숨기기' : '비밀번호 확인 표시'} aria-pressed={confirmationVisible} onClick={() => setConfirmationVisible(value => !value)}><EyeIcon visible={confirmationVisible} /></button></div>
      {(fieldErrors.confirmation || confirmation) && <SignupFeedback className="signup-password-message" status={fieldErrors.confirmation || password !== confirmation ? 'error' : 'success'}>{fieldErrors.confirmation || (password === confirmation ? '비밀번호가 일치합니다.' : '비밀번호가 일치하지 않습니다.')}</SignupFeedback>}
      <label htmlFor="signup-name">이름(닉네임) <span className="signup-required">*</span></label>
      <div className="member-login-input"><FieldIcon kind="user" /><input id="signup-name" autoComplete="nickname" required maxLength={100} value={displayName} onChange={event => { setDisplayName(event.target.value); clearField('displayName'); }} placeholder="표시할 이름 또는 닉네임" /></div>
      {fieldErrors.displayName && <SignupFeedback className="signup-field-message" status="error">{fieldErrors.displayName}</SignupFeedback>}
      <SignupEmailVerification id="signup-email" email={email} onEmailChange={value => { setEmail(value); clearField('email'); }} onVerifiedChange={value => { setEmailVerified(value); if (value) clearField('email'); }} purpose="general" error={fieldErrors.email} />
      <SignupAgreements terms={terms} privacy={privacy} marketing={marketing} draftMode={signupStatus.draftMode} error={fieldErrors.agreements} onDocumentsChange={setDocumentVersions} onAllChange={setAllAgreements} onChange={(key, checked) => { if (key === 'terms') setTerms(checked); else if (key === 'privacy') setPrivacy(checked); else setMarketing(checked); if (checked) clearField('agreements'); }} />
      {error && <p className="member-login-error" role="alert">{error}</p>}
      <button type="submit" className="member-login-submit" disabled={submitting}>{submitting ? '가입 중...' : '회원가입'}</button>
    </form>
    <p className="signup-login-link">이미 계정이 있으신가요? <a href="/login">로그인</a></p>
  </section></main>;
}
