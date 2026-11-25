'use client';

import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';

type KakaoMaps = {
  load: (callback: () => void) => void;
  LatLng: new (latitude: number, longitude: number) => unknown;
  Map: new (container: HTMLElement, options: { center: unknown; level: number }) => unknown;
  Marker: new (options: { position: unknown; map: unknown }) => unknown;
  services: { Geocoder: new () => { addressSearch: (address: string, callback: (result: Array<{ x: string; y: string }>, status: string) => void) => void }; Status: { OK: string } };
};
type KakaoWindow = Window & { kakao?: { maps: KakaoMaps } };
const key = process.env.NEXT_PUBLIC_KAKAO_MAP_JAVASCRIPT_KEY;

function validCoordinates(latitude: string | null | undefined, longitude: string | null | undefined) {
  if (!latitude || !longitude) return null;
  const lat = Number(latitude), lng = Number(longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 ? { lat, lng } : null;
}

export function KakaoBusinessMap({ name, address, latitude, longitude, preview = false }: { name: string; address: string | null; latitude?: string | null; longitude?: string | null; preview?: boolean }) {
  const node = useRef<HTMLDivElement>(null);
  const initialized = useRef(false);
  const [loaded, setLoaded] = useState(false);
  const [position, setPosition] = useState(validCoordinates(latitude, longitude));
  const [status, setStatus] = useState(key ? '지도를 불러오는 중입니다.' : '지도 설정이 준비되면 이 주소를 지도에 표시합니다.');

  useEffect(() => {
    if (!loaded || !key || !node.current || initialized.current) return;
    const maps = (window as KakaoWindow).kakao?.maps;
    if (!maps) { setStatus('지도를 불러오지 못했습니다.'); return; }
    initialized.current = true;
    maps.load(() => {
      const show = (lat: number, lng: number) => {
        if (!node.current) return;
        const point = new maps.LatLng(lat, lng);
        const map = new maps.Map(node.current, { center: point, level: 4 });
        new maps.Marker({ position: point, map });
        setPosition({ lat, lng });
        setStatus('');
      };
      const saved = validCoordinates(latitude, longitude);
      if (saved) { show(saved.lat, saved.lng); return; }
      if (!address) { setStatus('표시할 주소가 없습니다.'); return; }
      // 저장 좌표가 없을 때만 원본 주소를 한 번 조회하며 결과를 DB에 자동 저장하지 않는다.
      new maps.services.Geocoder().addressSearch(address, (result, resultStatus) => {
        if (resultStatus !== maps.services.Status.OK || !result.length) { setStatus('지도를 표시하지 못했습니다. 주소를 확인해 주세요.'); return; }
        const lat = Number(result[0].y), lng = Number(result[0].x);
        if (!validCoordinates(String(lat), String(lng))) { setStatus('지도 좌표를 확인하지 못했습니다.'); return; }
        show(lat, lng);
      });
    });
  }, [loaded, address, latitude, longitude]);

  const destination = position ? `https://map.kakao.com/link/to/${encodeURIComponent(name)},${position.lat},${position.lng}` : address ? `https://map.kakao.com/link/search/${encodeURIComponent(address)}` : null;
  return <div className="business-map">
    {key && <><Script src={`https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&libraries=services&autoload=false`} strategy="afterInteractive" onReady={() => setLoaded(true)} onError={() => setStatus('지도를 불러오지 못했습니다.')} /><div ref={node} className="business-map-canvas" aria-label={`${name} 위치 지도`} /></>}
    {status && <p className="business-map-fallback" role="status">{status}</p>}
    {!preview && destination && <a className="business-map-link" href={destination} target="_blank" rel="noopener noreferrer">{position ? '카카오맵 길찾기' : '카카오맵에서 주소 검색'} ↗</a>}
  </div>;
}
