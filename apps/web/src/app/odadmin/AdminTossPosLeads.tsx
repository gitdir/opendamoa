'use client';

import { useAdminListState } from './useAdminListState';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pagination } from '../../components/Pagination';
import './toss-pos-leads.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const labels = { received:'문의접수', invalid:'불량DB', transferred:'토스이관', completed:'계약완료' } as const;
type Status = keyof typeof labels;
type Lead = { idx: number; storeOpenStatus: 'open' | 'planned'; storeStage: string | null; tossPosUsage: 'experienced' | 'inexperienced' | 'unknown'; businessName: string | null; businessRegistrationNumber: string | null; industry: string | null; openingRegion: string | null; contactName: string; mobilePhone: string | null; inquiryContent: string | null; submittedIp: string | null; privacyConsentAt: string | boolean | null; partnerShareConsentAt: string | boolean | null; duplicateDaysAgo: number | null; statusCode: Status; version: number; createdAt: string };
type Result = { items: Lead[]; total: number; page: number; pageSize: number; counts: Record<Status,number> };
type Filter = { search: string; status: string; from: string; to: string };
type Draft = { status: Status; expectedVersion: number };
const emptyFilter = { search:'',status:'',from:'',to:'' };
const savedDrafts = 'opendamoa-toss-pos-status-drafts';

function PhoneCell({ phone, duplicateDaysAgo }: { phone:string|null; duplicateDaysAgo:number|null }) {
  const [feedback,setFeedback]=useState('');
  if (!phone) return <div className="toss-lead-phone"><span className="toss-lead-phone-unavailable">-</span><button type="button" aria-label="전화번호 복사" disabled><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg></button></div>;
  async function copy() {
    try { await navigator.clipboard.writeText(phone!); setFeedback('복사 완료'); }
    catch { setFeedback('복사 실패'); }
  }
  return <div className="toss-lead-phone-cell"><div className="toss-lead-phone"><a href={`tel:${phone}`}>{phone}</a><button type="button" aria-label="전화번호 복사" title="전화번호 복사" onClick={()=>void copy()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg></button>{feedback&&<small role="status">{feedback}</small>}</div>{duplicateDaysAgo !== null && <small className="toss-lead-duplicate">중복({duplicateDaysAgo === 0 ? '오늘' : `${duplicateDaysAgo}일전`})</small>}</div>;
}

function consentLabel(value: string | boolean | null): string {
  if (value === null || value === '') return '-';
  return value === false ? '미동의' : '동의';
}

function LeadTable({ result, drafts, onChange, onDetail }: {
  result: Result | null;
  drafts: Record<string, Draft>;
  onChange: (row: Lead, status: Status) => void;
  onDetail: (row: Lead) => void;
}) {
  return <div className="toss-lead-table-wrap">
    <table>
      <thead><tr>
        <th>NO</th><th>담당자명</th><th>핸드폰번호</th><th>매장운영상황</th>
        <th>사업자등록번호</th><th>업종</th><th>토스포스가입이력</th><th>추가문의</th>
        <th>개인정보동의</th><th>3자동의</th><th>신청일자</th><th>상태</th>
      </tr></thead>
      <tbody>{result?.items.map((row, rowIndex) => <tr key={row.idx} className={drafts[row.idx] ? 'is-dirty' : ''}>
        <td>{result.total - (result.page - 1) * result.pageSize - rowIndex}</td>
        <td>{row.contactName || '-'}</td>
        <td><PhoneCell phone={row.mobilePhone} duplicateDaysAgo={row.duplicateDaysAgo} /></td>
        <td>{row.storeStage || (row.storeOpenStatus === 'open' ? '오픈' : row.storeOpenStatus === 'planned' ? '오픈예정' : '-')}</td>
        <td>{row.businessRegistrationNumber || '-'}</td>
        <td>{row.industry || '-'}</td>
        <td>{row.tossPosUsage === 'experienced' ? '사용경험 있음' : row.tossPosUsage === 'inexperienced' ? '사용경험 없음' : row.tossPosUsage === 'unknown' ? '잘 모르겠음' : '-'}</td>
        <td className="toss-lead-inquiry"><span title={row.inquiryContent || undefined}>{row.inquiryContent || '-'}</span><button type="button" className="toss-lead-detail" onClick={() => onDetail(row)} aria-label={`${row.contactName || '상담 신청'} 상세 보기`}>상세 보기</button></td>
        <td>{consentLabel(row.privacyConsentAt)}</td>
        <td>{consentLabel(row.partnerShareConsentAt)}</td>
        <td>{row.createdAt ? new Date(row.createdAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '-'}</td>
        <td><select aria-label={`${row.contactName || '상담 신청'} 상태`} value={drafts[row.idx]?.status ?? row.statusCode} onChange={event => onChange(row, event.target.value as Status)}>{Object.entries(labels).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></td>
      </tr>)}</tbody>
    </table>
    {result && !result.items.length && <p className="toss-lead-empty">조건에 맞는 상담 신청이 없습니다.</p>}
  </div>;
}

export function AdminTossPosLeads() {
  const [applied,setApplied] = useAdminListState<Filter>('toss-pos:filters', emptyFilter);
  const [filter,setFilter] = useState(applied);
  const [page,setPage] = useAdminListState('toss-pos:page', 1);
  const [result,setResult] = useState<Result | null>(null);
  const [drafts,setDrafts] = useState<Record<string,Draft>>({});
  const [selected,setSelected] = useState<Lead | null>(null);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [message,setMessage] = useState('');
  const [reload,setReload] = useState(0);
  useEffect(() => { try { const stored=sessionStorage.getItem(savedDrafts); if (stored) setDrafts(JSON.parse(stored) as Record<string,Draft>); } catch { /* 깨진 임시 초안은 무시 */ } }, []);
  useEffect(() => { if (Object.keys(drafts).length) sessionStorage.setItem(savedDrafts,JSON.stringify(drafts)); else sessionStorage.removeItem(savedDrafts); }, [drafts]);
  useEffect(() => { if (!Object.keys(drafts).length) return; const warn=(event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue=''; }; window.addEventListener('beforeunload',warn); return () => window.removeEventListener('beforeunload',warn); }, [drafts]);
  const load=useCallback(async (signal?:AbortSignal) => { const params=new URLSearchParams({ page:String(page) }); for(const [key,value] of Object.entries(applied)) if(value) params.set(key,value); const response=await fetch(`${api}/admin/toss-pos/consultations?${params}`,{ credentials:'include',cache:'no-store',signal }); if(!response.ok) throw new Error('상담 신청 목록을 불러오지 못했습니다.'); setResult(await response.json() as Result); },[applied,page]);
  useEffect(() => { const controller=new AbortController(); setError(''); void load(controller.signal).catch(cause => { if(!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '조회 실패'); }); return () => controller.abort(); },[load,reload]);
  function search(event: FormEvent) { event.preventDefault(); const term=filter.search.trim(); if (/^\d+$/.test(term) && !/^\d{4}$/.test(term)) { setError('전화번호 검색은 끝 네 자리 숫자를 입력해 주세요.'); return; } setError(''); setApplied({ ...filter,search:term }); setPage(1); }
  function change(row: Lead,status:Status) { setDrafts(current => { const next={ ...current }; if(status===row.statusCode) delete next[row.idx]; else next[row.idx]={ status,expectedVersion:row.version }; return next; }); setMessage(''); }
  async function save() { const changes=Object.entries(drafts).map(([idx,draft]) => ({ idx:Number(idx),status:draft.status,expectedVersion:draft.expectedVersion })); if(!changes.length||saving)return; setSaving(true);setError('');setMessage(''); try { const response=await fetch(`${api}/admin/toss-pos/consultations/statuses`,{ method:'PUT',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify(changes) }); const data=await response.json().catch(()=>null); if(!response.ok) throw new Error(typeof data?.message==='string'?data.message:'상태를 저장하지 못했습니다.'); setDrafts({}); setMessage(`${data.changed}건의 변경사항을 저장했습니다.`); setReload(value=>value+1); } catch(cause) { setError(cause instanceof Error?cause.message:'저장 실패'); } finally {setSaving(false);} }
  const count=Object.keys(drafts).length;
  return <section className="admin-toss-leads"><h2>토스 POS 상담관리</h2><form className="toss-lead-filters" onSubmit={search}><label>검색<input value={filter.search} onChange={event=>setFilter({ ...filter,search:event.target.value })} placeholder="상호·담당자·지역·전화 끝 4자리" /></label><label>상태<select value={filter.status} onChange={event=>setFilter({ ...filter,status:event.target.value })}><option value="">전체</option>{Object.entries(labels).map(([code,label])=><option key={code} value={code}>{label}</option>)}</select></label><label>시작일<input type="date" value={filter.from} onChange={event=>setFilter({ ...filter,from:event.target.value })} /></label><label>종료일<input type="date" value={filter.to} onChange={event=>setFilter({ ...filter,to:event.target.value })} /></label><button type="submit">검색</button></form><div className="toss-lead-counts">{[['전체 문의',result ? Object.values(result.counts).reduce((a,b)=>a+b,0) : 0],...Object.entries(labels).map(([code,label]) => [label,result?.counts[code as Status] ?? 0])].map(([label,value]) => <div key={String(label)}><span>{label}</span><strong>{Number(value).toLocaleString('ko-KR')}</strong></div>)}</div><div className="toss-lead-toolbar"><span>검색 결과 {result?.total.toLocaleString('ko-KR') ?? '0'}건 · 변경 {count}건 <small>상태별 집계는 검색어·기간 기준</small></span><button type="button" className="admin-primary" disabled={!count||saving} onClick={()=>void save()}>{saving?'저장 중…':'변경사항 일괄 저장'}</button></div>{message&&<p role="status" className="toss-lead-success">{message}</p>}{error&&<p role="alert" className="toss-lead-error">{error}</p>}<LeadTable result={result} drafts={drafts} onChange={change} onDetail={setSelected} /><Pagination page={page} totalPages={Math.ceil((result?.total ?? 0)/20)} onPageChange={setPage} />{selected&&<div className="toss-lead-modal-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)setSelected(null);}}><div className="toss-lead-modal" role="dialog" aria-modal="true" aria-label="문의내용"><h3>{selected.businessName ?? selected.industry ?? selected.contactName} · 문의내용</h3><dl><dt>사업자등록번호</dt><dd>{selected.businessRegistrationNumber ?? "-"}</dd><dt>업종</dt><dd>{selected.industry ?? "-"}</dd><dt>접수 IP</dt><dd>{selected.submittedIp ?? "-"}</dd><dt>개인정보 동의</dt><dd>{selected.privacyConsentAt ? "동의" : "-"}</dd><dt>제3자 제공 동의</dt><dd>{selected.partnerShareConsentAt ? "동의" : "-"}</dd><dt>문의내용</dt><dd>{selected.inquiryContent ?? "-"}</dd></dl><button type="button" onClick={()=>setSelected(null)}>닫기</button></div></div>}</section>;
}
