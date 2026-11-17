'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { BusinessProfileForm } from '../../../components/BusinessProfileForm';
import { PartnerBusinessCards, type ManagedBusiness, type Registration } from './PartnerBusinessCards';
import { PaidBusinessModal } from './PaidBusinessModal';
import './partner.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Account = { userCode: string; loginId: string; displayName: string; memberType: 'general' | 'business' | null; roleCode: string };
type Portfolio = { idx: number; title: string; description: string | null; visibilityStatus: string; displayOrder: number; images: Array<{ url: string; altText: string }> };

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`${api}${path}`, { method, credentials: 'include', headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.message ?? '요청에 실패했습니다.');
  return response.json();
}

export default function PartnerPage() {
  const router = useRouter();
  const [account, setAccount] = useState<Account | null>(null);
  const [approved, setApproved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [businesses, setBusinesses] = useState<ManagedBusiness[]>([]);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [selected, setSelected] = useState('');
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [portfolioForm, setPortfolioForm] = useState({ idx: 0, title: '', description: '', visibilityStatus: 'hidden', displayOrder: 0, images: '' });
  const [message, setMessage] = useState('');
  const [editingCode, setEditingCode] = useState('');
  const [savingVisibilityCode, setSavingVisibilityCode] = useState('');
  const [paidCode, setPaidCode] = useState('');

  async function loadBusinesses() {
    const rows = await request<ManagedBusiness[]>('/partner/businesses');
    setBusinesses(rows);
    setSelected(current => rows.some(row => row.businessCode === current) ? current : rows[0]?.businessCode ?? '');
    return rows;
  }
  async function togglePublication(item: ManagedBusiness) {
    if (savingVisibilityCode) return;
    const status = item.publicationStatus === 'published' ? 'hidden' : 'published';
    if (!window.confirm(`${item.name} 업체를 ${status === 'published' ? '노출' : '비노출'}하시겠습니까?`)) return;
    setSavingVisibilityCode(item.businessCode); setMessage('');
    try {
      await request(`/partner/businesses/${item.businessCode}/publication`, 'PUT', { publicationStatus:status });
      await loadBusinesses();
      window.alert(`공개 상태가 ${status === 'published' ? '노출' : '비노출'}로 변경되었습니다.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : '공개 상태를 변경하지 못했습니다.'); }
    finally { setSavingVisibilityCode(''); }
  }
  useEffect(() => { request<Account>('/account/auth/me').then(async current => { setAccount(current); if (current.memberType === 'general') { setApproved((await loadBusinesses()).length > 0); } else if (current.roleCode === 'admin' || current.memberType === 'business') { const eligibility = await request<{ approved: boolean }>('/partner/registrations/eligibility'); setApproved(eligibility.approved); if (eligibility.approved) { await loadBusinesses(); setRegistrations(await request<Registration[]>('/partner/registrations')); } } }).catch(() => setAccount(null)).finally(() => setLoading(false)); }, []);
  useEffect(() => { if (selected) request<Portfolio[]>(`/partner/businesses/${selected}/portfolios`).then(setPortfolios).catch(() => setMessage('시공사례를 불러오지 못했습니다.')); else setPortfolios([]); }, [selected]);
  useEffect(() => { if (!loading && account?.memberType === 'general' && !approved) router.replace('/'); }, [loading, account, approved, router]);

  async function savePortfolio(event: FormEvent) {
    event.preventDefault();
    const images = portfolioForm.images.split('\n').map(line => line.trim()).filter(Boolean).map(line => { const [url, altText] = line.split('|'); return { url, altText }; });
    try { await request(portfolioForm.idx ? `/partner/portfolios/${portfolioForm.idx}` : `/partner/businesses/${selected}/portfolios`, portfolioForm.idx ? 'PUT' : 'POST', { ...portfolioForm, images }); setPortfolios(await request(`/partner/businesses/${selected}/portfolios`)); setPortfolioForm({ idx: 0, title: '', description: '', visibilityStatus: 'hidden', displayOrder: 0, images: '' }); setMessage(''); window.alert('포트폴리오가 저장되었습니다.'); } catch (error) { setMessage(String(error)); }
  }
  async function changePortfolio(idx: number, action: 'delete' | 'hide' | 'publish') { try { await request(`/partner/portfolios/${idx}${action === 'delete' ? '' : '/visibility'}`, action === 'delete' ? 'DELETE' : 'POST', action === 'delete' ? undefined : { status: action === 'hide' ? 'hidden' : 'published' }); setPortfolios(await request(`/partner/businesses/${selected}/portfolios`)); } catch (error) { setMessage(String(error)); } }

  if (loading) return <main className="partner-page">계정 확인 중…</main>;
  if (!account) return <main className="partner-page"><h1>업체 관리</h1><p>사업자회원으로 로그인하면 연결된 업체를 관리할 수 있습니다.</p><a href="/login?type=business">사업자회원 로그인</a> · <a href="/signup/business">사업자회원 가입</a></main>;
  if (account.memberType === 'general' && !approved) return null;
  if (account.roleCode !== 'admin' && account.memberType !== 'business' && !(account.memberType === 'general' && approved)) return <main className="partner-page"><h1>업체 관리</h1><p>관리 권한이 연결된 업체가 없습니다.</p><a href="/mypage">마이페이지로 이동</a></main>;
  if (!approved) return <main className="partner-page"><h1>업체 관리</h1><p>사업자회원 승인 후 업체 등록과 관리 기능을 이용할 수 있습니다.</p><a href="/mypage">마이페이지로 이동</a></main>;
  if (!businesses.length && !registrations.some(item => item.statusCode === 'pending' || item.statusCode === 'rejected')) return <main className="partner-page partner-empty-page"><section className="partner-empty-card"><div className="partner-empty-icon" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 40V17l16-8 16 8v23M4 40h40M17 21h4m6 0h4m-14 7h4M21 40v-7h6v7" /></svg></div><h1>관리 중인 업체가 없습니다</h1><p>현재 계정에 연결된 업체가 없습니다. 업체 관리 권한이 연결되면 이곳에서 업체 정보를 관리할 수 있습니다.</p><div className="partner-empty-actions"><a className="partner-empty-secondary" href="/">메인으로</a><a className="partner-empty-primary" href="/register-business">업체등록신청</a></div></section></main>;
  return <main className="partner-page"><header className="partner-header"><div><h1>업체 관리</h1><p>{account.displayName}님</p></div><button type="button" onClick={async () => { await request('/account/auth/logout', 'POST').catch(() => null); setAccount(null); setBusinesses([]); }}>로그아웃</button></header>{message && <p role="status">{message}</p>}
    <p className="partner-profile-links">{account.memberType !== 'general' && <a href="/register-business">{account.roleCode === 'admin' ? '새 업체 등록' : '새 업체 등록 신청'}</a>}</p>
    {editingCode ? <BusinessProfileForm key={editingCode} businessCode={editingCode} embedded onSaved={() => { setEditingCode(''); void loadBusinesses(); }} onCancel={() => { if (window.confirm('수정 중인 내용을 취소하시겠습니까?')) setEditingCode(''); }} /> : <PartnerBusinessCards businesses={businesses} registrations={registrations} savingCode={savingVisibilityCode} onToggle={item => void togglePublication(item)} onEdit={code => { setSelected(code); setEditingCode(code); }} onPaid={setPaidCode} />}
    {paidCode && <PaidBusinessModal code={paidCode} onClose={() => setPaidCode('')} onApplied={() => void loadBusinesses()} />}
    {!editingCode && selected && <section className="partner-panel"><h2>시공사례</h2><select aria-label="관리 업체 선택" value={selected} onChange={event => setSelected(event.target.value)}>{businesses.map(item => <option key={item.businessCode} value={item.businessCode}>{item.name}</option>)}</select><ul>{portfolios.map(item => <li key={item.idx}>{item.title} · {item.visibilityStatus}<div><button type="button" onClick={() => setPortfolioForm({ idx: item.idx, title: item.title, description: item.description ?? '', visibilityStatus: item.visibilityStatus, displayOrder: item.displayOrder, images: item.images.map(image => `${image.url}|${image.altText}`).join('\n') })}>수정</button><button type="button" onClick={() => changePortfolio(item.idx, item.visibilityStatus === 'hidden' ? 'publish' : 'hide')}>{item.visibilityStatus === 'hidden' ? '공개' : '숨김'}</button><button type="button" onClick={() => changePortfolio(item.idx, 'delete')}>삭제</button></div></li>)}</ul><form className="partner-form" onSubmit={savePortfolio}><h3>{portfolioForm.idx ? '시공사례 수정' : '시공사례 등록'}</h3><label>제목<input required value={portfolioForm.title} onChange={event => setPortfolioForm({ ...portfolioForm, title: event.target.value })} /></label><label>설명<textarea value={portfolioForm.description} onChange={event => setPortfolioForm({ ...portfolioForm, description: event.target.value })} /></label><label>이미지 (URL|대체 설명, 한 줄에 하나)<textarea value={portfolioForm.images} onChange={event => setPortfolioForm({ ...portfolioForm, images: event.target.value })} /></label><button type="submit">저장</button></form></section>}
  </main>;
}

