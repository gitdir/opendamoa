'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { SignupAgreements, type SignupConsentVersions } from '../../../../components/SignupAgreements';
import { SignupEmailVerification } from '../../../../components/SignupEmailVerification';
import { SignupFeedback, type SignupFeedbackStatus } from '../../../../components/SignupFeedback';
import { PostcodeSearch } from '../../../../components/PostcodeSearch';
import '../../login/login.css';
import '../signup.css';
import './business.css';
import { SignupTabs } from '../SignupTabs';
import { PublicLoadingOverlay } from '../../../../components/PublicLoadingOverlay';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const idPattern = /^[a-z][a-z0-9_]{3,39}$/;
const signupBenefits = [
  { icon: 'store', title: '무료 업체 등록', description: '가입비 없이 업체 정보 등록' },
  { icon: 'message', title: '고객 문의 연결', description: '잠재 고객의 상담 문의 접수' },
  { icon: 'globe', title: '미니홈 영업 활용', description: '우리 업체만의 소개페이지 제공' },
  { icon: 'gallery', title: '포트폴리오 등록·관리', description: '작업사례 최대 3개 무료 등록' },
] as const;

function BenefitIcon({ kind }: { kind: typeof signupBenefits[number]['icon'] }) {
  const paths = {
    store: <><path d="M3 10h18l-1.5-6h-15L3 10ZM5 10v10h14V10M9 20v-6h6v6" /><path d="M3 10c0 2 3 3 4.5 1 1.5 2 3.5 2 4.5 0 1.5 2 3.5 2 4.5 0 1.5 2 4.5 1 4.5-1" /></>,
    message: <><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5 8 8 0 0 1-3-.6L4 20l1.6-5.1a7.5 7.5 0 1 1 14.4-3.4Z"/><path d="M13 15.5a6 6 0 0 0 5 2.5l3 1-1-3"/></>,
    globe: <><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></>,
    gallery: <><rect x="3" y="6" width="15" height="15" rx="2"/><path d="M7 6V4a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-2M4 18l4-4 3 3 3-4 4 5"/><circle cx="9" cy="10" r="1"/></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[kind]}</svg>;
}

export default function BusinessSignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ loginId:'', password:'', confirmPassword:'', displayName:'', email:'', businessName:'', registrationNumber:'', contactName:'', contactPhone:'', postcode:'', address:'', addressDetail:'', notes:'' });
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
  const [documentVersions, setDocumentVersions] = useState<SignupConsentVersions>({ terms: null, privacy: null, marketing: null });
  const [businessPrivacy, setBusinessPrivacy] = useState(false);
  const [available, setAvailable] = useState(false);
  const [draftMode, setDraftMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const submittingRef = useRef(false);
  const alertingRef = useRef(false);
  function clearField(key: string) { setFieldErrors(current => ({ ...current, [key]: '' })); }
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
  function showFieldError(key: string, message: string, target = `business-${key}`) {
    if (key === 'loginId') { setIdStatus('error'); setIdMessage(message); }
    else if (key === 'certificate') setFileMessage(message);
    else setFieldErrors(current => ({ ...current, [key]: message }));
    showAlert(message, target);
  }
  const certificateError = certificate && (certificate.size > 5 * 1024 * 1024 || !['application/pdf','image/jpeg','image/png'].includes(certificate.type)) ? '등록증은 5MB 이하 PDF, JPG 또는 PNG만 허용됩니다.' : fileMessage;
  useEffect(() => { void fetch(`${api}/account/business-signup/status`, { cache:'no-store' }).then(r => r.ok ? r.json() : null).then(v => { setAvailable(v?.available === true); setDraftMode(v?.draftMode === true); }).catch(() => undefined); }, []);
  function field(key: keyof typeof form, label: string, type = 'text', required = true) {
    return <div className="business-signup-field"><label className="business-signup-label" htmlFor={`business-${key}`}>{label}{required && <span className="signup-required">*</span>}</label><input id={`business-${key}`} type={type} required={required} value={form[key]} onChange={e => { setForm(v => ({ ...v, [key]:e.target.value })); clearField(key); if (key === 'password') clearField('confirmPassword'); if (key === 'loginId') { idCheckRequest.current++; setCheckedId(''); setIdMessage(''); } }} />{fieldErrors[key] && <SignupFeedback className="business-signup-hint" status="error">{fieldErrors[key]}</SignupFeedback>}</div>;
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
    event.preventDefault(); if (submittingRef.current || alertingRef.current) return; setError('');
    const normalized = form.loginId.trim().toLowerCase();
    if (!idPattern.test(normalized)) { showFieldError('loginId', '아이디는 영문 소문자로 시작하는 4~40자여야 합니다.'); return; }
    if (checkedId !== normalized) { showFieldError('loginId', '아이디 중복확인을 완료해 주세요.'); return; }
    if (form.password.length < 8 || form.password.length > 20) { showFieldError('password', '비밀번호는 8~20자로 입력해 주세요.'); return; }
    if (!form.confirmPassword || form.password !== form.confirmPassword) { showFieldError('confirmPassword', '비밀번호가 일치하지 않습니다.'); return; }
    if (!form.displayName.trim() || form.displayName.trim().length > 100) { showFieldError('displayName', '닉네임을 100자 이내로 입력해 주세요.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim()) || form.email.trim().length > 255) { showFieldError('email', '올바른 이메일 주소를 입력해 주세요.', 'business-signup-email'); return; }
    if (!emailVerified) { showFieldError('email', '이메일 인증을 완료해 주세요.', 'business-signup-email'); return; }
    if (!form.businessName.trim() || form.businessName.trim().length > 150) { showFieldError('businessName', '업체명을 150자 이내로 입력해 주세요.'); return; }
    if (!/^\d{10}$/.test(form.registrationNumber.replace(/-/g, ''))) { showFieldError('registrationNumber', '사업자등록번호 10자리를 입력해 주세요.'); return; }
    if (!certificate) { showFieldError('certificate', '사업자등록증을 첨부해 주세요.'); return; }
    if (certificate.size === 0 || certificate.size > 5 * 1024 * 1024 || !['application/pdf','image/jpeg','image/png'].includes(certificate.type)) { showFieldError('certificate', '등록증은 5MB 이하 PDF, JPG 또는 PNG만 허용됩니다.'); return; }
    if (!form.contactName.trim()) { showFieldError('contactName', '담당자 이름을 입력하세요.'); return; }
    if (form.contactName.trim().length > 100) { showFieldError('contactName', '담당자 이름은 100자 이내로 입력해 주세요.'); return; }
    if (!/^\+?[0-9 -]{8,30}$/.test(form.contactPhone.trim()) || form.contactPhone.replace(/\D/g, '').length < 8) { showFieldError('contactPhone', '올바른 담당자 연락처를 입력해 주세요.'); return; }
    if (form.postcode && !/^\d{5}$/.test(form.postcode)) { showFieldError('postcode', '우편번호는 5자리 숫자로 입력해 주세요.'); return; }
    if (form.address.trim().length > 255) { showFieldError('address', '업체 주소를 255자 이내로 입력해 주세요.'); return; }
    if (form.addressDetail.trim().length > 255) { showFieldError('addressDetail', '상세주소를 255자 이내로 입력해 주세요.'); return; }
    if (form.notes.trim().length > 10000) { showFieldError('notes', '추가 요청사항을 10000자 이내로 입력해 주세요.'); return; }
    if (!terms || !privacy) { showFieldError('agreements', '필수 약관에 동의해 주세요.', 'signup-agreement-terms'); return; }
    if (!documentVersions.terms || !documentVersions.privacy) { showFieldError('agreements', '게시된 필수 약관을 확인해 주세요.', 'signup-agreement-terms'); return; }
    if (!businessPrivacy) { showFieldError('businessPrivacy', '사업자 정보 처리 고지에 동의해 주세요.', 'business-privacy'); return; }
    if (!available) { const message = '가입 설정 또는 필수 약관과 사업자 정보 처리 고지를 확인해 주세요.'; setError(message); showAlert(message, 'business-privacy'); return; }
    const data = new FormData(); Object.entries(form).forEach(([key,value]) => data.append(key,value)); data.append('certificate',certificate); data.append('termsAccepted',String(terms)); data.append('privacyAccepted',String(privacy)); data.append('businessPrivacyAccepted',String(businessPrivacy)); data.append('marketingAccepted',String(marketing)); data.append('consentVersions',JSON.stringify(documentVersions));
    submittingRef.current = true; setSubmitting(true);
    try { const r = await fetch(`${api}/account/business-signup`, { method:'POST', credentials:'include', body:data }); if (!r.ok) { const v = await r.json().catch(() => null); throw new Error(r.status < 500 && typeof v?.message === 'string' ? v.message : '신청에 실패했습니다. 다시 시도해 주세요.'); } router.replace('/signup/business/pending?submitted=1'); }
    catch (cause) { const message = cause instanceof Error ? cause.message : '신청에 실패했습니다.'; setError(message); showAlert(message, 'business-loginId'); }
    finally { submittingRef.current = false; setSubmitting(false); }
  }
  return <main className="member-login-page signup-page"><PublicLoadingOverlay active={submitting} /><section className="member-login-card signup-card business-signup-card"><SignupTabs selected="business" /><h1>사업자회원 가입</h1><p className="member-login-welcome">사업자 정보를 등록하고 관리자 승인 후 업체를 관리할 수 있습니다.</p>
    <section className="business-signup-benefits" aria-labelledby="business-signup-benefits-title"><div className="business-signup-benefits-heading"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="9" width="16" height="12" rx="1"/><path d="M3 9h18M12 9v12M12 9H8a3 3 0 1 1 3-3c0 1.5 1 3 1 3Zm0 0h4a3 3 0 1 0-3-3c0 1.5-1 3-1 3Z"/></svg><div><h2 id="business-signup-benefits-title">가입 혜택</h2><p>사업자회원으로 가입하시면 다음과 같은 혜택을 이용하실 수 있습니다.</p></div></div><div className="business-signup-benefits-grid">{signupBenefits.map(benefit => <div className="business-signup-benefit" key={benefit.title}><span className="business-signup-benefit-icon"><BenefitIcon kind={benefit.icon}/></span><div><strong>{benefit.title}</strong><p>{benefit.description}</p></div></div>)}</div></section>
    <form className="business-signup-form" onSubmit={submit} noValidate><h2>계정 정보</h2><div className="business-signup-id">{field('loginId','아이디')}<button type="button" disabled={checkingId} onClick={checkId}>{checkingId ? '확인 중' : '중복확인'}</button></div>{idMessage && <SignupFeedback className="business-signup-hint" status={idStatus}>{idMessage}</SignupFeedback>}
      {field('password','비밀번호 (8~20자)','password')}{field('confirmPassword','비밀번호 확인','password')}{form.confirmPassword && !fieldErrors.confirmPassword && <SignupFeedback className="business-signup-hint" status={form.password === form.confirmPassword ? 'success' : 'error'}>{form.password === form.confirmPassword ? '비밀번호가 일치합니다.' : '비밀번호가 일치하지 않습니다.'}</SignupFeedback>}{field('displayName','닉네임')}<SignupEmailVerification id="business-signup-email" email={form.email} onEmailChange={value => { setForm(v => ({ ...v, email:value })); clearField('email'); }} onVerifiedChange={value => { setEmailVerified(value); if (value) clearField('email'); }} purpose="business" error={fieldErrors.email} />
      <h2>사업자 정보</h2>{field('businessName','업체명')}{field('registrationNumber','사업자등록번호 (숫자 10자리)')}
      <div className="business-signup-field business-signup-certificate">
        <label htmlFor="business-certificate" className="business-signup-label">사업자등록증 <span className="signup-required">*</span></label>
        <input ref={certificateInput} id="business-certificate" className="business-signup-file-input" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" aria-required="true" aria-describedby="business-certificate-help business-certificate-error" onChange={e => { setCertificate(e.target.files?.[0] ?? null); setFileMessage(''); }}/>
        <div className="business-signup-upload"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V3m0 0L7.5 7.5M12 3l4.5 4.5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg><div className="business-signup-upload-copy"><strong>{certificate ? certificate.name : '사업자등록증 첨부'}</strong><span id="business-certificate-help">JPG, PNG, PDF 파일 업로드</span></div><div className="business-signup-upload-actions">{certificate && <button type="button" className="business-signup-file-remove" aria-label="선택한 사업자등록증 파일 제거" onClick={() => { setCertificate(null); setFileMessage(''); if (certificateInput.current) certificateInput.current.value = ''; }}>×</button>}<button type="button" className="business-signup-file-select" onClick={() => certificateInput.current?.click()}>파일 선택</button></div></div>
        <span id="business-certificate-error" className="business-signup-file-error" role={certificateError ? 'alert' : undefined}>{certificateError}</span>
      </div>
      {field('contactName','담당자 이름')}{field('contactPhone','담당자 연락처','tel')}
      <div className="business-signup-field"><label className="business-signup-label" htmlFor="business-postcode">우편번호</label><PostcodeSearch inputId="business-postcode" postcode={form.postcode} onPostcodeChange={value => { setForm(current => ({...current,postcode:value})); clearField('postcode'); }} onSelect={({postcode,address}) => { setForm(current => ({...current,postcode,address})); clearField('postcode'); clearField('address'); }} detailInputId="business-addressDetail" />{fieldErrors.postcode && <SignupFeedback className="business-signup-hint" status="error">{fieldErrors.postcode}</SignupFeedback>}</div>
      {field('address','업체 주소','text',false)}{field('addressDetail','상세주소','text',false)}
      <label className="business-signup-field">추가 요청사항<textarea id="business-notes" value={form.notes} onChange={e => { setForm(v => ({...v,notes:e.target.value})); clearField('notes'); }}/>{fieldErrors.notes && <SignupFeedback className="business-signup-hint" status="error">{fieldErrors.notes}</SignupFeedback>}</label>
      <p className="business-signup-hint">등록증은 관리자 심사용 비공개 저장소에 보관됩니다. {draftMode ? '사업자 정보 처리 고지는 공식 문서 미게시 상태이며 로컬 개발 테스트에만 동의할 수 있습니다.' : '사업자 정보 처리 고지를 확인해 주세요.'}</p>
      <label className="business-signup-privacy"><input id="business-privacy" type="checkbox" checked={businessPrivacy} disabled={!available} onChange={event => { setBusinessPrivacy(event.target.checked); if (event.target.checked) clearField('businessPrivacy'); }} /> 사업자 정보 처리 고지 동의 (필수{draftMode ? ' · 로컬 테스트용 초안' : ''})</label>
      {fieldErrors.businessPrivacy && <SignupFeedback className="business-signup-hint" status="error">{fieldErrors.businessPrivacy}</SignupFeedback>}
      <SignupAgreements terms={terms} privacy={privacy} marketing={marketing} draftMode={draftMode} error={fieldErrors.agreements} onDocumentsChange={setDocumentVersions} onAllChange={v => { setTerms(v); setPrivacy(v); setMarketing(v); if (v) clearField('agreements'); }} onChange={(key,v) => { if(key==='terms')setTerms(v); else if(key==='privacy')setPrivacy(v); else setMarketing(v); if (v) clearField('agreements'); }}/>
      {error && <p className="member-login-error" role="alert">{error}</p>}
      <button className="member-login-submit" type="submit" disabled={submitting}>{submitting ? '신청 중...' : '사업자회원 가입 신청'}</button>
    </form><p className="signup-login-link">이미 계정이 있으신가요? <a href="/login?type=business">로그인</a></p>
  </section></main>;
}
