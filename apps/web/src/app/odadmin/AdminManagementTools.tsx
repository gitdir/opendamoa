'use client';
import { useEffect, useState, type FormEvent } from 'react';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Business = { idx: number; name: string };
type Application = { idx: number; applicantUserCode: string; businessName: string; statusCode: string; categoryIdx: number; description: string | null };
type Manager = { userCode: string; displayName: string };
type Portfolio = { idx: number; title: string; description: string | null; visibilityStatus: string; displayOrder: number; images: Array<{ url: string; altText: string }> };
async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`${api}${path}`, { method, credentials: 'include', headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.message ?? '요청 실패');
  return response.json();
}

export function AdminManagementTools({ mode, businesses }: { mode: 'businesses' | 'applications' | 'portfolios'; businesses: Business[] }) {
  const [selected, setSelected] = useState<number>(businesses[0]?.idx ?? 0);
  const [applications, setApplications] = useState<Application[]>([]);
  const [managers, setManagers] = useState<Manager[]>([]);
  const [userCode, setUserCode] = useState('');
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [form, setForm] = useState({ idx: 0, title: '', description: '', visibilityStatus: 'hidden', images: '' });
  const [message, setMessage] = useState('');
  useEffect(() => { if (businesses.length && !businesses.some(item => item.idx === selected)) setSelected(businesses[0].idx); }, [businesses, selected]);
  useEffect(() => {
    if (mode === 'applications') request<Application[]>('/admin/business-applications').then(setApplications).catch(() => setMessage('신청 목록을 불러오지 못했습니다.'));
    if (selected && mode === 'businesses') request<Manager[]>(`/admin/businesses/${selected}/managers`).then(setManagers).catch(() => setMessage('관리자 연결을 불러오지 못했습니다.'));
    if (selected && mode === 'portfolios') request<Portfolio[]>(`/admin/businesses/${selected}/portfolios`).then(setPortfolios).catch(() => setMessage('시공사례를 불러오지 못했습니다.'));
  }, [mode, selected]);
  async function review(idx: number, decision: 'approve' | 'reject') { try { await request(`/admin/business-applications/${idx}/${decision}`, 'POST'); setApplications(await request('/admin/business-applications')); setMessage('심사 결과가 저장되었습니다.'); } catch (error) { setMessage(String(error)); } }
  async function link(event: FormEvent) { event.preventDefault(); try { await request(`/admin/businesses/${selected}/managers`, 'POST', { userCode }); setManagers(await request(`/admin/businesses/${selected}/managers`)); setUserCode(''); } catch (error) { setMessage(String(error)); } }
  async function unlink(code: string) { try { await request(`/admin/businesses/${selected}/managers/${code}`, 'DELETE'); setManagers(await request(`/admin/businesses/${selected}/managers`)); } catch (error) { setMessage(String(error)); } }
  async function operation(action: 'suspend' | 'reactivate' | 'delete') { if (!window.confirm('선택한 업체의 상태를 변경하시겠습니까?')) return; try { await request(`/admin/businesses/${selected}${action === 'delete' ? '' : `/${action}`}`, action === 'delete' ? 'DELETE' : 'POST'); setMessage('업체 상태가 변경되었습니다. 화면을 새로고침해 목록을 확인하세요.'); } catch (error) { setMessage(String(error)); } }
  async function savePortfolio(event: FormEvent) { event.preventDefault(); const images = form.images.split('\n').map(line => line.trim()).filter(Boolean).map(line => { const [url, altText] = line.split('|'); return { url, altText }; }); try { await request(form.idx ? `/admin/portfolios/${form.idx}` : `/admin/businesses/${selected}/portfolios`, form.idx ? 'PUT' : 'POST', { ...form, images, displayOrder: 0 }); setPortfolios(await request(`/admin/businesses/${selected}/portfolios`)); setForm({ idx: 0, title: '', description: '', visibilityStatus: 'hidden', images: '' }); } catch (error) { setMessage(String(error)); } }
  async function portfolioAction(idx: number, action: 'delete' | 'hide' | 'publish') { try { await request(`/admin/portfolios/${idx}${action === 'delete' ? '' : '/visibility'}`, action === 'delete' ? 'DELETE' : 'POST', action === 'delete' ? undefined : { status: action === 'hide' ? 'hidden' : 'published' }); setPortfolios(await request(`/admin/businesses/${selected}/portfolios`)); } catch (error) { setMessage(String(error)); } }

  if (mode === 'applications') return <section className="admin-tools"><h2>업체 등록 신청</h2>{message && <p role="status">{message}</p>}{applications.length ? <ul>{applications.map(item => <li key={item.idx}><strong>{item.businessName}</strong> · 신청자 {item.applicantUserCode} · {item.statusCode}<p>{item.description}</p>{item.statusCode === 'pending' && <div><button type="button" onClick={() => review(item.idx, 'approve')}>승인</button><button type="button" onClick={() => review(item.idx, 'reject')}>거절</button></div>}</li>)}</ul> : <p>등록 신청이 없습니다.</p>}</section>;
  return <section className="admin-tools"><h2>{mode === 'businesses' ? '업체 운영 및 관리자 연결' : '시공사례 관리'}</h2>{message && <p role="status">{message}</p>}{!businesses.length ? <p>등록된 업체가 없습니다.</p> : <><select aria-label="업체 선택" value={selected} onChange={event => setSelected(Number(event.target.value))}>{businesses.map(item => <option key={item.idx} value={item.idx}>{item.name}</option>)}</select>{mode === 'businesses' ? <><div className="admin-tool-actions"><button type="button" onClick={() => operation('suspend')}>운영 중지</button><button type="button" onClick={() => operation('reactivate')}>재활성화</button><button type="button" onClick={() => operation('delete')}>업체 삭제</button></div><form className="admin-form" onSubmit={link}><label>연결할 사용자 코드<input required maxLength={12} value={userCode} onChange={event => setUserCode(event.target.value)} /></label><button type="submit" className="admin-primary">관리자 연결</button></form><ul>{managers.map(item => <li key={item.userCode}>{item.displayName} ({item.userCode}) <button type="button" onClick={() => unlink(item.userCode)}>연결 해제</button></li>)}</ul></> : <><ul>{portfolios.map(item => <li key={item.idx}>{item.title} · {item.visibilityStatus}<div><button type="button" onClick={() => setForm({ idx: item.idx, title: item.title, description: item.description ?? '', visibilityStatus: item.visibilityStatus, images: item.images.map(image => `${image.url}|${image.altText}`).join('\n') })}>수정</button><button type="button" onClick={() => portfolioAction(item.idx, item.visibilityStatus === 'hidden' ? 'publish' : 'hide')}>{item.visibilityStatus === 'hidden' ? '공개' : '숨김'}</button><button type="button" onClick={() => portfolioAction(item.idx, 'delete')}>삭제</button></div></li>)}</ul><form className="admin-form" onSubmit={savePortfolio}><label>제목<input required value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} /></label><label>설명<textarea value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label><label>이미지 (URL|대체 설명)<textarea value={form.images} onChange={event => setForm({ ...form, images: event.target.value })} /></label><button type="submit" className="admin-primary">시공사례 저장</button></form></>}</>}</section>;
}
