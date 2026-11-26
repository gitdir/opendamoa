'use client';

import { useAdminListState } from './useAdminListState';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BusinessImage } from '../../components/BusinessImage';
import { Pagination } from '../../components/Pagination';
import { businessHref, safeImageUrl } from '../../lib/businessApi';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Category = { idx: number; code: string; name: string; statusCode: string };
export type BusinessCardRow = { idx: number; businessCode: string; name: string; phone: string | null; address: string | null; createdAt: string; approvalStatus: string; publicationStatus: string; operationalStatus: string; detailViewCount: number; minihomeViewCount: number; phoneClickCount: number; representativeImageUrl: string | null; categoryNames: string | null; registrationSource: string };
type Page = { items: BusinessCardRow[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } };
const emptyFilters = { q: '', categoryIdx: '', source: '', approval: '', publication: '', sort: 'latest' };
const approvalText: Record<string,string> = { pending:'승인 대기', approved:'승인', rejected:'반려' };
const publicationText: Record<string,string> = { hidden:'비공개', published:'공개' };
const operationText: Record<string,string> = { active:'운영 중', suspended:'운영 중지', deleted:'삭제됨' };

export function AdminBusinessCards({ categories, refreshKey, onCreate, onEdit }: { categories: Category[]; refreshKey: number; onCreate: () => void; onEdit: (idx: number) => void }) {
  const [filters, setFilters] = useAdminListState('businesses:filters', emptyFilters);
  const [draft, setDraft] = useState(filters);
  const [page, setPage] = useAdminListState('businesses:page', 1);
  const [data, setData] = useState<Page | null>(null);
  const [error, setError] = useState('');
  const [visibilityError, setVisibilityError] = useState('');
  const [savingVisibilityIdx, setSavingVisibilityIdx] = useState<number | null>(null);
  const [visibilityRefresh, setVisibilityRefresh] = useState(0);
  const load = useCallback(async () => {
    const params = new URLSearchParams({ ...filters, page:String(page) });
    const response = await fetch(`${api}/admin/businesses/cards?${params}`, { credentials:'include', cache:'no-store' });
    if (!response.ok) throw new Error('업체 목록을 불러오지 못했습니다.');
    return response.json() as Promise<Page>;
  }, [filters, page]);
  useEffect(() => { let alive = true; void load().then(rows => { if (alive) { setData(rows); setError(''); if (page > 1 && rows.pagination.totalPages < page) setPage(Math.max(1,rows.pagination.totalPages)); } }).catch(e => { if (alive) setError(e instanceof Error ? e.message : '업체 목록 오류'); }); return () => { alive = false; }; }, [load, page, refreshKey, visibilityRefresh]);
  function search(event: FormEvent) { event.preventDefault(); setPage(1); setFilters({ ...draft }); }
  function reset() { setDraft({ ...emptyFilters }); setFilters({ ...emptyFilters }); setPage(1); }
  async function togglePublication(item: BusinessCardRow) {
    if (savingVisibilityIdx !== null) return;
    const publicationStatus = item.publicationStatus === 'published' ? 'hidden' : 'published';
    if (!window.confirm(`${item.name} 업체를 ${publicationStatus === 'published' ? '노출' : '비노출'}하시겠습니까?`)) return;
    setSavingVisibilityIdx(item.idx); setVisibilityError('');
    try {
      const response = await fetch(`${api}/admin/businesses/${item.idx}/publication`, { method:'PUT', credentials:'include', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ publicationStatus }) });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(typeof result?.message === 'string' ? result.message : '공개 상태를 변경하지 못했습니다. 다시 시도해 주세요.');
      }
      const saved = await response.json() as { publicationStatus: string };
      setData(previous => previous ? { ...previous, items:previous.items.map(row => row.idx === item.idx ? { ...row, publicationStatus:saved.publicationStatus } : row) } : previous);
      setVisibilityRefresh(value => value + 1);
      window.alert(`업체를 ${saved.publicationStatus === 'published' ? '노출' : '비노출'} 상태로 저장했습니다.`);
    } catch (cause) { setVisibilityError(cause instanceof Error ? cause.message : '공개 상태를 변경하지 못했습니다.'); }
    finally { setSavingVisibilityIdx(null); }
  }
  return <section className="admin-business-board admin-business-list"><div className="admin-business-heading"><div><h2>업체 목록</h2><p>검색 결과 {data?.pagination.total ?? 0}개</p></div><button type="button" className="admin-primary" onClick={onCreate}>업체 등록</button></div>
    <form className="admin-business-filters admin-business-list-filters" onSubmit={search}><input aria-label="업체명, 전화번호 또는 주소 검색" placeholder="업체명 · 전화번호 · 주소" value={draft.q} onChange={e => setDraft({ ...draft, q:e.target.value })} /><select aria-label="업체 카테고리" value={draft.categoryIdx} onChange={e => setDraft({ ...draft, categoryIdx:e.target.value })}><option value="">전체 카테고리</option>{categories.map(item => <option key={item.idx} value={item.idx}>{item.name}</option>)}</select><select aria-label="등록 경로" value={draft.source} onChange={e => setDraft({ ...draft, source:e.target.value })}><option value="">전체 등록 경로</option><option value="legacy">레거시 이관</option><option value="application">가입·등록 신청</option><option value="other">기타 등록</option></select><select aria-label="승인 상태" value={draft.approval} onChange={e => setDraft({ ...draft, approval:e.target.value })}><option value="">전체 승인 상태</option><option value="pending">승인 대기</option><option value="approved">승인</option><option value="rejected">반려</option></select><select aria-label="공개 상태" value={draft.publication} onChange={e => setDraft({ ...draft, publication:e.target.value })}><option value="">전체 공개 상태</option><option value="published">공개</option><option value="hidden">비공개</option></select><select aria-label="정렬" value={draft.sort} onChange={e => setDraft({ ...draft, sort:e.target.value })}><option value="latest">최신순</option><option value="oldest">오래된순</option><option value="name">이름순</option><option value="views">상세 조회순</option><option value="phones">전화 클릭순</option></select><button type="submit" className="admin-primary">검색</button><button type="button" onClick={reset}>초기화</button></form>
    {error && <p role="alert" className="admin-message">{error}</p>}{visibilityError && <p role="alert" className="admin-message">{visibilityError}</p>}{data && (data.items.length ? <div className="admin-business-grid">{data.items.map(item => <article className="admin-business-card" key={item.idx}><BusinessImage url={item.representativeImageUrl?.startsWith('/business-images/') ? `${api}/admin/businesses/${item.idx}/image` : safeImageUrl(item.representativeImageUrl)} alt={item.name} className="admin-business-image" /><div className="admin-business-card-body"><h3 title={item.name}>{item.name}</h3><p className="admin-business-category">{item.categoryNames || (item.registrationSource === 'legacy' ? categories.find(category => category.code === 'signs')?.name : null) || '카테고리 미지정'}</p><p className="admin-business-address" title={item.address ?? ''}>{item.address || '주소 미등록'}</p><p>등록일 {new Date(item.createdAt).toLocaleDateString('ko-KR')}</p><p>{approvalText[item.approvalStatus] ?? item.approvalStatus} · {publicationText[item.publicationStatus] ?? item.publicationStatus} · {operationText[item.operationalStatus] ?? item.operationalStatus}</p><div className="admin-business-stats"><span>상세 조회 <strong>{Number(item.detailViewCount).toLocaleString('ko-KR')}</strong></span><span>전화 클릭 <strong>{Number(item.phoneClickCount).toLocaleString('ko-KR')}</strong></span></div><div className="admin-business-card-actions">{item.approvalStatus === 'approved' && item.publicationStatus === 'published' && item.operationalStatus === 'active' ? <a href={businessHref(item.businessCode)} target="_blank" rel="noopener noreferrer">상세보기</a> : <button type="button" onClick={() => window.alert('비공개 업체는 공개 상세 페이지에서 볼 수 없습니다.')}>상세보기</button>}<button type="button" className="admin-primary" onClick={() => onEdit(item.idx)}>수정</button><button type="button" className={item.publicationStatus === 'published' ? 'admin-publication-hide' : 'admin-publication-show'} disabled={savingVisibilityIdx !== null} onClick={() => togglePublication(item)}>{savingVisibilityIdx === item.idx ? '저장 중' : item.publicationStatus === 'published' ? '비노출' : '노출'}</button></div></div></article>)}</div> : <p className="admin-business-empty">조건에 맞는 업체가 없습니다.</p>)}
    {data && <Pagination page={page} totalPages={data.pagination.totalPages} onPageChange={setPage} ariaLabel="업체 목록 페이지" />}</section>;
}
