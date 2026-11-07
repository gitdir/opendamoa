'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import './mypage.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Section = 'profile' | 'security' | 'social' | 'businesses' | 'applications' | 'withdrawal';
type Profile = { loginId: string; displayName: string; email: string; memberType: 'general' | 'business'; hasPassword: boolean };
type Business = { businessCode: string; name: string; approvalStatus: string; publicationStatus: string; operationalStatus: string };
type Application = { businessName: string; statusCode: string; createdAt: string };
type PartnerApplication = { idx: number; businessName: string; statusCode: string; rejectionReason: string | null; createdAt: string };
const menus: { key: Section; label: string; icon: string }[] = [
  { key: 'profile', label: '내 정보', icon: 'user' }, { key: 'security', label: '계정 보안', icon: 'lock' },
  { key: 'social', label: '소셜 계정 관리', icon: 'link' }, { key: 'businesses', label: '내 업체 관리', icon: 'store' },
  { key: 'applications', label: '파트너 신청', icon: 'file' }, { key: 'withdrawal', label: '회원 탈퇴', icon: 'exit' },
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

export default function MyPage() {
  const router = useRouter();
  const [section, setSection] = useState<Section>('profile');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [businesses, setBusinesses] = useState<Business[] | null>(null);
  const [applications, setApplications] = useState<Application[] | null>(null);
  const [partnerApplication, setPartnerApplication] = useState<PartnerApplication | null>(null);
  const [connections, setConnections] = useState<string[] | null>(null);
  const [providers, setProviders] = useState({ kakao: false, naver: false });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    let alive = true;
    void readJson<Profile>('/account/auth/profile').then(value => {
      if (!alive) return;
      setProfile(value); setName(value.displayName); setEmail(value.email); setLoading(false);
      void Promise.allSettled([
        readJson<Business[]>('/account/auth/businesses').then(v => { if (alive) setBusinesses(v); }),
        readJson<Application[]>('/account/auth/applications').then(v => { if (alive) setApplications(v); }),
        readJson<string[]>('/account/auth/social-connections').then(v => { if (alive) setConnections(v); }),
        fetch(`${api}/account/social/providers`).then(r => r.ok ? r.json() : null).then(v => { if (alive && v) setProviders(v); }),
        value.memberType === 'business' ? readJson<PartnerApplication | null>('/account/business-application').then(v => { if (alive) setPartnerApplication(v); }) : Promise.resolve(),
      ]);
    }).catch(cause => {
      if (!alive) return;
      if (cause instanceof Error && cause.message === 'unauthorized') router.replace('/login?returnTo=%2Fmypage');
      else { setError('회원정보를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.'); setLoading(false); }
    });
    return () => { alive = false; };
  }, [router]);

  function select(next: Section) { setSection(next); setMessage(''); setError(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  async function saveProfile(event: FormEvent) {
    event.preventDefault(); if (saving || !profile) return;
    setSaving(true); setMessage(''); setError('');
    try { const next = await writeJson<Profile>('/account/auth/profile', 'PUT', { displayName: name, email }); setProfile(next); setName(next.displayName); setEmail(next.email); setMessage('변경사항을 저장했습니다.'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '저장에 실패했습니다.'); }
    finally { setSaving(false); }
  }
  async function changePassword(event: FormEvent) {
    event.preventDefault(); if (saving) return;
    if (newPassword.length < 8 || newPassword.length > 20 || newPassword !== confirmPassword) { setError('새 비밀번호는 8~20자이며 확인 값과 일치해야 합니다.'); return; }
    setSaving(true); setMessage(''); setError('');
    try { await writeJson('/account/auth/password', 'POST', { currentPassword, newPassword, confirmPassword }); setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); setMessage('비밀번호를 변경했습니다.'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '비밀번호 변경에 실패했습니다.'); }
    finally { setSaving(false); }
  }

  return <main className="mypage">
    <header className="mypage-heading"><h1>마이페이지</h1><p>내 계정 정보와 파트너 신청, 업체 관리 정보를 확인하고 관리할 수 있습니다.</p></header>
    {loading ? <p className="mypage-state" role="status">회원정보를 불러오는 중입니다.</p> : !profile ? <p className="mypage-state" role="alert">{error}</p> : <div className="mypage-layout">
      <aside className="mypage-sidebar">
        <div className="mypage-member"><span className="mypage-avatar"><Icon name="user" /></span><strong>{profile.displayName}</strong><span>{profile.memberType === 'business' ? '사업자회원' : '일반회원'} · 반갑습니다!</span></div>
        <nav className="mypage-menu" aria-label="마이페이지 메뉴">{menus.filter(item => profile.memberType === 'business' ? item.key !== 'social' : !['businesses', 'applications'].includes(item.key)).map(item => <button key={item.key} type="button" className={`mypage-menu-item${section === item.key ? ' is-active' : ''}${item.key === 'businesses' || item.key === 'withdrawal' ? ' has-divider' : ''}`} aria-current={section === item.key ? 'page' : undefined} onClick={() => select(item.key)}><Icon name={item.icon}/>{item.label}</button>)}</nav>
      </aside>
      <div className="mypage-content">
        <section className="mypage-card">
          <h2>{menus.find(item => item.key === section)?.label}</h2>
          {section === 'profile' && <><p className="mypage-card-description">기본 회원정보를 확인하고 수정할 수 있습니다.</p><form className="mypage-form" onSubmit={saveProfile}>
            <label htmlFor="mypage-member-type">회원 유형</label><input id="mypage-member-type" value={profile.memberType === 'business' ? '사업자회원' : '일반회원'} readOnly aria-readonly="true" className="mypage-readonly"/><small>가입 후 회원 유형을 변경할 수 없습니다.</small>
            <label htmlFor="mypage-login-id">아이디</label><input id="mypage-login-id" value={profile.loginId} readOnly aria-readonly="true" className="mypage-readonly"/><small>아이디는 변경할 수 없습니다.</small>
            <label htmlFor="mypage-name">닉네임 <b>*</b></label><input id="mypage-name" value={name} maxLength={100} required onChange={e => setName(e.target.value)}/>
            <label htmlFor="mypage-email">이메일 <b>*</b></label><input id="mypage-email" type="email" value={email} maxLength={255} required onChange={e => setEmail(e.target.value)}/>
            <div className="mypage-form-actions"><button type="submit" className="mypage-primary" disabled={saving}>{saving ? '저장 중...' : '변경사항 저장'}</button><button type="button" className="mypage-secondary" disabled={saving} onClick={() => { setName(profile.displayName); setEmail(profile.email); setError(''); setMessage(''); }}>취소</button></div>
          </form></>}
          {section === 'security' && (profile.hasPassword ? <><p className="mypage-card-description">현재 비밀번호를 확인한 뒤 변경할 수 있습니다.</p><form className="mypage-form" onSubmit={changePassword}>
            <label htmlFor="mypage-current-password">현재 비밀번호</label><input id="mypage-current-password" type="password" autoComplete="current-password" required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)}/>
            <label htmlFor="mypage-new-password">새 비밀번호</label><input id="mypage-new-password" type="password" autoComplete="new-password" minLength={8} maxLength={20} required value={newPassword} onChange={e => setNewPassword(e.target.value)}/><small>8~20자로 입력해주세요.</small>
            <label htmlFor="mypage-confirm-password">새 비밀번호 확인</label><input id="mypage-confirm-password" type="password" autoComplete="new-password" required value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)}/>
            <div className="mypage-form-actions"><button type="submit" className="mypage-primary" disabled={saving}>{saving ? '변경 중...' : '비밀번호 변경'}</button></div>
          </form></> : <p className="mypage-empty">소셜 로그인 전용 계정입니다. 안전한 비밀번호 설정 기능은 준비 중입니다.</p>)}
          {section === 'social' && <><p className="mypage-card-description">연결된 소셜 로그인 계정을 확인할 수 있습니다.</p>{connections === null ? <p className="mypage-empty">연결 상태를 불러오지 못했습니다.</p> : (['kakao', 'naver'] as const).map(provider => <div className="mypage-provider" key={provider}><div><strong>{provider === 'kakao' ? '카카오' : '네이버'}</strong><span>{connections.includes(provider) ? '연결됨' : '연결되지 않음'}</span></div>{connections.includes(provider) ? <button className="mypage-secondary" type="button" disabled title="안전한 연결 해제 기능 준비 중">연결 해제 준비 중</button> : providers[provider] ? <button className="mypage-secondary" type="button" onClick={() => window.location.assign(`${api}/account/social/${provider}/start`)}>연결하기</button> : <button className="mypage-secondary" type="button" disabled>준비 중</button>}</div>)}<p className="mypage-hint">연결 시 소셜 인증과 기존 계정 인증을 거쳐야 합니다. 이메일만으로 계정이 연결되지 않습니다.</p></>}
          {section === 'businesses' && <><p className="mypage-card-description">관리 권한이 연결된 업체만 표시됩니다.</p>{businesses === null ? <p className="mypage-empty">업체 정보를 불러오지 못했습니다.</p> : businesses.length ? <ul className="mypage-business-list">{businesses.map(b => <li key={b.businessCode}><div><strong>{b.name}</strong><span>승인 {b.approvalStatus} · 공개 {b.publicationStatus}</span></div><a className="mypage-secondary" href="/partner">관리하기</a></li>)}</ul> : <p className="mypage-empty">관리 중인 업체가 없습니다.</p>}<button type="button" className="mypage-text-action" onClick={() => select('applications')}>파트너 신청 안내 보기 →</button></>}
          {section === 'applications' && <><p className="mypage-card-description">사업자회원 신청 상태를 확인할 수 있습니다.</p>{partnerApplication ? <div className="mypage-empty"><strong>{partnerApplication.businessName}</strong> · {partnerApplication.statusCode === 'pending' ? '검토 중' : partnerApplication.statusCode === 'approved' ? '승인' : '반려'}{partnerApplication.rejectionReason && <p>반려 사유: {partnerApplication.rejectionReason}</p>}</div> : <p className="mypage-empty">사업자회원 신청 내역을 확인할 수 없습니다.</p>}{applications?.length ? <p className="mypage-hint">기존 업체 신청 내역 {applications.length}건</p> : null}<p className="mypage-hint">승인과 업체 연결 전에는 관리 권한이 부여되지 않습니다.</p></>}
          {section === 'withdrawal' && <><p className="mypage-card-description">회원 탈퇴 시 계정 이용과 연결된 관리 권한에 영향이 있을 수 있습니다.</p><p className="mypage-empty">안전한 본인 확인과 업체 관리 권한 정리 절차를 준비 중입니다. 현재는 마이페이지에서 탈퇴할 수 없습니다.</p></>}
          {error && <p className="mypage-feedback is-error" role="alert">{error}</p>}{message && <p className="mypage-feedback" role="status">{message}</p>}
        </section>
        {section === 'profile' && <div className="mypage-shortcuts">{(profile.memberType === 'business' ? [['businesses','내 업체 관리','연결된 업체와 관리 권한을 확인하세요.','store'],['applications','사업자 신청','실제 심사 상태를 확인하세요.','file'],['security','계정 보안','비밀번호와 계정 보안을 관리하세요.','lock']] : [['security','계정 보안','비밀번호와 계정 보안을 관리하세요.','lock']] as string[][]).map(([key,title,description,icon]) => <div className="mypage-shortcut" key={key}><Icon name={icon}/><h3>{title}</h3><p>{description}</p><button type="button" onClick={() => select(key as Section)}>바로가기 →</button></div>)}</div>}
      </div>
    </div>}
  </main>;
}
