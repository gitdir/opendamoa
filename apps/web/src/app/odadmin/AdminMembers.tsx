'use client';

import { useAdminListState } from './useAdminListState';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { SkeletonRegion, SkeletonTableRows } from '../../components/Skeleton';
import { Pagination } from '../../components/Pagination';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Member = { idx: number; userCode: string; loginId: string | null; displayName: string; roleCode: string; memberType: 'general' | 'business' | null; email: string | null; statusCode: string; createdAt: string; lastLoginAt: string | null; hasNaver?: number; hasKakao?: number };
type MemberList = { items: Member[]; total: number; page: number; pageSize: number };
const typeName = { general: '일반회원', business: '사업자회원', admin: '관리자' };
const memberTypeName = (member: Member) => member.roleCode === 'admin' ? typeName.admin : member.memberType ? typeName[member.memberType] : '미지정';
const statusName: Record<string, string> = { active: '활성', suspended: '이용 제한', inactive: '비활성' };

async function request<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch(`${api}${path}`, { method, credentials: 'include', cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(typeof result?.message === 'string' ? result.message : '회원 정보를 처리하지 못했습니다.');
  }
  return response.json();
}

export function AdminMembers() {
  const [filters, setFilters] = useAdminListState('users:filters', { q: '', memberType: '', statusCode: '', page: 1 });
  const [draft, setDraft] = useState({ q: filters.q, memberType: filters.memberType, statusCode: filters.statusCode });
  const [list, setList] = useState<MemberList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Member | null>(null);
  const [form, setForm] = useState({ displayName: '', statusCode: 'active' });
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [revision, setRevision] = useState(0);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const query = new URLSearchParams({ q: filters.q, memberType: filters.memberType, statusCode: filters.statusCode, page: String(filters.page) });
      setList(await request<MemberList>(`/admin/members?${query}`));
    } catch (reason) { setError(reason instanceof Error ? reason.message : '회원 목록을 불러오지 못했습니다.'); }
    finally { setLoading(false); }
  }, [filters, revision]);
  useEffect(() => { void load(); }, [load]);

  async function open(idx: number) {
    setModalError('');
    try {
      const member = await request<Member>(`/admin/members/${idx}`);
      setSelected(member);
      setForm({ displayName: member.displayName, statusCode: member.statusCode });
      setNewPassword(''); setConfirmPassword('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : '회원 정보를 불러오지 못했습니다.'); }
  }
  function close() {
    if (saving) return;
    if (selected && (form.displayName !== selected.displayName || form.statusCode !== selected.statusCode || newPassword || confirmPassword) && !window.confirm('저장하지 않은 변경사항을 버리시겠습니까?')) return;
    setSelected(null); setModalError('');
  }
  useEffect(() => {
    if (!selected) return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', escape);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', escape); document.body.style.overflow = previous; };
  }, [selected, form, newPassword, confirmPassword, saving]);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!selected || saving) return;
    const displayName = form.displayName.trim();
    if (!displayName || displayName.length > 100) { setModalError('닉네임은 1~100자로 입력해 주세요.'); return; }
    if (selected.statusCode === 'active' && form.statusCode === 'suspended' && !window.confirm('이 회원의 이용을 제한하시겠습니까? 기존 로그인 세션도 사용할 수 없게 됩니다.')) return;
    setSaving(true); setModalError('');
    try {
      await request<Member>(`/admin/members/${selected.idx}`, 'PUT', { displayName, statusCode: form.statusCode });
      setSelected(null); setRevision(value => value + 1);
      window.alert('회원 정보를 저장했습니다.');
    } catch (reason) { setModalError(reason instanceof Error ? reason.message : '회원 정보를 저장하지 못했습니다.'); }
    finally { setSaving(false); }
  }
  async function savePassword() {
    if (!selected || saving) return;
    if (newPassword.length < 8 || newPassword.length > 20) { setModalError('새 비밀번호는 8~20자로 입력해 주세요.'); return; }
    if (newPassword !== confirmPassword) { setModalError('비밀번호 확인이 일치하지 않습니다.'); return; }
    if (!window.confirm(`${selected.displayName} 계정의 비밀번호를 변경하시겠습니까? 기존 로그인 세션은 종료됩니다.`)) return;
    setSaving(true); setModalError('');
    try {
      await request(`/admin/members/${selected.idx}/password`, 'PUT', { newPassword });
      setSelected(null); setNewPassword(''); setConfirmPassword('');
      window.alert('비밀번호를 변경했습니다. 해당 계정은 다시 로그인해야 합니다.');
      const session = await fetch(`${api}/admin/auth/me`, { credentials: 'include', cache: 'no-store' }).catch(() => null);
      if (session?.status === 401) window.location.reload();
    } catch (reason) { setModalError(reason instanceof Error ? reason.message : '비밀번호를 변경하지 못했습니다.'); }
    finally { setSaving(false); }
  }

  const totalPages = Math.ceil((list?.total ?? 0) / 20);
  return <section className="admin-application-board admin-member-board"><h2>회원 관리</h2>
    <form className="admin-application-filters admin-member-filters" onSubmit={event => { event.preventDefault(); setFilters({ ...draft, page: 1 }); }}>
      <input aria-label="회원 검색" placeholder="닉네임, 아이디, 이메일 검색" maxLength={100} value={draft.q} onChange={event => setDraft(value => ({ ...value, q: event.target.value }))} />
      <select aria-label="회원유형" value={draft.memberType} onChange={event => setDraft(value => ({ ...value, memberType: event.target.value }))}><option value="">전체 유형</option><option value="admin">관리자</option><option value="general">일반회원</option><option value="business">사업자회원</option></select>
      <select aria-label="회원상태" value={draft.statusCode} onChange={event => setDraft(value => ({ ...value, statusCode: event.target.value }))}><option value="">전체 상태</option><option value="active">활성</option><option value="suspended">이용 제한</option></select>
      <button type="submit" className="admin-primary">검색</button><button type="button" onClick={() => { const empty = { q: '', memberType: '', statusCode: '' }; setDraft(empty); setFilters({ ...empty, page: 1 }); }}>초기화</button>
    </form>
    {error && <p className="admin-message" role="alert">{error}</p>}
    {loading && !list ? <SkeletonRegion label="회원 목록을 불러오는 중입니다." className="admin-application-scroll"><table className="admin-application-table admin-member-table skeleton-table"><tbody><SkeletonTableRows columns={7} /></tbody></table></SkeletonRegion> : <><p className="admin-application-count">전체 {list?.total ?? 0}명</p><div className="admin-application-scroll"><table className="admin-application-table admin-member-table"><thead><tr><th>이름/닉네임</th><th>로그인 아이디</th><th>회원유형</th><th>이메일</th><th>회원상태</th><th>가입일</th><th>마지막 로그인</th></tr></thead><tbody>{list?.items.map(member => <tr key={member.idx}><td><div className="admin-member-name"><button type="button" className="admin-application-link" onClick={() => void open(member.idx)}>{member.displayName}</button>{Boolean(member.hasNaver) && <img src="/images/icons/icon-naver.png" alt="네이버 연결 계정" title="네이버 연결 계정" width={16} height={16} />}{Boolean(member.hasKakao) && <img src="/images/icons/icon-kakao.png" alt="카카오 연결 계정" title="카카오 연결 계정" width={16} height={16} />}</div></td><td>{member.loginId ?? '-'}</td><td>{memberTypeName(member)}</td><td>{member.email ?? '-'}</td><td>{statusName[member.statusCode] ?? member.statusCode}</td><td>{new Date(member.createdAt).toLocaleDateString('ko-KR')}</td><td>{member.lastLoginAt ? new Date(member.lastLoginAt).toLocaleString('ko-KR') : '기록 없음'}</td></tr>)}{!list?.items.length && <tr><td colSpan={7} className="admin-application-empty">등록된 회원이 없습니다.</td></tr>}</tbody></table></div><Pagination page={filters.page} totalPages={totalPages} onPageChange={page => setFilters(value => ({ ...value, page }))} ariaLabel="회원 목록 페이지" /></>}
    {selected && <div className="admin-business-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}><section className="admin-business-modal" role="dialog" aria-modal="true" aria-labelledby="admin-member-title"><header className="admin-business-modal-head"><h2 id="admin-member-title">회원 정보 수정</h2><button type="button" aria-label="닫기" onClick={close}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" /></svg></button></header><div className="admin-business-modal-content"><form className="admin-form admin-application-form" onSubmit={event => void save(event)}><label>닉네임<input required maxLength={100} value={form.displayName} onChange={event => setForm(value => ({ ...value, displayName: event.target.value }))} /></label><label>회원상태<select value={form.statusCode} onChange={event => setForm(value => ({ ...value, statusCode: event.target.value }))}><option value="active">활성</option><option value="suspended">이용 제한</option></select></label><label>로그인 아이디<input readOnly value={selected.loginId ?? ''} /></label><label>이메일<input readOnly value={selected.email ?? ''} /></label><label>회원유형<input readOnly value={memberTypeName(selected)} /></label><label>가입일<input readOnly value={new Date(selected.createdAt).toLocaleString('ko-KR')} /></label><label>마지막 로그인<input readOnly value={selected.lastLoginAt ? new Date(selected.lastLoginAt).toLocaleString('ko-KR') : '기록 없음'} /></label><label className="admin-application-wide">회원 코드<input readOnly value={selected.userCode} /></label>{modalError && <p role="alert" className="admin-message admin-application-wide">{modalError}</p>}<div className="admin-form-actions admin-application-actions admin-application-wide"><button type="submit" className="admin-primary" disabled={saving}>{saving ? '저장 중…' : '저장'}</button><button type="button" onClick={close} disabled={saving}>취소</button></div></form>{selected.loginId && <form className="admin-form admin-member-password" onSubmit={event => { event.preventDefault(); void savePassword(); }}><h3>비밀번호 변경</h3><div className="admin-field-grid"><label>새 비밀번호<input type="password" autoComplete="new-password" minLength={8} maxLength={20} value={newPassword} onChange={event => setNewPassword(event.target.value)} /></label><label>비밀번호 확인<input type="password" autoComplete="new-password" minLength={8} maxLength={20} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} /></label></div><button type="submit" disabled={saving || !newPassword}>비밀번호 변경</button></form>}</div></section></div>}
  </section>;
}
