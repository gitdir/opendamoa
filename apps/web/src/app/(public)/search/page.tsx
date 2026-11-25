import { BusinessCard } from '../../../components/BusinessCard';
import { HomeBusinessSearch } from '../../../components/HomeBusinessSearch';
import { Pagination } from '../../../components/Pagination';
import { getPublicApi, toBusiness, type ApiCategory, type BusinessPage } from '../../../lib/businessApi';
import { businessListContext } from '../../../lib/businessListContext';

type SearchParams = Record<string, string | string[] | undefined>;
type Menu = { groupCode: string; targetType: string; categoryIdx: number | null; parentIdx: number | null };
type Region = { code: string; name: string; displayName: string; districts: string[] };

export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const keyword = typeof params.q === 'string' ? params.q.trim() : '';
  const region = typeof params.region === 'string' ? params.region.trim() : '';
  const district = typeof params.district === 'string' && region ? params.district.trim() : '';
  const categories = (Array.isArray(params.category) ? params.category : params.category ? [params.category] : []).filter(value => value.length > 0);
  const invalid = keyword.length > 100 || region.length > 100 || district.length > 100 || categories.length > 20 || categories.some(code => code.length > 60);
  const paginationQuery: Record<string, string | string[]> = {};
  if (keyword) paginationQuery.q = keyword;
  if (region) paginationQuery.region = region;
  if (district) paginationQuery.district = district;
  if (categories.length) paginationQuery.category = categories;
  const [menus, apiCategories, regions] = await Promise.all([
    getPublicApi<Menu[]>('/navigation').catch(() => []),
    getPublicApi<ApiCategory[]>('/categories').catch(() => []),
    getPublicApi<Region[]>('/businesses/regions').catch(() => []),
  ]);
  const categoryById = new Map(apiCategories.map(category => [category.idx, category]));
  const searchCategories = menus.filter(menu => menu.groupCode === 'business' && menu.targetType === 'category' && menu.parentIdx === null)
    .flatMap(menu => menu.categoryIdx == null ? [] : [categoryById.get(menu.categoryIdx)].filter((category): category is ApiCategory => Boolean(category)))
    .map(category => ({ code: category.code, name: category.name }));
  const selected = searchCategories.filter(category => !categories.length || categories.includes(category.code));
  const pageFor = (code: string) => businessListContext({ page: params[`page-${code}`] ?? (selected.length === 1 ? params.page : undefined) }).page;
  const sectionPages = Object.fromEntries(selected.map(({ code }) => [`page-${code}`, String(pageFor(code))]).filter(([, page]) => page !== '1'));
  const groups = invalid ? [] : await Promise.all(selected.map(async category => {
    const context = businessListContext({ ...paginationQuery, list: `category:${category.code}`, page: String(pageFor(category.code)) });
    const results = await getPublicApi<BusinessPage>(context.apiPath).catch(() => null);
    return { ...category, context, results };
  }));
  return <main className="search-results">
    <HomeBusinessSearch key={JSON.stringify([keyword, region, district, categories])} categories={searchCategories} regions={regions} initialValues={{ keyword, region, district, categories }} />
    <h1 className="search-results-title">업체 검색</h1>
    {invalid ? <p className="results-empty">검색 조건을 확인해 주세요.</p> : groups.length ? groups.map(({ code, name, results, context }) => <section key={code} className="business-section" aria-labelledby={`search-${code}`}>
      <div className="business-section-header"><h2 id={`search-${code}`} className="business-section-title">{name}</h2>{results && <span>{results.pagination.total}개</span>}</div>
      {!results ? <p className="results-empty" role="status">검색 결과를 불러오지 못했습니다.</p> : <>
        {results.items.length ? <div className="business-grid">{results.items.map(item => <BusinessCard key={item.businessCode} business={toBusiness(item, apiCategories)} listQuery={context.query} />)}</div> : <p className="results-empty">이 페이지에 표시할 업체가 없습니다.</p>}
        <Pagination pathname="/search" query={{ ...paginationQuery, ...sectionPages }} pageParam={`page-${code}`} page={results.pagination.page} totalPages={results.pagination.totalPages} ariaLabel={`${name} 검색 결과 페이지`} />
      </>}
    </section>) : <p className="results-empty">검색할 업체 종류가 없습니다.</p>}
  </main>;
}
