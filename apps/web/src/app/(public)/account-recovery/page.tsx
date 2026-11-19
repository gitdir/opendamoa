'use client';

import { useState, type FormEvent } from 'react';
import '../login/login.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Tab = 'id' | 'password';

export default function AccountRecoveryPage() {
  const [tab, setTab] = useState<Tab>('id');
  const [idEmail, setIdEmail] = useState('');
  const [code, setCode] = useState('');
  const [maskedId, setMaskedId] = useState('');
  const [loginId, setLoginId] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function post(path: string, body: object) {
    const response = await fetch(`${api}/account/recovery/${path}`, { method:'POST', credentials:'include', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body), cache:'no-store' });
    const result = await response.json().catch(() => null) as { message?: string; loginId?: string } | null;
    if (!response.ok) throw new Error(response.status < 500 && typeof result?.message === 'string' ? result.message : '요청을 처리하지 못했습니다. 다시 시도해 주세요.');
    return result;
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try {
      if (tab === 'id') {
        if (!codeSent) { await post('login-id/request', { email:idEmail }); setCodeSent(true); setMessage('인증번호를 이메일로 발송했습니다.'); }
        else { const result = await post('login-id/verify', { email:idEmail, code }); setMaskedId(result?.loginId ?? ''); }
      } else { await post('password/request', { loginId, email:resetEmail }); setMessage('입력한 정보에 해당하는 계정이 있으면 재설정 링크를 발송합니다.'); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : '요청을 처리하지 못했습니다.'); }
    finally { setBusy(false); }
  }
  return <main className="member-login-page"><section className="member-login-card" aria-labelledby="recovery-title">
    <div className="member-login-tabs" role="tablist" aria-label="계정 복구 유형"><button type="button" role="tab" aria-selected={tab === 'id'} className={tab === 'id' ? 'is-active' : ''} onClick={() => { setTab('id'); setError(''); setMessage(''); }}>아이디 찾기</button><button type="button" role="tab" aria-selected={tab === 'password'} className={tab === 'password' ? 'is-active' : ''} onClick={() => { setTab('password'); setError(''); setMessage(''); }}>비밀번호 재설정</button></div>
    <h1 id="recovery-title">{tab === 'id' ? '아이디 찾기' : '비밀번호 재설정'}</h1><p className="member-login-welcome">{tab === 'id' ? '가입한 이메일로 인증번호를 받아 아이디를 확인하세요.' : '아이디와 등록된 이메일을 입력하면 재설정 링크를 보내드립니다.'}</p>
    <form className="member-login-form" onSubmit={submit}>
      {tab === 'password' && <><label htmlFor="recovery-login-id">아이디</label><div className="member-login-input"><input id="recovery-login-id" required value={loginId} onChange={event => setLoginId(event.target.value)} autoComplete="username" /></div></>}
      <label htmlFor="recovery-email">이메일</label><div className="member-login-input"><input id="recovery-email" type="email" required value={tab === 'id' ? idEmail : resetEmail} onChange={event => { if (tab === 'id') { setIdEmail(event.target.value); setCodeSent(false); setMaskedId(''); } else setResetEmail(event.target.value); }} autoComplete="email" /></div>
      {tab === 'id' && codeSent && !maskedId && <><label htmlFor="recovery-code">인증번호</label><div className="member-login-input"><input id="recovery-code" inputMode="numeric" maxLength={6} pattern="[0-9]{6}" required value={code} onChange={event => setCode(event.target.value.replace(/\D/g,'').slice(0,6))} /></div></>}
      {error && <p className="member-login-error" role="alert">{error}</p>}{message && <p role="status">{message}</p>}
      {maskedId ? <p role="status">확인된 아이디: <strong>{maskedId}</strong></p> : <button type="submit" className="member-login-submit" disabled={busy}>{busy ? '처리 중…' : tab === 'id' ? codeSent ? '인증번호 확인' : '인증번호 받기' : '재설정 링크 받기'}</button>}
    </form><a href="/login" className="member-login-signup">로그인으로 돌아가기</a>
  </section></main>;
}
