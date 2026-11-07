'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { SignupAgreements, requiredPolicyDocumentsAvailable } from '../../../../components/SignupAgreements';
import { SignupEmailVerification } from '../../../../components/SignupEmailVerification';
import { SignupFeedback, type SignupFeedbackStatus } from '../../../../components/SignupFeedback';
import '../../login/login.css';
import '../signup.css';
import './business.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const idPattern = /^[a-z][a-z0-9_]{3,39}$/;
export default function BusinessSignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ loginId:'', password:'', confirmPassword:'', displayName:'', email:'', businessName:'', registrationNumber:'', contactName:'', contactPhone:'', address:'', notes:'' });
  const [certificate, setCertificate] = useState<File | null>(null);
  const [fileMessage, setFileMessage] = useState('');
  const certificateInput = useRef<HTMLInputElement>(null);
  const [checkedId, setCheckedId] = useState('');
  const [idMessage, setIdMessage] = useState('');
  const [idStatus, setIdStatus] = useState<SignupFeedbackStatus>('neutral');
  const [checkingId, setCheckingId] = useState(false);
  const idCheckRequest = useRef(0);
  const [emailVerified, setEmailVerified] = useState(false);
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [businessPrivacy, setBusinessPrivacy] = useState(false);
  const [available, setAvailable] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const certificateError = certificate && (certificate.size > 5 * 1024 * 1024 || !['application/pdf','image/jpeg','image/png'].includes(certificate.type)) ? '등록증은 5MB 이하 PDF, JPG 또는 PNG만 허용됩니다.' : fileMessage;
  useEffect(() => { void fetch(`${api}/account/business-signup/status`).then(r => r.ok ? r.json() : null).then(v => setAvailable(v?.available === true)).catch(() => undefined); }, []);
  function field(key: keyof typeof form, label: string, type = 'text', required = true) {
    return <label className="business-signup-field"><span className="business-signup-label">{label}{required && <span className="signup-required">*</span>}</span><input type={type} required={required} value={form[key]} onChange={e => { setForm(v => ({ ...v, [key]:e.target.value })); if (key === 'loginId') { idCheckRequest.current++; setCheckedId(''); setIdMessage(''); } }} /></label>;
  }
  async function checkId() {
    const id = form.loginId.trim().toLowerCase();
    if (!idPattern.test(id)) { setIdStatus('neutral'); setIdMessage('아이디는 영문 소문자로 시작하는 4~40자여야 합니다.'); return; }
    const requestId = ++idCheckRequest.current;
    setCheckingId(true);
    try { const r = await fetch(`${api}/account/auth/login-id-availability?loginId=${encodeURIComponent(id)}`, { cache:'no-store' }); if (!r.ok) throw new Error(); const v = await r.json() as { available?: boolean }; if (typeof v.available !== 'boolean') throw new Error(); if (requestId !== idCheckRequest.current) return; setCheckedId(v.available ? id : ''); setIdStatus(v.available ? 'success' : 'error'); setIdMessage(v.available ? '사용할 수 있는 아이디입니다.' : '이미 사용 중인 아이디입니다.'); }
    catch { if (requestId === idCheckRequest.current) { setCheckedId(''); setIdStatus('error'); setIdMessage('아이디 중복확인을 완료하지 못했습니다. API 연결을 확인하고 다시 시도해 주세요.'); } }
    finally { setCheckingId(false); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); if (submitting) return; setError('');
    if (!available || !requiredPolicyDocumentsAvailable) { setError('필수 약관과 사업자 정보 처리 고지가 준비되지 않아 신청할 수 없습니다.'); return; }
    if (checkedId !== form.loginId.trim().toLowerCase()) { setError('아이디 중복확인을 완료해 주세요.'); return; }
    if (!emailVerified) { setError('이메일 인증을 완료해 주세요.'); return; }
    if (form.password.length < 8 || form.password.length > 20 || form.password !== form.confirmPassword) { setError('비밀번호는 8~20자로 입력하고 확인 값을 일치시켜 주세요.'); return; }
    if (!terms || !privacy || !businessPrivacy || !certificate) { if (!certificate) setFileMessage('사업자등록증을 첨부해 주세요.'); setError('필수 동의와 사업자등록증을 확인해 주세요.'); return; }
    if (certificate.size > 5 * 1024 * 1024 || !['application/pdf','image/jpeg','image/png'].includes(certificate.type)) { setError('등록증은 5MB 이하 PDF, JPG 또는 PNG만 허용됩니다.'); return; }
    const data = new FormData(); Object.entries(form).forEach(([key,value]) => data.append(key,value)); data.append('certificate',certificate); data.append('termsAccepted',String(terms)); data.append('privacyAccepted',String(privacy)); data.append('businessPrivacyAccepted',String(businessPrivacy)); data.append('marketingAccepted',String(marketing));
    setSubmitting(true);
    try { const r = await fetch(`${api}/account/business-signup`, { method:'POST', credentials:'include', body:data }); if (!r.ok) { const v = await r.json().catch(() => null); throw new Error(typeof v?.message === 'string' ? v.message : '신청에 실패했습니다.'); } router.replace('/signup/business/pending'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '신청에 실패했습니다.'); }
    finally { setSubmitting(false); }
  }
  return <main className="member-login-page signup-page"><section className="member-login-card signup-card business-signup-card"><h1>사업자회원 가입</h1><p className="member-login-welcome">사업자 정보를 등록하고 관리자 승인 후 업체를 관리할 수 있습니다.</p>
    <form className="business-signup-form" onSubmit={submit}><h2>계정 정보</h2><div className="business-signup-id">{field('loginId','아이디')}<button type="button" disabled={checkingId} onClick={checkId}>{checkingId ? '확인 중' : '중복확인'}</button></div>{idMessage && <SignupFeedback className="business-signup-hint" status={idStatus}>{idMessage}</SignupFeedback>}
      {field('password','비밀번호 (8~20자)','password')}{field('confirmPassword','비밀번호 확인','password')}{form.confirmPassword && <SignupFeedback className="business-signup-hint" status={form.password === form.confirmPassword ? 'success' : 'error'}>{form.password === form.confirmPassword ? '비밀번호가 일치합니다.' : '비밀번호가 일치하지 않습니다.'}</SignupFeedback>}{field('displayName','닉네임')}<SignupEmailVerification id="business-signup-email" email={form.email} onEmailChange={value => setForm(v => ({ ...v, email:value }))} onVerifiedChange={setEmailVerified} purpose="business" />
      <h2>사업자 정보</h2>{field('businessName','업체명')}{field('registrationNumber','사업자등록번호 (숫자 10자리)')}
      <div className="business-signup-field business-signup-certificate">
        <label htmlFor="business-certificate" className="business-signup-label">사업자등록증 <span className="signup-required">*</span></label>
        <input ref={certificateInput} id="business-certificate" className="business-signup-file-input" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" aria-required="true" aria-describedby="business-certificate-help business-certificate-error" onChange={e => { setCertificate(e.target.files?.[0] ?? null); setFileMessage(''); }}/>
        <div className="business-signup-upload"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V3m0 0L7.5 7.5M12 3l4.5 4.5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg><div className="business-signup-upload-copy"><strong>{certificate ? certificate.name : '사업자등록증 첨부'}</strong><span id="business-certificate-help">JPG, PNG, PDF 파일 업로드</span></div><div className="business-signup-upload-actions">{certificate && <button type="button" className="business-signup-file-remove" aria-label="선택한 사업자등록증 파일 제거" onClick={() => { setCertificate(null); setFileMessage(''); if (certificateInput.current) certificateInput.current.value = ''; }}>×</button>}<button type="button" className="business-signup-file-select" onClick={() => certificateInput.current?.click()}>파일 선택</button></div></div>
        <span id="business-certificate-error" className="business-signup-file-error" role={certificateError ? 'alert' : undefined}>{certificateError}</span>
      </div>
      {field('contactName','담당자 이름')}{field('contactPhone','담당자 연락처','tel')}{field('address','업체 주소','text',false)}
      <label className="business-signup-field">추가 요청사항<textarea value={form.notes} onChange={e => setForm(v => ({...v,notes:e.target.value}))}/></label>
      <p className="business-signup-hint">등록증은 관리자 심사용 비공개 저장소에 보관됩니다. 사업자 정보 처리에 관한 검토된 고지는 준비 중입니다.</p>
      <label className="business-signup-privacy"><input type="checkbox" checked={businessPrivacy} disabled onChange={event => setBusinessPrivacy(event.target.checked)} /> 사업자 정보 처리 고지 동의 (필수 · 문서 준비 중)</label>
      <SignupAgreements terms={terms} privacy={privacy} marketing={marketing} onAllChange={v => { setTerms(v); setPrivacy(v); setMarketing(v); }} onChange={(key,v) => { if(key==='terms')setTerms(v); else if(key==='privacy')setPrivacy(v); else setMarketing(v); }}/>
      {error && <p className="member-login-error" role="alert">{error}</p>}
      <button className="member-login-submit" type="submit" disabled={!available || !requiredPolicyDocumentsAvailable || !terms || !privacy || submitting}>{submitting ? '신청 중...' : '사업자회원 가입 신청'}</button>
    </form><p className="signup-login-link">이미 계정이 있으신가요? <a href="/login?type=business">로그인</a></p>
  </section></main>;
}
