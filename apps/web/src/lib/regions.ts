'use client';

import { useEffect, useState } from 'react';

export type RegionOption = { code: string; name: string; displayName: string; aliases: string[]; sortOrder: number; districts: string[] };
const nationwide = '전지역';
export function serviceRegionNames(regions: RegionOption[] | null | undefined): string[] {
  return [nationwide, ...new Set(regions?.map(item => item.displayName) ?? [])];
}
export function isServiceRegionDisabled(selected: string[], value: string): boolean {
  return value !== nationwide && selected.includes(nationwide);
}
export function provinceCode(regions: RegionOption[] | null | undefined, value: string): string | undefined {
  return regions?.find(item => [item.code,item.name,item.displayName,...item.aliases].includes(value))?.code;
}
export function isProvinceSelected(regions: RegionOption[] | null | undefined, selected: string[], value: string): boolean {
  const code = provinceCode(regions,value);
  return selected.some(item => code ? provinceCode(regions,item)===code : item===value);
}
export function toggleProvinceSelection(regions: RegionOption[] | null | undefined, selected: string[], value: string): string[] {
  if (value === nationwide) return selected.includes(nationwide) ? [] : [nationwide];
  if (isServiceRegionDisabled(selected, value)) return selected;
  if (isProvinceSelected(regions,selected,value)) {
    const code=provinceCode(regions,value);
    return selected.filter(item => code ? provinceCode(regions,item)!==code : item!==value);
  }
  return selected.length<3 ? [...selected,value] : selected;
}
const api = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export function useRegionOptions(enabled = true): RegionOption[] | null | undefined {
  const [regions, setRegions] = useState<RegionOption[] | null | undefined>(null);
  useEffect(() => {
    if (!enabled) { setRegions(null); return; }
    const controller = new AbortController();
    fetch(`${api}/businesses/regions`, { cache:'no-store', signal:controller.signal })
      .then(response => { if (!response.ok) throw new Error('지역 목록 오류'); return response.json() as Promise<RegionOption[]>; })
      .then(setRegions).catch(error => { if (error.name !== 'AbortError') setRegions(undefined); });
    return () => controller.abort();
  }, [enabled]);
  return regions;
}
