'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { PublicLoadingOverlay } from './PublicLoadingOverlay';
import { businessTypes, districtsByRegion, type MatchSelection } from '../data/matching';

function StorefrontIcon() {
  return <svg aria-hidden="true" viewBox="0 0 48 48" fill="none" className="match-icon">
    <path d="M8 20v21h32V20" stroke="#0c1c4d" strokeWidth="2.4" strokeLinejoin="round" />
    <path d="M6 19 10 8h28l4 11" fill="#fff" stroke="#0c1c4d" strokeWidth="2.4" strokeLinejoin="round" />
    <path d="M10 8h7l-2 11H6L10 8Zm14 0h7l2 11h-9V8Z" fill="#f20b35" />
    <path d="M6 19c0 3 2 5 4.5 5S15 22 15 19c0 3 2 5 4.5 5S24 22 24 19c0 3 2 5 4.5 5S33 22 33 19c0 3 2 5 4.5 5S42 22 42 19" stroke="#0c1c4d" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M14 41V29h10v12M29 30h6v6h-6" stroke="#0c1c4d" strokeWidth="2.4" strokeLinejoin="round" />
    <path d="M5 42h38" stroke="#0c1c4d" strokeWidth="2.4" strokeLinecap="round" />
  </svg>;
}

export function MatchPanel({ initial }: { initial?: Partial<MatchSelection> }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [businessType, setBusinessType] = useState(initial?.businessType ?? '');
  const [region, setRegion] = useState(initial?.region ?? '');
  const [district, setDistrict] = useState(initial?.district ?? '');
  const [openType, setOpenType] = useState<MatchSelection['openType']>(initial?.openType === 'renewal' ? 'renewal' : 'new');
  const [submitted, setSubmitted] = useState(false);
  const field = 'match-field';
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (!businessType || !region) return;
    const query = new URLSearchParams({ businessType, region, district, openType });
    startTransition(() => router.push(`/match?${query.toString()}`));
  }
  return <form onSubmit={search} className="match-panel"><PublicLoadingOverlay active={isPending} />
    <div className="match-intro"><StorefrontIcon /><div className="match-intro-copy"><h2 className="match-title">내 가게에 맞는 업체 찾기</h2><p className="match-subtitle">업종, 지역, 오픈 형태를 선택하면 필요한 업체만<br className="match-desktop-break" /> 빠르게 보여드립니다.</p></div></div>
    <div className="match-industry"><label htmlFor="match-type" className="match-label">▣ 업종</label><select id="match-type" value={businessType} onChange={e => setBusinessType(e.target.value)} className={field}><option value="">업종을 선택하세요</option>{businessTypes.map(type => <option key={type}>{type}</option>)}</select>{submitted && !businessType && <p className="match-error">업종을 선택해 주세요.</p>}</div>
    <div className="match-region"><label htmlFor="match-region" className="match-label">♧ 지역</label><div className="match-region-fields"><select id="match-region" value={region} onChange={e => { setRegion(e.target.value); setDistrict(''); }} className={field}><option value="">시/도 선택</option>{Object.keys(districtsByRegion).map(item => <option key={item}>{item}</option>)}</select><select aria-label="시/군/구" value={district} onChange={e => setDistrict(e.target.value)} disabled={!region} className={field}><option value="">전체</option>{(districtsByRegion[region] ?? []).map(item => <option key={item}>{item}</option>)}</select></div>{submitted && !region && <p className="match-error">지역을 선택해 주세요.</p>}</div>
    <fieldset className="match-open-type"><legend className="match-label">▱ 오픈 형태</legend><div className="match-open-buttons">{[{ value: 'new', label: '신규 오픈' }, { value: 'renewal', label: '리뉴얼' }].map(item => <button key={item.value} type="button" aria-pressed={openType === item.value} onClick={() => setOpenType(item.value as MatchSelection['openType'])} className={`match-open-button ${openType === item.value ? 'is-selected' : ''}`}>{openType === item.value ? '✓ ' : '○ '}{item.label}</button>)}</div></fieldset>
    <div className="match-submit"><button type="submit" className="match-submit-button">⌕&nbsp; 맞춤 업체 찾기</button></div>
  </form>;
}
