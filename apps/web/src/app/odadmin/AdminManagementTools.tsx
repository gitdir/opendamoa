'use client';
import { useEffect, useState, type FormEvent } from 'react';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Business = { idx: number; name: string };
type Application = { idx: number; applicantUserCode: string; businessName: string; statusCode: string; categoryIdx: number; description: string | null; phone: string | null; contactMobile: string | null; postcode: string | null; address: string | null; addressDetail: string | null; services: unknown; serviceRegions: unknown; keywords: unknown; snsLinks: unknown; imageUrl: string | null };
type Portfolio = { idx: number; title: string; description: string | null; visibilityStatus: string; displayOrder: number; images: Array<{ url: string; altText: string }> };
async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`${api}${path}`, { method, credentials: 'include', headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.message ?? '요청 실패');
  return response.json();
}

function applicationList(value: unknown) {
  if (value == null) return '';
  try { const rows: unknown = typeof value === 'string' ? JSON.parse(value) : value; return Array.isArray(rows) ? rows.filter(item => typeof item === 'string').join(', ') : ''; }
  catch { return ''; }
}

function ApplicationDetails({ item }: { item: Application }) {
  return <div className="admin-application-details">
    {item.description && <p>소개: {item.description}</p>}
    {item.phone && <p>대표전화: {item.phone}</p>}
    {item.contactMobile && <p>담당자 휴대전화: {item.contactMobile}</p>}
    {item.address && <p>주소: {item.postcode} {item.address} {item.addressDetail}</p>}
    {applicationList(item.services) && <p>제작종류: {applicationList(item.services)}</p>}
    {applicationList(item.serviceRegions) && <p>시공가능지역: {applicationList(item.serviceRegions)}</p>}
    {applicationList(item.keywords) && <p>키워드: {applicationList(item.keywords)}</p>}
    {applicationList(item.snsLinks) && <p>SNS: {applicationList(item.snsLinks)}</p>}
    {item.imageUrl && <img src={`${api}/admin/business-applications/${item.idx}/image`} alt={`${item.businessName} 대표이미지`} style={{ maxWidth: 220, maxHeight: 150, objectFit: 'contain' }} />}
  </div>;
}

export function AdminManagementTools({ mode, businesses }: { mode: 'applications' | 'portfolios'; businesses: Business[] }) {
  const [selected, setSelected] = useState<number>(businesses[0]?.idx ?? 0);
  const [applications, setApplications] = useState<Application[]>([]);
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [form, setForm] = useState({ idx: 0, title: '', description: '', visibilityStatus: 'hidden', images: '' });
  const [message, setMessage] = useState('');
  useEffect(() => { if (businesses.length && !businesses.some(item => item.idx === selected)) setSelected(businesses[0].idx); }, [businesses, selected]);
  useEffect(() => {
    if (mode === 'applications') request<Application[]>('/admin/business-applications').then(setApplications).catch(() => setMessage('신청 목록을 불러오지 못했습니다.'));
    if (selected && mode === 'portfolios') request<Portfolio[]>(`/admin/businesses/${selected}/portfolios`).then(setPortfolios).catch(() => setMessage('시공사례를 불러오지 못했습니다.'));
  }, [mode, selected]);
  async function review(idx: number, decision: 'approve' | 'reject') { try { await request(`/admin/business-applications/${idx}/${decision}`, 'POST'); setApplications(await request('/admin/business-applications')); setMessage(''); window.alert('심사 결과가 저장되었습니다.'); } catch (error) { setMessage(String(error)); } }
  async function savePortfolio(event: FormEvent) { event.preventDefault(); const images = form.images.split('\n').map(line => line.trim()).filter(Boolean).map(line => { const [url, altText] = line.split('|'); return { url, altText }; }); try { await request(form.idx ? `/admin/portfolios/${form.idx}` : `/admin/businesses/${selected}/portfolios`, form.idx ? 'PUT' : 'POST', { ...form, images, displayOrder: 0 }); setPortfolios(await request(`/admin/businesses/${selected}/portfolios`)); setForm({ idx: 0, title: '', description: '', visibilityStatus: 'hidden', images: '' }); window.alert('포트폴리오를 저장했습니다.'); } catch (error) { setMessage(String(error)); } }
  async function portfolioAction(idx: number, action: 'delete' | 'hide' | 'publish') { try { await request(`/admin/portfolios/${idx}${action === 'delete' ? '' : '/visibility'}`, action === 'delete' ? 'DELETE' : 'POST', action === 'delete' ? undefined : { status: action === 'hide' ? 'hidden' : 'published' }); setPortfolios(await request(`/admin/businesses/${selected}/portfolios`)); } catch (error) { setMessage(String(error)); } }

  if (mode === 'applications') return <section className="admin-tools"><h2>업체 등록 신청</h2>{message && <p role="status">{message}</p>}{applications.length ? <ul>{applications.map(item => <li key={item.idx}><strong>{item.businessName}</strong> · 신청자 {item.applicantUserCode} · {item.statusCode}<ApplicationDetails item={item} />{item.statusCode === 'pending' && <div><button type="button" onClick={() => review(item.idx, 'approve')}>승인</button><button type="button" onClick={() => review(item.idx, 'reject')}>거절</button></div>}</li>)}</ul> : <p>등록 신청이 없습니다.</p>}</section>;
  return <section className="admin-tools"><h2>시공사례 관리</h2>{message && <p role="status">{message}</p>}{!businesses.length ? <p>등록된 업체가 없습니다.</p> : <>
    <select aria-label="업체 선택" value={selected} onChange={event => setSelected(Number(event.target.value))}>{businesses.map(item => <option key={item.idx} value={item.idx}>{item.name}</option>)}</select>
    <ul>{portfolios.map(item => <li key={item.idx}>{item.title} · {item.visibilityStatus}<div><button type="button" onClick={() => setForm({ idx: item.idx, title: item.title, description: item.description ?? '', visibilityStatus: item.visibilityStatus, images: item.images.map(image => `${image.url}|${image.altText}`).join('\n') })}>수정</button><button type="button" onClick={() => portfolioAction(item.idx, item.visibilityStatus === 'hidden' ? 'publish' : 'hide')}>{item.visibilityStatus === 'hidden' ? '공개' : '숨김'}</button><button type="button" onClick={() => portfolioAction(item.idx, 'delete')}>삭제</button></div></li>)}</ul>
    <form className="admin-form" onSubmit={savePortfolio}><label>제목<input required value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} /></label><label>설명<textarea value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label><label>이미지 (URL|대체 설명)<textarea value={form.images} onChange={event => setForm({ ...form, images: event.target.value })} /></label><button type="submit" className="admin-primary">시공사례 저장</button></form>
  </>}</section>;
}
