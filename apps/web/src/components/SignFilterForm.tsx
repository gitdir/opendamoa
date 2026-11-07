'use client';

import { useState } from 'react';

type Region = { name: string; districts: string[] };

function SearchIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></svg>; }
function LocationIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M12 21s7-6.1 7-12a7 7 0 0 0-14 0c0 5.9 7 12 7 12Z" /><circle cx="12" cy="9" r="2.4" /></svg>; }
function LayersIcon() { return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5" /></svg>; }

export function SignFilterForm({ keyword, initialRegion, initialDistrict, selectedTypes, regions, productionTypes }: { keyword: string; initialRegion: string; initialDistrict: string; selectedTypes: string[]; regions: Region[]; productionTypes: string[] }) {
  const [region, setRegion] = useState(initialRegion);
  const [district, setDistrict] = useState(initialDistrict);
  const districts = regions.find(item => item.name === region)?.districts ?? [];
  return <form className="signs-filter" action="/signs" method="get">
    <div className="signs-filter-top">
      <label className="signs-filter-label" htmlFor="signs-keyword"><SearchIcon />업체명 검색</label>
      <input id="signs-keyword" name="q" className="signs-keyword" maxLength={100} defaultValue={keyword} placeholder="업체명 또는 키워드 입력" />
      <span className="signs-filter-divider" aria-hidden="true" />
      <label className="signs-filter-label" htmlFor="signs-region"><LocationIcon />지역</label>
      <div className="signs-region-controls">
        <select id="signs-region" name="region" value={region} onChange={event => { setRegion(event.target.value); setDistrict(''); }}><option value="">시/도</option>{regions.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}</select>
        <select name="district" aria-label="시/군/구" value={district} onChange={event => setDistrict(event.target.value)} disabled={!region || districts.length === 0}><option value="">시/군/구</option>{districts.map(item => <option key={item} value={item}>{item}</option>)}</select>
      </div>
      <button className="signs-filter-submit" type="submit"><SearchIcon />검색</button>
    </div>
    <div className="signs-filter-bottom">
      <span className="signs-filter-label"><LayersIcon />제작종류</span>
      <div className="signs-type-options">{productionTypes.map(type => <label key={type} className="signs-type-option"><input type="checkbox" name="type" value={type} defaultChecked={selectedTypes.includes(type)} /><span>{type}</span></label>)}</div>
    </div>
  </form>;
}
