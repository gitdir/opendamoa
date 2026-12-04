'use client';

import { Suspense, useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { BusinessProfileForm } from '../../../components/BusinessProfileForm';
import { PartnerBusinessCards, type ManagedBusiness, type Registration } from '../partner/PartnerBusinessCards';
import { PaidBusinessModal } from '../partner/PaidBusinessModal';
import { PortfolioManagement } from './PortfolioManagement';
import { SignupEmailVerification } from '../../../components/SignupEmailVerification';
import './mypage.css';
import { PublicLoadingOverlay } from '../../../components/PublicLoadingOverlay';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Section = 'profile' | 'security' | 'social' | 'businesses' | 'portfolio' | 'applications' | 'withdrawal';
const tabToSection: Record<string, Section> = {
  profile: 'profile', security: 'security', social: 'social', business: 'businesses',
  partner: 'applications', portfolio:'portfolio', withdraw: 'withdrawal',
};
const sectionToTab: Record<Section, string> = {
  profile: 'profile', security: 'security', social: 'social', businesses: 'business',
  applications: 'partner', portfolio:'portfolio', withdrawal: 'withdraw',
};
type Profile = { loginId: string | null; displayName: string; email: string | null; memberType: 'general' | 'business' | null; hasPassword: boolean; marketingAccepted: boolean; marketingAcceptedAt: string | null; marketingWithdrawnAt: string | null; marketingDocumentVersion: string | null };
type Application = { businessName: string; statusCode: string; createdAt: string };
type PartnerApplication = { idx: number; businessName: string; statusCode: string; rejectionReason: string | null; createdAt: string };
const menus: { key: Section; label: string; icon: string }[] = [
  { key: 'profile', label: '내 정보', icon: 'user' }, { key: 'security', label: '계정 보안', icon: 'lock' },
  { key: 'applications', label: '사업자 상태', icon: 'file' }, { key: 'social', label: '소셜 계정 관리', icon: 'link' },
  { key: 'businesses', label: '내 업체 관리', icon: 'store' }, { key:'portfolio',label:'포트폴리오 관리',icon:'file' }, { key: 'withdrawal', label: '회원 탈퇴', icon: 'exit' },
];
function Icon({ name }: { name: string }) {
  const path: Record<string, React.ReactNode> = {
    user: <><circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-4 3-6 7-6s7 2 7 6"/></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>,
    link: <><path d="M9 15l6-6M8 11H6a4 4 0 0 0 0 8h4a4 4 0 0 0 4-4M16 13h2a4 4 0 0 0 0-8h-4a4 4 0 0 0-4 4"/></>,
    store: <><path d="M3 10l2-6h14l2 6M4 10v10h16V10M3 10c0 3 4 3 5 0 1 3 7 3 8 0 1 3 5 3 5 0M10 20v-6h4v6"/></>,
    file: <><path d="M6 3h9l4 4v14H6zM15 3v5h4M9 12h7M9 16h7"/></>,
    exit: <><path d="M10 4H5v16h5M15 8l4 4-4 4M8 12h11"/></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{path[name]}</svg>;
}
async function readJson<T>(path: string): Promise<T> {
  const response = await fetch(`${api}${path}`, { credentials: 'include', cache: 'no-store' });
  if (!response.ok) throw new Error(response.status === 401 ? 'unauthorized' : '정보를 불러오지 못했습니다.');
  return response.json() as Promise<T>;
}
async function writeJson<T>(path: string, method: 'PUT' | 'POST', body: object): Promise<T> {
  const response = await fetch(`${api}${path}`, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!response.ok) {
    const result = await response.json().catch(() => null) as { message?: string } | null;
    throw new Error(typeof result?.message === 'string' ? result.message : '요청을 처리하지 못했습니다.');
  }
  return response.json() as Promise<T>;
}

function MyPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [profile, setProfile] = useState<Profile | null>(null);
  const requestedTab = searchParams.get('tab') ?? 'profile';
  const requestedSection = Object.prototype.hasOwnProperty.call(tabToSection, requestedTab) ? tabToSection[requestedTab] : 'profile';
  const businessCreate = requestedSection === 'businesses' && searchParams.get('action') === 'create';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [businesses, setBusinesses] = useState<ManagedBusiness[] | null>(null);
  const canManageBusiness = profile?.memberType === 'business' || (businesses?.length ?? 0) > 0;
  const section = profile?.memberType === 'general' && (((requestedSection === 'businesses' && !businessCreate || requestedSection === 'portfolio') && !canManageBusiness && businesses !== null) || requestedSection === 'applications')
    ? 'profile' : profile?.memberType === 'business' && ((requestedSection === 'social') || (requestedSection === 'portfolio' && businesses !== null && businesses.length===0)) ? 'profile' : requestedSection;
  const [paidCode, setPaidCode] = useState('');
  const [registrationRows, setRegistrationRows] = useState<Registration[] | null>(null);
  const [editingCode, setEditingCode] = useState('');
  const editFromUrl = requestedTab === 'business' && searchParams.get('action') === 'edit';
  const requestedBusinessCode = searchParams.get('business') ?? '';
  const activeEditingCode = editFromUrl ? (businesses?.some(item => item.businessCode === requestedBusinessCode) ? requestedBusinessCode : '') : editingCode;
  const [savingVisibilityCode, setSavingVisibilityCode] = useState('');
  const [applications, setApplications] = useState<Application[] | null>(null);
  const [partnerApplication, setPartnerApplication] = useState<PartnerApplication | null>(null);
  const [connections, setConnections] = useState<string[] | null>(null);
  const [providers, setProviders] = useState({ kakao: false, naver: false });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pendingMarketing, setPendingMarketing] = useState<boolean | null>(null);
  const [marketingError, setMarketingError] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    let alive = true;
    void readJson<Profile>('/account/auth/profile').then(value => {
      if (!alive) return;
      setProfile(value); setName(value.displayName); setEmail(value.email ?? ''); setLoading(false);
      void Promise.allSettled([
        readJson<ManagedBusiness[]>('/partner/businesses').then(v => { if (alive) setBusinesses(v); }).catch(() => { if (alive) { setBusinesses([]); setError('관리 업체를 불러오지 못했습니다.'); } }),
        value.memberType === 'business' ? readJson<Registration[]>('/partner/registrations').then(v => { if (alive) setRegistrationRows(v); }).catch(() => { if (alive) { setRegistrationRows([]); setError('업체 신청 내역을 불러오지 못했습니다.'); } }) : Promise.resolve(),
        readJson<Application[]>('/account/auth/applications').then(v => { if (alive) setApplications(v); }),
        readJson<string[]>('/account/auth/social-connections').then(v => { if (alive) setConnections(v); }),
        fetch(`${api}/account/social/providers`).then(r => r.ok ? r.json() : null).then(v => { if (alive && v) setProviders(v); }),
        value.memberType === 'business' ? readJson<PartnerApplication | null>('/account/business-application').then(v => { if (alive) setPartnerApplication(v); }) : Promise.resolve(),
      ]);
    }).catch(async cause => {
      if (!alive) return;
      if (cause instanceof Error && cause.message === 'unauthorized') {
        try {
          const response = await fetch(`${api}/account/auth/me`, { credentials:'include', cache:'no-store' });
          if (!alive) return;
          if (response.status === 401) router.replace(`/login?returnTo=${encodeURIComponent(window.location.pathname + window.location.search)}`);
          else if (response.ok && (await response.json() as { roleCode?: string }).roleCode === 'admin') router.replace('/odadmin/businesses');
          else { setError('마이페이지 접근 권한을 확인할 수 없습니다.'); setLoading(false); }
        } catch { if (alive) { setError('로그인 상태를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.'); setLoading(false); } }
      } else { setError('회원정보를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.'); setLoading(false); }
    });
    return () => { alive = false; };
  }, [router]);

  function select(next: Section) {
    // 목록 메뉴는 현재 생성·수정 쿼리를 이어받지 않아 같은 탭을 다시 눌러도 목록으로 돌아간다.
    const toList = next === 'businesses' || next === 'portfolio';
    const query = toList ? new URLSearchParams() : new URLSearchParams(searchParams.toString());
    query.set('tab', sectionToTab[next]);
    if (toList) setEditingCode('');
    router.push(`/mypage?${query.toString()}`, { scroll: false });
    setMessage(''); setError(''); window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  async function refreshManaged() {
    const [managed, applications] = await Promise.all([readJson<ManagedBusiness[]>('/partner/businesses'), profile?.memberType === 'business' ? readJson<Registration[]>('/partner/registrations') : Promise.resolve([])]);
    setBusinesses(managed); setRegistrationRows(applications);
  }
  async function togglePublication(item: ManagedBusiness) {
    if (savingVisibilityCode) return;
    const status = item.publicationStatus === 'published' ? 'hidden' : 'published';
    if (!window.confirm(`${item.name} 업체를 ${status === 'published' ? '노출' : '비노출'}하시겠습니까?`)) return;
    setSavingVisibilityCode(item.businessCode); setError(''); setMessage('');
    try {
      await writeJson(`/partner/businesses/${item.businessCode}/publication`, 'PUT', { publicationStatus:status });
      await refreshManaged();
      window.alert(`업체가 ${status === 'published' ? '노출' : '비노출'} 상태로 변경되었습니다.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : '공개 상태를 변경하지 못했습니다.'); }
    finally { setSavingVisibilityCode(''); }
  }
  async function saveProfile(event: FormEvent) {
    event.preventDefault(); if (saving || !profile) return;
    if (email.trim().toLowerCase() !== (profile.email ?? '') && email.trim() && !emailVerified) { setError('이메일 인증을 완료해 주세요.'); return; }
    setSaving(true); setMessage(''); setError('');
    try { const next = await writeJson<Profile>('/account/auth/profile', 'PUT', { displayName: name, email }); setProfile(next); setName(next.displayName); setEmail(next.email ?? ''); setEmailVerified(false); window.alert('변경사항을 저장했습니다.'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '저장에 실패했습니다.'); }
    finally { setSaving(false); }
  }
  async function updateMarketingConsent(accepted: boolean) {
    if (saving || !profile || accepted === profile.marketingAccepted) return;
    setSaving(true);
    setPendingMarketing(accepted);
    setMarketingError('');
    try {
      const state = await writeJson<{ accepted: boolean; acceptedAt: string | null; withdrawnAt: string | null; documentVersion: string | null }>('/account/auth/marketing-consent', 'PUT', { accepted });
      setProfile(current => current ? { ...current, marketingAccepted: state.accepted, marketingAcceptedAt: state.acceptedAt, marketingWithdrawnAt: state.withdrawnAt, marketingDocumentVersion: state.documentVersion } : current);
    } catch (cause) { setMarketingError(cause instanceof Error ? cause.message : '마케팅 수신 동의를 변경하지 못했습니다.'); }
    finally { setPendingMarketing(null); setSaving(false); }
  }
  async function changePassword(event: FormEvent) {
    event.preventDefault(); if (saving) return;
    if (newPassword.length < 8 || newPassword.length > 20 || newPassword !== confirmPassword) { setError('새 비밀번호는 8~20자이며 확인 값과 일치해야 합니다.'); return; }
    setSaving(true); setMessage(''); setError('');
    try { await writeJson('/account/auth/password', 'POST', { currentPassword, newPassword, confirmPassword }); setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); window.alert('비밀번호를 변경했습니다.'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '비밀번호 변경에 실패했습니다.'); }
    finally { setSaving(false); }
  }

  return <main className="mypage">
    <header className="mypage-heading"><h1>마이페이지</h1><p>내 계정 정보와 사업자회원 승인 현황, 업체 관리 정보를 확인할 수 있습니다.</p></header>
    {loading && <PublicLoadingOverlay />}
    {loading ? <p className="mypage-state" role="status">회원정보를 불러오는 중입니다.</p> : !profile ? <p className="mypage-state" role="alert">{error}</p> : <div className="mypage-layout">
      <aside className="mypage-sidebar">
        <div className="mypage-member"><span className="mypage-avatar"><Icon name="user" /></span><strong>{profile.displayName}</strong><span>{profile.memberType === 'business' ? '사업자회원' : '일반회원'} · 반갑습니다!</span></div>
        <nav className="mypage-menu" aria-label="마이페이지 메뉴">{menus.filter(item => profile.memberType === 'business' ? item.key !== 'social' && (item.key !== 'portfolio' || (businesses?.length ?? 0)>0) : item.key !== 'applications' && (!['businesses','portfolio'].includes(item.key) || profile.memberType===null || (businessCreate && item.key === 'businesses') || (businesses?.length ?? 0)>0)).map(item => <button key={item.key} type="button" className={`mypage-menu-item${section === item.key ? ' is-active' : ''}${item.key === 'businesses' || item.key === 'withdrawal' ? ' has-divider' : ''}`} aria-current={section === item.key ? 'page' : undefined} onClick={() => select(item.key)}><Icon name={item.icon}/>{item.label}</button>)}</nav>
      </aside>
      <div className="mypage-content">
        <section className="mypage-card">
          {section !== 'portfolio' && !(section === 'businesses' && (businessCreate || !activeEditingCode)) && <h2>{section === 'applications' ? '사업자회원 신청 현황' : menus.find(item => item.key === section)?.label}</h2>}
          {section === 'profile' && <><p className="mypage-card-description">기본 회원정보를 확인하고 수정할 수 있습니다.</p><form className="mypage-form" onSubmit={saveProfile}>
            <label htmlFor="mypage-member-type">회원 유형</label><input id="mypage-member-type" value={profile.memberType === 'business' ? '사업자회원' : '일반회원'} readOnly aria-readonly="true" className="mypage-readonly"/><small>가입 후 회원 유형을 변경할 수 없습니다.</small>
            <label htmlFor="mypage-login-id">아이디</label><input id="mypage-login-id" value={profile.loginId ?? '소셜 로그인 전용'} readOnly aria-readonly="true" className="mypage-readonly"/><small>아이디는 변경할 수 없습니다.</small>
            <label htmlFor="mypage-name">닉네임 <b>*</b></label><input id="mypage-name" value={name} maxLength={100} required onChange={e => setName(e.target.value)}/>
            <SignupEmailVerification id="mypage-email" email={email} onEmailChange={setEmail} onVerifiedChange={setEmailVerified} purpose="general" optional={!profile.hasPassword && profile.memberType === 'general'} />
            <small>이메일을 변경하거나 추가할 때는 인증이 필요합니다.</small>
            <section className="mypage-marketing-consent" aria-labelledby="mypage-marketing-title">
              <h3 id="mypage-marketing-title">마케팅 정보 수신 동의 <span>선택</span></h3>
              <p>이벤트, 혜택 및 서비스 안내를 받아볼 수 있습니다.</p>
              <label className="mypage-marketing-checkbox">
                <input type="checkbox" checked={pendingMarketing ?? profile.marketingAccepted} disabled={saving}
                  aria-describedby="mypage-marketing-status" onChange={event => void updateMarketingConsent(event.target.checked)} />
                마케팅 정보 수신
              </label>
              {marketingError && <p className="mypage-marketing-error" role="alert">{marketingError}</p>}
              <p className="mypage-marketing-footer">동의 여부는 언제든 변경할 수 있습니다. <a href="/marketing-consent" target="_blank" rel="noopener noreferrer">동의 문서 보기</a></p>
            </section>
            <div className="mypage-form-actions"><button type="submit" className="mypage-primary" disabled={saving}>{saving ? '저장 중...' : '변경사항 저장'}</button><button type="button" className="mypage-secondary" disabled={saving} onClick={() => { setName(profile.displayName); setEmail(profile.email ?? ''); setEmailVerified(false); setError(''); setMessage(''); }}>취소</button></div>
          </form></>}
          {section === 'security' && (profile.hasPassword ? <><p className="mypage-card-description">현재 비밀번호를 확인한 뒤 변경할 수 있습니다.</p><form className="mypage-form" onSubmit={changePassword}>
            <label htmlFor="mypage-current-password">현재 비밀번호</label><input id="mypage-current-password" type="password" autoComplete="current-password" required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)}/>
            <label htmlFor="mypage-new-password">새 비밀번호</label><input id="mypage-new-password" type="password" autoComplete="new-password" minLength={8} maxLength={20} required value={newPassword} onChange={e => setNewPassword(e.target.value)}/><small>8~20자로 입력해주세요.</small>
            <label htmlFor="mypage-confirm-password">새 비밀번호 확인</label><input id="mypage-confirm-password" type="password" autoComplete="new-password" required value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)}/>
            <div className="mypage-form-actions"><button type="submit" className="mypage-primary" disabled={saving}>{saving ? '변경 중...' : '비밀번호 변경'}</button></div>
          </form></> : <p className="mypage-empty">소셜 로그인 전용 계정입니다. 안전한 비밀번호 설정 기능은 준비 중입니다.</p>)}
          {section === 'social' && <><p className="mypage-card-description">연결된 소셜 로그인 계정을 확인할 수 있습니다.</p>{connections === null ? <p className="mypage-empty">연결 상태를 불러오지 못했습니다.</p> : (['kakao', 'naver'] as const).map(provider => <div className="mypage-provider" key={provider}><div><strong>{provider === 'kakao' ? '카카오' : '네이버'}</strong><span>{connections.includes(provider) ? '연결됨' : '연결되지 않음'}</span></div>{connections.includes(provider) ? <button className="mypage-secondary" type="button" disabled title="안전한 연결 해제 기능 준비 중">연결 해제 준비 중</button> : providers[provider] ? <button className="mypage-secondary" type="button" onClick={() => window.location.assign(`${api}/account/social/${provider}/start`)}>연결하기</button> : <button className="mypage-secondary" type="button" disabled>준비 중</button>}</div>)}<p className="mypage-hint">연결 시 소셜 인증과 기존 계정 인증을 거쳐야 합니다. 이메일만으로 계정이 연결되지 않습니다.</p></>}
          {section === 'businesses' && (businessCreate ? <>
            <div className="mypage-business-create-heading"><h2>무료 업체 등록</h2><p>업체 정보를 입력하고 등록 신청을 진행할 수 있습니다.</p></div>
            <BusinessProfileForm registration embedded topActions onCancel={() => router.push('/mypage?tab=business', { scroll:false })} onSaved={() => { void refreshManaged().catch(() => setError('업체 목록을 다시 불러오지 못했습니다.')); router.push('/mypage?tab=business', { scroll:false }); }} />
          </> : activeEditingCode ? <BusinessProfileForm key={activeEditingCode} businessCode={activeEditingCode} embedded topActions onSaved={() => { setEditingCode(''); if (editFromUrl) router.push('/mypage?tab=business', { scroll:false }); void refreshManaged().catch(() => setError('업체 목록을 다시 불러오지 못했습니다.')); }} onCancel={() => { if (window.confirm('수정 중인 내용을 취소하시겠습니까?')) { setEditingCode(''); if (editFromUrl) router.push('/mypage?tab=business', { scroll:false }); } }} /> : <>
            <div className="mypage-business-list-heading"><div><h2>내 업체 관리</h2><p className="mypage-card-description">승인 대기·승인·반려된 업체 신청과 관리 권한이 연결된 업체를 확인할 수 있습니다.</p></div><button type="button" className="mypage-primary" onClick={() => router.push('/mypage?tab=business&action=create', { scroll:false })}>무료 업체 등록</button></div>
            {businesses === null || (profile.memberType === 'business' && registrationRows === null) ? <p className="mypage-empty">업체 정보를 불러오는 중입니다.</p> : businesses.length || registrationRows?.some(item => item.statusCode === 'pending' || item.statusCode === 'rejected') ? <PartnerBusinessCards businesses={businesses} registrations={registrationRows ?? []} savingCode={savingVisibilityCode} onToggle={item => void togglePublication(item)} onEdit={setEditingCode} onPaid={setPaidCode} /> : <p className="mypage-empty">관리 중인 업체와 등록 신청이 없습니다.</p>}<button type="button" className="mypage-text-action" onClick={() => select('applications')}>사업자 승인 현황 보기 →</button>
          </>)}
          {section === 'portfolio' && (businesses === null ? <p className="mypage-empty">업체 정보를 불러오는 중입니다.</p> : <PortfolioManagement businesses={businesses}/>)}
          {paidCode && <PaidBusinessModal code={paidCode} onClose={() => setPaidCode('')} onApplied={() => void refreshManaged()} />}
          {section === 'applications' && <><p className="mypage-card-description">사업자회원 가입 신청 및 승인 상태를 확인할 수 있습니다.</p>{partnerApplication ? <div className="mypage-empty"><strong>{profile.displayName}({profile.loginId})</strong> · {partnerApplication.statusCode === 'pending' ? '검토 중' : partnerApplication.statusCode === 'approved' ? '승인' : '반려'}{partnerApplication.rejectionReason && <p>반려 사유: {partnerApplication.rejectionReason}</p>}</div> : <p className="mypage-empty">사업자회원 신청 내역을 확인할 수 없습니다.</p>}{applications?.length ? <p className="mypage-hint">업체 등록 신청 내역 {applications.length}건</p> : null}{partnerApplication?.statusCode === 'approved' ? <p className="mypage-hint">{businesses === null ? '업체 연결 정보를 확인하는 중입니다.' : businesses.length > 0 ? '사업자회원 승인이 완료되었습니다. 연결된 업체는 내 업체 관리에서 관리할 수 있습니다.' : '사업자회원 승인이 완료되었습니다. 업체 관리 권한은 업체 연결 후 이용할 수 있습니다.'}</p> : partnerApplication?.statusCode === 'pending' ? <p className="mypage-hint">사업자회원 가입 신청을 검토 중입니다. 승인 결과를 기다려 주세요.</p> : partnerApplication?.statusCode === 'rejected' ? <p className="mypage-hint">사업자회원 가입 신청이 반려되었습니다. 반려 사유를 확인해 주세요.</p> : null}</>}
          {section === 'withdrawal' && <><p className="mypage-card-description">회원 탈퇴 시 계정 이용과 연결된 관리 권한에 영향이 있을 수 있습니다.</p><p className="mypage-empty">안전한 본인 확인과 업체 관리 권한 정리 절차를 준비 중입니다. 현재는 마이페이지에서 탈퇴할 수 없습니다.</p></>}
          {error && <p className="mypage-feedback is-error" role="alert">{error}</p>}{message && <p className="mypage-feedback" role="status">{message}</p>}
        </section>
        {section === 'profile' && <div className="mypage-shortcuts">{(profile.memberType === 'business' ? [['businesses','내 업체 관리','연결된 업체와 관리 권한을 확인하세요.','store'],['applications','사업자 승인 현황','사업자회원 승인 상태를 확인하세요.','file'],['security','계정 보안','비밀번호와 계정 보안을 관리하세요.','lock']] : [['security','계정 보안','비밀번호와 계정 보안을 관리하세요.','lock']] as string[][]).map(([key,title,description,icon]) => <div className="mypage-shortcut" key={key}><Icon name={icon}/><h3>{title}</h3><p>{description}</p><button type="button" onClick={() => select(key as Section)}>바로가기 →</button></div>)}</div>}
      </div>
    </div>}
  </main>;
}

export default function MyPage() {
  return <Suspense fallback={<main className="mypage"><p className="mypage-state" role="status">회원정보를 불러오는 중입니다.</p><PublicLoadingOverlay /></main>}><MyPageContent /></Suspense>;
}
