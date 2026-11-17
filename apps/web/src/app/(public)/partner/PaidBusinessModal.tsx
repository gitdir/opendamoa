'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Plan = { periodMonths: number; originalPrice: number; discountAmount: number; finalAmount: number };
type Settings = { bankName: string; accountNumber: string; accountHolder: string; instructions: string | null; plans: Plan[] };
type Pending = { requestType:'initial'|'renewal'; periodMonths: number; originalPrice: number; discountAmount: number; finalAmount: number; depositorName: string; bankName: string; accountNumber: string; accountHolder: string; instructions: string | null };
type History={requestType:'initial'|'renewal';periodMonths:number;finalAmount:number;statusCode:string;serviceStartDate:string|null;serviceEndDate:string|null;approvedAt:string|null;createdAt:string};
type Status = { businessName: string; paidUntil: string | null; paidEndDate:string|null; daysRemaining:number|null;hasPaidHistory:boolean;previewByMonths:Record<number,{startDate:string;endDate:string}>;eligible: boolean; pending: Pending | null;history:History[] };
const krw = (value: number) => `${Number(value).toLocaleString('ko-KR')}원`;
const discountPercent = (originalPrice: number, discountAmount: number) => originalPrice > 0 ? Math.round(discountAmount / originalPrice * 100) : 0;

function BankAccount({ bankName, accountNumber, accountHolder }: { bankName: string; accountNumber: string; accountHolder: string }) {
  return <div className="partner-paid-bank">
    <span>입금 계좌</span>
    <div><strong>{accountNumber}</strong><button type="button" onClick={() => void navigator.clipboard.writeText(accountNumber)}>계좌 복사</button></div>
    <small>{bankName} · 예금주 {accountHolder}</small>
  </div>;
}

export function PaidBusinessModal({ code, onClose, onApplied }: { code: string; onClose: () => void; onApplied: () => void }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [period, setPeriod] = useState(3);
  const [depositor, setDepositor] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', closeOnEscape);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    Promise.all([
      fetch(`${api}/partner/paid-businesses/${code}/settings`, { credentials: 'include' }),
      fetch(`${api}/partner/paid-businesses/${code}`, { credentials: 'include' }),
    ]).then(async ([settingsResponse, statusResponse]) => {
      if (!settingsResponse.ok || !statusResponse.ok) throw new Error('유료 신청 정보를 불러오지 못했습니다.');
      setSettings(await settingsResponse.json());
      setStatus(await statusResponse.json());
    }).catch(cause => setError(cause instanceof Error ? cause.message : '정보를 불러오지 못했습니다.'));
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.body.style.overflow = previousOverflow;
    };
  }, [code, onClose]);

  const plan = settings?.plans.find(item => item.periodMonths === period);
  const title=status?status.hasPaidHistory?'유료업체 기간 연장':'유료업체 등록 신청':'유료업체 신청';
  const preview=status?.previewByMonths[status.pending?.periodMonths??period];
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!depositor.trim()) { setError('입금자 이름을 입력해 주세요.'); return; }
    setSaving(true); setError('');
    try {
      const response = await fetch(`${api}/partner/paid-businesses/${code}/applications`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ periodMonths: period, depositorName: depositor.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(typeof result?.message === 'string' ? result.message : '신청에 실패했습니다.');
      setStatus(result);
      onApplied();
    } catch (cause) { setError(cause instanceof Error ? cause.message : '신청에 실패했습니다.'); }
    finally { setSaving(false); }
  }

  return createPortal(
    <div className="partner-paid-overlay" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="partner-paid-modal" role="dialog" aria-modal="true" aria-label={title}>
        <header><h2>{title}</h2><button type="button" onClick={onClose} aria-label="닫기">×</button></header>
        {error && <p role="alert" className="partner-paid-error">{error}</p>}
        {!settings || !status ? <p>신청 정보를 불러오는 중입니다.</p> : <form onSubmit={submit}>
          {status.pending && <p className="partner-paid-business">{status.businessName}</p>}
          <div className="partner-paid-benefit">
            <h3>유료업체 혜택</h3>
            <p>업체 리스트 상위 노출</p>
            <p>무료업체보다 우선 노출되며, 유료업체 간에도 검색조건 및 정렬 기준에 따라 순위가 달라질 수 있습니다. 특정 순위를 보장하지 않습니다.</p>
          </div>
          {status.paidEndDate&&<p className="partner-paid-business">현재 이용 종료일: {status.paidEndDate}{status.daysRemaining!==null&&status.daysRemaining>0?` (${status.daysRemaining}일 남음)`:' (기간 만료)'}</p>}
          {preview&&<p className="partner-paid-business">{status.hasPaidHistory?'연장':'승인'} 예상 기간: {preview.startDate} ~ {preview.endDate} (현재 기준)</p>}
          {status.pending ? <div className="partner-paid-fields">
            <p>신청 내역 · 입금 확인 대기 · {status.pending.requestType==='renewal'?'기간 연장':'신규 등록'}</p>
            <p>이용 기간: {status.pending.periodMonths}개월</p>
            <div className="partner-paid-amount">
              {status.pending.discountAmount > 0 && <><span>정가 {krw(status.pending.originalPrice)}</span><span>할인 −{krw(status.pending.discountAmount)} ({discountPercent(status.pending.originalPrice, status.pending.discountAmount)}%↓)</span></>}
              <span>입금 금액 {krw(status.pending.finalAmount)}</span>
            </div>
            <p>입금자: {status.pending.depositorName}</p>
            <BankAccount bankName={status.pending.bankName} accountNumber={status.pending.accountNumber} accountHolder={status.pending.accountHolder} />
            <p>관리자 입금 확인 후 이용기간이 적용됩니다.</p>
          </div> : <>
            <div className="partner-paid-fields">
              <label>신청 업체<input value={status.businessName} readOnly /></label>
              <label>이용 기간<select value={period} onChange={event => setPeriod(Number(event.target.value))}>{settings.plans.map(item => <option key={item.periodMonths} value={item.periodMonths}>{item.periodMonths}개월</option>)}</select></label>
              {plan && <div className="partner-paid-amount">
                {plan.discountAmount > 0 && <><span>정가 {krw(plan.originalPrice)}</span><span>할인 −{krw(plan.discountAmount)} ({discountPercent(plan.originalPrice, plan.discountAmount)}%↓)</span></>}
                <span>{plan.finalAmount > 0 ? `입금 금액 ${krw(plan.finalAmount)}` : '이용 요금을 설정 중입니다.'}</span>
              </div>}
              {settings.bankName && settings.accountNumber && settings.accountHolder ? <BankAccount bankName={settings.bankName} accountNumber={settings.accountNumber} accountHolder={settings.accountHolder} /> : <p>입금 계좌를 설정 중입니다.</p>}
              {settings.instructions && <p>{settings.instructions}</p>}
              <label><span className="partner-paid-required-label">입금자 이름 <em>필수</em></span><input required maxLength={100} placeholder="실제 입금하실 분의 이름을 입력해 주세요" value={depositor} onChange={event => setDepositor(event.target.value)} /></label>
              <p>관리자 입금 확인 후 이용기간이 적용됩니다.</p>
            </div>
            <footer><button type="submit" disabled={saving || !status.eligible || !plan || plan.finalAmount <= 0 || !settings.bankName || !settings.accountNumber || !settings.accountHolder}>{saving ? '신청 중' : '신청'}</button><button type="button" onClick={onClose}>취소</button></footer>
          </>}
          {status.history.length>0&&<div className="partner-paid-history"><h3>이전 신청 및 결제 내역</h3>{status.history.map((item,index)=><p key={`${item.createdAt}-${index}`}>{item.requestType==='renewal'?'기간 연장':'신규 등록'} · {item.periodMonths}개월 · {krw(item.finalAmount)} · {item.statusCode==='approved'?`승인 ${item.serviceStartDate??''} ~ ${item.serviceEndDate??''}`:'반려'}</p>)}</div>}
        </form>}
      </section>
    </div>, document.body,
  );
}
