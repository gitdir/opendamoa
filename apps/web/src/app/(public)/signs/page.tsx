import { BusinessCard } from '../../../components/BusinessCard';
import { Pagination } from '../../../components/Pagination';
import { Suspense } from 'react';
import { BusinessGridSkeleton, BusinessSearchSkeleton } from '../../../components/PublicSkeletons';
import { PublicLoadingOverlay } from '../../../components/PublicLoadingOverlay';
import { SignFilterForm } from '../../../components/SignFilterForm';
import { BreadcrumbStructuredData } from '../../../components/PublicStructuredData';
import { redirect } from 'next/navigation';
import { getPublicApi, toBusiness, type BusinessPage } from '../../../lib/businessApi';
import { businessListContext } from '../../../lib/businessListContext';
import type { Metadata } from 'next';

type Query = Record<string, string | string[] | undefined>;
export async function generateMetadata({ searchParams }: { searchParams: Promise<Query> }): Promise<Metadata> {
  const raw = await searchParams;
  const first = (key: string) => typeof raw[key] === 'string' ? (raw[key] as string).trim().slice(0, 100) : '';
  const pageInput = first('page');
  const page = /^[1-9]\d*$/.test(pageInput) && Number(pageInput) <= 100000 ? Number(pageInput) : 1;
  const query = new URLSearchParams();
  for (const key of ['q', 'region', 'district'] as const) if (first(key)) query.set(key, first(key));
  for (const type of [...new Set((Array.isArray(raw.type) ? raw.type : raw.type ? [raw.type] : []).map(value => value.trim().slice(0, 60)).filter(Boolean))]) query.append('type', type);
  if (page > 1) query.set('page', String(page));
  const context = [first('region'), first('district'), first('q')].filter(Boolean).join(' ');
  return {
    title: `${context ? `${context} ` : ''}간판업체${page > 1 ? ` ${page}페이지` : ''}`,
    description: `${context ? `${context} 조건의 ` : ''}간판 제작업체를 지역과 제작 종류별로 찾아보세요.${page > 1 ? ` ${page}페이지 업체 목록입니다.` : ''}`,
    alternates: { canonical: `/signs${query.size ? `?${query}` : ''}` },
  };
}
type FilterOptions = { regions: Array<{ code: string; name: string; displayName: string; aliases: string[]; districts: string[] }>; productionTypes: string[] };
export default async function SignBusinessesPage({ searchParams }: { searchParams: Promise<Query> }) {
  const raw = await searchParams;
  const directory = <SignDirectory raw={raw} />;
  if (Object.keys(raw).length) return directory;
  return <Suspense fallback={<main className="signs-page">
    <h1 className="signs-page-title">간판업체</h1>
    <p className="signs-page-intro">등록된 간판업체를 이름, 제작 종류, 지역으로 찾아보세요.</p>
    <BusinessSearchSkeleton signs />
    <BusinessGridSkeleton gridClass="signs-grid" />
    <PublicLoadingOverlay />
  </main>}>{directory}</Suspense>;
}

async function SignDirectory({ raw }: { raw: Query }) {
  const value = (key: string) => typeof raw[key] === 'string' ? (raw[key] as string).trim() : '';
  const keyword = value('q');
  const region = value('region');
  const district = value('district');
  const types = (Array.isArray(raw.type) ? raw.type : raw.type ? [raw.type] : []).map(type => type.trim());
  const pageValue = value('page');
  const page = /^[1-9]\d*$/.test(pageValue) && Number(pageValue) <= 100000 ? Number(pageValue) : 1;
  const listQuery = businessListContext({ list: 'signs', page: String(page), q: keyword, region, district, type: types }).query;
  let options: FilterOptions | null = null;
  let results: BusinessPage | null = null;
  let error = false;
  try { options = await getPublicApi<FilterOptions>('/businesses/sign-filters'); }
  catch { error = true; }
  const selectedRegion = options?.regions.find(item => [item.code,item.name,item.displayName,...item.aliases].includes(region));
  const invalid = [keyword, region, district].some(item => item.length > 100)
    || Boolean(district && !region)
    || types.length > (options?.productionTypes.length ?? 11)
    || types.some(type => !options?.productionTypes.includes(type))
    || Boolean(region && (!selectedRegion || district && !selectedRegion.districts.includes(district)));
  if (!invalid && !error) {
    const params = new URLSearchParams({ category: 'signs', pageSize: '12', page: String(page) });
    if (keyword) params.set('q', keyword);
    if (region) params.set('region', region);
    if (district) params.set('district', district);
    for (const type of new Set(types)) params.append('type', type);
    try { results = await getPublicApi<BusinessPage>(`/businesses${keyword ? '/search' : ''}?${params}`); }
    catch { error = true; }
  }
  if (results && page > Math.max(1, results.pagination.totalPages)) {
    // 필터 변경 뒤 남아 있는 오래된 페이지 번호는 유효한 마지막 페이지로 바로잡는다.
    const params = new URLSearchParams();
    if (keyword) params.set('q', keyword);
    if (region) params.set('region', region);
    if (district) params.set('district', district);
    for (const type of new Set(types)) params.append('type', type);
    params.set('page', String(Math.max(1, results.pagination.totalPages)));
    redirect(`/signs?${params}`);
  }
  return <main className="signs-page">
    <BreadcrumbStructuredData items={[{ name: '홈', path: '/' }, { name: '간판업체', path: '/signs' }]} />
    <h1 className="signs-page-title">간판업체</h1>
    <p className="signs-page-intro">등록된 간판업체를 이름, 제작 종류, 지역으로 찾아보세요.</p>
    {options && <SignFilterForm keyword={keyword} initialRegion={region} initialDistrict={district} selectedTypes={types} regions={options.regions} productionTypes={options.productionTypes} />}
    {invalid && !error ? <p className="results-empty" role="alert">검색 조건이 올바르지 않습니다. 지역과 제작종류를 다시 선택해 주세요.</p> : error ? <p className="results-empty" role="status">업체 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p> : results?.items.length ? <><div className="business-grid signs-grid">{results.items.map(item => <BusinessCard key={item.businessCode} business={toBusiness(item)} listQuery={listQuery} />)}</div><Pagination pathname="/signs" query={{ ...(keyword ? { q: keyword } : {}), ...(region ? { region } : {}), ...(district ? { district } : {}), ...(types.length ? { type: [...new Set(types)] } : {}) }} page={results.pagination.page} totalPages={results.pagination.totalPages} ariaLabel="업체 목록 페이지" /></> : <p className="results-empty">조건에 맞는 간판업체가 없습니다.</p>}
  </main>;
}
