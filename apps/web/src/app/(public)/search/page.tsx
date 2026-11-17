import { BusinessCard } from '../../../components/BusinessCard';
import { Pagination } from '../../../components/Pagination';
import { getPublicApi, toBusiness, type BusinessPage } from '../../../lib/businessApi';
import { businessListContext } from '../../../lib/businessListContext';

type SearchParams = { q?: string | string[]; region?: string | string[]; district?: string | string[]; category?: string | string[]; page?: string | string[] };

export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const keyword = typeof params.q === 'string' ? params.q.trim() : '';
  const region = typeof params.region === 'string' ? params.region.trim() : '';
  const district = typeof params.district === 'string' && region ? params.district.trim() : '';
  const categories = (Array.isArray(params.category) ? params.category : params.category ? [params.category] : []).filter(value => value.length > 0);
  const page = typeof params.page === 'string' && /^[1-9]\d*$/.test(params.page) && Number(params.page) <= 100000 ? Number(params.page) : 1;
  const invalid = keyword.length > 100 || region.length > 100 || district.length > 100 || categories.length > 20 || categories.some(code => code.length > 60);
  const query = new URLSearchParams({ pageSize: '12', page: String(page) });
  if (keyword) query.set('q', keyword);
  if (region) query.set('region', region);
  if (district) query.set('district', district);
  categories.forEach(code => query.append('category', code));
  let results: BusinessPage | null = null;
  let error = false;
  if (!invalid) {
    try { results = await getPublicApi<BusinessPage>(`/businesses?${query.toString()}`); }
    catch { error = true; }
  }
  const paginationQuery: Record<string, string | string[]> = {};
  if (keyword) paginationQuery.q = keyword;
  if (region) paginationQuery.region = region;
  if (district) paginationQuery.district = district;
  if (categories.length) paginationQuery.category = categories;
  const listQuery = businessListContext({ list: 'search', page: String(page), ...paginationQuery }).query;
  return <main className="search-results"><h1 className="search-results-title">업체 검색</h1>
    {invalid ? <p className="results-empty">검색 조건을 확인해 주세요.</p> : error ? <p className="results-empty" role="status">검색 결과를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p> : <>
      <p className="search-results-summary">검색 결과 {results?.pagination.total ?? 0}개</p>
      {results?.items.length ? <><div className="business-grid">{results.items.map(item => <BusinessCard key={item.businessCode} business={toBusiness(item)} listQuery={listQuery} />)}</div><Pagination pathname="/search" query={paginationQuery} page={results.pagination.page} totalPages={results.pagination.totalPages} ariaLabel="검색 결과 페이지" /></> : <p className="results-empty">일치하는 업체가 없습니다. 다른 검색 조건을 선택해 주세요.</p>}
    </>}
  </main>;
}
