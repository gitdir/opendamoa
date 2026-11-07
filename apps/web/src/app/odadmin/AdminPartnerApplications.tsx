'use client';
import { useEffect, useState } from 'react';
const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Application = { idx: number; userCode: string; businessName: string; contactName: string; contactPhone: string; statusCode: string; rejectionReason: string | null };
type Detail = Application & { registrationNumber: string; address: string | null; notes: string | null };
type Business = { idx: number; name: string };
type Category = { idx: number; name: string; statusCode: string };
async function request<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const r = await fetch(`${api}${path}`, { method, credentials:'include', headers:body ? {'Content-Type':'application/json'} : undefined, body:body ? JSON.stringify(body) : undefined, cache:'no-store' });
  if (!r.ok) { const result = await r.json().catch(() => null); throw new Error(typeof result?.message === 'string' ? result.message : '요청에 실패했습니다.'); }
  return r.json();
}
export function AdminPartnerApplications({ businesses, categories }: { businesses: Business[]; categories: Category[] }) {
  const [rows, setRows] = useState<Application[]>([]);
  const [selected, setSelected] = useState<Detail | null>(null);
  const [businessIdx, setBusinessIdx] = useState('');
  const [businessQuery, setBusinessQuery] = useState('');
  const [businessMatches, setBusinessMatches] = useState<Business[] | null>(null);
  const [categoryIdx, setCategoryIdx] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState(false);
  useEffect(() => { void request<Application[]>('/admin/partner-applications').then(setRows).catch(() => setMessage('사업자회원 신청을 불러오지 못했습니다.')); }, []);
  async function inspect(idx: number) { try { setSelected(await request<Detail>(`/admin/partner-applications/${idx}`)); setMessage(''); } catch (e) { setMessage(String(e)); } }
  async function searchBusinesses() { try { setBusinessMatches(await request<Business[]>(`/admin/businesses/search?q=${encodeURIComponent(businessQuery.trim())}`)); } catch (e) { setMessage(e instanceof Error ? e.message : '업체 검색에 실패했습니다.'); } }
  async function viewCertificate(idx: number) {
    try {
      const r = await fetch(`${api}/admin/partner-applications/${idx}/certificate`, { credentials:'include', cache:'no-store' });
      if (!r.ok) throw new Error('등록증을 열 수 없습니다.');
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url; link.download = `business-certificate.${blob.type === 'application/pdf' ? 'pdf' : blob.type === 'image/png' ? 'png' : 'jpg'}`; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setMessage(e instanceof Error ? e.message : '등록증을 열 수 없습니다.'); }
  }
  async function review(decision: 'approve' | 'reject') {
    if (!selected || working) return;
    if (decision === 'approve' && !window.confirm('선택한 업체에 사업자회원을 연결하시겠습니까?')) return;
    if (decision === 'reject' && !reason.trim()) { setMessage('반려 사유를 입력하세요.'); return; }
    setWorking(true); setMessage('');
    try {
      await request(`/admin/partner-applications/${selected.idx}/review`, 'POST', decision === 'approve' ? { decision, ...(businessIdx ? { businessIdx:Number(businessIdx) } : { categoryIdx:Number(categoryIdx) }) } : { decision, reason });
      setRows(await request('/admin/partner-applications')); setSelected(null); setReason(''); setMessage('심사 결과를 저장했습니다.');
    } catch (e) { setMessage(e instanceof Error ? e.message : '심사에 실패했습니다.'); }
    finally { setWorking(false); }
  }
  return <div className="admin-columns"><section className="admin-tools"><h2>사업자회원 신청 목록</h2>{message && <p role="status">{message}</p>}{rows.length ? <ul className="admin-list">{rows.map(row => <li key={row.idx}><span>{row.businessName} · {row.statusCode}</span><button type="button" onClick={() => inspect(row.idx)}>검토</button></li>)}</ul> : <p>신청 내역이 없습니다.</p>}</section><section className="admin-tools"><h2>신청 심사</h2>{selected ? <><p><strong>{selected.businessName}</strong> · {selected.userCode}</p><p>담당자: {selected.contactName} / {selected.contactPhone}</p><p>사업자등록번호: {selected.registrationNumber}</p><p>주소: {selected.address || '미입력'}</p>{selected.notes && <p>요청사항: {selected.notes}</p>}<button type="button" onClick={() => viewCertificate(selected.idx)}>비공개 등록증 다운로드</button>{selected.statusCode === 'pending' && <div className="admin-form"><label>기존 업체 검색<input value={businessQuery} onChange={e => setBusinessQuery(e.target.value)} placeholder="업체명"/></label><button type="button" onClick={searchBusinesses} disabled={!businessQuery.trim()}>검색</button><label>기존 업체에 연결<select value={businessIdx} onChange={e => { setBusinessIdx(e.target.value); setCategoryIdx(''); }}><option value="">새 업체 생성</option>{(businessMatches ?? businesses).map(b => <option key={b.idx} value={b.idx}>{b.name}</option>)}</select></label>{!businessIdx && <label>새 업체 카테고리<select value={categoryIdx} onChange={e => setCategoryIdx(e.target.value)}><option value="">선택</option>{categories.filter(c => c.statusCode === 'active').map(c => <option key={c.idx} value={c.idx}>{c.name}</option>)}</select></label>}<button type="button" className="admin-primary" disabled={working || (!businessIdx && !categoryIdx)} onClick={() => review('approve')}>승인 및 업체 연결</button><label>반려 사유<textarea maxLength={1000} value={reason} onChange={e => setReason(e.target.value)}/></label><button type="button" disabled={working} onClick={() => review('reject')}>반려</button></div>}</> : <p>왼쪽에서 신청을 선택하세요.</p>}</section></div>;
}
