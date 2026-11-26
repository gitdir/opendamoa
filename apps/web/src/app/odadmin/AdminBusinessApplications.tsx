'use client';

import { useAdminListState } from './useAdminListState';
import { useEffect, useState, type FormEvent } from 'react';
import { BusinessImage } from '../../components/BusinessImage';
import { Pagination } from '../../components/Pagination';
import { AdminBusinessApplicationEdit, type ApplicationDetail } from './AdminBusinessApplicationEdit';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Application = { idx:number; businessName:string; categoryName:string; applicantName:string; loginId:string; address:string | null; createdAt:string; statusCode:string; hasImage:boolean };
type Page = { items:Application[]; pagination:{ page:number; pageSize:number; total:number; totalPages:number } };
const statusText:Record<string,string> = { pending:'승인 대기', approved:'승인', rejected:'반려' };

async function request<T>(path:string, options?:RequestInit):Promise<T> {
  const response = await fetch(`${api}${path}`, { credentials:'include', cache:'no-store', ...options });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(typeof result?.message === 'string' ? result.message : '요청을 처리하지 못했습니다. 다시 시도해 주세요.');
  return result as T;
}
function list(value:unknown):string {
  if (value == null) return '';
  try { const parsed:unknown = typeof value === 'string' ? JSON.parse(value) : value; return Array.isArray(parsed) ? parsed.filter((item):item is string => typeof item === 'string').join(', ') : ''; }
  catch { return ''; }
}
function imageUrl(applicationIdx:number, imageIdx:number) {
  return `${api}/admin/business-applications/${applicationIdx}/${imageIdx === 0 ? 'image' : `images/${imageIdx}`}`;
}

export function AdminBusinessApplications({ categories }: { categories:Array<{ idx:number; name:string; statusCode:string }> }) {
  const [filters, setFilters] = useAdminListState('applications:filters', { q:'', status:'' });
  const [draft, setDraft] = useState(filters);
  const [page, setPage] = useAdminListState('applications:page', 1);
  const [data, setData] = useState<Page | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [detail, setDetail] = useState<ApplicationDetail | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Application | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ page:String(page), q:filters.q, status:filters.status });
    setLoading(true);
    void request<Page>(`/admin/business-applications?${params}`).then(result => {
      if (!active) return;
      setData(result); setError('');
      if (page > 1 && page > result.pagination.totalPages) setPage(Math.max(1,result.pagination.totalPages));
    }).catch(cause => { if (active) { setData(null); setError(cause instanceof Error ? cause.message : '신청 목록을 불러오지 못했습니다.'); } }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, filters, refresh]);
  useEffect(() => {
    if (!detail && !rejectTarget && !preview) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onEscape = (event:KeyboardEvent) => { if (event.key === 'Escape' && !busy) { if (preview) setPreview(''); else if (rejectTarget) setRejectTarget(null); else setDetail(null); } };
    window.addEventListener('keydown', onEscape);
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', onEscape); };
  }, [detail, rejectTarget, preview, busy]);

  function search(event:FormEvent) { event.preventDefault(); setPage(1); setFilters({ ...draft }); }
  function reset() { const empty = { q:'', status:'' }; setDraft(empty); setFilters(empty); setPage(1); }
  async function openDetail(idx:number) {
    setError('');
    try { setDetail(await request<ApplicationDetail>(`/admin/business-applications/${idx}`)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : '신청 상세 정보를 불러오지 못했습니다.'); }
  }
  async function review(item:Application, action:'approve' | 'reject') {
    if (busy) return;
    if (action === 'approve' && !window.confirm(`${item.businessName} 업체 등록 신청을 승인하시겠습니까?`)) return;
    const reason = rejectionReason.trim();
    if (action === 'reject' && !reason) { setModalError('반려 사유를 입력해 주세요.'); return; }
    setBusy(true); setError(''); setModalError('');
    try {
      await request(`/admin/business-applications/${item.idx}/${action}`, { method:'POST', headers: action === 'reject' ? { 'Content-Type':'application/json' } : undefined, body:action === 'reject' ? JSON.stringify({ reason }) : undefined });
      setRejectTarget(null); setRejectionReason(''); setDetail(null); setRefresh(value => value + 1);
      window.alert(action === 'approve' ? '업체 등록 신청을 승인했습니다.' : '업체 등록 신청을 반려했습니다.');
    } catch (cause) { const message = cause instanceof Error ? cause.message : '심사 결과를 저장하지 못했습니다.'; if (action === 'reject') setModalError(message); else setError(message); }
    finally { setBusy(false); }
  }

  return <section className="admin-business-board admin-business-applications"><div className="admin-business-heading"><div><h2>업체 등록 신청</h2><p>검색 결과 {data?.pagination.total ?? 0}개</p></div></div>
    <form className="admin-business-filters admin-business-application-filters" onSubmit={search}><input aria-label="업체명, 신청자, 전화번호 또는 주소 검색" placeholder="업체명 · 신청자 · 아이디 · 전화번호 · 주소" value={draft.q} onChange={event => setDraft(current => ({ ...current, q:event.target.value }))} /><select aria-label="심사 상태" value={draft.status} onChange={event => setDraft(current => ({ ...current, status:event.target.value }))}><option value="">전체 상태</option><option value="pending">승인 대기</option><option value="rejected">반려</option></select><button type="submit" className="admin-primary">검색</button><button type="button" onClick={reset}>초기화</button></form>
    {error && <p role="alert" className="admin-message">{error}</p>}
    {loading && <p role="status" className="admin-business-empty">신청 목록을 불러오는 중입니다.</p>}
    {!loading && data && (data.items.length ? <div className="admin-business-grid">{data.items.map(item => <article className="admin-business-card" key={item.idx}><BusinessImage url={item.hasImage ? imageUrl(item.idx,0) : null} alt={item.businessName} className="admin-business-image" /><div className="admin-business-card-body"><h3 title={item.businessName}>{item.businessName}</h3><p className="admin-business-category">{item.categoryName}</p><p title={`${item.applicantName} (${item.loginId})`} className="admin-business-application-applicant">신청자 {item.applicantName} ({item.loginId})</p><p className="admin-business-address" title={item.address ?? ''}>{item.address || '주소 미등록'}</p><p>신청일 {new Date(item.createdAt).toLocaleDateString('ko-KR')}</p><p>심사 상태 <strong>{statusText[item.statusCode] ?? item.statusCode}</strong></p><div className={`admin-business-card-actions admin-business-application-actions${item.statusCode === 'pending' ? '' : ' is-complete'}`}><button type="button" onClick={() => void openDetail(item.idx)}>상세보기</button>{item.statusCode === 'pending' && <><button type="button" className="admin-primary" disabled={busy} onClick={() => void review(item,'approve')}>승인</button><button type="button" className="admin-publication-hide" disabled={busy} onClick={() => { setError(''); setModalError(''); setRejectTarget(item); setRejectionReason(''); }}>반려</button></>}</div></div></article>)}</div> : <p className="admin-business-empty">조건에 맞는 업체 등록 신청이 없습니다.</p>)}
    {data && <Pagination page={page} totalPages={data.pagination.totalPages} onPageChange={setPage} ariaLabel="업체 등록 신청 페이지" />}
    {detail && <div className="admin-business-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setDetail(null); }}><section className="admin-business-modal" role="dialog" aria-modal="true" aria-label="업체 등록 신청 수정"><header className="admin-business-modal-head"><h2>업체 등록 신청 수정</h2><button type="button" aria-label="닫기" onClick={() => setDetail(null)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" /></svg></button></header><div className="admin-business-modal-content"><AdminBusinessApplicationEdit key={detail.idx} detail={detail} categories={categories} onPreview={setPreview} onCancel={() => setDetail(null)} onSaved={() => { setDetail(null); setRefresh(value => value + 1); window.alert('신청 정보가 저장되었습니다.'); }} /></div></section></div>}
    {rejectTarget && <div className="admin-business-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busy) setRejectTarget(null); }}><section className="admin-business-modal admin-business-application-reject" role="dialog" aria-modal="true" aria-label="업체 등록 신청 반려"><header className="admin-business-modal-head"><h2>업체 등록 신청 반려</h2><button type="button" aria-label="닫기" disabled={busy} onClick={() => setRejectTarget(null)}>×</button></header><div className="admin-business-modal-content"><p>{rejectTarget.businessName} 신청을 반려하시겠습니까?</p><label>반려 사유<textarea value={rejectionReason} maxLength={1000} onChange={event => setRejectionReason(event.target.value)} placeholder="반려 사유를 입력해 주세요." /></label>{modalError && <p role="alert" className="admin-message">{modalError}</p>}<div className="admin-form-actions"><button type="button" className="admin-primary" disabled={busy || !rejectionReason.trim()} onClick={() => void review(rejectTarget,'reject')}>{busy ? '처리 중…' : '반려 확인'}</button><button type="button" disabled={busy} onClick={() => setRejectTarget(null)}>취소</button></div></div></section></div>}
    {preview && <div className="admin-business-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setPreview(''); }}><section className="admin-business-modal admin-business-application-preview" role="dialog" aria-modal="true" aria-label="업체 이미지 원본보기"><header className="admin-business-modal-head"><h2>업체 이미지</h2><button type="button" aria-label="닫기" onClick={() => setPreview('')}>×</button></header><div className="admin-business-modal-content"><BusinessImage url={preview} alt="업체 이미지 확대" className="admin-business-application-preview-image" /></div></section></div>}
  </section>;
}
