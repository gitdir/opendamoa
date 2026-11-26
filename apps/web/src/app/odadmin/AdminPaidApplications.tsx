'use client';

import { useAdminListState } from './useAdminListState';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pagination } from '../../components/Pagination';

const api=process.env.NEXT_PUBLIC_API_URL??'http://localhost:3001';
type Application={idx:number;requestType:'initial'|'renewal';businessCode:string;businessName:string;applicantName:string;applicantLoginId:string;depositorName:string;periodMonths:number;originalPrice:number;discountAmount:number;finalAmount:number;bankName:string;accountNumber:string;accountHolder:string;instructions:string|null;createdAt:string;statusCode:string;currentEndDate:string|null;expectedEndDate:string|null;serviceStartDate:string|null;serviceEndDate:string|null;rejectionReason:string|null;adminNote:string|null};
type History={idx:number;requestType:string;periodMonths:number;finalAmount:number;statusCode:string;serviceStartDate:string|null;serviceEndDate:string|null;createdAt:string};
type Summary={pending:number;initial:number;renewal:number;processed:number;expiring14:number;expired:number};
type Result={rows:Application[];total:number;page:number;totalPages:number;summary:Summary};
const summaryKeys: (keyof Summary)[]=['pending','initial','renewal','processed','expiring14','expired'];
function isResult(value:unknown):value is Result {
  if(!value||typeof value!=='object')return false;
  const data=value as Record<string,unknown>;
  if(!Array.isArray(data.rows)||!Number.isSafeInteger(data.total)||!Number.isSafeInteger(data.page)||!Number.isSafeInteger(data.totalPages))return false;
  if(!data.summary||typeof data.summary!=='object')return false;
  const summary=data.summary as Record<string,unknown>;
  return summaryKeys.every(key=>typeof summary[key]==='number'&&Number.isFinite(summary[key])&&Number(summary[key])>=0);
}
type Filters={keyword:string;status:string;requestType:string;from:string;to:string};
const emptyFilters:Filters={keyword:'',status:'',requestType:'',from:'',to:''};
const won=(value:number)=>`${Number(value).toLocaleString('ko-KR')}원`;
const date=(value:string|null)=>value?new Date(value).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}):'-';
const statusLabel=(value:string)=>value==='pending'?'입금 확인 대기':value==='approved'?'승인':'반려';
const typeLabel=(value:string)=>value==='renewal'?'연장':'신규';

export function AdminPaidApplications(){
  const [filters,setFilters] = useAdminListState<Filters>('paid-applications:filters', emptyFilters);
  const [draft,setDraft] = useState(filters);
  const [page,setPage]=useAdminListState('paid-applications:page', 1);
  const [result,setResult]=useState<Result|null>(null);
  const [selected,setSelected]=useState<Application|null>(null);
  const [history,setHistory]=useState<History[]>([]);
  const [confirmed,setConfirmed]=useState(false);
  const [amount,setAmount]=useState('');
  const [reason,setReason]=useState('');
  const [note,setNote]=useState('');
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [feedback,setFeedback]=useState('');
  const [loading,setLoading]=useState(true);

  const load=useCallback(async()=>{
    setLoading(true);
    const params=new URLSearchParams({page:String(page),...filters});
    try {
      const response=await fetch(`${api}/admin/paid-businesses/applications?${params}`,{credentials:'include',cache:'no-store'});
      if(!response.ok)throw Error('유료업체 신청 내역을 불러오지 못했습니다.');
      const data:unknown=await response.json();
      if(!isResult(data))throw Error('신청 내역 응답 형식이 올바르지 않습니다. API 서버 상태를 확인해 주세요.');
      setResult(data);
      if(page>data.totalPages)setPage(data.totalPages);
    } catch(cause) {
      setResult(null);
      throw cause;
    } finally {setLoading(false);}
  },[filters,page]);
  useEffect(()=>{void load().then(()=>setError('')).catch(cause=>setError(cause instanceof Error?cause.message:'조회 실패'));},[load]);
  useEffect(()=>{if(!selected)return;const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!saving)setSelected(null);};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);},[selected,saving]);
  function search(event:FormEvent){event.preventDefault();setPage(1);setFilters({...draft,keyword:draft.keyword.trim()});}
  function reset(){setDraft(emptyFilters);setFilters(emptyFilters);setPage(1);}
  async function open(item:Application){
    setSelected(item);setHistory([]);setConfirmed(false);setAmount('');setReason('');setNote(item.adminNote??'');setError('');
    try{const response=await fetch(`${api}/admin/paid-businesses/applications/${item.idx}/history`,{credentials:'include',cache:'no-store'});if(!response.ok)throw Error('신청 이력을 불러오지 못했습니다.');setHistory(await response.json() as History[]);}catch(cause){setError(cause instanceof Error?cause.message:'이력 조회 실패');}
  }
  async function review(action:'approve'|'reject'){
    if(!selected||saving)return;
    if(action==='approve'&&(!confirmed||Number(amount)!==Number(selected.finalAmount))){setError('실제 입금 확인과 정확한 입금액을 입력해 주세요.');return;}
    if(action==='reject'&&!reason.trim()){setError('반려 사유를 입력해 주세요.');return;}
    if(!window.confirm(action==='approve'?'실제 은행 입금을 확인하고 이용기간을 승인하시겠습니까?':'이 신청을 반려하시겠습니까?'))return;
    setSaving(true);setError('');
    try{
      const response=await fetch(`${api}/admin/paid-businesses/applications/${selected.idx}/${action}`,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify(action==='approve'?{paymentConfirmed:true,confirmedAmount:Number(amount),adminNote:note.trim()}:{reason:reason.trim(),adminNote:note.trim()})});
      const data=await response.json();
      if(!response.ok)throw Error(typeof data?.message==='string'?data.message:'처리하지 못했습니다.');
      setSelected(null);setFeedback(action==='approve'?`승인했습니다. 이용 종료일: ${data.serviceEndDate}`:'신청을 반려했습니다.');await load();
    }catch(cause){setError(cause instanceof Error?cause.message:'처리 실패');}finally{setSaving(false);}
  }
  return <section className="admin-paid-applications">
    <header className="admin-paid-heading"><h2>유료업체 신청 관리</h2><p>은행 입금을 직접 확인한 뒤 신청을 처리합니다.</p></header>
    {result&&<div className="admin-paid-summary">{[['입금 확인 대기',result.summary.pending],['신규 신청',result.summary.initial],['기간 연장 신청',result.summary.renewal],['처리 완료',result.summary.processed]].map(([label,count])=><div key={String(label)}><span>{label}</span><strong>{Number(count).toLocaleString('ko-KR')}</strong></div>)}</div>}
    {result&&<p className="admin-paid-expiry">14일 내 종료 예정 {result.summary.expiring14}개 · 유료기간 만료 {result.summary.expired}개</p>}
    <form className="admin-paid-search" onSubmit={search}>
      <input aria-label="업체명, 신청자, 입금자 검색" placeholder="업체명 · 신청자 · 입금자" value={draft.keyword} maxLength={100} onChange={event=>setDraft({...draft,keyword:event.target.value})}/>
      <select aria-label="처리 상태" value={draft.status} onChange={event=>setDraft({...draft,status:event.target.value})}><option value="">전체 상태</option><option value="pending">입금 확인 대기</option><option value="approved">승인</option><option value="rejected">반려</option></select>
      <select aria-label="신청 구분" value={draft.requestType} onChange={event=>setDraft({...draft,requestType:event.target.value})}><option value="">전체 구분</option><option value="initial">신규</option><option value="renewal">연장</option></select>
      <input type="date" aria-label="신청 시작일" value={draft.from} onChange={event=>setDraft({...draft,from:event.target.value})}/>
      <input type="date" aria-label="신청 종료일" value={draft.to} onChange={event=>setDraft({...draft,to:event.target.value})}/>
      <button type="submit" className="admin-primary">검색</button><button type="button" onClick={reset}>초기화</button>
    </form>
    {feedback&&<p role="status" className="admin-paid-feedback">{feedback}</p>}{error&&!selected&&<p role="alert" className="admin-paid-error">{error} <button type="button" onClick={()=>void load().then(()=>setError('')).catch(cause=>setError(cause instanceof Error?cause.message:'조회 실패'))}>다시 시도</button></p>}
    <p className="admin-paid-total">{result?`총 ${result.total.toLocaleString('ko-KR')}건`:loading?'불러오는 중':'조회할 수 없습니다.'}</p>
    <div className="admin-paid-table-wrap"><table><thead><tr>{['신청일','신청 구분','업체명','신청자','입금자명','이용기간','입금 예정 금액','현재 이용 종료일','승인 후 예상 종료일','처리 상태','관리'].map(label=><th key={label}>{label}</th>)}</tr></thead><tbody>{result?.rows.map(item=><tr key={item.idx}><td>{date(item.createdAt)}</td><td>{typeLabel(item.requestType)}</td><td>{item.businessName}</td><td>{item.applicantName}</td><td>{item.depositorName}</td><td>{item.periodMonths}개월</td><td>{won(item.finalAmount)}</td><td>{item.currentEndDate??'-'}</td><td>{item.expectedEndDate??'-'}</td><td>{statusLabel(item.statusCode)}</td><td><button type="button" className="admin-paid-link" onClick={()=>void open(item)}>상세·관리</button></td></tr>)}</tbody></table>{result?.rows.length===0&&<p className="admin-paid-empty">조건에 맞는 신청이 없습니다.</p>}</div>
    {result&&<Pagination page={result.page} totalPages={result.totalPages} onPageChange={setPage} ariaLabel="유료업체 신청 목록 페이지"/>}
    {selected&&<div className="admin-paid-overlay" onMouseDown={event=>{if(event.target===event.currentTarget&&!saving)setSelected(null);}}><section className="admin-paid-modal" role="dialog" aria-modal="true" aria-label="유료업체 신청 상세"><header><h2>{selected.businessName} · {typeLabel(selected.requestType)} 신청</h2><button type="button" aria-label="닫기" disabled={saving} onClick={()=>setSelected(null)}>×</button></header>{error&&<p role="alert" className="admin-paid-error">{error}</p>}<dl><dt>신청자</dt><dd>{selected.applicantName} ({selected.applicantLoginId})</dd><dt>신청일</dt><dd>{date(selected.createdAt)}</dd><dt>처리 상태</dt><dd>{statusLabel(selected.statusCode)}</dd><dt>신청 기간</dt><dd>{selected.periodMonths}개월</dd><dt>금액</dt><dd>정가 {won(selected.originalPrice)} · 할인 {won(selected.discountAmount)} · 입금 {won(selected.finalAmount)}</dd><dt>입금자명</dt><dd>{selected.depositorName}</dd><dt>계좌</dt><dd>{selected.bankName} {selected.accountNumber} ({selected.accountHolder})</dd><dt>현재 종료일</dt><dd>{selected.currentEndDate??'없음'}</dd><dt>승인 예상 종료일</dt><dd>{selected.expectedEndDate??'확인 필요'} (현재 기준)</dd>{selected.instructions&&<><dt>입금 안내</dt><dd>{selected.instructions}</dd></>}{selected.rejectionReason&&<><dt>반려 사유</dt><dd>{selected.rejectionReason}</dd></>}</dl>
      <div className="admin-paid-history"><h3>신청 이력</h3>{history.length?history.map(item=><p key={item.idx}>{date(item.createdAt)} · {typeLabel(item.requestType)} {item.periodMonths}개월 · {won(item.finalAmount)} · {statusLabel(item.statusCode)}{item.serviceStartDate&&item.serviceEndDate?` · ${item.serviceStartDate} ~ ${item.serviceEndDate}`:''}</p>):<p>표시할 이력이 없습니다.</p>}</div>
      {selected.statusCode==='pending'&&<><label className="admin-paid-check"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>실제 은행 입금 확인</label><label>확인 입금액<input type="number" min="1" value={amount} onChange={event=>setAmount(event.target.value)}/></label><label>반려 사유<textarea value={reason} maxLength={2000} onChange={event=>setReason(event.target.value)}/></label></>}
      <label>관리자 메모<textarea value={note} maxLength={2000} disabled={selected.statusCode!=='pending'} onChange={event=>setNote(event.target.value)}/></label>
      {selected.statusCode==='pending'&&<footer><button type="button" className="admin-primary" disabled={saving||!confirmed||Number(amount)!==Number(selected.finalAmount)} onClick={()=>void review('approve')}>입금 확인 후 승인</button><button type="button" disabled={saving||!reason.trim()} onClick={()=>void review('reject')}>반려</button></footer>}
    </section></div>}
  </section>;
}
