import { BusinessCard } from '../../../components/BusinessCard';
import { HomeBusinessSearch } from '../../../components/HomeBusinessSearch';
import { Pagination } from '../../../components/Pagination';
import { getPublicApi, toBusiness, type ApiCategory, type BusinessPage } from '../../../lib/businessApi';
import { businessListContext } from '../../../lib/businessListContext';

type SearchParams = { q?: string | string[]; region?: string | string[]; district?: string | string[]; category?: string | string[]; page?: string | string[] };
type Menu = { groupCode: string; targetType: string; categoryIdx: number | null; parentIdx: number | null };
type Region = { code: string; name: string; displayName: string; districts: string[] };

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
  const [menus, apiCategories, regions] = await Promise.all([
    getPublicApi<Menu[]>('/navigation').catch(() => []),
    getPublicApi<ApiCategory[]>('/categories').catch(() => []),
    getPublicApi<Region[]>('/businesses/regions').catch(() => []),
  ]);
  const categoryById = new Map(apiCategories.map(category => [category.idx, category]));
  const searchCategories = menus.filter(menu => menu.groupCode === 'business' && menu.targetType === 'category' && menu.parentIdx === null)
    .flatMap(menu => menu.categoryIdx == null ? [] : [categoryById.get(menu.categoryIdx)].filter((category): category is ApiCategory => Boolean(category)))
    .map(category => ({ code: category.code, name: category.name }));
  return <main className="search-results">
    <HomeBusinessSearch key={JSON.stringify([keyword, region, district, categories])} categories={searchCategories} regions={regions} initialValues={{ keyword, region, district, categories }} />
    <h1 className="search-results-title">업체 검색</h1>
    {invalid ? <p className="results-empty">검색 조건을 확인해 주세요.</p> : error ? <p className="results-empty" role="status">검색 결과를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p> : <>
      <p className="search-results-summary">검색 결과 {results?.pagination.total ?? 0}개</p>
      {results?.items.length ? <><div className="business-grid">{results.items.map(item => <BusinessCard key={item.businessCode} business={toBusiness(item)} listQuery={listQuery} />)}</div><Pagination pathname="/search" query={paginationQuery} page={results.pagination.page} totalPages={results.pagination.totalPages} ariaLabel="검색 결과 페이지" /></> : <p className="results-empty">일치하는 업체가 없습니다. 다른 검색 조건을 선택해 주세요.</p>}
    </>}
  </main>;
}
