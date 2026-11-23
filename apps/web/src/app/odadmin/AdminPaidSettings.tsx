'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { SkeletonFields, SkeletonRegion } from '../../components/Skeleton';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Plan = { periodMonths: number; originalPrice: number; discountAmount: number; finalAmount: number };
type Settings = { bankName: string; accountNumber: string; accountHolder: string; instructions: string | null; plans: Plan[] };
const won = (value: number) => `${value.toLocaleString('ko-KR')}원`;

export function AdminPaidSettings() {
  const [form, setForm] = useState<Settings | null>(null);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch(`${api}/admin/paid-businesses/settings`, { credentials: 'include' })
      .then(response => { if (!response.ok) throw Error('유료업체 설정을 불러오지 못했습니다.'); return response.json() as Promise<Settings>; })
      .then(setForm).catch(error => setMessage(error.message));
  }, []);

  function changePlan(index: number, key: 'originalPrice' | 'discountAmount', value: number) {
    setForm(current => current ? {
      ...current,
      plans: current.plans.map((plan, position) => position === index ? { ...plan, [key]: value } : plan),
    } : current);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!form || saving) return;
    setSaving(true);
    setMessage('');
    try {
      const response = await fetch(`${api}/admin/paid-businesses/settings`, {
        method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.message || '저장에 실패했습니다.');
      setForm(data);
      window.alert('유료업체 설정이 저장되었습니다.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  }

  return <section className="admin-paid-settings">
    <div className="admin-paid-settings-heading">
      <h2>유료업체 설정</h2>
      <p>입금 계좌와 기간별 금액을 설정합니다.</p>
    </div>
    {!form ? message ? <p role="status">{message}</p> : <SkeletonRegion label="설정을 불러오는 중입니다.">
      <div className="admin-paid-settings-group"><div className="admin-paid-settings-grid"><SkeletonFields /></div></div>
      <div className="admin-paid-settings-group"><SkeletonFields count={1} /></div>
    </SkeletonRegion> : <form onSubmit={save}>
      <div className="admin-paid-settings-group">
        <h3>입금 계좌</h3>
        <div className="admin-paid-settings-grid">
          <label>은행명<input required maxLength={100} value={form.bankName} onChange={event => setForm({ ...form, bankName: event.target.value })} /></label>
          <label>계좌번호<input required maxLength={100} value={form.accountNumber} onChange={event => setForm({ ...form, accountNumber: event.target.value })} /></label>
          <label>예금주<input required maxLength={100} value={form.accountHolder} onChange={event => setForm({ ...form, accountHolder: event.target.value })} /></label>
        </div>
        <label>입금 안내<textarea rows={2} value={form.instructions ?? ''} onChange={event => setForm({ ...form, instructions: event.target.value })} /></label>
      </div>
      <div className="admin-paid-settings-group">
        <h3>기간별 요금제</h3>
        <div className="admin-paid-plans">{form.plans.map((plan, index) => <section className="admin-paid-plan" key={plan.periodMonths}>
          <h4>{plan.periodMonths}개월</h4>
          <div className="admin-paid-plan-fields">
            <label>정가<input type="number" min="1" step="1" value={plan.originalPrice} onChange={event => changePlan(index, 'originalPrice', Number(event.target.value))} /></label>
            <label>할인 금액<input type="number" min="0" step="1" value={plan.discountAmount} onChange={event => changePlan(index, 'discountAmount', Number(event.target.value))} /></label>
          </div>
          <p>최종 입금액 <span>{won(plan.originalPrice - plan.discountAmount)}</span></p>
        </section>)}</div>
      </div>
      {message && <p role="status" className="admin-paid-settings-message">{message}</p>}
      <div className="admin-paid-settings-actions"><button className="admin-primary" type="submit" disabled={saving}>{saving ? '저장 중' : '유료업체 설정 저장'}</button></div>
    </form>}
  </section>;
}
