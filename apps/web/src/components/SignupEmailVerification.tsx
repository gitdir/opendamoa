'use client';

import { useEffect, useState } from 'react';
import { SignupFeedback, type SignupFeedbackStatus } from './SignupFeedback';
import './signup-email-verification.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Purpose = 'general' | 'business' | 'social';
type Props = { email: string; onEmailChange: (value: string) => void; onVerifiedChange: (value: boolean) => void; purpose: Purpose; id: string; error?: string; optional?: boolean };

export function SignupEmailVerification({ email, onEmailChange, onVerifiedChange, purpose, id, error, optional = false }: Props) {
  const [code, setCode] = useState('');
  const [sentEmail, setSentEmail] = useState('');
  const [verified, setVerified] = useState(false);
  const [expiresAt, setExpiresAt] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [messageStatus, setMessageStatus] = useState<SignupFeedbackStatus>('neutral');

  useEffect(() => {
    if (!sentEmail) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [sentEmail]);

  useEffect(() => {
    if (verified && expiresAt > 0 && now >= expiresAt) {
      setVerified(false); onVerifiedChange(false);
      setMessageStatus('error');
      setMessage('인증코드가 만료되었습니다. 다시 발송해 주세요.');
    }
  }, [now, expiresAt, verified, onVerifiedChange]);

  function changeEmail(value: string) {
    onEmailChange(value);
    onVerifiedChange(false);
    setVerified(false);
    setSentEmail('');
    setCode('');
    setMessage('');
  }

  async function post(action: 'send' | 'verify', body: object) {
    let response: Response;
    try {
      response = await fetch(`${api}/account/email-verification/${purpose}/${action}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    } catch {
      throw new Error('API 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    }
    const result = await response.json().catch(() => null) as { message?: string; expiresInSeconds?: number; resendAfterSeconds?: number } | null;
    if (!response.ok) {
      const fallback = response.status === 429 ? '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.'
        : response.status === 503 ? '이메일 인증 서비스를 사용할 수 없습니다. 잠시 후 다시 시도해 주세요.'
          : response.status === 400 ? '입력값 또는 인증코드를 확인해 주세요.'
            : response.status === 409 ? '이미 등록된 이메일입니다.'
              : '인증 요청을 처리하지 못했습니다. 다시 시도해 주세요.';
      throw new Error(typeof result?.message === 'string' ? result.message : fallback);
    }
    return result;
  }

  async function send() {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const result = await post('send', { email: email.trim() });
      const time = Date.now();
      setSentEmail(email.trim().toLowerCase());
      setVerified(false); onVerifiedChange(false); setCode('');
      setExpiresAt(time + (result?.expiresInSeconds ?? 300) * 1000);
      setResendAt(time + (result?.resendAfterSeconds ?? 60) * 1000);
      setNow(time);
      setMessageStatus('success');
      setMessage('인증코드가 발송되었습니다. 메일함을 확인해 주세요.');
    } catch (error) { setSentEmail(''); setVerified(false); onVerifiedChange(false); setMessageStatus('error'); setMessage(error instanceof Error ? error.message : '메일 발송에 실패했습니다.'); }
    finally { setBusy(false); }
  }

  async function verify() {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      await post('verify', { code });
      setVerified(true); onVerifiedChange(true);
      setMessageStatus('success');
      setMessage('이메일 인증이 완료되었습니다.');
    } catch (error) { setMessageStatus('error'); setMessage(error instanceof Error ? error.message : '인증에 실패했습니다.'); }
    finally { setBusy(false); }
  }

  const remaining = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const cooldown = Math.max(0, Math.ceil((resendAt - now) / 1000));
  return <div className="signup-email-verification">
    <label htmlFor={id} className="signup-email-label">이메일 {!optional && <span className="signup-required">*</span>}</label>
    <div className="signup-email-row"><input id={id} type="email" autoComplete="email" required={!optional} maxLength={255} disabled={busy} aria-invalid={Boolean(error)} value={email} onChange={event => changeEmail(event.target.value)} placeholder="이메일 주소를 입력하세요" /><button type="button" disabled={busy || verified || (Boolean(sentEmail) && cooldown > 0)} onClick={send}>{sentEmail ? '인증코드 재발송' : '인증코드 발송'}</button></div>
    {error && <SignupFeedback className="signup-email-message" status="error">{error}</SignupFeedback>}
    {sentEmail && !verified && <><div className="signup-email-row"><input id={`${id}-code`} aria-label="인증코드 6자리" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="인증코드 6자리 입력" /><button type="button" disabled={busy || code.length !== 6 || remaining === 0} onClick={verify}>인증확인</button></div><p className="signup-email-timer" role="timer">남은 시간 {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}{cooldown > 0 ? ` · 재발송 ${cooldown}초 후` : ''}</p></>}
    {message && !error && <SignupFeedback className="signup-email-message" status={messageStatus}>{message}</SignupFeedback>}
  </div>;
}
