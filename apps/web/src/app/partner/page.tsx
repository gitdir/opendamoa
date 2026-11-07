'use client';
import { useEffect, useState, type FormEvent } from 'react';
import './partner.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Account = { userCode: string; loginId: string; displayName: string; memberType: 'general' | 'business' };
type Business = { businessCode: string; name: string; description: string | null; phone: string | null; address: string | null };
type Portfolio = { idx: number; title: string; description: string | null; visibilityStatus: string; displayOrder: number; images: Array<{ url: string; altText: string }> };

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`${api}${path}`, { method, credentials: 'include', headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.message ?? '요청에 실패했습니다.');
  return response.json();
}

export default function PartnerPage({ initialRegister: _initialRegister = false }: { initialRegister?: boolean }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [selected, setSelected] = useState('');
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [businessForm, setBusinessForm] = useState({ name: '', description: '', phone: '', address: '' });
  const [application, setApplication] = useState({ categoryIdx: '', businessName: '', description: '', phone: '', address: '' });
  const [portfolioForm, setPortfolioForm] = useState({ idx: 0, title: '', description: '', visibilityStatus: 'hidden', displayOrder: 0, images: '' });
  const [categories, setCategories] = useState<Array<{ idx: number; name: string }>>([]);
  const [message, setMessage] = useState('');

  async function loadBusinesses() {
    const rows = await request<Business[]>('/partner/businesses');
    setBusinesses(rows);
    setSelected(current => rows.some(row => row.businessCode === current) ? current : rows[0]?.businessCode ?? '');
  }
  useEffect(() => { request<Account>('/account/auth/me').then(async current => { setAccount(current); await loadBusinesses(); }).catch(() => setAccount(null)).finally(() => setLoading(false)); }, []);
  useEffect(() => { if (selected) { const business = businesses.find(item => item.businessCode === selected); if (business) setBusinessForm({ name: business.name, description: business.description ?? '', phone: business.phone ?? '', address: business.address ?? '' }); request<Portfolio[]>(`/partner/businesses/${selected}/portfolios`).then(setPortfolios).catch(() => setMessage('시공사례를 불러오지 못했습니다.')); } else setPortfolios([]); }, [selected, businesses]);
  useEffect(() => { request<Array<{ idx: number; name: string }>>('/categories').then(setCategories).catch(() => undefined); }, []);

  async function saveBusiness(event: FormEvent) { event.preventDefault(); try { await request(`/partner/businesses/${selected}`, 'PUT', businessForm); await loadBusinesses(); setMessage('업체 정보가 저장되었습니다.'); } catch (error) { setMessage(String(error)); } }
  async function apply(event: FormEvent) { event.preventDefault(); try { await request('/business-applications', 'POST', application); setMessage('업체 등록 신청이 접수되었습니다. 관리자 심사를 기다려 주세요.'); setApplication({ categoryIdx: '', businessName: '', description: '', phone: '', address: '' }); } catch (error) { setMessage(String(error)); } }
  async function savePortfolio(event: FormEvent) {
    event.preventDefault();
    const images = portfolioForm.images.split('\n').map(line => line.trim()).filter(Boolean).map(line => { const [url, altText] = line.split('|'); return { url, altText }; });
    try { await request(portfolioForm.idx ? `/partner/portfolios/${portfolioForm.idx}` : `/partner/businesses/${selected}/portfolios`, portfolioForm.idx ? 'PUT' : 'POST', { ...portfolioForm, images }); setPortfolios(await request(`/partner/businesses/${selected}/portfolios`)); setPortfolioForm({ idx: 0, title: '', description: '', visibilityStatus: 'hidden', displayOrder: 0, images: '' }); setMessage('시공사례가 저장되었습니다.'); } catch (error) { setMessage(String(error)); }
  }
  async function changePortfolio(idx: number, action: 'delete' | 'hide' | 'publish') { try { await request(`/partner/portfolios/${idx}${action === 'delete' ? '' : '/visibility'}`, action === 'delete' ? 'DELETE' : 'POST', action === 'delete' ? undefined : { status: action === 'hide' ? 'hidden' : 'published' }); setPortfolios(await request(`/partner/businesses/${selected}/portfolios`)); } catch (error) { setMessage(String(error)); } }

  if (loading) return <main className="partner-page">계정 확인 중…</main>;
  if (!account) return <main className="partner-page"><h1>업체 관리</h1><p>사업자회원으로 로그인하면 연결된 업체를 관리할 수 있습니다.</p><a href="/login?type=business">사업자회원 로그인</a> · <a href="/signup/business">사업자회원 가입</a></main>;
  if (account.memberType !== 'business') return <main className="partner-page"><h1>업체 관리</h1><p>사업자회원 계정에서만 업체를 관리할 수 있습니다.</p><a href="/mypage">마이페이지로 이동</a></main>;
  return <main className="partner-page"><header className="partner-header"><div><h1>업체 관리</h1><p>{account.displayName}님</p></div><button type="button" onClick={async () => { await request('/account/auth/logout', 'POST').catch(() => null); setAccount(null); setBusinesses([]); }}>로그아웃</button></header>{message && <p role="status">{message}</p>}
    <section className="partner-panel"><h2>업체 등록 신청</h2><form className="partner-form" onSubmit={apply}><label>업체명<input required value={application.businessName} onChange={event => setApplication({ ...application, businessName: event.target.value })} /></label><label>카테고리<select required value={application.categoryIdx} onChange={event => setApplication({ ...application, categoryIdx: event.target.value })}><option value="">선택</option>{categories.map(category => <option key={category.idx} value={category.idx}>{category.name}</option>)}</select></label><label>소개<textarea value={application.description} onChange={event => setApplication({ ...application, description: event.target.value })} /></label><label>전화<input value={application.phone} onChange={event => setApplication({ ...application, phone: event.target.value })} /></label><label>주소<input value={application.address} onChange={event => setApplication({ ...application, address: event.target.value })} /></label><button type="submit" disabled={!categories.length}>심사 신청</button></form></section>
    <section className="partner-panel"><h2>연결된 업체</h2>{!businesses.length ? <p>관리 권한이 연결된 업체가 없습니다.</p> : <><select aria-label="관리 업체 선택" value={selected} onChange={event => setSelected(event.target.value)}>{businesses.map(item => <option key={item.businessCode} value={item.businessCode}>{item.name}</option>)}</select><form className="partner-form" onSubmit={saveBusiness}><label>업체명<input required value={businessForm.name} onChange={event => setBusinessForm({ ...businessForm, name: event.target.value })} /></label><label>소개<textarea value={businessForm.description} onChange={event => setBusinessForm({ ...businessForm, description: event.target.value })} /></label><label>전화<input value={businessForm.phone} onChange={event => setBusinessForm({ ...businessForm, phone: event.target.value })} /></label><label>주소<input value={businessForm.address} onChange={event => setBusinessForm({ ...businessForm, address: event.target.value })} /></label><button type="submit">업체 정보 저장</button></form><h2>시공사례</h2><ul>{portfolios.map(item => <li key={item.idx}>{item.title} · {item.visibilityStatus}<div><button type="button" onClick={() => setPortfolioForm({ idx: item.idx, title: item.title, description: item.description ?? '', visibilityStatus: item.visibilityStatus, displayOrder: item.displayOrder, images: item.images.map(image => `${image.url}|${image.altText}`).join('\n') })}>수정</button><button type="button" onClick={() => changePortfolio(item.idx, item.visibilityStatus === 'hidden' ? 'publish' : 'hide')}>{item.visibilityStatus === 'hidden' ? '공개' : '숨김'}</button><button type="button" onClick={() => changePortfolio(item.idx, 'delete')}>삭제</button></div></li>)}</ul><form className="partner-form" onSubmit={savePortfolio}><h3>{portfolioForm.idx ? '시공사례 수정' : '시공사례 등록'}</h3><label>제목<input required value={portfolioForm.title} onChange={event => setPortfolioForm({ ...portfolioForm, title: event.target.value })} /></label><label>설명<textarea value={portfolioForm.description} onChange={event => setPortfolioForm({ ...portfolioForm, description: event.target.value })} /></label><label>이미지 (URL|대체 설명, 한 줄에 하나)<textarea value={portfolioForm.images} onChange={event => setPortfolioForm({ ...portfolioForm, images: event.target.value })} /></label><button type="submit">저장</button></form></>}</section>
  </main>;
}

