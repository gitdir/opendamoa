'use client';
import { isProvinceSelected, isServiceRegionDisabled, serviceRegionNames, toggleProvinceSelection, useRegionOptions } from '../lib/regions';

import Script from 'next/script';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { PostcodeSearch } from './PostcodeSearch';
import { BusinessImage } from './BusinessImage';
import { safeImageUrl } from '../lib/businessApi';
import './business-profile.css';

const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const mapKey = process.env.NEXT_PUBLIC_KAKAO_MAP_JAVASCRIPT_KEY;
type Profile = {
  name: string; phone: string; email: string; contactMobile: string; postcode: string; address: string; addressDetail: string;
  description: string; categoryIdx: number; services: string[]; serviceRegions: string[]; keywords: string[];
  snsLinks: string[]; latitude: number | null; longitude: number | null; representativeImageUrl?: string | null;
  images?: Array<{ url: string; role: string }>;
};
type SelectedImage = { url?: string; file?: File; preview: string; representative: boolean };
type KakaoMaps = {
  load: (callback: () => void) => void;
  LatLng: new (lat: number, lng: number) => unknown;
  Map: new (element: HTMLElement, options: { center: unknown; level: number }) => unknown;
  Marker: new (options: { map: unknown; position: unknown }) => unknown;
  services: { Geocoder: new () => { addressSearch: (address: string, callback: (result: Array<{ x: string; y: string }>, status: string) => void) => void }; Status: { OK: string } };
};
type KakaoGlobal = Window & { kakao?: { maps: KakaoMaps } };
const empty: Profile = { name: '', phone: '', email:'', contactMobile: '', postcode: '', address: '', addressDetail: '', description: '', categoryIdx: 0, services: [], serviceRegions: [], keywords: [], snsLinks: [], latitude: null, longitude: null };

function asList(value: string) { return value.split(',').map(item => item.trim()).filter(Boolean); }
async function json<T>(path: string): Promise<T> {
  const response = await fetch(`${api}${path}`, { credentials: 'include', cache: 'no-store' });
  if (!response.ok) throw new Error(response.status === 401 ? '사업자회원 로그인이 필요합니다.' : '정보를 불러오지 못했습니다.');
  return response.json() as Promise<T>;
}
function loadedList(value: unknown): string[] {
  const data: unknown = typeof value === 'string' ? JSON.parse(value) : value;
  return Array.isArray(data) ? data.filter((item): item is string => typeof item === 'string') : [];
}

export function BusinessProfileForm({ businessCode, registration = false, embedded = false, topActions = false, onSaved, onCancel }: { businessCode?: string; registration?: boolean; embedded?: boolean; topActions?: boolean; onSaved?: () => void; onCancel?: () => void }) {
  const [form, setForm] = useState<Profile>(empty);
  const regions = useRegionOptions();
  const [categories, setCategories] = useState<Array<{ idx: number; name: string; parentIdx: number | null }>>([]);
  const [ready, setReady] = useState(false);
  const [denied, setDenied] = useState('');
  const [approvalPending, setApprovalPending] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState('');
  const [mapsReady, setMapsReady] = useState(false);
  const [mapStatus, setMapStatus] = useState(mapKey ? '' : '카카오 지도 키가 없어 지도 위치를 확인할 수 없습니다. 주소 입력은 계속할 수 있습니다.');
  const [geocodeAddress, setGeocodeAddress] = useState('');
  const [images, setImages] = useState<SelectedImage[]>([]);
  const [imagesChanged, setImagesChanged] = useState(false);
  const [servicesText, setServicesText] = useState('');
  const [keywordsText, setKeywordsText] = useState('');
  const [linkCount, setLinkCount] = useState(1);
  const savingRef = useRef(false);
  const mapNode = useRef<HTMLDivElement>(null);
  const addressRef = useRef('');
  const addressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const imagePreviews = useRef<string[]>([]);
  const formNode = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let active = true;
    Promise.all([json<{ memberType: string | null; roleCode: string }>('/account/auth/me'), json<Array<{ idx: number; name: string; parentIdx: number | null }>>(businessCode ? '/categories' : '/categories/registration')])
      .then(async ([account, categoryRows]) => {
        if (account.roleCode !== 'admin' && account.memberType !== 'business' && !(businessCode && account.memberType === 'general')) throw new Error('사업자회원만 이용할 수 있습니다.');
        const profile = businessCode
          ? await json<Profile>(`/partner/businesses/${businessCode}/profile`)
          : null;
        if (!businessCode && account.roleCode !== 'admin') {
          const eligibility = await json<{ approved: boolean }>('/partner/registrations/eligibility');
          if (!eligibility.approved) {
            const application = await json<{ statusCode: string } | null>('/account/business-application').catch(() => null);
            if (application?.statusCode === 'pending' && active) setApprovalPending(true);
            throw new Error('사업자회원 승인 후 업체를 등록할 수 있습니다.');
          }
        }
        if (!active) return;
        setIsAdmin(account.roleCode === 'admin');
        setCategories(categoryRows.filter(row => row.parentIdx === null));
        if (profile) { setForm({ ...empty, ...profile, email:profile.email ?? '', contactMobile: profile.contactMobile ?? '', postcode: profile.postcode ?? '', address: profile.address ?? '', addressDetail: profile.addressDetail ?? '', description: profile.description ?? '', latitude: profile.latitude == null ? null : Number(profile.latitude), longitude: profile.longitude == null ? null : Number(profile.longitude), serviceRegions: loadedList(profile.serviceRegions), keywords: loadedList(profile.keywords), snsLinks: loadedList(profile.snsLinks), services: profile.services ?? [] }); setLinkCount(Math.max(1, loadedList(profile.snsLinks).length)); setImages((profile.images ?? (profile.representativeImageUrl ? [{ url:profile.representativeImageUrl, role:'representative' }] : [])).map(item => ({ url:item.url, preview:item.url.startsWith('/business-images/') ? `${api}/partner/businesses/${businessCode}/images/preview?url=${encodeURIComponent(item.url)}` : safeImageUrl(item.url) ?? '', representative:item.role === 'representative' }))); addressRef.current = profile.address ?? ''; if (profile.address && (profile.latitude == null || profile.longitude == null)) setGeocodeAddress(profile.address); setServicesText((profile.services ?? []).join(', ')); setKeywordsText(loadedList(profile.keywords).join(', ')); }
      })
      .catch(error => { if (active) setDenied(error instanceof Error ? error.message : '정보를 불러오지 못했습니다.'); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [businessCode]);
  useEffect(() => () => { if (addressTimer.current) clearTimeout(addressTimer.current); }, []);

  useEffect(() => () => { for (const preview of imagePreviews.current) URL.revokeObjectURL(preview); }, []);

  useEffect(() => {
    if (!mapsReady || !mapNode.current || form.latitude == null || form.longitude == null) return;
    const maps = (window as KakaoGlobal).kakao?.maps;
    if (!maps) return;
    maps.load(() => {
      if (!mapNode.current) return;
      const point = new maps.LatLng(form.latitude!, form.longitude!);
      const map = new maps.Map(mapNode.current, { center: point, level: 4 });
      new maps.Marker({ map, position: point });
      setMapStatus('');
    });
  }, [mapsReady, form.latitude, form.longitude]);
  useEffect(() => {
    if (!mapsReady || !geocodeAddress) return;
    const maps = (window as KakaoGlobal).kakao?.maps;
    if (!maps) { setMapStatus('지도를 불러오지 못했습니다. 주소는 유지됩니다.'); return; }
    maps.load(() => new maps.services.Geocoder().addressSearch(geocodeAddress, (results, resultStatus) => {
      if (addressRef.current !== geocodeAddress) return;
      if (resultStatus !== maps.services.Status.OK || !results.length) { setMapStatus('주소의 지도 위치를 확인하지 못했습니다. 주소는 유지됩니다.'); setGeocodeAddress(''); return; }
      const latitude = Number(results[0].y), longitude = Number(results[0].x);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) { setMapStatus('지도 좌표를 확인하지 못했습니다.'); setGeocodeAddress(''); return; }
      setForm(current => current.address === geocodeAddress ? { ...current, latitude, longitude } : current);
      setGeocodeAddress('');
    }));
  }, [mapsReady, geocodeAddress]);

  function change<K extends keyof Profile>(key: K, value: Profile[K]) {
    setForm(current => ({ ...current, [key]: value }));
    setErrors(current => { const next = { ...current }; delete next[key]; return next; });
  }
  function changeAddress(address: string) {
    addressRef.current = address;
    change('address', address);
    setForm(current => ({ ...current, latitude: null, longitude: null }));
    if (addressTimer.current) clearTimeout(addressTimer.current);
    if (!address.trim()) { setGeocodeAddress(''); setMapStatus(''); return; }
    if (mapKey) {
      setMapStatus('주소의 지도 위치를 확인하는 중입니다.');
      addressTimer.current = setTimeout(() => setGeocodeAddress(address.trim()), 500);
    }
  }
  function validate() {
    const next: Record<string, string> = {};
    if (!form.name.trim()) next.name = '업체명을 입력해 주세요.';
    if (!/^\+?[0-9 ()-]{8,30}$/.test(form.phone.trim())) next.phone = '대표전화 형식을 확인해 주세요.';
    if (form.contactMobile && !/^\+?[0-9 ()-]{8,30}$/.test(form.contactMobile.trim())) next.contactMobile = '담당자 휴대전화 형식을 확인해 주세요.';
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = '이메일 형식을 확인해 주세요.';
    if (!/^\d{5}$/.test(form.postcode)) next.postcode = '5자리 우편번호를 입력해 주세요.';
    if (!form.address.trim()) next.address = '주소를 입력해 주세요.';
    if (!form.categoryIdx) next.categoryIdx = '업체 카테고리를 선택해 주세요.';
    const services = asList(servicesText), keywords = asList(keywordsText);
    if (services.length > 30 || services.some(value => value.length > 100) || new Set(services).size !== services.length) next.services = '제작종류는 중복 없이 30개까지 입력해 주세요.';
    if (keywords.length > 20 || keywords.some(value => value.length > 100) || new Set(keywords).size !== keywords.length) next.keywords = '키워드는 중복 없이 20개까지 입력해 주세요.';
    if (form.description.length > 200) next.description = '업체소개는 200자 이하로 입력해 주세요.';
    if (form.serviceRegions.length > 3) next.serviceRegions = '서비스지역은 3개까지 선택할 수 있습니다.';
    for (const link of form.snsLinks) { try { const url = new URL(link); if (!['https:', 'http:'].includes(url.protocol)) throw new Error(); } catch { next.snsLinks = '링크는 http 또는 https 주소로 입력해 주세요.'; break; } }
    setErrors(next);
    const first = Object.keys(next)[0];
    if (first) {
      window.alert('입력 정보를 확인해 주세요.');
      requestAnimationFrame(() => formNode.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus());
    }
    return !first;
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (savingRef.current || submitted || !validate()) return;
    savingRef.current = true; setSaving(true); setStatus('');
    const data = new FormData();
    data.set('profile', JSON.stringify({ ...form, services: asList(servicesText), keywords: asList(keywordsText), snsLinks: form.snsLinks.map(link => link?.trim()).filter(Boolean) }));
    if (!businessCode) for (const item of [...images].sort((a, b) => Number(b.representative) - Number(a.representative))) if (item.file) data.append('images', item.file);
    try {
      const response = await fetch(businessCode ? `${api}/partner/businesses/${businessCode}/profile` : `${api}/partner/registrations`, { method: businessCode ? 'PUT' : 'POST', credentials: 'include', body: data });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(typeof result?.message === 'string' ? result.message : '저장하지 못했습니다. 다시 시도해 주세요.');
      if (businessCode && imagesChanged) {
        const gallery = new FormData();
        const existing = images.filter(item => item.url).map(item => item.url!);
        const newFiles = images.filter(item => item.file);
        const representative = images.find(item => item.representative);
        gallery.set('existing', JSON.stringify(existing));
        gallery.set('representative', representative?.url ?? (representative?.file ? `new:${newFiles.indexOf(representative)}` : ''));
        for (const item of newFiles) gallery.append('images', item.file!);
        const imageResponse = await fetch(`${api}/partner/businesses/${businessCode}/images`, { method:'PUT', credentials:'include', body:gallery });
        if (!imageResponse.ok) throw new Error((await imageResponse.json().catch(() => null))?.message ?? '업체 이미지를 저장하지 못했습니다.');
      }
      setStatus(businessCode || isAdmin ? '업체 정보가 저장되었습니다.' : '업체 등록 신청이 접수되었습니다. 관리자 심사를 기다려 주세요.');
      if (!businessCode) setSubmitted(true);
      window.alert(businessCode || isAdmin ? '업체 정보가 저장되었습니다.' : '업체 등록 신청이 접수되었습니다.');
      const created = result as { businessCode?: string } | null;
      if (onSaved) onSaved();
      else window.location.assign(isAdmin && !businessCode && created?.businessCode ? `/manage-business/${created.businessCode}` : '/partner');
    } catch (error) { setStatus(error instanceof Error ? error.message : '저장하지 못했습니다.'); }
    finally { savingRef.current = false; setSaving(false); }
  }
  function chooseImage(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    if (!files.length) return;
    if (images.length + files.length > 5) { setErrors(current => ({ ...current, image: '업체 이미지는 최대 5장까지 등록할 수 있습니다.' })); return; }
    if (files.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)) { setErrors(current => ({ ...current, image: '5MB 이하 JPG, PNG, WEBP 이미지를 선택해 주세요.' })); return; }
    const additions = files.map((file, index) => { const preview = URL.createObjectURL(file); imagePreviews.current.push(preview); return { file, preview, representative:images.length === 0 && index === 0 }; });
    setImages(current => [...current, ...additions]); setImagesChanged(true);
    setErrors(current => { const next = { ...current }; delete next.image; return next; });
  }

  const Root = embedded ? 'div' : 'main';
  if (!ready) return <Root className="business-profile"><p>업체 정보를 확인하는 중입니다…</p></Root>;
  if (approvalPending) return <Root className={`business-approval-page${embedded ? ' business-approval-embedded' : ''}`}><section className="business-approval-card" aria-labelledby="business-approval-title"><div className="business-approval-icon" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 40V17l16-8 16 8v23M4 40h40M17 21h4m6 0h4m-14 7h4m6 0h4M21 40v-7h6v7" /></svg></div><span className="business-approval-badge">승인 대기</span><h1 id="business-approval-title">사업자회원 승인을 기다리고 있습니다</h1><p className="business-approval-description">등록하신 사업자 정보를 관리자가 확인하고 있습니다. 승인이 완료되면 업체 등록 및 관리 기능을 이용할 수 있습니다.</p><p className="business-approval-note">승인 전에는 업체 등록 및 수정이 제한됩니다.</p><a className="business-approval-back" href={embedded ? '/mypage?tab=business' : '/partner'}>돌아가기</a></section></Root>;
  if (denied) return <Root className={`business-approval-page business-denied-page${embedded ? ' business-approval-embedded' : ''}`}><section className="business-approval-card business-denied-card" aria-labelledby="business-denied-title"><div className="business-approval-icon" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 40V17l16-8 16 8v23M4 40h40M17 21h4m6 0h4m-14 7h4m6 0h4M21 40v-7h6v7" /></svg></div><span className="business-approval-badge">이용 안내</span><h1 id="business-denied-title">무료 업체 등록 안내</h1><p className="business-approval-description" role="alert">{denied}</p>{denied === '사업자회원만 이용할 수 있습니다.' && <p className="business-approval-note">업체 등록은 승인된 사업자회원 계정으로 이용해 주세요.</p>}<a className="business-approval-back" href={denied.includes('로그인') ? '/login?type=business' : embedded ? '/mypage?tab=business' : '/partner'}>돌아가기</a></section></Root>;
  return <Root className={`business-profile${registration ? ' business-profile-registration' : ''}${embedded ? ' business-profile-embedded' : ''}`}>
    <header className="business-profile-heading"><p>OpenDamoa BUSINESS</p><h1>{businessCode ? '업체 정보 수정' : '업체 등록 신청'}</h1><span>{businessCode ? '연결된 업체의 정보를 관리합니다.' : isAdmin ? '업체를 등록하고 정보를 관리합니다.' : '등록 신청 후 관리자 심사를 거쳐 업체가 생성됩니다.'}</span></header>
    <form ref={formNode} onSubmit={save} noValidate>
      {topActions && embedded && <div className="business-profile-actions business-profile-actions-top">
        {onCancel && <button type="button" className="business-profile-cancel" onClick={onCancel}>취소</button>}
        <button type="submit" disabled={saving || submitted}>{saving ? '저장 중…' : businessCode ? '업체 정보 저장' : '등록 신청'}</button>
      </div>}
      <section className="business-profile-card"><h2>업체 기본정보</h2><div className="business-profile-grid">
        <label className="business-profile-wide business-profile-category"><span>카테고리 <em>*</em></span><select name="categoryIdx" value={form.categoryIdx || ''} onChange={event => change('categoryIdx', Number(event.target.value))}><option value="">선택해 주세요</option>{categories.map(category => <option key={category.idx} value={category.idx}>{category.name}</option>)}</select>{errors.categoryIdx && <small role="alert">{errors.categoryIdx}</small>}</label>
        <label className="business-profile-wide"><span>업체명 <em>*</em></span><input name="name" required maxLength={150} value={form.name} onChange={event => change('name', event.target.value)} />{errors.name && <small role="alert">{errors.name}</small>}</label>
        <label className="business-profile-wide">업체소개 <span className="business-profile-counter">{form.description.length}/200</span><textarea name="description" maxLength={200} value={form.description} onChange={event => change('description', event.target.value)} />{errors.description && <small role="alert">{errors.description}</small>}</label>
        <label><span>전화번호 <em>*</em></span><input name="phone" type="tel" required value={form.phone} onChange={event => change('phone', event.target.value)} />{errors.phone && <small role="alert">{errors.phone}</small>}</label>
        <label>담당자 휴대전화<input name="contactMobile" type="tel" value={form.contactMobile} onChange={event => change('contactMobile', event.target.value)} />{errors.contactMobile && <small role="alert">{errors.contactMobile}</small>}</label>
        <label>이메일<input name="email" type="email" value={form.email} onChange={event => change('email', event.target.value)} />{errors.email && <small role="alert">{errors.email}</small>}</label>
        <label><span>우편번호 <em>*</em></span><PostcodeSearch required postcode={form.postcode} onPostcodeChange={value => change('postcode', value)} onSelect={({postcode,address}) => { if (addressTimer.current) clearTimeout(addressTimer.current); addressRef.current = address; setForm(current => ({...current,postcode,address,latitude:null,longitude:null})); setErrors(current => ({...current,postcode:'',address:''})); setMapStatus(mapKey ? '주소의 지도 위치를 확인하는 중입니다.' : '지도 키가 없어 주소 좌표를 저장하지 않았습니다.'); if (mapKey) setGeocodeAddress(address); }} detailInputId="business-profile-address-detail" />{errors.postcode && <small role="alert">{errors.postcode}</small>}</label>
        <label><span>주소 <em>*</em></span><input name="address" required value={form.address} onChange={event => changeAddress(event.target.value)} />{errors.address && <small role="alert">{errors.address}</small>}</label>
        <label>상세주소<input id="business-profile-address-detail" name="addressDetail" value={form.addressDetail} onChange={event => change('addressDetail', event.target.value)} /></label>
      </div><div className="business-profile-map">{mapKey && form.latitude != null && form.longitude != null ? <div ref={mapNode} className="business-profile-map-canvas" aria-label="업체 위치 지도" /> : <p>주소를 검색하면 지도 위치가 표시됩니다.</p>}</div>{mapStatus && <p role="status" className="business-profile-map-status">{mapStatus}</p>}</section>
      <section className="business-profile-card"><h2>업체 서비스 정보</h2><div className="business-profile-grid">
        <fieldset className="business-profile-wide"><legend>서비스지역 <span>최대 3개</span></legend><div className="business-profile-chips">{serviceRegionNames(regions).map(region => <button key={region} type="button" className={isProvinceSelected(regions,form.serviceRegions,region) ? 'is-selected' : ''} disabled={isServiceRegionDisabled(form.serviceRegions,region)} aria-pressed={isProvinceSelected(regions,form.serviceRegions,region)} onClick={() => setForm(current => ({ ...current, serviceRegions:toggleProvinceSelection(regions,current.serviceRegions,region) }))}>{region}</button>)}</div>{errors.serviceRegions && <small role="alert">{errors.serviceRegions}</small>}</fieldset>
        <label className="business-profile-wide">제공서비스 <span className="business-profile-hint">쉼표로 구분</span><input name="services" value={servicesText} onChange={event => setServicesText(event.target.value)} placeholder="간판, 실사출력" />{errors.services && <small role="alert">{errors.services}</small>}</label>
        <label className="business-profile-wide">키워드 <span className="business-profile-hint">쉼표로 구분</span><input name="keywords" value={keywordsText} onChange={event => setKeywordsText(event.target.value)} placeholder="LED, 디자인" />{errors.keywords && <small role="alert">{errors.keywords}</small>}</label>
      </div></section>
      <section className="business-profile-card"><h2>이미지 / 온라인 채널</h2><div className="business-profile-grid">
        <div className="business-profile-wide business-profile-links"><strong>링크 (최대 5개)</strong>{Array.from({ length: linkCount }, (_, index) => <div className="business-profile-link-row" key={index}><input name={index === 0 ? 'snsLinks' : undefined} type="url" aria-label={`링크 ${index + 1}`} value={form.snsLinks[index] ?? ''} onChange={event => setForm(current => { const links = [...current.snsLinks]; links[index] = event.target.value; return { ...current, snsLinks: links }; })} placeholder="https://..." />{index > 0 && <button type="button" onClick={() => { setForm(current => ({ ...current, snsLinks:current.snsLinks.filter((_, position) => position !== index) })); setLinkCount(current => current - 1); }}>제거</button>}</div>)}{linkCount < 5 && <button type="button" className="business-profile-link-add" onClick={() => setLinkCount(current => current + 1)}>+ 링크 추가</button>}{errors.snsLinks && <small role="alert">{errors.snsLinks}</small>}</div>
        <div className="business-profile-wide business-profile-upload"><strong>업체 이미지 (최대 5장)</strong><div className="business-profile-image-grid">{images.map((item, index) => <div className="business-profile-image-item" key={item.url ?? item.preview}><div className="business-profile-image-tile"><BusinessImage url={item.preview || null} alt={`업체 이미지 ${index + 1}`} className="business-profile-image-render" />{item.representative && <span className="business-profile-image-badge">대표이미지</span>}</div><div className="business-profile-image-actions"><button type="button" className={item.representative ? "is-representative" : undefined} disabled={item.representative} onClick={() => { setImages(current => current.map((image, position) => ({ ...image, representative:position === index }))); setImagesChanged(true); }}>{item.representative ? "대표이미지" : "대표이미지 선택"}</button><button type="button" className="business-profile-image-remove" onClick={() => { setImages(current => { const next = current.filter((_, position) => position !== index); if (item.representative && next.length) next[0] = { ...next[0], representative:true }; return next; }); setImagesChanged(true); }}>삭제</button></div></div>)}{images.length < 5 && <div className="business-profile-image-tile business-profile-image-add"><span aria-hidden="true">＋</span><button type="button" onClick={() => imageInput.current?.click()}>이미지 추가</button></div>}<input ref={imageInput} className="business-profile-file-input" name="images" type="file" multiple accept="image/jpeg,image/png,image/webp" aria-label="업체 이미지 추가" onChange={chooseImage} /></div>{errors.image && <small role="alert">{errors.image}</small>}</div>
      </div></section>
      {status && <p className="business-profile-status" role="status">{status}</p>}
      <div className="business-profile-actions">{onCancel ? <button type="button" className="business-profile-cancel" onClick={onCancel}>취소</button> : <a href="/partner">취소</a>}<button type="submit" disabled={saving || submitted}>{saving ? '저장 중…' : businessCode ? '업체 정보 저장' : embedded && topActions ? '등록 신청' : isAdmin ? '업체 등록' : '등록 신청'}</button></div>
    </form>
    {mapKey && <Script src={`https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(mapKey)}&libraries=services&autoload=false`} strategy="afterInteractive" onReady={() => setMapsReady(true)} onError={() => setMapStatus('지도를 불러오지 못했습니다. 주소는 유지됩니다.')} />}
  </Root>;
}
