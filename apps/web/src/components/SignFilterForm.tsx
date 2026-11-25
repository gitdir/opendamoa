'use client';

import { useState } from 'react';

export type BusinessFilterRegion = { code: string; name: string; displayName: string; aliases: string[]; districts: string[] };

function SearchIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg>; }
function LocationIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>; }
function StoreIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10h18l-1.5-6h-15L3 10ZM5 10v10h14V10M9 20v-6h6v6"/><path d="M3 10c0 2 3 3 4.5 1 1.5 2 3.5 2 4.5 0 1.5 2 3.5 2 4.5 0 1.5 2 4.5 1 4.5-1"/></svg>; }
function LayersIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/></svg>; }

export function SignFilterForm({ keyword, initialRegion, initialDistrict, selectedTypes = [], regions, productionTypes = [], action = '/signs', label = '간판업체 검색' }: { keyword: string; initialRegion: string; initialDistrict: string; selectedTypes?: string[]; regions: BusinessFilterRegion[]; productionTypes?: string[]; action?: string; label?: string }) {
  const [regionCode, setRegionCode] = useState(regions.find(item => [item.code,item.name,item.displayName,...item.aliases].includes(initialRegion))?.code ?? '');
  const [district, setDistrict] = useState(initialDistrict);
  const region = regions.find(item => item.code === regionCode);
  const districts = region?.districts ?? [];
  return <form className={`home-search-panel signs-filter-panel${productionTypes.length ? '' : ' signs-filter-compact'}`} action={action} method="get" aria-label={label}>
    <div className="home-search-intro"><span className="home-search-store"><StoreIcon /></span><div><h2>원하는 업체 찾기</h2><p>{productionTypes.length ? '키워드, 지역, 제작 종류로 원하는 업체를 빠르게 찾아보세요.' : '키워드와 지역으로 원하는 업체를 빠르게 찾아보세요.'}</p></div></div>
    <div className="home-search-form">
      <div className="home-search-main-row">
        <label className="home-search-label" htmlFor="signs-keyword"><SearchIcon />키워드 검색</label>
        <input id="signs-keyword" name="q" className="home-search-control home-search-keyword" maxLength={100} defaultValue={keyword} placeholder="업체명 또는 키워드 입력" />
        <span className="home-search-input-divider" aria-hidden="true" />
        <label className="home-search-label" htmlFor="signs-region"><LocationIcon />지역</label>
        <input type="hidden" name="region" value={region?.name ?? ''} />
        <select id="signs-region" className="home-search-control" value={regionCode} onChange={event => { setRegionCode(event.target.value); setDistrict(''); }}><option value="">시/도 선택</option>{regions.map(item => <option key={item.code} value={item.code}>{item.displayName}</option>)}</select>
        <select name="district" aria-label="시/군/구" className="home-search-control" value={district} onChange={event => setDistrict(event.target.value)} disabled={!region || districts.length === 0}><option value="">시/군/구 선택</option>{districts.map(item => <option key={item} value={item}>{item}</option>)}</select>
        <button className="home-search-submit" type="submit"><SearchIcon />검색</button>
      </div>
      {productionTypes.length > 0 && <div className="home-search-category-row"><span className="home-search-label"><LayersIcon />제작 종류</span><div className="home-search-category-options">{productionTypes.map(type => <label key={type} className="home-search-category"><input type="checkbox" name="type" value={type} defaultChecked={selectedTypes.includes(type)} />{type}</label>)}</div></div>}
    </div>
  </form>;
}
