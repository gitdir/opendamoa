'use client';
import { isProvinceSelected, isServiceRegionDisabled, serviceRegionNames, toggleProvinceSelection, useRegionOptions } from '../../lib/regions';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BusinessImage } from '../../components/BusinessImage';
import { PostcodeSearch } from '../../components/PostcodeSearch';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Category = { idx:number; name:string; statusCode:string };
export type ApplicationDetail = { idx:number; businessName:string; categoryIdx:number; categoryName:string; applicantName:string; loginId:string; description:string|null; phone:string|null; email:string|null; contactMobile:string|null; postcode:string|null; address:string|null; addressDetail:string|null; services:unknown; serviceRegions:unknown; keywords:unknown; snsLinks:unknown; statusCode:string; rejectionReason:string|null; createdAt:string; images:Array<{idx:number;displayOrder:number;url:string}> };
type Image = { idx?:number; file?:File; preview:string; representative:boolean };
function values(value:unknown):string[] { try { const data:unknown = typeof value === 'string' ? JSON.parse(value) : value; return Array.isArray(data) ? data.filter((item):item is string => typeof item === 'string') : []; } catch { return []; } }
const split = (value:string) => value.split(',').map(item => item.trim()).filter(Boolean);
const imageUrl = (applicationIdx:number, imageIdx:number) => `${api}/admin/business-applications/${applicationIdx}/${imageIdx === 0 ? 'image' : `images/${imageIdx}`}`;

export function AdminBusinessApplicationEdit({ detail, categories, onSaved, onCancel, onPreview }: { detail:ApplicationDetail; categories:Category[]; onSaved:(detail:ApplicationDetail)=>void; onCancel:()=>void; onPreview:(url:string)=>void }) {
  const regions = useRegionOptions();
  const [form,setForm] = useState({ categoryIdx:detail.categoryIdx, name:detail.businessName, description:detail.description ?? '', phone:detail.phone ?? '', contactMobile:detail.contactMobile ?? '', email:detail.email ?? '', postcode:detail.postcode ?? '', address:detail.address ?? '', addressDetail:detail.addressDetail ?? '', services:values(detail.services).join(', '), serviceRegions:values(detail.serviceRegions), keywords:values(detail.keywords).join(', '), snsLinks:values(detail.snsLinks).length ? values(detail.snsLinks) : [''] });
  const [images,setImages] = useState<Image[]>(detail.images.map((image,index) => ({ idx:image.idx, preview:imageUrl(detail.idx,image.idx), representative:index === 0 })));
  const [error,setError] = useState('');
  const [saving,setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const previews = useRef<string[]>([]);
  useEffect(() => () => { previews.current.forEach(url => URL.revokeObjectURL(url)); }, []);
  function addFiles(files:FileList|null) {
    if (!files?.length) return;
    if (images.length + files.length > 5) { setError('업체 이미지는 최대 5장까지 등록할 수 있습니다.'); return; }
    if ([...files].some(file => !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5*1024*1024)) { setError('5MB 이하 JPG, PNG, WEBP 이미지만 등록할 수 있습니다.'); return; }
    const added = [...files].map((file,index) => { const preview=URL.createObjectURL(file); previews.current.push(preview); return { file,preview,representative:images.length === 0 && index === 0 }; });
    setImages([...images,...added]); setError('');
  }
  function close() { if (!saving && (!window.confirm('저장하지 않은 변경 사항을 취소하시겠습니까?'))) return; onCancel(); }
  async function save(event:FormEvent) {
    event.preventDefault(); if (saving) return;
    setSaving(true); setError('');
    const files = images.filter(image => image.file).map(image => image.file!);
    const payload = { ...form, description:form.description, services:split(form.services), keywords:split(form.keywords), snsLinks:form.snsLinks.map(link => link.trim()).filter(Boolean), latitude:null, longitude:null,
      images:images.map(image => ({ ...(image.file ? { newIndex:files.indexOf(image.file) } : { idx:image.idx }), representative:image.representative })) };
    const data = new FormData(); data.append('profile',JSON.stringify(payload)); files.forEach(file => data.append('images',file));
    try {
      const response = await fetch(`${api}/admin/business-applications/${detail.idx}`,{ method:'PUT',credentials:'include',body:data });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(typeof result?.message === 'string' ? result.message : '신청 정보를 저장하지 못했습니다.');
      onSaved(result as ApplicationDetail);
    } catch (cause) { setError(cause instanceof Error ? cause.message : '신청 정보를 저장하지 못했습니다.'); }
    finally { setSaving(false); }
  }
  return <form className="admin-form" onSubmit={save}>
    <p className="admin-business-application-meta">신청자 {detail.applicantName} ({detail.loginId}) · 신청일 {new Date(detail.createdAt).toLocaleString('ko-KR')} · {detail.statusCode === 'pending' ? '승인 대기' : '반려'}</p>
    {detail.rejectionReason && <p className="admin-message">반려 사유: {detail.rejectionReason}</p>}
    <label className="admin-business-application-category">카테고리<select value={form.categoryIdx} onChange={event => setForm({ ...form,categoryIdx:Number(event.target.value) })}>{categories.filter(item => item.statusCode === 'active' || item.idx === form.categoryIdx).map(item => <option key={item.idx} value={item.idx}>{item.name}</option>)}</select></label>
    <label>업체명<input required maxLength={150} value={form.name} onChange={event => setForm({ ...form,name:event.target.value })} /></label>
    <label>업체소개<textarea maxLength={200} value={form.description} onChange={event => setForm({ ...form,description:event.target.value })} /></label>
    <div className="admin-field-grid"><label>전화번호<input required value={form.phone} onChange={event => setForm({ ...form,phone:event.target.value })} /></label><label>담당자 휴대전화<input value={form.contactMobile} onChange={event => setForm({ ...form,contactMobile:event.target.value })} /></label><label>이메일<input type="email" value={form.email} onChange={event => setForm({ ...form,email:event.target.value })} /></label><label>우편번호<PostcodeSearch postcode={form.postcode} onPostcodeChange={postcode => setForm(current => ({ ...current,postcode }))} onSelect={({postcode,address}) => setForm(current => ({ ...current,postcode,address }))} detailInputId="application-address-detail" /></label><label>주소<input required value={form.address} onChange={event => setForm({ ...form,address:event.target.value })} /></label><label>상세주소<input id="application-address-detail" value={form.addressDetail} onChange={event => setForm({ ...form,addressDetail:event.target.value })} /></label></div>
    <fieldset className="admin-business-region-field"><legend>서비스지역 <span>최대 3개</span></legend><div className="admin-business-region-chips">{serviceRegionNames(regions).map(region => <button key={region} type="button" className={isProvinceSelected(regions,form.serviceRegions,region) ? 'is-selected' : ''} disabled={isServiceRegionDisabled(form.serviceRegions,region)} aria-pressed={isProvinceSelected(regions,form.serviceRegions,region)} onClick={() => setForm(current => ({ ...current, serviceRegions:toggleProvinceSelection(regions,current.serviceRegions,region) }))}>{region}</button>)}</div></fieldset>
    <div className="admin-field-grid"><label>제공서비스 (쉼표로 구분)<input value={form.services} onChange={event => setForm({ ...form,services:event.target.value })} /></label><label>키워드 (쉼표로 구분)<input value={form.keywords} onChange={event => setForm({ ...form,keywords:event.target.value })} /></label></div>
    <div className="admin-business-sns"><span>링크 (최대 5개)</span>{form.snsLinks.map((link,index) => <div className="admin-business-sns-row" key={index}><input type="url" aria-label={`링크 ${index+1}`} value={link} onChange={event => setForm(current => ({ ...current,snsLinks:current.snsLinks.map((value,position) => position === index ? event.target.value : value) }))} />{index > 0 && <button type="button" onClick={() => setForm(current => ({ ...current,snsLinks:current.snsLinks.filter((_,position) => position !== index) }))}>제거</button>}</div>)}{form.snsLinks.length < 5 && <button type="button" className="admin-business-sns-add" onClick={() => setForm(current => ({ ...current,snsLinks:[...current.snsLinks,''] }))}>+ 링크 추가</button>}</div>
    <fieldset className="admin-business-images"><legend>업체 이미지 (최대 5장)</legend><div className="admin-business-image-grid">{images.map((image,index) => <div className="admin-business-image-item" key={image.preview}><button type="button" className="admin-business-application-image-button" onClick={() => onPreview(image.preview)}><BusinessImage url={image.preview} alt={`업체 이미지 ${index+1}`} className="admin-business-image-preview" /></button>{image.representative && <span className="admin-business-image-badge">대표이미지</span>}<div className="admin-business-image-actions"><button type="button" className={image.representative ? "is-representative" : undefined} disabled={image.representative} onClick={() => setImages(images.map((item,position) => ({ ...item,representative:position === index })))}>{image.representative ? "대표이미지" : "대표이미지 선택"}</button><button type="button" className="admin-business-image-remove" onClick={() => { const next=images.filter((_,position) => position !== index); if (image.representative && next.length) next[0]={...next[0],representative:true}; setImages(next); }}>삭제</button></div></div>)}{images.length < 5 && <label className="admin-business-image-add is-clickable" role="button" tabIndex={0} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); input.current?.click(); } }}><span>＋</span><span>이미지 추가</span><input ref={input} className="admin-business-image-input" type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={event => { addFiles(event.target.files); event.target.value=''; }} /></label>}</div></fieldset>
    {error && <p role="alert" className="admin-message">{error}</p>}
    <div className="admin-form-actions"><button type="submit" className="admin-primary" disabled={saving}>{saving ? '저장 중…' : '저장'}</button><button type="button" disabled={saving} onClick={close}>취소</button></div>
  </form>;
}
