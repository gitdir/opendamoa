'use client';

import { useEffect, useState, type FormEvent } from 'react';
import '../../login/login.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
export default function ResetForm() {
  const [token, setToken] = useState('');
  const [valid, setValid] = useState(false);
  const [checked, setChecked] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const value = window.location.hash.slice(1);
    if (value) setToken(value); else setChecked(true);
    window.history.replaceState(null, '', '/account-recovery/reset');
  }, []);
  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    void fetch(`${api}/account/recovery/password/validate`, { method:'POST', credentials:'include', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ token }), cache:'no-store', signal:controller.signal }).then(response => response.json()).then(result => { setValid(result?.valid === true); setChecked(true); }).catch(() => { if (!controller.signal.aborted) setChecked(true); });
    return () => controller.abort();
  }, [token]);
  async function submit(event: FormEvent) {
    event.preventDefault(); if (busy || !valid) return; setBusy(true); setError('');
    try {
      const response = await fetch(`${api}/account/recovery/password/reset`, { method:'POST', credentials:'include', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ token,password,confirmation }), cache:'no-store' });
      const result = await response.json().catch(() => null) as { reset?: boolean; message?: string } | null;
      if (!response.ok || result?.reset !== true) throw new Error(response.status < 500 && result?.message ? result.message : '재설정에 실패했습니다.');
      setDone(true); window.history.replaceState(null, '', '/account-recovery/reset');
    } catch (cause) { setError(cause instanceof Error ? cause.message : '재설정에 실패했습니다.'); }
    finally { setBusy(false); }
  }
  return <main className="member-login-page"><section className="member-login-card"><h1>비밀번호 재설정</h1><p className="member-login-welcome">새 비밀번호를 입력해 주세요.</p>
    {!checked ? <p role="status">링크를 확인 중입니다.</p> : !valid && !done ? <p role="alert">링크가 만료되었거나 유효하지 않습니다.</p> : done ? <p role="status">비밀번호가 변경되었습니다. 다시 로그인해 주세요.</p> : <form className="member-login-form" onSubmit={submit}><label htmlFor="reset-password">새 비밀번호</label><div className="member-login-input"><input id="reset-password" type="password" autoComplete="new-password" minLength={8} maxLength={20} required value={password} onChange={event => setPassword(event.target.value)} /></div><label htmlFor="reset-confirmation">비밀번호 확인</label><div className="member-login-input"><input id="reset-confirmation" type="password" autoComplete="new-password" required value={confirmation} onChange={event => setConfirmation(event.target.value)} /></div>{error && <p className="member-login-error" role="alert">{error}</p>}<button className="member-login-submit" disabled={busy}>{busy ? '변경 중…' : '비밀번호 변경'}</button></form>}
    <a href="/login" className="member-login-signup">로그인으로 돌아가기</a>
  </section></main>;
}
