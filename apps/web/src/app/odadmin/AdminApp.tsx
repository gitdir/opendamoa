'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { AdminManagementTools } from './AdminManagementTools';
import { AdminPartnerApplications } from './AdminPartnerApplications';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Category = { idx: number; parentIdx: number | null; code: string; name: string; displayOrder: number; statusCode: string };
type Image = { url: string; altText: string; role: 'representative' | 'gallery'; displayOrder: number };
type Business = { idx: number; businessCode: string; name: string; description: string | null; phone: string | null; email: string | null; websiteUrl: string | null; postcode: string | null; address: string | null; addressDetail: string | null; latitude: string | null; longitude: string | null; kakaoPlaceId: string | null; approvalStatus: string; publicationStatus: string; operationalStatus: string; categoryIds?: number[]; services?: string[]; images?: Image[] };
type Admin = { userCode: string; loginId: string; displayName: string; email: string };
type CategoryForm = { idx?: number; parentIdx: string; code: string; name: string; displayOrder: string; statusCode: string };
type BusinessForm = { idx?: number; name: string; description: string; phone: string; email: string; websiteUrl: string; postcode: string; address: string; addressDetail: string; latitude: string; longitude: string; kakaoPlaceId: string; approvalStatus: string; publicationStatus: string; categoryIds: number[]; services: string; images: string };
const emptyCategory: CategoryForm = { parentIdx: '', code: '', name: '', displayOrder: '0', statusCode: 'active' };
const emptyBusiness: BusinessForm = { name: '', description: '', phone: '', email: '', websiteUrl: '', postcode: '', address: '', addressDetail: '', latitude: '', longitude: '', kakaoPlaceId: '', approvalStatus: 'pending', publicationStatus: 'hidden', categoryIds: [], services: '', images: '' };

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`${api}${path}`, { method, credentials: 'include', headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(typeof result?.message === 'string' ? result.message : `요청 실패 (${response.status})`);
  }
  return response.json();
}

const adminMenus = [
  { key: 'dashboard', label: '대시보드', path: '/odadmin', icon: '▦' },
  { key: 'businesses', label: '업체 관리', path: '/odadmin/businesses', icon: '▣' },
  { key: 'applications', label: '업체 등록 신청', path: '/odadmin/applications', icon: '▤' },
  { key: 'partner-applications', label: '사업자회원 신청 관리', path: '/odadmin/partner-applications', icon: '▤' },
  { key: 'categories', label: '카테고리 관리', path: '/odadmin/categories', icon: '≡' },
  { key: 'users', label: '회원 관리', path: '/odadmin/users', icon: '♙' },
  { key: 'inquiries', label: '상담 신청 관리', path: '/odadmin/inquiries', icon: '✉' },
  { key: 'portfolios', label: '시공사례 관리', path: '/odadmin/portfolios', icon: '▧' },
  { key: 'statistics', label: '통계 관리', path: '/odadmin/statistics', icon: '▥' },
  { key: 'settings', label: '환경 설정', path: '/odadmin/settings', icon: '⚙' },
];

export function AdminApp({ section }: { section: string }) {
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [loading, setLoading] = useState(true);
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [categoryForm, setCategoryForm] = useState<CategoryForm>(emptyCategory);
  const [businessForm, setBusinessForm] = useState<BusinessForm>(emptyBusiness);
  const [message, setMessage] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [menuOpen]);

  const load = useCallback(async () => {
    const [categoryRows, businessRows] = await Promise.all([request<Category[]>('/admin/categories'), request<Business[]>('/admin/businesses')]);
    setCategories(categoryRows); setBusinesses(businessRows);
  }, []);
  useEffect(() => { request<Admin>('/admin/auth/me').then(async account => { setAdmin(account); await load(); }).catch(() => setAdmin(null)).finally(() => setLoading(false)); }, [load]);

  async function login(event: FormEvent) {
    event.preventDefault(); setMessage('');
    try { const account = await request<Admin>('/admin/auth/login', 'POST', { loginId, password }); setAdmin(account); setPassword(''); await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : '로그인에 실패했습니다.'); }
  }
  async function logout() { await request('/admin/auth/logout', 'POST').catch(() => null); setAdmin(null); setCategories([]); setBusinesses([]); }
  async function saveCategory(event: FormEvent) {
    event.preventDefault(); setMessage('');
    const payload = { code: categoryForm.code, name: categoryForm.name, parentIdx: categoryForm.parentIdx || null, displayOrder: categoryForm.displayOrder, statusCode: categoryForm.statusCode };
    try { await request(categoryForm.idx ? `/admin/categories/${categoryForm.idx}` : '/admin/categories', categoryForm.idx ? 'PUT' : 'POST', payload); setCategoryForm(emptyCategory); await load(); setMessage('카테고리를 저장했습니다.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : '저장에 실패했습니다.'); }
  }
  async function editBusiness(idx: number) {
    setMessage('');
    try {
      const item = await request<Business>(`/admin/businesses/${idx}`);
      setBusinessForm({ idx: item.idx, name: item.name, description: item.description ?? '', phone: item.phone ?? '', email: item.email ?? '', websiteUrl: item.websiteUrl ?? '', postcode: item.postcode ?? '', address: item.address ?? '', addressDetail: item.addressDetail ?? '', latitude: item.latitude ?? '', longitude: item.longitude ?? '', kakaoPlaceId: item.kakaoPlaceId ?? '', approvalStatus: item.approvalStatus, publicationStatus: item.publicationStatus, categoryIds: item.categoryIds ?? [], services: (item.services ?? []).join(', '), images: (item.images ?? []).map(image => `${image.role}|${image.url}|${image.altText}`).join('\n') });
    } catch (error) { setMessage(error instanceof Error ? error.message : '업체를 불러오지 못했습니다.'); }
  }
  async function saveBusiness(event: FormEvent) {
    event.preventDefault(); setMessage('');
    const images = businessForm.images.split('\n').map(line => line.trim()).filter(Boolean).map((line, displayOrder) => { const [role, url, altText] = line.split('|'); return { role, url, altText, displayOrder }; });
    const payload = { ...businessForm, services: businessForm.services.split(',').map(value => value.trim()).filter(Boolean), images };
    try { await request(businessForm.idx ? `/admin/businesses/${businessForm.idx}` : '/admin/businesses', businessForm.idx ? 'PUT' : 'POST', payload); setBusinessForm(emptyBusiness); await load(); setMessage('업체를 저장했습니다.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : '저장에 실패했습니다.'); }
  }

  if (loading) return <main className="admin-page"><p>관리자 권한 확인 중…</p></main>;
  if (!admin) return <main className="admin-page"><section className="admin-login"><h1>관리자 로그인</h1><form onSubmit={login} className="admin-form"><label>아이디<input type="text" autoComplete="username" required minLength={4} maxLength={40} value={loginId} onChange={event => setLoginId(event.target.value)} /></label><label>비밀번호<input type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></label><button type="submit" className="admin-primary">로그인</button></form>{message && <p className="admin-message" role="alert">{message}</p>}</section></main>;

  return <div className="admin-shell"><aside className={`admin-sidebar ${menuOpen ? 'is-open' : ''}`}><Link className="admin-brand" href="/odadmin" onClick={() => setMenuOpen(false)}>오픈다모아 <small>관리자</small></Link><nav className="admin-nav" aria-label="관리자 메뉴">{adminMenus.map(item => <Link key={item.path} href={item.path} className={section === item.key ? 'is-active' : ''} onClick={() => setMenuOpen(false)}><span aria-hidden="true">{item.icon}</span>{item.label}</Link>)}</nav></aside>
    {menuOpen && <button className="admin-backdrop" type="button" aria-label="메뉴 닫기" onClick={() => setMenuOpen(false)} />}
    <div className="admin-workspace"><header className="admin-topbar"><button className="admin-menu-toggle" type="button" aria-label="관리자 메뉴" aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)}>☰</button><h1>{adminMenus.find(item => item.key === section)?.label}</h1><div className="admin-account"><span>{admin.displayName} ({admin.loginId})</span><button type="button" onClick={logout}>로그아웃</button></div></header><main className="admin-page">
    {message && <p className="admin-message" role="status">{message}</p>}
    {section === 'dashboard' ? <div className="admin-dashboard"><p>등록된 카테고리 <strong>{categories.length}</strong></p><p>등록된 업체 <strong>{businesses.length}</strong></p></div> : section === 'categories' || section === 'businesses' ? (
section === 'categories' ? <div className="admin-columns"><section><h2>카테고리 목록</h2><ul className="admin-list">{categories.map(item => <li key={item.idx}><span>{item.name} ({item.code}) · {item.statusCode}</span><button type="button" onClick={() => setCategoryForm({ idx: item.idx, code: item.code, name: item.name, parentIdx: item.parentIdx?.toString() ?? '', displayOrder: item.displayOrder.toString(), statusCode: item.statusCode })}>수정</button></li>)}</ul></section><section><h2>{categoryForm.idx ? '카테고리 수정' : '카테고리 등록'}</h2><form onSubmit={saveCategory} className="admin-form"><label>코드<input required maxLength={60} value={categoryForm.code} onChange={event => setCategoryForm({ ...categoryForm, code: event.target.value })} /></label><label>이름<input required maxLength={100} value={categoryForm.name} onChange={event => setCategoryForm({ ...categoryForm, name: event.target.value })} /></label><label>상위 카테고리<select value={categoryForm.parentIdx} onChange={event => setCategoryForm({ ...categoryForm, parentIdx: event.target.value })}><option value="">없음</option>{categories.filter(item => item.idx !== categoryForm.idx).map(item => <option key={item.idx} value={item.idx}>{item.name}</option>)}</select></label><label>표시 순서<input type="number" min="0" value={categoryForm.displayOrder} onChange={event => setCategoryForm({ ...categoryForm, displayOrder: event.target.value })} /></label><label>상태<select value={categoryForm.statusCode} onChange={event => setCategoryForm({ ...categoryForm, statusCode: event.target.value })}><option value="active">활성</option><option value="inactive">비활성</option></select></label><div className="admin-form-actions"><button type="submit" className="admin-primary">저장</button><button type="button" onClick={() => setCategoryForm(emptyCategory)}>새 항목</button></div></form></section></div> :
      <div className="admin-columns"><section><h2>업체 목록</h2><ul className="admin-list">{businesses.map(item => <li key={item.idx}><span>{item.name} · {item.approvalStatus}/{item.publicationStatus}/{item.operationalStatus}</span><button type="button" onClick={() => editBusiness(item.idx)}>수정</button></li>)}</ul></section><section><h2>{businessForm.idx ? '업체 수정' : '업체 등록'}</h2><form onSubmit={saveBusiness} className="admin-form"><label>업체명<input required maxLength={150} value={businessForm.name} onChange={event => setBusinessForm({ ...businessForm, name: event.target.value })} /></label><label>소개<textarea value={businessForm.description} onChange={event => setBusinessForm({ ...businessForm, description: event.target.value })} /></label><div className="admin-field-grid">{(['phone','email','websiteUrl','postcode','address','addressDetail','latitude','longitude','kakaoPlaceId'] as const).map(key => <label key={key}>{({ phone:'전화', email:'이메일', websiteUrl:'웹사이트', postcode:'우편번호', address:'주소', addressDetail:'상세 주소', latitude:'위도', longitude:'경도', kakaoPlaceId:'카카오 장소 ID' })[key]}<input value={businessForm[key]} onChange={event => setBusinessForm({ ...businessForm, [key]: event.target.value })} /></label>)}</div><fieldset><legend>카테고리</legend><div className="admin-options">{categories.filter(item => item.statusCode === 'active').map(item => <label key={item.idx}><input type="checkbox" checked={businessForm.categoryIds.includes(item.idx)} onChange={event => setBusinessForm({ ...businessForm, categoryIds: event.target.checked ? [...businessForm.categoryIds, item.idx] : businessForm.categoryIds.filter(idx => idx !== item.idx) })} /> {item.name}</label>)}</div></fieldset><label>서비스 (쉼표로 구분)<input value={businessForm.services} onChange={event => setBusinessForm({ ...businessForm, services: event.target.value })} /></label><label>이미지 (한 줄에 역할|URL|대체 설명, 역할: representative 또는 gallery)<textarea value={businessForm.images} onChange={event => setBusinessForm({ ...businessForm, images: event.target.value })} /></label><div className="admin-field-grid"><label>승인 상태<select value={businessForm.approvalStatus} onChange={event => setBusinessForm({ ...businessForm, approvalStatus: event.target.value })}><option value="pending">대기</option><option value="approved">승인</option><option value="rejected">거절</option></select></label><label>공개 상태<select value={businessForm.publicationStatus} onChange={event => setBusinessForm({ ...businessForm, publicationStatus: event.target.value })}><option value="hidden">비공개</option><option value="published">공개</option></select></label></div><div className="admin-form-actions"><button type="submit" className="admin-primary">저장</button><button type="button" onClick={() => setBusinessForm(emptyBusiness)}>새 업체</button></div></form></section></div>
    ) : section === 'partner-applications' ? <AdminPartnerApplications businesses={businesses} categories={categories} /> : section === 'applications' || section === 'portfolios' ? <AdminManagementTools mode={section} businesses={businesses} /> : <section className="admin-placeholder"><h2>{adminMenus.find(item => item.key === section)?.label}</h2><p>준비 중</p></section>}
    {section === 'businesses' && <AdminManagementTools mode="businesses" businesses={businesses} />}
  </main></div></div>;
}
