import { BusinessCard } from './BusinessCard';
import { Pagination } from './Pagination';
import { Suspense } from 'react';
import { BusinessGridSkeleton } from './PublicSkeletons';
import { getPublicApi, toBusiness, type BusinessPage } from '../lib/businessApi';
import { businessListContext } from '../lib/businessListContext';

export function CategoryBusinessList({ code, name, pathname, page }: { code: string; name: string; pathname: string; page: number }) {
  const results = <CategoryResults code={code} pathname={pathname} page={page} />;
  return <main className="signs-page"><h1 className="signs-page-title">{name}</h1>
    {page === 1 ? <Suspense fallback={<BusinessGridSkeleton gridClass="signs-grid" />}>{results}</Suspense> : results}
  </main>;
}

async function CategoryResults({ code, pathname, page }: { code: string; pathname: string; page: number }) {
  const listQuery = businessListContext({ list: `category:${code}`, page: String(page) }).query;
  let results: BusinessPage | null = null;
  try { results = await getPublicApi<BusinessPage>(`/businesses?category=${encodeURIComponent(code)}&page=${page}&pageSize=12`); }
  catch { /* 목록 요청 실패는 페이지 안에서 안내한다. */ }
  return !results ? <p className="results-empty" role="status">업체 목록을 불러오지 못했습니다.</p> : results.items.length ? <><div className="business-grid signs-grid">{results.items.map(item => <BusinessCard key={item.businessCode} business={toBusiness(item)} listQuery={listQuery} />)}</div><Pagination pathname={pathname} query={{}} page={page} totalPages={results.pagination.totalPages} ariaLabel="업체 목록 페이지" /></> : <p className="results-empty">등록된 업체가 없습니다.</p>;
}
