'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { PublicLoadingOverlay } from './PublicLoadingOverlay';

type Category = { code: string; name: string };
type Region = { code: string; name: string; displayName: string; districts: string[] };
type InitialValues = { keyword?: string; region?: string; district?: string; categories?: string[] };

function SearchIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg>; }
function LocationIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>; }
function StoreIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10h18l-1.5-6h-15L3 10ZM5 10v10h14V10M9 20v-6h6v6"/><path d="M3 10c0 2 3 3 4.5 1 1.5 2 3.5 2 4.5 0 1.5 2 3.5 2 4.5 0 1.5 2 4.5 1 4.5-1"/></svg>; }
function CategoryIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>; }

export function HomeBusinessSearch({ categories, regions, initialValues }: { categories: Category[]; regions: Region[]; initialValues?: InitialValues }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [keyword, setKeyword] = useState(initialValues?.keyword ?? '');
  const [regionCode, setRegionCode] = useState(() => regions.find(item => item.name === initialValues?.region || item.code === initialValues?.region)?.code ?? '');
  const [district, setDistrict] = useState(initialValues?.district ?? '');
  const [selected, setSelected] = useState<string[]>(initialValues?.categories ?? []);
  const region = regions.find(item => item.code === regionCode);
  const districts = region?.districts ?? [];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (keyword.trim()) params.set('q', keyword.trim());
    if (region) params.set('region', region.name);
    if (district) params.set('district', district);
    selected.forEach(code => params.append('category', code));
    startTransition(() => router.push(`/search${params.size ? `?${params.toString()}` : ''}`));
  }

  return <section className="home-search-panel home-business-search" aria-label="업체 검색"><PublicLoadingOverlay active={isPending} />
    <div className="home-search-intro"><span className="home-search-store"><StoreIcon /></span><div><h2>원하는 업체 찾기</h2><p>키워드, 지역, 업체 종류로 원하는 업체를 빠르게 찾아보세요.</p></div></div>
    <form className="home-search-form" onSubmit={submit}>
      <div className="home-search-main-row">
        <label className="home-search-label" htmlFor="home-business-keyword"><SearchIcon />키워드 검색</label>
        <input id="home-business-keyword" className="home-search-control home-search-keyword" value={keyword} onChange={event => setKeyword(event.target.value)} maxLength={100} placeholder="업체명 또는 키워드 입력" />
        <span className="home-search-input-divider" aria-hidden="true" />
        <label className="home-search-label" htmlFor="home-business-region"><LocationIcon />지역</label>
        <select id="home-business-region" className="home-search-control" value={regionCode} onChange={event => { setRegionCode(event.target.value); setDistrict(''); }}><option value="">시/도 선택</option>{regions.map(item => <option key={item.code} value={item.code}>{item.displayName}</option>)}</select>
        <select aria-label="시/군/구" className="home-search-control" value={district} disabled={!region} onChange={event => setDistrict(event.target.value)}><option value="">시/군/구 선택</option>{districts.map(name => <option key={name} value={name}>{name}</option>)}</select>
        <button className="home-search-submit" type="submit"><SearchIcon />검색</button>
      </div>
      <div className="home-search-category-row"><span className="home-search-label"><CategoryIcon />업체 종류</span><div className="home-search-category-options">{categories.map(item => <label className="home-search-category" key={item.code}><input type="checkbox" checked={selected.includes(item.code)} onChange={event => setSelected(current => event.target.checked ? [...current, item.code] : current.filter(code => code !== item.code))} />{item.name}</label>)}</div></div>
    </form>
  </section>;
}
