'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PostcodeSearch } from '../../../components/PostcodeSearch';
import { BusinessImage } from '../../../components/BusinessImage';
import '../../../components/business-profile.css';
import { Pagination } from '../../../components/Pagination';
import type { ManagedBusiness } from '../partner/PartnerBusinessCards';
import { safeImageUrl } from '../../../lib/businessApi';
import './portfolio.css';
import '../partner/partner.css';

const api=process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type ImageItem={url?:string;file?:File;preview:string;representative:boolean};
type Portfolio={idx:number;businessIdx:number;businessCode?:string;title:string;description:string|null;visibilityStatus:string;customerName:string|null;customerIndustry:string|null;quoteAmount:number|null;postcode:string|null;customerAddress:string|null;customerAddressDetail:string|null;styleTags:string[];styleLabels?:Record<string,string>;createdAt:string;images:Array<{url:string;representative:number}>};
const blank=()=>({title:'',customerName:'',customerIndustry:'',quoteAmount:'',postcode:'',customerAddress:'',customerAddressDetail:'',description:'',visibilityStatus:'published',styleTags:[] as string[]});
async function request<T>(path:string,init?:RequestInit):Promise<T> { const response=await fetch(`${api}${path}`,{credentials:'include',cache:'no-store',...init}); if (!response.ok) { const data=await response.json().catch(()=>null) as {message?:string}|null; throw new Error(typeof data?.message==='string'?data.message:'요청을 처리하지 못했습니다.'); } return response.json() as Promise<T>; }

export function PortfolioManagement({businesses}:{businesses:ManagedBusiness[]}) {
  const router=useRouter(), params=useSearchParams();
  const action=params.get('action'), requestedBusiness=params.get('business')??'', requestedPortfolio=Number(params.get('portfolio')??0);
  const [selectedBusiness,setSelectedBusiness]=useState('');
  const [rows,setRows]=useState<Portfolio[]>([]), [loading,setLoading]=useState(false), [busy,setBusy]=useState(false), [error,setError]=useState('');
  const [options,setOptions]=useState<{styles:Array<{value:string;label:string}>;industries:string[]}>({styles:[],industries:[]});
  const [page,setPage]=useState(1);
  const [editIdx,setEditIdx]=useState(0), [form,setForm]=useState(blank), [images,setImages]=useState<ImageItem[]>([]);
  const [savedStyleLabels,setSavedStyleLabels]=useState<Record<string,string>>({});
  const fileInput=useRef<HTMLInputElement>(null);
  const titleInput=useRef<HTMLInputElement>(null);
  const [titleError,setTitleError]=useState('');
  const allowed=businesses.filter(item=>item.approvalStatus==='approved' && item.operationalStatus==='active');
  const inForm=action==='create'||action==='edit';
  const creating=action==='create';
  const totalPages=Math.ceil(rows.length/20);
  const styleChoices=[...options.styles,...form.styleTags.filter(value=>!options.styles.some(option=>option.value===value)).map(value=>({value,label:`${savedStyleLabels[value]??value} (이전 선택)`}))];
  useEffect(()=>{let active=true;setOptions({styles:[],industries:[]});request<{styles:Array<{value:string;label:string}>;industries:string[]}>(`/partner/portfolio-options${selectedBusiness?`?businessCode=${encodeURIComponent(selectedBusiness)}`:''}`).then(data=>{if(active)setOptions(data);}).catch(()=>{if(active)setError('포트폴리오 스타일을 불러오지 못했습니다.');});return()=>{active=false;};},[selectedBusiness]);
  useEffect(()=>setPage(1),[selectedBusiness]);
  useEffect(()=>{ if (requestedBusiness && allowed.some(item=>item.businessCode===requestedBusiness)) setSelectedBusiness(requestedBusiness); else if (!inForm) setSelectedBusiness(''); else if (!selectedBusiness || !allowed.some(item=>item.businessCode===selectedBusiness)) setSelectedBusiness(allowed.length===1?allowed[0].businessCode:''); },[requestedBusiness,action,businesses]);
  useEffect(()=>{ let alive=true;setLoading(true);const codes=selectedBusiness?[selectedBusiness]:allowed.map(item=>item.businessCode);Promise.all(codes.map(async code=>(await request<Portfolio[]>(`/partner/businesses/${code}/portfolios`)).map(row=>({...row,businessCode:code})))).then(data=>{if(alive)setRows(data.flat().sort((a,b)=>new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime()||b.idx-a.idx));}).catch(e=>{if(alive)setError(e.message);}).finally(()=>{if(alive)setLoading(false);});return()=>{alive=false;}; },[selectedBusiness,businesses]);
  function navigate(nextAction?:string,business=selectedBusiness,portfolioIdx=0) { const query=new URLSearchParams({tab:'portfolio'}); if(nextAction)query.set('action',nextAction); if(business)query.set('business',business); if(portfolioIdx)query.set('portfolio',String(portfolioIdx)); router.push(`/mypage?${query}`,{scroll:false}); setError(''); }
  useEffect(()=>{ if(action!=='edit'||!requestedPortfolio||editIdx===requestedPortfolio)return;const item=rows.find(row=>row.idx===requestedPortfolio);if(item)loadEdit(item); },[action,requestedPortfolio,rows,editIdx]);
  function loadEdit(item:Portfolio) { setTitleError(''); setEditIdx(item.idx);setSavedStyleLabels(item.styleLabels??{}); setForm({title:item.title,customerName:item.customerName??'',customerIndustry:item.customerIndustry??'',quoteAmount:item.quoteAmount==null?'':String(item.quoteAmount),postcode:item.postcode??'',customerAddress:item.customerAddress??'',customerAddressDetail:item.customerAddressDetail??'',description:item.description??'',visibilityStatus:item.visibilityStatus,styleTags:Array.isArray(item.styleTags)?item.styleTags:[]}); setImages(item.images.map((image,index)=>({url:image.url,preview:safeImageUrl(image.url)??'',representative:image.representative===1 || (!item.images.some(row=>row.representative===1)&&index===0)}))); }
  function startEdit(item:Portfolio,business:string) { setSelectedBusiness(business); loadEdit(item); navigate('edit',business,item.idx); }
  function reset() { images.forEach(item=>{if(item.file)URL.revokeObjectURL(item.preview);}); setImages([]);setForm(blank());setSavedStyleLabels({});setTitleError('');setEditIdx(0);navigate(); }
  function addFiles(files:FileList|null) { if (!files)return; const list=Array.from(files); if (images.length+list.length>5) {setError('이미지는 최대 5장까지 등록할 수 있습니다.');return;} if(list.some(file=>!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)) {setError('5MB 이하의 JPG, PNG, WEBP 이미지만 등록할 수 있습니다.');return;} setImages(prev=>[...prev,...list.map((file,index)=>({file,preview:URL.createObjectURL(file),representative:prev.length===0&&index===0}))]);setError(''); if(fileInput.current)fileInput.current.value=''; }
  function removeImage(index:number) { setImages(prev=>{const next=prev.filter((_,i)=>i!==index);if(prev[index].file)URL.revokeObjectURL(prev[index].preview);if(next.length&&!next.some(item=>item.representative))next[0]={...next[0],representative:true};return next;}); }
  async function refresh() { const codes=selectedBusiness?[selectedBusiness]:allowed.map(item=>item.businessCode);setRows((await Promise.all(codes.map(async code=>(await request<Portfolio[]>(`/partner/businesses/${code}/portfolios`)).map(row=>({...row,businessCode:code}))))).flat()); }
  async function save(event:FormEvent) { event.preventDefault();if(busy||!selectedBusiness||action==='edit'&&!editIdx)return; const manualTitle=form.title.trim(), customerName=form.customerName.trim();if(!manualTitle&&!customerName){setTitleError('포트폴리오 제목 또는 포트폴리오 대상 업체명 중 하나를 입력해 주세요.');titleInput.current?.focus();return;}setTitleError('');setBusy(true);setError('');try { const files=images.filter(item=>item.file).map(item=>item.file!);const payload={...form,title:manualTitle,customerName,quoteAmount:Number(form.quoteAmount.replaceAll(',','')),images:images.map(item=>({...(item.url?{url:item.url}:{newIndex:files.indexOf(item.file!)}),representative:item.representative}))}; const data=new FormData();data.set('payload',JSON.stringify(payload)); files.forEach(file=>data.append('images',file));await request(editIdx?`/partner/portfolios/${editIdx}`:`/partner/businesses/${selectedBusiness}/portfolios`,{method:editIdx?'PUT':'POST',body:data});await refresh();window.alert(editIdx?'포트폴리오가 수정되었습니다.':'포트폴리오가 저장되었습니다.');reset(); } catch(e){const message=e instanceof Error&&/^[가-힣\s.,!?()0-9]+$/.test(e.message)?e.message:'포트폴리오 저장 중 오류가 발생했습니다. 다시 시도해 주세요.';setError(message);if(action==='edit')window.alert(message);}finally{setBusy(false);} }
  async function remove(item:Portfolio) {if(busy||!window.confirm('이 포트폴리오를 삭제하시겠습니까?'))return;setBusy(true);try{await request(`/partner/portfolios/${item.idx}`,{method:'DELETE'});await refresh();}catch(e){setError(e instanceof Error?e.message:'삭제하지 못했습니다.');}finally{setBusy(false);} }
  return <div className="portfolio-management"><div className="portfolio-heading is-main"><div><h2>포트폴리오 관리</h2><p>내 업체의 포트폴리오를 등록하고 수정하거나 관리할 수 있습니다.</p></div>{!inForm&&<button type="button" className="mypage-primary" onClick={()=>{setForm(blank());setImages([]);setTitleError('');setEditIdx(0);navigate('create',requestedBusiness);}}>포트폴리오 등록</button>}{inForm&&<div className="portfolio-actions"><button type="button" className="mypage-secondary" disabled={busy} onClick={() => { if (window.confirm('작성 중인 내용을 취소하시겠습니까?')) reset(); }}>취소</button><button type="submit" form={creating?'portfolio-create-form':'portfolio-edit-form'} className="mypage-primary" disabled={busy}>{busy ? '저장 중...' : '저장'}</button></div>}</div>
    {inForm ? <form id={creating?'portfolio-create-form':'portfolio-edit-form'} className="portfolio-form" onSubmit={save}>
      <section className="business-profile-card portfolio-section">
        <h4>포트폴리오 기본정보</h4>
        <div className="portfolio-fields">
          <label><span>포트폴리오 등록 업체 <span className="portfolio-required">*</span></span><select required value={selectedBusiness} disabled={editIdx > 0} onChange={event => setSelectedBusiness(event.target.value)}>
            <option value="">업체를 선택해 주세요</option>
            {allowed.map(item => <option key={item.businessCode} value={item.businessCode}>{item.name}</option>)}
          </select></label>
          <label><span>포트폴리오 제목</span><input ref={titleInput} maxLength={200} value={form.title} aria-invalid={!!titleError} aria-describedby={titleError?'portfolio-title-error':undefined} onChange={event => { setForm({...form, title:event.target.value}); if(event.target.value.trim()||form.customerName.trim())setTitleError(''); }} /><small className="business-profile-hint">제목을 입력하면 해당 제목으로 등록됩니다. 비워두면 포트폴리오 대상 업체명이 제목으로 자동 사용됩니다.<br />두 항목 중 하나는 반드시 입력해 주세요.</small>{titleError&&<small id="portfolio-title-error" className="portfolio-title-error" role="alert">{titleError}</small>}</label>
          <div className="portfolio-three">
            <label><span>포트폴리오 대상 업체명</span><input maxLength={150} value={form.customerName} aria-invalid={!!titleError} aria-describedby={titleError?'portfolio-title-error':undefined} onChange={event => { setForm({...form, customerName:event.target.value}); if(event.target.value.trim()||form.title.trim())setTitleError(''); }} /></label>
            <label><span>포트폴리오 대상 업체 업종 <span className="portfolio-required">*</span></span><select required value={form.customerIndustry} onChange={event => setForm({...form, customerIndustry:event.target.value})}>
              <option value="">업종을 선택해 주세요</option>
              {options.industries.map(value => <option key={value}>{value}</option>)}
            </select></label>
            <label><span>총 견적금액 <span className="portfolio-required">*</span></span><input required inputMode="numeric" value={form.quoteAmount} onChange={event => setForm({...form, quoteAmount:event.target.value.replace(/[^\d]/g,'').replace(/^0+(?=\d)/,'')})} /></label>
          </div>
          <label><span>우편번호 <span className="portfolio-required">*</span></span><PostcodeSearch postcode={form.postcode} onPostcodeChange={value => setForm({...form, postcode:value})} onSelect={value => setForm({...form, postcode:value.postcode, customerAddress:value.address})} detailInputId="portfolio-address-detail" required /></label>
          <div className="portfolio-two">
            <label><span>포트폴리오 대상 업체 주소 <span className="portfolio-required">*</span></span><input required maxLength={255} value={form.customerAddress} onChange={event => setForm({...form, customerAddress:event.target.value})} /></label>
            <label>상세주소<input id="portfolio-address-detail" maxLength={255} value={form.customerAddressDetail} onChange={event => setForm({...form, customerAddressDetail:event.target.value})} /></label>
          </div>
          <label>공개 상태<select value={form.visibilityStatus} onChange={event => setForm({...form, visibilityStatus:event.target.value})}>
            <option value="published">공개</option><option value="hidden">비공개</option>
          </select></label>
        </div>
      </section>
      <section className="business-profile-card portfolio-section">
        <h4>포트폴리오 스타일 <span>최대 5개 선택가능</span></h4>
        <div className="business-profile-chips">{styleChoices.map(option => <button key={option.value} type="button" className={form.styleTags.includes(option.value) ? 'is-selected' : ''} aria-pressed={form.styleTags.includes(option.value)} onClick={() => {
          if (!form.styleTags.includes(option.value) && form.styleTags.length >= 5) { setError('포트폴리오 스타일은 최대 5개까지 선택할 수 있습니다.'); return; }
          setError(''); setForm({...form, styleTags:form.styleTags.includes(option.value) ? form.styleTags.filter(tag => tag !== option.value) : [...form.styleTags, option.value]});
        }}>{option.label}</button>)}</div>
      </section>
      <section className="business-profile-card portfolio-section">
        <h4>포트폴리오 내용 및 설명</h4>
        <textarea value={form.description} onChange={event => setForm({...form, description:event.target.value})} maxLength={65000} />
      </section>
      <section className="business-profile-card portfolio-section">
        <h4>포트폴리오 이미지 <span>최대 5장</span></h4>
        <div className="business-profile-image-grid">{images.map((item, index) => <div className="business-profile-image-item" key={item.preview}>
          <div className="business-profile-image-tile"><button type="button" className="portfolio-image-preview" onClick={() => window.open(item.preview, '_blank', 'noopener,noreferrer')} aria-label={`이미지 ${index + 1} 크게 보기`}><img src={item.preview} alt={`포트폴리오 이미지 ${index + 1}`} /></button>{item.representative && <span className="business-profile-image-badge">대표이미지</span>}</div>
          <div className="business-profile-image-actions"><button type="button" className={item.representative ? 'is-representative' : undefined} disabled={item.representative} onClick={() => setImages(images.map((image, position) => ({...image, representative:position === index})))}>{item.representative ? '대표이미지' : '대표이미지 선택'}</button><button type="button" className="business-profile-image-remove" onClick={() => removeImage(index)}>삭제</button></div>
        </div>)}{images.length < 5 && <div className="business-profile-image-tile business-profile-image-add"><span aria-hidden="true">＋</span><button type="button" onClick={() => fileInput.current?.click()}>이미지 추가</button></div>}</div>
        <input ref={fileInput} className="business-profile-file-input" type="file" accept="image/jpeg,image/png,image/webp" multiple aria-label="포트폴리오 이미지 추가" onChange={event => addFiles(event.target.files)} />
      </section>
      <div className="portfolio-actions">
        <button type="button" className="mypage-secondary" disabled={busy} onClick={() => { if (window.confirm('작성 중인 내용을 취소하시겠습니까?')) reset(); }}>취소</button>
        <button type="submit" className="mypage-primary" disabled={busy}>{busy ? '저장 중...' : '저장'}</button>
      </div>
    </form> : <><label className="portfolio-filter">업체 <select value={selectedBusiness} onChange={event => setSelectedBusiness(event.target.value)}><option value="">전체</option>{allowed.map(item => <option key={item.businessCode} value={item.businessCode}>{item.name}</option>)}</select></label>{loading ? <p>포트폴리오를 불러오는 중입니다.</p> : rows.length ? <div className="partner-business-grid portfolio-gallery">{rows.slice((page - 1) * 20, page * 20).map(item => {
      const businessName = allowed.find(business => business.businessCode === item.businessCode)?.name ?? '업체 정보 없음';
      const representative = item.images.find(image => image.representative === 1)?.url ?? item.images[0]?.url;
      return <article key={item.idx} className="partner-business-card portfolio-card">
        <BusinessImage className="partner-business-image" url={safeImageUrl(representative)} alt={item.title} />
        <div className="partner-business-card-body">
          <h3 title={item.title}>{item.title}</h3>
          <p>{businessName}</p>
          <p>등록일 {new Date(item.createdAt).toLocaleDateString('ko-KR', { timeZone:'Asia/Seoul' })}</p>
          <span className={`partner-business-status ${item.visibilityStatus === 'published' ? 'is-approved' : 'is-pending'}`}>{item.visibilityStatus === 'published' ? '공개' : '비공개'}</span>
          <div className="partner-business-actions">
            <button type="button" className="partner-business-edit" onClick={() => startEdit(item, item.businessCode ?? selectedBusiness)}>수정</button>
            <button type="button" className="partner-business-hide" onClick={() => remove(item)}>삭제</button>
          </div>
        </div>
      </article>;
    })}</div> : <p className="mypage-empty">등록된 포트폴리오가 없습니다.</p>}{totalPages > 1 && <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />}</>}{error && <p className="mypage-feedback is-error" role="alert">{error}</p>}</div>;
}
