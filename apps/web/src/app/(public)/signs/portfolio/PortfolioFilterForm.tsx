'use client';

import { useState } from 'react';

export type PortfolioRegion={code:string;name:string;displayName:string;aliases:string[];districts:string[]};
export type PortfolioStyleOption={value:string;label:string};
function LayersIcon(){return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/></svg>}
function SearchIcon(){return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>}
function PinIcon(){return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>}

export function PortfolioFilterForm({keyword,initialRegion,initialDistrict,selectedConcepts,regions,concepts,category='signs'}:{keyword:string;initialRegion:string;initialDistrict:string;selectedConcepts:string[];regions:PortfolioRegion[];concepts:PortfolioStyleOption[];category?:string}) {
  const [regionCode,setRegionCode]=useState(regions.find(item=>[item.code,item.name,item.displayName,...item.aliases].includes(initialRegion))?.code??'');
  const [district,setDistrict]=useState(initialDistrict);
  const region=regions.find(item=>item.code===regionCode);
  return <form action={`/${category}/portfolio`} method="get" className="portfolio-search" aria-label="포트폴리오 검색">
    <div className="portfolio-search-main">
      <strong className="portfolio-search-label"><SearchIcon/> 키워드 검색</strong>
      <div className="portfolio-keyword"><input name="q" maxLength={100} defaultValue={keyword} aria-label="포트폴리오 제목 또는 업체명 검색" placeholder="포트폴리오 제목 또는 업체명 검색" /></div>
      <strong className="portfolio-search-label portfolio-search-region-label"><PinIcon/> 지역</strong>
      <input type="hidden" name="region" value={region?.name??''} />
      <select aria-label="시/도 선택" value={regionCode} onChange={event=>{setRegionCode(event.target.value);setDistrict('');}}><option value="">시/도 선택</option>{regions.map(item=><option key={`${item.code}:${item.name}`} value={item.code}>{item.displayName}</option>)}</select>
      <select name="district" aria-label="시/군/구 선택" value={district} disabled={!region||!region.districts.length} onChange={event=>setDistrict(event.target.value)}><option value="">시/군/구 선택</option>{region?.districts.map(item=><option key={item} value={item}>{item}</option>)}</select>
      <button type="submit" className="portfolio-search-submit"><SearchIcon/>검색</button>
    </div>
    {concepts.length>0&&<div className="portfolio-search-concepts"><strong className="portfolio-search-label"><LayersIcon/> 스타일 선택</strong><div className="portfolio-concept-options">{concepts.map(item=><label key={item.value}><input type="checkbox" name="concept" value={item.value} defaultChecked={selectedConcepts.includes(item.value)} />{item.label}</label>)}</div></div>}
  </form>;
}
