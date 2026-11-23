import { redirect } from 'next/navigation';
import { Pagination } from '../../../components/Pagination';
import { getPublicApi } from '../../../lib/businessApi';
import { formatNumber, monthlyWon, won } from './money';
import './franchise.css';

export type FranchiseQuery = Record<string, string | string[] | undefined>;

export function FranchiseStatisticsDisclaimer({ children }: { children: React.ReactNode }) {
  return <p className="franchise-statistics-disclaimer">{children}</p>;
}
type Industry = { industry: string; subindustry: string | null };
type Brand = {
  brandCode: string; brandName: string; corporation: string | null; industry: string | null;
  logoUrl?: string | null;
  subindustry: string | null; brandYear: string; storeCount: number | null; storeYear: string | null;
  startupBurdenWon: string | null; startupBurdenYear: string | null; averageSalesThousandWon: string | null;
};

export function safeFranchiseLogoUrl(url: string | null | undefined) {
  return url && /^\/site-assets\/[a-f0-9]{48}\.(png|jpg|webp)$/.test(url) ? url : null;
}
type Listing = { items: Brand[]; pagination: { page: number; total: number; totalPages: number } };

// Lucide 윤곽 아이콘 경로를 사용해 별도 이미지나 라이브러리 없이 분류를 표시한다.
const iconPaths = {
  categories: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  utensils: 'M3 2v7a4 4 0 0 0 8 0V2M7 2v20M21 2c-3 2-5 5-5 9v2h5M21 2v20',
  coffee: 'M10 2v2M14 2v2M6 2v2M3 20h18M4 7h14v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4ZM18 8h2a2 2 0 0 1 0 4h-2',
  store: 'M3 9l2-5h14l2 5M3 9h18v3a2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-4 0 2 2 0 0 1-2-2V9ZM5 14v6h14v-6',
  shopping: 'M6 3h12l3 4v13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7l3-4ZM3 7h18M16 11a4 4 0 0 1-8 0',
  briefcase: 'M8 6V4h8v2M3 7h18v14H3zM3 13h18M10 13v2h4v-2',
  search: 'M21 21l-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  sort: 'm3 7 4-4 4 4M7 3v14m6 0 4 4 4-4m-4 4V7',
  coins: 'M14 7c0 1.7-2.7 3-6 3S2 8.7 2 7s2.7-3 6-3 6 1.3 6 3ZM2 7v5c0 1.7 2.7 3 6 3m6-8v3m8 3c0 1.7-2.7 3-6 3s-6-1.3-6-3 2.7-3 6-3 6 1.3 6 3Zm-12 0v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5',
  chart: 'M3 3v18h18M8 16v-3m5 3V9m5 7V5',
  chevron: 'm6 9 6 6 6-6',
} as const;
type IconName = keyof typeof iconPaths;

function CatalogIcon({ name }: { name: IconName }) {
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={iconPaths[name]} /></svg>;
}

function industryIcon(brand: Brand): IconName {
  if (/커피|카페|음료/.test(brand.subindustry ?? '')) return 'coffee';
  if (brand.industry === '외식') return 'utensils';
  if (brand.industry === '도소매') return 'shopping';
  return brand.industry === '서비스' ? 'briefcase' : 'store';
}

function FilterControl({ icon, select, children }: { icon: IconName; select?: boolean; children: React.ReactNode }) {
  return <span className="franchise-filter-control">
    <CatalogIcon name={icon} />{children}{select && <CatalogIcon name="chevron" />}
  </span>;
}

const sorts = {
  'stores-desc': '가맹점 많은 순',
  'stores-asc': '가맹점 적은 순',
  'startup-asc': '창업비용 낮은 순',
  'startup-desc': '창업비용 높은 순',
  'sales-desc': '평균 매출 높은 순',
  name: '브랜드명 순',
};
const minimums = ['100', '200', '300', '500', '1000'];
export function pageNumber(query: FranchiseQuery) {
  return typeof query.page === 'string' && /^[1-9]\d{0,5}$/.test(query.page) ? Number(query.page) : 1;
}

const sectorValue = (industry: string, subindustry?: string) =>
  JSON.stringify(subindustry ? [industry, subindustry] : [industry]);

export async function FranchiseList({ query: raw, currentCode }: { query: FranchiseQuery; currentCode?: string }) {
  const pathname = currentCode ? `/franchise/${currentCode}` : '/franchise';
  const value = (key: string) => typeof raw[key] === 'string' ? raw[key].trim() : '';
  const q = value('q').slice(0, 100);
  const sort = Object.hasOwn(sorts, value('sort')) ? value('sort') : 'stores-desc';
  const minStores = minimums.includes(value('minStores')) ? value('minStores') : '';
  const page = pageNumber(raw);
  const sector = value('sector');
  let industries: Industry[] = [];
  let results: Listing | undefined;
  let selectedSector = '';
  const query: Record<string, string> = {};
  if (q) query.q = q;
  if (minStores) query.minStores = minStores;
  if (sort !== 'stores-desc') query.sort = sort;
  const params = new URLSearchParams({ ...query, page: String(page) });
  // 업종 선택이 없으면 선택지 검증을 기다리지 않고 목록 조회를 시작한다.
  const filtersRequest = getPublicApi<Industry[]>('/franchise/filters');
  const listingRequest = sector ? null : getPublicApi<Listing>(`/franchise?${params}`).catch(() => undefined);
  try {
    industries = await filtersRequest;
    const selected = industries.find(row => sector === sectorValue(row.industry) ||
      (row.subindustry && sector === sectorValue(row.industry, row.subindustry)));
    if (selected) {
      selectedSector = sector;
      query.sector = sector;
      params.set('industry', selected.industry);
      if (selected.subindustry && sector === sectorValue(selected.industry, selected.subindustry)) {
        params.set('subindustry', selected.subindustry);
      }
    }
    results = await (listingRequest ?? getPublicApi<Listing>(`/franchise?${params}`));
  } catch {
    // API 장애는 실제 검색 결과가 0건인 경우와 구분한다.
  }
  if (results && results.pagination.page !== page) {
    const params = new URLSearchParams(query);
    if (results.pagination.page > 1) params.set('page', String(results.pagination.page));
    redirect(`${pathname}${params.size ? `?${params}` : ''}`);
  }
  const groups = new Map<string, string[]>();
  for (const { industry, subindustry } of industries) {
    if (!groups.has(industry)) groups.set(industry, []);
    if (subindustry?.trim()) groups.get(industry)?.push(subindustry);
  }

  const linkQuery = new URLSearchParams(query);
  if (page > 1) linkQuery.set('page', String(page));
  const suffix = linkQuery.size ? `?${linkQuery}` : '';
  const currentYear = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric' }).format(new Date()));
  const heading = <h2 id="franchise-results">브랜드 목록{results && <span> {formatNumber.format(results.pagination.total)}개</span>}</h2>;
  return <section className="franchise-catalog" aria-labelledby="franchise-results">
    <form action={pathname} method="get" className="franchise-filters" aria-label="프랜차이즈 검색 조건">
      <label>업종<FilterControl icon="categories" select><select name="sector" defaultValue={selectedSector}>
        <option value="">전체 업종</option>
        {[...groups].map(([industry, subs]) => <optgroup label={industry} key={industry}>
          <option value={sectorValue(industry)}>{industry} 전체</option>
          {subs.map(sub => <option value={sectorValue(industry, sub)} key={sub}>{sub}</option>)}
        </optgroup>)}
      </select></FilterControl></label>
      <label className="franchise-brand-search">브랜드명 검색
        <FilterControl icon="search">
          <input type="search" name="q" defaultValue={q} maxLength={100} placeholder="브랜드명을 입력하세요." />
        </FilterControl>
      </label>
      <label>최소 가맹점 수<FilterControl icon="store" select><select name="minStores" defaultValue={minStores}>
        <option value="">전체</option>
        {minimums.map(count => <option key={count} value={count}>{formatNumber.format(Number(count))}개 이상</option>)}
      </select></FilterControl></label>
      <label>정렬 순서<FilterControl icon="sort" select><select name="sort" defaultValue={sort === 'stores-desc' ? '' : sort}>
        {Object.entries(sorts).map(([key, label]) => <option key={key} value={key === 'stores-desc' ? '' : key}>{label}</option>)}
      </select></FilterControl></label>
      <button type="submit"><CatalogIcon name="search" />검색</button>
    </form>
    <div className="franchise-results-bar">{heading}</div>
      {!results ? <p role="status">브랜드 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p> :
        results.items.length === 0 ? <p>조건에 맞는 브랜드가 없습니다.</p> : <>
          <ul className="franchise-list">
            {results.items.map(brand => <CatalogCard key={brand.brandCode} brand={brand} suffix={suffix}
              current={brand.brandCode === currentCode} />)}
          </ul>
          <p className="franchise-statistics-years">※ 데이터 출처: {currentYear}년 · {currentYear - 1}년 공정거래위원회</p>
          <Pagination pathname={pathname} query={query} page={results.pagination.page} totalPages={results.pagination.totalPages} ariaLabel="브랜드 목록 페이지" />
        </>}
  </section>;
}

function CatalogCard({ brand, suffix, current }: { brand: Brand; suffix: string; current: boolean }) {
  const titleId = `franchise-card-${brand.brandCode}`;
  const logoUrl = safeFranchiseLogoUrl(brand.logoUrl);
  return <li className={current ? 'franchise-card is-current' : 'franchise-card'}>
    <a className="franchise-card-link" href={`/franchise/${brand.brandCode}${suffix}`}
      aria-labelledby={titleId} aria-current={current ? 'page' : undefined}>
      <div className="franchise-card-header">
        <span className={logoUrl ? 'franchise-industry-icon has-brand-logo' : 'franchise-industry-icon'}>
          {logoUrl
            ? <img src={logoUrl} alt="" loading="lazy" />
            : <CatalogIcon name={industryIcon(brand)} />}
        </span>
        <div className="franchise-card-heading">
          <h3 id={titleId}>{brand.brandName}</h3>
          <p className="franchise-card-meta">
            <span>{[brand.industry, brand.subindustry].filter(Boolean).join(' · ') || '업종 미공개'}</span>
            <span>{brand.corporation || '법인명 미공개'}</span>
          </p>
        </div>
      </div>
      <dl>
        <Metric label="가맹점 수" icon="store" value={brand.storeCount === null ? null : `${formatNumber.format(brand.storeCount)}개`} />
        <Metric label="창업 예상 부담금" icon="coins" value={brand.startupBurdenWon == null
          ? null : `${formatNumber.format(BigInt(brand.startupBurdenWon))}원`} />
        <Metric label="연평균 매출" icon="chart" value={won(brand.averageSalesThousandWon)} />
        <Metric label="월평균 매출" icon="coins" value={monthlyWon(brand.averageSalesThousandWon)} monthly />
      </dl>
    </a>
  </li>;
}

function Metric({ label, value, icon, monthly }: { label: string; value: string | null; icon: IconName; monthly?: boolean }) {
  return <div className={monthly ? 'franchise-card-monthly' : undefined}><dt><CatalogIcon name={icon} />{label}</dt>
    <dd className={value === null ? 'franchise-missing' : undefined}>{value ?? '확인된 자료 없음'}</dd></div>;
}
