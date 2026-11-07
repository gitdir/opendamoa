import { BusinessCard } from '../../../components/BusinessCard';
import { BusinessPagination } from '../../../components/BusinessPagination';
import { getPublicApi, toBusiness, type BusinessPage } from '../../../lib/businessApi';

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; page?: string | string[] }> }) {
  const params = await searchParams;
  const keyword = typeof params.q === 'string' ? params.q.trim() : '';
  const page = typeof params.page === 'string' && /^[1-9]\d*$/.test(params.page) && Number(params.page) <= 100000 ? Number(params.page) : 1;
  let results: BusinessPage | null = null;
  let error = false;
  if (keyword && keyword.length <= 100) {
    try { results = await getPublicApi<BusinessPage>(`/businesses/search?q=${encodeURIComponent(keyword)}&pageSize=12&page=${page}`); }
    catch { error = true; }
  }
  return <main className="search-results"><h1 className="search-results-title">업체 검색</h1>
    {!keyword ? <p className="results-empty">검색어를 입력해 주세요.</p> : keyword.length > 100 ? <p className="results-empty">검색어는 100자 이하로 입력해 주세요.</p> : error ? <p className="results-empty" role="status">검색 결과를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p> : <><p className="search-results-summary">“{keyword}” 검색 결과 {results?.pagination.total ?? 0}개</p>{results?.items.length ? <><div className="business-grid">{results.items.map(item => <BusinessCard key={item.businessCode} business={toBusiness(item)} />)}</div><BusinessPagination pathname="/search" query={{ q: keyword }} page={results.pagination.page} totalPages={results.pagination.totalPages} /></> : <p className="results-empty">일치하는 업체가 없습니다. 다른 검색어를 입력해 주세요.</p>}</>}
  </main>;
}
