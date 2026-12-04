import { BusinessCard } from './BusinessCard';
import { Pagination } from './Pagination';
import { Suspense } from 'react';
import { BusinessGridSkeleton } from './PublicSkeletons';
import { PublicLoadingOverlay } from './PublicLoadingOverlay';
import { getPublicApi, toBusiness, type BusinessPage } from '../lib/businessApi';
import { businessListContext } from '../lib/businessListContext';
import { SignFilterForm, type BusinessFilterRegion } from './SignFilterForm';

type SearchParams = Record<string, string | string[] | undefined>;

export async function CategoryBusinessList({ code, name, pathname, page, filters }: { code: string; name: string; pathname: string; page: number; filters?: SearchParams }) {
  const context = businessListContext({ ...filters, list: `category:${code}`, page: String(page) });
  const query = new URLSearchParams(context.query);
  const keyword = query.get('q') ?? '';
  const region = query.get('region') ?? '';
  const district = query.get('district') ?? '';
  const regions = filters ? await getPublicApi<BusinessFilterRegion[]>('/businesses/regions').catch(() => []) : [];
  const results = <CategoryResults pathname={pathname} context={context} filters={{ q: keyword, region, district }} />;
  return <main className="signs-page"><h1 className="signs-page-title">{name}</h1>
    {filters && <>
      <p className="signs-page-intro">등록된 인테리어 업체를 이름, 키워드, 지역으로 찾아보세요.</p>
      <SignFilterForm key={JSON.stringify([keyword, region, district])} action={pathname} label="인테리어 업체 검색" keyword={keyword} initialRegion={region} initialDistrict={district} regions={regions} />
    </>}
    {page === 1 ? <Suspense fallback={<><BusinessGridSkeleton gridClass="signs-grid" /><PublicLoadingOverlay /></>}>{results}</Suspense> : results}
  </main>;
}

async function CategoryResults({ pathname, context, filters }: { pathname: string; context: ReturnType<typeof businessListContext>; filters: Record<string, string> }) {
  const query = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
  let results: BusinessPage | null = null;
  try { results = await getPublicApi<BusinessPage>(context.apiPath); }
  catch { /* 목록 요청 실패는 페이지 안에서 안내한다. */ }
  return !results ? <p className="results-empty" role="status">업체 목록을 불러오지 못했습니다.</p> : results.items.length ? <><div className="business-grid signs-grid">{results.items.map(item => <BusinessCard key={item.businessCode} business={toBusiness(item)} listQuery={context.query} />)}</div><Pagination pathname={pathname} query={query} page={context.page} totalPages={results.pagination.totalPages} ariaLabel="업체 목록 페이지" /></> : <p className="results-empty">{Object.keys(query).length ? '조건에 맞는 업체가 없습니다.' : '등록된 업체가 없습니다.'}</p>;
}
