'use client';
import { isProvinceSelected, isServiceRegionDisabled, serviceRegionNames, toggleProvinceSelection, useRegionOptions } from '../../lib/regions';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { clearAdminListState } from './useAdminListState';
import Link from 'next/link';
import { AdminPortfolioCards } from './AdminPortfolioCards';
import { AdminBusinessApplications } from './AdminBusinessApplications';
import { AdminPartnerApplications } from './AdminPartnerApplications';
import { AdminNavigation } from './AdminNavigation';
import { AdminBoards } from './AdminBoards';
import { AdminMembers } from './AdminMembers';
import { AdminSettings } from './AdminSettings';
import { AdminDashboard } from './AdminDashboard';
import { AdminTossPosLeads } from './AdminTossPosLeads';
import { AdminLandingCustomers } from './AdminLandingCustomers';
import { AdminPaidSettings } from './AdminPaidSettings';
import { AdminPaidApplications } from './AdminPaidApplications';
import { AdminPortfolioStyles } from './AdminPortfolioStyles';
import './portfolio-styles.css';
import { PostcodeSearch } from '../../components/PostcodeSearch';
import { KakaoBusinessMap } from '../../components/KakaoBusinessMap';
import { AdminBusinessCards, type BusinessCardRow } from './AdminBusinessCards';
import { BusinessImage } from '../../components/BusinessImage';
import { safeImageUrl } from '../../lib/businessApi';
import { AdminBusinessImages, type ManagedImage } from './AdminBusinessImages';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Category = { idx: number; parentIdx: number | null; code: string; name: string; displayOrder: number; statusCode: string };
type Image = { url: string; altText: string; role: 'representative' | 'gallery'; displayOrder: number };
type Business = { idx: number; businessCode: string; name: string; description: string | null; phone: string | null; contactMobile?: string | null; serviceRegions?: string[] | string | null; keywords?: string[] | string | null; snsLinks?: string[] | string | null; email: string | null; websiteUrl: string | null; postcode: string | null; address: string | null; addressDetail: string | null; latitude: string | null; longitude: string | null; kakaoPlaceId: string | null; approvalStatus: string; publicationStatus: string; operationalStatus: string; miniHomeEnabled?: boolean; categoryIds?: number[]; services?: string[]; images?: Image[] };
type Admin = { userCode: string; loginId: string; displayName: string; email: string };
type ManagerOptions = { available: Array<{ userCode: string; loginId: string; displayName: string }>; assigned: Array<{ userCode: string; eligible: number }> };
type BusinessForm = { idx?: number; name: string; description: string; phone: string; contactMobile: string; serviceRegions: string; keywords: string; snsLinks: string; email: string; websiteUrl: string; postcode: string; address: string; addressDetail: string; latitude: string; longitude: string; kakaoPlaceId: string; approvalStatus: string; publicationStatus: string; miniHomeEnabled: boolean; categoryIds: number[]; services: string; images: string };
const emptyBusiness: BusinessForm = { name: '', description: '', phone: '', contactMobile: '', serviceRegions: '', keywords: '', snsLinks: '', email: '', websiteUrl: '', postcode: '', address: '', addressDetail: '', latitude: '', longitude: '', kakaoPlaceId: '', approvalStatus: 'pending', publicationStatus: 'hidden', miniHomeEnabled: true, categoryIds: [], services: '', images: '' };
const imageSignature = (images: ManagedImage[]) => JSON.stringify(images.map(image => [image.url ?? image.preview, image.representative]));
const listValues = (value: string[] | string | null | undefined): string[] => Array.isArray(value) ? value : typeof value === 'string' ? JSON.parse(value) as string[] : [];
const listText = (value: string[] | string | null | undefined) => listValues(value).join(', ');
const businessLinks = (website: string | null, links: string[] | string | null | undefined) => [...new Set([website, ...listValues(links)].filter((link): link is string => Boolean(link)))];

function AdminBusinessExtraFields({ form, setForm, snsLinks, setSnsLinks }: { form: BusinessForm; setForm: (value: BusinessForm) => void; snsLinks: string[]; setSnsLinks: (value: string[]) => void }) {
  const serviceRegions = useRegionOptions();
  const selectedRegions = form.serviceRegions.split(',').map(region => region.trim()).filter(Boolean);
  function toggleRegion(region: string) {
    const next = toggleProvinceSelection(serviceRegions, selectedRegions, region);
    setForm({ ...form, serviceRegions: next.join(', ') });
  }
  return <div className="admin-field-grid admin-business-extra-fields">
    <fieldset className="admin-business-region-field"><legend>서비스지역 <span>최대 3개</span></legend><div className="admin-business-region-chips">{serviceRegionNames(serviceRegions).map(region => <button key={region} type="button" className={isProvinceSelected(serviceRegions,selectedRegions,region) ? 'is-selected' : ''} disabled={isServiceRegionDisabled(selectedRegions,region)} aria-pressed={isProvinceSelected(serviceRegions,selectedRegions,region)} onClick={() => toggleRegion(region)}>{region}</button>)}</div></fieldset>
    <label className="admin-business-service-field">제공서비스 (쉼표로 구분)<input value={form.services} onChange={event => setForm({ ...form, services: event.target.value })} /></label>
    <label className="admin-business-service-field">키워드 (쉼표로 구분)<input value={form.keywords} onChange={event => setForm({ ...form, keywords: event.target.value })} /></label>
    <div className="admin-business-sns"><span>링크 (최대 5개)</span>{snsLinks.map((link, index) => <div className="admin-business-sns-row" key={index}><input data-sns-index={index} type="url" aria-label={`링크 ${index + 1}`} placeholder="https://" value={link} onChange={event => setSnsLinks(snsLinks.map((value, position) => position === index ? event.target.value : value))} />{index > 0 && <button type="button" aria-label={`링크 ${index + 1} 제거`} onClick={() => setSnsLinks(snsLinks.filter((_, position) => position !== index))}>제거</button>}</div>)}{snsLinks.length < 5 && <button className="admin-business-sns-add" type="button" onClick={() => setSnsLinks([...snsLinks, ''])}>+ 링크 추가</button>}</div>
  </div>;
}

function RequiredMark() {
  return <em className="admin-business-required" aria-hidden="true">*</em>;
}

function AdminBusinessAddressFields({ form, setForm, required }: { form: BusinessForm; setForm: (value: BusinessForm) => void; required: boolean }) {
  const address = form.address.trim();
  const [previewAddress, setPreviewAddress] = useState(address);
  useEffect(() => {
    // 직접 입력할 때는 입력이 멈춘 뒤에만 주소 좌표를 조회한다.
    const timer = window.setTimeout(() => setPreviewAddress(address), 450);
    return () => window.clearTimeout(timer);
  }, [address]);
  const withoutOldLocation = { latitude: '', longitude: '', kakaoPlaceId: '' };
  return <>
    <label><span>우편번호 {required && <RequiredMark />}</span><PostcodeSearch required={required} postcode={form.postcode} onPostcodeChange={postcode => setForm({ ...form, postcode, ...withoutOldLocation })} onSelect={({ postcode, address }) => { setForm({ ...form, postcode, address, ...withoutOldLocation }); setPreviewAddress(address.trim()); }} detailInputId="admin-business-address-detail" /></label>
    <label><span>주소 {required && <RequiredMark />}</span><input required={required} value={form.address} onChange={event => setForm({ ...form, address: event.target.value, ...withoutOldLocation })} /></label>
    <label>상세주소<input id="admin-business-address-detail" value={form.addressDetail} onChange={event => setForm({ ...form, addressDetail: event.target.value })} /></label>
    {required && <div className="admin-business-map">
      {address && address === previewAddress
        ? <KakaoBusinessMap key={address} name="업체" address={address} preview />
        : <p role="status">{address ? '주소의 지도 위치를 확인하는 중입니다.' : '주소를 검색하면 지도 위치가 표시됩니다.'}</p>}
    </div>}
  </>;
}

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`${api}${path}`, { method, credentials: 'include', headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(typeof result?.message === 'string' ? result.message : `요청 실패 (${response.status})`);
  }
  return response.json();
}

type AdminMenu = { key: string; label: string; path: string; icon: string; children?: Array<{ key: string; label: string; path: string }> };
const adminMenus: AdminMenu[] = [
  { key: 'dashboard', label: '대시보드', path: '/odadmin', icon: '▦' },
  { key: 'partner-applications', label: '사업자회원 신청 관리', path: '/odadmin/partner-applications', icon: '▤' },
  { key: 'applications', label: '업체 등록 신청', path: '/odadmin/applications', icon: '▤' },
  { key: 'businesses', label: '업체 관리', path: '/odadmin/businesses', icon: '▣' },
  { key: 'portfolios', label: '업체 포트폴리오', path: '/odadmin/portfolios', icon: '▧' },
  { key: 'paid-applications', label: '유료업체 신청 관리', path: '/odadmin/paid-applications', icon: '₩' },
  { key: 'landing-customers', label: '랜딩 제작업체 관리', path: '/odadmin/landing-customers', icon: '▣' },
  { key: 'inquiries', label: '상담 신청 관리', path: '/odadmin/inquiries', icon: '✉', children: [{ key: 'toss-pos', label: '토스 POS 상담관리', path: '/odadmin/toss-pos' }] },
  { key: 'users', label: '회원 관리', path: '/odadmin/users', icon: '♙' },
  { key: 'categories', label: '메뉴관리', path: '/odadmin/categories', icon: '≡' },
  { key: 'boards', label: '게시판 관리', path: '/odadmin/boards', icon: '▤' },
  { key: 'portfolio-styles', label: '포트폴리오 스타일', path: '/odadmin/portfolio-styles', icon: '▦' },
  { key: 'settings', label: '환경설정', path: '/odadmin/settings', icon: '⚙' },
];

export function AdminApp({ section }: { section: string }) {
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [loading, setLoading] = useState(true);
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [registrationCategories, setRegistrationCategories] = useState<Category[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [businessForm, setBusinessForm] = useState<BusinessForm>(emptyBusiness);
  const [businessFormOriginal, setBusinessFormOriginal] = useState<BusinessForm>(emptyBusiness);
  const [businessModal, setBusinessModal] = useState<'create' | 'detail' | 'edit' | null>(null);
  const [businessDetail, setBusinessDetail] = useState<Business | null>(null);
  const [businessCard, setBusinessCard] = useState<BusinessCardRow | null>(null);
  const [businessRefresh, setBusinessRefresh] = useState(0);
  const [businessSaving, setBusinessSaving] = useState(false);
  const [businessOperationSaving, setBusinessOperationSaving] = useState(false);
  const [managedImages, setManagedImages] = useState<ManagedImage[]>([]);
  const [originalImageSignature, setOriginalImageSignature] = useState('[]');
  const [snsLinkInputs, setSnsLinkInputs] = useState(['']);
  const [originalSnsLinkInputs, setOriginalSnsLinkInputs] = useState(['']);
  const [managerOptions, setManagerOptions] = useState<ManagerOptions['available']>([]);
  const [managerCodes, setManagerCodes] = useState(['', '', '']);
  const [originalManagerCodes, setOriginalManagerCodes] = useState(['', '', '']);
  const [managerConflict, setManagerConflict] = useState(false);
  const [message, setMessage] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({ inquiries: section === 'toss-pos' });
  useEffect(() => { for (const item of adminMenus) if (item.children?.some(child => child.key === section)) setExpandedMenus(current => ({ ...current, [item.key]: true })); }, [section]);
  useEffect(() => {
    if (!businessModal) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeBusinessModal();
      if (event.key !== 'Tab') return;
      const controls = [...document.querySelectorAll<HTMLElement>('.admin-business-modal button:not(:disabled), .admin-business-modal input:not(:disabled), .admin-business-modal select:not(:disabled), .admin-business-modal textarea:not(:disabled), .admin-business-modal a[href]')];
      if (!controls.length) return;
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1)?.focus(); }
      else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0].focus(); }
    };
    window.addEventListener('keydown', handleKey);
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', handleKey); };
  }, [businessModal, businessForm, businessFormOriginal, managerCodes, originalManagerCodes, businessSaving, businessOperationSaving]);
  useEffect(() => { if (businessModal) document.querySelector<HTMLElement>('.admin-business-modal-head button')?.focus(); }, [businessModal]);
  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [menuOpen]);

  const load = useCallback(async () => {
    const [categoryRows, businessRows, registrationRows] = await Promise.all([request<Category[]>('/admin/categories'), request<Business[]>('/admin/businesses'), request<Category[]>('/categories/registration')]);
    setCategories(categoryRows); setBusinesses(businessRows); setRegistrationCategories(registrationRows);
  }, []);
  useEffect(() => { request<Admin>('/admin/auth/me').then(async account => { setAdmin(account); await load(); }).catch(() => setAdmin(null)).finally(() => setLoading(false)); }, [load]);
  useEffect(() => {
    const syncSession = () => { void request<Admin>('/admin/auth/me').then(setAdmin).catch(() => setAdmin(null)); };
    window.addEventListener('focus', syncSession);
    return () => window.removeEventListener('focus', syncSession);
  }, []);

  async function login(event: FormEvent) {
    event.preventDefault(); setMessage('');
    try { const account = await request<Admin>('/admin/auth/login', 'POST', { loginId, password }); setAdmin(account); setPassword(''); await load(); }
    catch (error) { setMessage(error instanceof Error ? error.message : '로그인에 실패했습니다.'); }
  }
  async function logout() { await request('/admin/auth/logout', 'POST').catch(() => null); clearAdminListState(); setAdmin(null); setCategories([]); setBusinesses([]); }
  function hasBusinessChanges() {
    return imageSignature(managedImages) !== originalImageSignature || JSON.stringify(snsLinkInputs) !== JSON.stringify(originalSnsLinkInputs) || JSON.stringify(businessForm) !== JSON.stringify(businessFormOriginal) || JSON.stringify(managerCodes) !== JSON.stringify(originalManagerCodes);
  }
  function closeBusinessModal() {
    if (businessSaving || businessOperationSaving) return;
    if (businessModal !== 'detail' && hasBusinessChanges() && !window.confirm('저장하지 않은 업체 변경 사항을 버릴까요?')) return;
    setBusinessModal(null); setBusinessDetail(null); setBusinessCard(null); setManagedImages([]); setMessage('');
  }
  function createBusiness() { setBusinessForm({ ...emptyBusiness }); setBusinessFormOriginal({ ...emptyBusiness }); setSnsLinkInputs(['']); setOriginalSnsLinkInputs(['']); setManagedImages([]); setOriginalImageSignature('[]'); setBusinessDetail(null); setManagerCodes(['','','']); setOriginalManagerCodes(['','','']); setManagerConflict(false); setBusinessModal('create'); setMessage(''); }
  async function showBusiness(item: BusinessCardRow) {
    setMessage('');
    try { setBusinessDetail(await request<Business>(`/admin/businesses/${item.idx}`)); setBusinessCard(item); setBusinessModal('detail'); }
    catch (error) { setMessage(error instanceof Error ? error.message : '업체 상세 정보를 불러오지 못했습니다.'); }
  }
  async function editBusiness(idx: number) {
    setMessage('');
    try {
      const [item, accounts] = await Promise.all([request<Business>(`/admin/businesses/${idx}`), request<ManagerOptions>(`/admin/businesses/${idx}/manager-options`)]);
      const nextForm = { idx: item.idx, name: item.name, description: item.description ?? '', phone: item.phone ?? '', contactMobile: item.contactMobile ?? '', serviceRegions: listText(item.serviceRegions), keywords: listText(item.keywords), snsLinks: listText(item.snsLinks), email: item.email ?? '', websiteUrl: '', postcode: item.postcode ?? '', address: item.address ?? '', addressDetail: item.addressDetail ?? '', latitude: item.latitude ?? '', longitude: item.longitude ?? '', kakaoPlaceId: item.kakaoPlaceId ?? '', approvalStatus: item.approvalStatus, publicationStatus: item.publicationStatus, miniHomeEnabled: item.miniHomeEnabled ?? true, categoryIds: (item.categoryIds ?? []).map(Number), services: (item.services ?? []).join(', '), images: (item.images ?? []).map(image => `${image.role}|${image.url}|${image.altText}`).join('\n') };
      const savedSnsLinks = businessLinks(item.websiteUrl, item.snsLinks);
      setSnsLinkInputs(savedSnsLinks.length ? savedSnsLinks : ['']); setOriginalSnsLinkInputs(savedSnsLinks.length ? savedSnsLinks : ['']);
      const assigned = accounts.assigned.map(row => row.userCode);
      const selected = [...assigned.slice(0,3), ...Array(3).fill('')].slice(0,3);
      setBusinessForm(nextForm); setBusinessFormOriginal(nextForm); setBusinessDetail(item); setManagedImages((item.images ?? []).map(image => ({ url:image.url, preview:image.url, altText:image.altText, representative:image.role === 'representative' }))); setOriginalImageSignature(JSON.stringify((item.images ?? []).map(image => [image.url, image.role === 'representative']))); setManagerOptions(accounts.available); setManagerCodes(selected); setOriginalManagerCodes(selected); setManagerConflict(assigned.length > 3 || accounts.assigned.some(row => !row.eligible)); setBusinessModal('edit');
    } catch (error) { setMessage(error instanceof Error ? error.message : '업체를 불러오지 못했습니다.'); }
  }
  async function changeBusinessOperation(action: 'suspend' | 'reactivate') {
    if (businessSaving || businessOperationSaving || businessModal !== 'edit' || !businessDetail) return;
    const next = action === 'suspend' ? '운영 중지' : '재활성화';
    const pendingChanges = hasBusinessChanges() ? '\n저장하지 않은 수정 내용은 적용되지 않습니다.' : '';
    if (!window.confirm(`${businessDetail.name} 업체를 ${next}하시겠습니까?${pendingChanges}`)) return;
    setBusinessOperationSaving(true); setMessage('');
    try {
      await request(`/admin/businesses/${businessDetail.idx}/${action}`, 'POST');
      setBusinessModal(null); setBusinessDetail(null); setManagedImages([]);
      setBusinessRefresh(value => value + 1);
      void request<Business[]>('/admin/businesses').then(setBusinesses).catch(() => undefined);
      window.alert(action === 'suspend' ? '업체 운영을 중지하고 공개 상태를 비공개로 변경했습니다.' : '업체 운영을 재활성화했습니다. 공개 상태는 비공개로 유지됩니다.');
    } catch (error) { setMessage(error instanceof Error ? error.message : '운영 상태를 변경하지 못했습니다.'); }
    finally { setBusinessOperationSaving(false); }
  }
  async function saveBusiness(event: FormEvent) {
    event.preventDefault(); if (businessSaving || businessOperationSaving) return;
    if (businessModal === 'edit' && managerConflict) { setMessage('기존 관리 계정 연결에 충돌이 있습니다. 계정 승인 상태와 연결 수를 먼저 확인해 주세요.'); return; }
    const selectedManagers = managerCodes.filter(Boolean);
    if (new Set(selectedManagers).size !== selectedManagers.length) { setMessage('같은 관리 계정을 중복 선택할 수 없습니다.'); return; }
    const invalidSnsIndex = snsLinkInputs.findIndex(link => { if (!link.trim()) return false; try { const url = new URL(link.trim()); return !['http:', 'https:'].includes(url.protocol) || Boolean(url.username || url.password); } catch { return true; } });
    if (invalidSnsIndex !== -1) { setMessage('SNS 링크는 http:// 또는 https:// 주소로 입력해 주세요.'); document.querySelector<HTMLInputElement>(`[data-sns-index="${invalidSnsIndex}"]`)?.focus(); return; }
    setMessage(''); setBusinessSaving(true);
    if (managedImages.length > 5) { setMessage('이미지는 최대 5장까지 등록할 수 있습니다.'); setBusinessSaving(false); return; }
    const images = businessForm.images.split('\n').map(line => line.trim()).filter(Boolean).map((line, displayOrder) => { const [role, url, altText] = line.split('|'); return { role, url, altText, displayOrder }; });
    const payload = { ...businessForm, miniHomeEnabled: businessModal === 'edit' ? businessForm.miniHomeEnabled : undefined, services: businessForm.services.split(',').map(value => value.trim()).filter(Boolean), serviceRegions: businessForm.serviceRegions.split(',').map(value => value.trim()).filter(Boolean), keywords: businessForm.keywords.split(',').map(value => value.trim()).filter(Boolean), snsLinks: snsLinkInputs.map(value => value.trim()).filter(Boolean), images };
    try {
      const saved = await request<Business>(businessForm.idx ? `/admin/businesses/${businessForm.idx}` : '/admin/businesses', businessForm.idx ? 'PUT' : 'POST', payload);
      if (payload.miniHomeEnabled !== undefined && saved.miniHomeEnabled !== payload.miniHomeEnabled) {
        throw new Error('업체 정보는 저장됐지만 미니홈 공개 상태를 확인하지 못했습니다. API 서버가 미니홈 저장을 지원하는 버전인지 확인해 주세요.');
      }
      setBusinessForm(value => ({ ...value, idx:saved.idx }));
      setBusinessFormOriginal({ ...businessForm, idx:saved.idx });
      setOriginalSnsLinkInputs([...snsLinkInputs]);
      if (businessModal === 'edit') {
        try { await request(`/admin/businesses/${saved.idx}/manager-accounts`, 'PUT', { userCodes:selectedManagers }); setOriginalManagerCodes([...managerCodes]); }
        catch (error) { throw new Error(`업체 정보는 저장됐지만 관리 계정을 저장하지 못했습니다. ${error instanceof Error ? error.message : ''}`); }
      }
      if (imageSignature(managedImages) !== originalImageSignature) {
        const upload = new FormData();
        upload.append('existing', JSON.stringify(managedImages.filter(image => image.url).map(image => image.url)));
        const selected = managedImages.find(image => image.representative);
        const newImages = managedImages.filter(image => image.file);
        upload.append('representative', selected?.url ?? (selected?.file ? `new:${newImages.indexOf(selected)}` : ''));
        for (const image of newImages) upload.append('images', image.file!);
        const response = await fetch(`${api}/admin/businesses/${saved.idx}/images`, { method:'PUT', credentials:'include', body:upload });
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          setBusinessForm(value => ({ ...value, idx:saved.idx })); setBusinessModal('edit'); setBusinessRefresh(value => value + 1);
          throw new Error(`업체 정보는 저장됐지만 이미지를 저장하지 못했습니다. ${typeof result?.message === 'string' ? result.message : '이미지를 확인해 주세요.'}`);
        }
      }
      setBusinessForm(emptyBusiness); setBusinessFormOriginal(emptyBusiness); setSnsLinkInputs(['']); setOriginalSnsLinkInputs(['']); setManagedImages([]); setBusinessModal(null); setBusinessRefresh(value => value + 1); void request<Business[]>('/admin/businesses').then(setBusinesses).catch(() => undefined); window.alert('업체를 저장했습니다.');
    }
    catch (error) { setMessage(error instanceof Error ? error.message : '저장에 실패했습니다.'); }
    finally { setBusinessSaving(false); }
  }

  if (loading) return null;
  if (!admin) return <main className="admin-page admin-login-page"><section className="admin-login"><h1>관리자 로그인</h1><form onSubmit={login} className="admin-form"><label>아이디<input type="text" autoComplete="username" required minLength={4} maxLength={40} value={loginId} onChange={event => setLoginId(event.target.value)} /></label><label>비밀번호<input type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></label><button type="submit" className="admin-primary">로그인</button></form>{message && <p className="admin-message" role="alert">{message}</p>}</section></main>;

  return <div className="admin-shell"><aside className={`admin-sidebar ${menuOpen ? 'is-open' : ''}`}><Link className="admin-brand" href="/odadmin" onClick={() => setMenuOpen(false)}>오픈다모아 <small>관리자</small></Link><nav className="admin-nav" aria-label="관리자 메뉴">{adminMenus.map(item => <div key={item.path} className="admin-nav-group">
  <div className="admin-nav-parent">{item.children?.length ? <button type="button" className={section === item.key ? 'is-active' : ''} aria-expanded={!!expandedMenus[item.key]} aria-controls={`admin-submenu-${item.key}`} onClick={() => setExpandedMenus(current => ({ ...current, [item.key]: !current[item.key] }))}><span aria-hidden="true">{item.icon}</span><span className="admin-nav-label">{item.label}</span><svg className="admin-nav-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></button> : <Link href={item.path} className={section === item.key ? 'is-active' : ''} onClick={() => setMenuOpen(false)}><span aria-hidden="true">{item.icon}</span>{item.label}</Link>}</div>
  {item.children && <div id={`admin-submenu-${item.key}`} className={`admin-nav-children ${expandedMenus[item.key] ? 'is-expanded' : ''}`} inert={!expandedMenus[item.key]}>{item.children.map(child => <Link key={child.path} href={child.path} className={section === child.key ? 'is-active' : ''} onClick={() => setMenuOpen(false)}>{child.label}</Link>)}</div>}
</div>)}</nav></aside>
    {menuOpen && <button className="admin-backdrop" type="button" aria-label="메뉴 닫기" onClick={() => setMenuOpen(false)} />}
    <div className="admin-workspace"><header className="admin-topbar"><button className="admin-menu-toggle" type="button" aria-label="관리자 메뉴" aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)}>☰</button><h1>{adminMenus.find(item => item.key === section)?.label}</h1><div className="admin-account"><span>{admin.displayName} ({admin.loginId})</span><a className="admin-home-link" href="/" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" /></svg>홈</a><button className="admin-logout-button" type="button" onClick={logout}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M14 16l4-4-4-4m4 4H9" /></svg>로그아웃</button></div></header><main className="admin-page">
    {message && <p className="admin-message" role="status">{message}</p>}
    {section === 'dashboard' ? <AdminDashboard /> : section === 'landing-customers' ? <AdminLandingCustomers /> : section === 'categories' || section === 'businesses' || section === 'boards' ? (
section === 'categories' ? <AdminNavigation /> : section === 'boards' ? <AdminBoards /> :
      <AdminBusinessCards categories={categories} refreshKey={businessRefresh} onCreate={createBusiness} onEdit={editBusiness} />
    ) : section === 'users' ? <AdminMembers /> : section === 'toss-pos' ? <AdminTossPosLeads /> : section === 'settings' ? <AdminSettings><AdminPaidSettings /></AdminSettings> : section === 'paid-applications' ? <AdminPaidApplications /> : section === 'partner-applications' ? <AdminPartnerApplications businesses={businesses} categories={categories} /> : section === 'applications' ? <AdminBusinessApplications categories={categories} /> : section === 'portfolios' ? <AdminPortfolioCards businesses={businesses} /> : section === 'portfolio-styles' ? <AdminPortfolioStyles /> : <section className="admin-placeholder"><h2>{adminMenus.find(item => item.key === section)?.label}</h2><p>준비 중</p></section>}
    {section === 'businesses' && businessModal && <div className="admin-business-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) closeBusinessModal(); }}><section className="admin-business-modal" role="dialog" aria-modal="true" aria-label={businessModal === 'create' ? '업체 등록' : businessModal === 'edit' ? '업체 수정' : '업체 상세보기'}><header className="admin-business-modal-head"><h2>{businessModal === 'create' ? '업체 등록' : businessModal === 'edit' ? '업체 수정' : '업체 상세보기'}</h2><button type="button" aria-label="닫기" onClick={closeBusinessModal}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" /></svg></button></header><div className="admin-business-modal-content">{message && <p className="admin-message" role="alert">{message}</p>}{businessModal === 'detail' && businessDetail && businessCard && <div className="admin-business-detail"><BusinessImage url={businessCard.representativeImageUrl?.startsWith('/business-images/') ? `${api}/admin/businesses/${businessCard.idx}/image` : safeImageUrl(businessCard.representativeImageUrl)} alt={businessDetail.name} className="admin-business-detail-image" /><h3>{businessDetail.name}</h3><p>{businessDetail.description || '소개 없음'}</p><dl><dt>카테고리</dt><dd>{businessCard.categoryNames || (businessCard.registrationSource === 'legacy' ? categories.find(category => category.code === 'signs')?.name : null) || '미지정'}</dd><dt>주소</dt><dd>{[businessDetail.postcode,businessDetail.address,businessDetail.addressDetail].filter(Boolean).join(' ') || '미등록'}</dd><dt>전화</dt><dd>{businessDetail.phone || '미등록'}</dd><dt>등록일</dt><dd>{new Date(businessCard.createdAt).toLocaleDateString('ko-KR')}</dd><dt>승인 / 공개</dt><dd>{({ pending:'대기', approved:'승인', rejected:'반려' } as Record<string,string>)[businessDetail.approvalStatus] ?? businessDetail.approvalStatus} / {businessDetail.publicationStatus === 'published' ? '공개' : '비공개'}</dd><dt>담당자 휴대전화</dt><dd>{businessDetail.contactMobile || '미등록'}</dd><dt>이메일</dt><dd>{businessDetail.email || '미등록'}</dd><dt>웹사이트</dt><dd>{businessDetail.websiteUrl || '미등록'}</dd><dt>서비스</dt><dd>{businessDetail.services?.join(', ') || '미등록'}</dd><dt>서비스지역</dt><dd>{listText(businessDetail.serviceRegions) || '미등록'}</dd><dt>키워드</dt><dd>{listText(businessDetail.keywords) || '미등록'}</dd><dt>운영 상태</dt><dd>{({ active:'운영 중', suspended:'운영 중지', deleted:'삭제됨' } as Record<string,string>)[businessDetail.operationalStatus] ?? businessDetail.operationalStatus}</dd><dt>상세 조회</dt><dd>{Number(businessCard.detailViewCount).toLocaleString('ko-KR')}</dd><dt>미니홈 조회</dt><dd>{Number(businessCard.minihomeViewCount).toLocaleString('ko-KR')}</dd><dt>전화 클릭</dt><dd>{Number(businessCard.phoneClickCount).toLocaleString('ko-KR')}</dd></dl><button type="button" className="admin-primary" onClick={() => editBusiness(businessDetail.idx)}>수정</button></div>}{businessModal !== 'detail' && <form onSubmit={saveBusiness} className="admin-form"><label className="admin-business-category-select"><span>카테고리 <RequiredMark /></span><select required value={businessForm.categoryIds[0] ?? ""} onChange={event => setBusinessForm({ ...businessForm, categoryIds:event.target.value ? [Number(event.target.value)] : [] })}><option value="">선택해 주세요</option>{(businessModal === 'create' ? registrationCategories : categories.filter(item => item.statusCode === "active" || businessForm.categoryIds.includes(item.idx))).map(item => <option key={item.idx} value={item.idx}>{item.name}</option>)}</select>{businessForm.categoryIds.length > 1 && <small>기존 추가 카테고리 {businessForm.categoryIds.length - 1}개는 선택을 변경하지 않으면 유지됩니다.</small>}</label><label><span>업체명 <RequiredMark /></span><input required maxLength={150} value={businessForm.name} onChange={event => setBusinessForm({ ...businessForm, name: event.target.value })} /></label><label>업체소개<textarea value={businessForm.description} onChange={event => setBusinessForm({ ...businessForm, description: event.target.value })} /></label><div className="admin-field-grid"><label><span>전화번호 {businessModal === 'create' && <RequiredMark />}</span><input type="tel" required={businessModal === 'create'} value={businessForm.phone} onChange={event => setBusinessForm({ ...businessForm, phone: event.target.value })} /></label><label>담당자 휴대전화<input value={businessForm.contactMobile} onChange={event => setBusinessForm({ ...businessForm, contactMobile: event.target.value })} /></label><label>이메일<input value={businessForm.email} onChange={event => setBusinessForm({ ...businessForm, email: event.target.value })} /></label><AdminBusinessAddressFields form={businessForm} setForm={setBusinessForm} required={businessModal === 'create'} /></div><AdminBusinessExtraFields form={businessForm} setForm={setBusinessForm} snsLinks={snsLinkInputs} setSnsLinks={setSnsLinkInputs} /><AdminBusinessImages images={managedImages} onChange={setManagedImages} businessIdx={businessForm.idx} />{businessModal === 'edit' && <fieldset className="admin-business-managers"><legend>업체 관리 계정</legend>{managerConflict && <p role="alert" className="admin-message">기존 사업자회원 관리 계정이 3개를 초과하거나 승인 상태를 확인할 수 없습니다. 기존 연결을 먼저 확인해 주세요.</p>}<div className="admin-business-manager-grid">{[0,1,2].map(index => <label key={index}>관리 계정 {index + 1}<select value={managerCodes[index]} disabled={managerConflict} onChange={event => { const code = event.target.value; if (code && managerCodes.some((value, position) => position !== index && value === code)) { setMessage('같은 관리 계정을 중복 선택할 수 없습니다.'); return; } const next = [...managerCodes]; next[index] = code; setManagerCodes(next); setMessage(''); }}><option value="">선택 안 함</option>{managerOptions.map(account => <option key={account.userCode} value={account.userCode} disabled={managerCodes.some((value, position) => position !== index && value === account.userCode)}>{account.loginId} ({account.displayName})</option>)}</select></label>)}</div></fieldset>}<div className={businessModal === 'edit' ? 'admin-field-grid admin-business-status-grid' : 'admin-field-grid'}><label>승인 상태<select value={businessForm.approvalStatus} onChange={event => setBusinessForm({ ...businessForm, approvalStatus: event.target.value })}><option value="pending">대기</option><option value="approved">승인</option><option value="rejected">거절</option></select></label><label>공개 상태<select value={businessForm.publicationStatus} onChange={event => setBusinessForm({ ...businessForm, publicationStatus: event.target.value })}><option value="hidden">비공개</option><option value="published">공개</option></select></label>{businessModal === 'edit' && <label>미니홈<select value={businessForm.miniHomeEnabled ? 'published' : 'hidden'} onChange={event => setBusinessForm({ ...businessForm, miniHomeEnabled: event.target.value === 'published' })}><option value="hidden">비공개</option><option value="published">공개</option></select></label>}</div>{businessModal === 'edit' && businessDetail && (businessDetail.operationalStatus === 'active' || businessDetail.operationalStatus === 'suspended') && <div className="admin-business-operation"><span>운영 상태: {businessDetail.operationalStatus === 'active' ? '운영 중' : '운영 중지'}</span><button type="button" disabled={businessSaving || businessOperationSaving} onClick={() => void changeBusinessOperation(businessDetail.operationalStatus === 'active' ? 'suspend' : 'reactivate')}>{businessOperationSaving ? '처리 중…' : businessDetail.operationalStatus === 'active' ? '운영 중지' : '재활성화'}</button></div>}<div className="admin-form-actions"><button type="submit" className="admin-primary" disabled={businessSaving || businessOperationSaving}>{businessSaving ? '저장 중…' : '저장'}</button><button type="button" onClick={closeBusinessModal}>취소</button></div></form>}</div></section></div>}
  </main></div></div>;
}
