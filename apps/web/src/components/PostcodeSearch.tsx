'use client';

import { useEffect, useState } from 'react';
import './postcode-search.css';

const sdkUrl = 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
type PostcodeData = { zonecode: string; roadAddress: string; jibunAddress: string; address: string };
type PostcodeWindow = Window & { kakao?: { Postcode?: new (options: { oncomplete: (data: PostcodeData) => void }) => { open: () => void } } };
export type SelectedAddress = { postcode: string; address: string };
let sdkPromise: Promise<void> | null = null;

function loadPostcodeSdk(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('주소검색을 사용할 수 없습니다.'));
  if ((window as PostcodeWindow).kakao?.Postcode) return Promise.resolve();
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error('주소검색 응답이 지연되고 있습니다. 다시 시도해 주세요.')), 10000);
    const finish = () => window.clearTimeout(timeout);
    const existing = document.getElementById('opendamoa-postcode-sdk') as HTMLScriptElement | null;
    const script = existing ?? document.createElement('script');
    if (!existing) { script.id = 'opendamoa-postcode-sdk'; script.src = sdkUrl; script.async = true; }
    script.addEventListener('load', () => { finish(); (window as PostcodeWindow).kakao?.Postcode ? resolve() : reject(new Error('주소검색을 불러오지 못했습니다.')); }, { once:true });
    script.addEventListener('error', () => { finish(); reject(new Error('주소검색을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.')); }, { once:true });
    if (!existing) document.head.appendChild(script);
  }).catch(error => {
    document.getElementById('opendamoa-postcode-sdk')?.remove();
    sdkPromise = null;
    throw error;
  });
  return sdkPromise;
}

export function PostcodeSearch({ postcode, onPostcodeChange, onSelect, detailInputId, inputId, required = false }: {
  postcode: string;
  onPostcodeChange: (value: string) => void;
  onSelect: (value: SelectedAddress) => void;
  detailInputId: string;
  inputId?: string;
  required?: boolean;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    void loadPostcodeSdk().catch(cause => { if (active) setError(cause instanceof Error ? cause.message : '주소검색을 불러오지 못했습니다.'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  async function search() {
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      await loadPostcodeSdk();
      const Postcode = (window as PostcodeWindow).kakao?.Postcode;
      if (!Postcode) throw new Error('주소검색을 불러오지 못했습니다.');
      new Postcode({ oncomplete: data => {
        const address = data.roadAddress || data.jibunAddress || data.address;
        if (!/^\d{5}$/.test(data.zonecode) || !address) { setError('선택한 주소를 확인하지 못했습니다. 다시 검색해 주세요.'); return; }
        onSelect({ postcode: data.zonecode, address });
        window.requestAnimationFrame(() => document.getElementById(detailInputId)?.focus());
      } }).open();
    } catch (cause) { setError(cause instanceof Error ? cause.message : '주소검색 팝업을 열지 못했습니다. 다시 시도해 주세요.'); }
    finally { setLoading(false); }
  }
  return <>
    <span className="postcode-search-row"><input id={inputId} name="postcode" inputMode="numeric" required={required} value={postcode} onChange={event => onPostcodeChange(event.target.value)} /><button type="button" disabled={loading} onClick={search}>{loading ? '불러오는 중…' : '주소검색'}</button></span>
    {error && <small className="postcode-search-error" role="alert">{error}</small>}
  </>;
}
