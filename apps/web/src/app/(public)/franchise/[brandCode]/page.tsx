import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { cache, Suspense, type ReactNode } from 'react';
import { FranchiseListSkeleton } from '../../../../components/PublicSkeletons';
import { getPublicApi, phoneHref, PublicApiError, websiteHref } from '../../../../lib/businessApi';
import { FranchiseList, FranchiseStatisticsDisclaimer, safeFranchiseLogoUrl, type FranchiseQuery } from '../franchise-list';
import { formatNumber, won } from '../money';
import { FranchiseEditDialog } from './FranchiseEditDialog';
import './franchise-detail.css';

type Props = { params: Promise<{ brandCode: string }>; searchParams: Promise<FranchiseQuery> };
type Year = { year: string };

async function isDetailAdmin() {
  const session = (await cookies()).get('opendamoa_account_session');
  if (!session || !/^[A-Za-z0-9_-]{43}$/.test(session.value)) return false;
  try {
    const response = await fetch(`${process.env.API_URL ?? 'http://localhost:3001'}/admin/auth/me`, {
      headers: { cookie: `${session.name}=${session.value}` },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
    });
    return response.ok;
  } catch {
    return false;
  }
}
type Amounts = Record<'franchiseFee' | 'educationFee' | 'deposit' | 'otherFees' | 'total', string | null>;
type BurdenCard = { label: string; won: string | null };
type StartupBurden = {
  kind: 'allotment' | 'startup_stats' | 'none';
  year: string | null;
  attribution: { name: string; dataset: 'allotment' | 'startup_stats' | null };
  summary: { primary: BurdenCard; minimum: BurdenCard; maximum: BurdenCard };
  details: Record<keyof Amounts, { amount: { minimumWon: string; maximumWon: string | null } | null; original: string | null }>;
  originalUnit: string | null;
};
type Detail = {
  brand: Year & { code: string; name: string; corporation: string | null; industry: string | null;
    subindustry: string | null; products: string | null; startDate: string | null };
  storeStats: (Year & { storeCount: number | null; newStores: number | null; contractEndings: number | null;
    contractCancellations: number | null; nameChanges: number | null; averageSalesThousandWon: string | null;
    areaSalesThousandWon: string | null }) | null;
  headquarters: (Year & { name: string | null; address: string | null; addressDetail: string | null;
    phone: string | null; fax: string | null; website: string | null }) | null;
  operatingCosts: (Year & { items: Array<{ serial: string; category: string | null; recipient: string | null;
    amount: string | null; deadline: string | null; refundCondition: string | null; nonRefundReason: string | null }> }) | null;
  startupBurden: StartupBurden;
  presentation?: { logoUrl: string | null; homepageUrl: string | null };
};

const source = {
  stores: 'https://www.data.go.kr/data/15110241/openapi.do',
  startup: 'https://www.data.go.kr/data/15110265/openapi.do',
  allotments: 'https://www.data.go.kr/data/15125475/openapi.do',
  headquarters: 'https://www.data.go.kr/data/15125450/openapi.do',
  operations: 'https://www.data.go.kr/data/15125483/openapi.do',
};
const iconPaths = {
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0zM12 11v5m0-8h.01',
  moneyBag: 'm9 8-2-5 5 1 5-1-2 5m-6 0c-2 2-6 6-6 10 0 3 4 4 9 4s9-1 9-4c0-4-4-8-6-10H9zm0 4 1.5 6 1.5-5 1.5 5 1.5-6m-7 3h8',
  store: 'M3 10l2-6h14l2 6v2a3 3 0 0 1-5 2 3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-5-2zm2 5v5h14v-5',
  chart: 'M3 20v-5h4v5zm7 0V9h4v11zm7 0V4h4v16z',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h1m-1 6h1m-1 6h1',
  file: 'M6 3h8l4 4v14H6zm8 0v5h4M9 12h6m-6 4h6',
  building: 'M4 21h16M6 21V3h12v18M9 7h1m4 0h1m-6 4h1m4 0h1m-6 4h1m4 0h1',
  calendar: 'M4 6h16v15H4zm0 5h16M8 3v5m8-5v5',
  add: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0zm-14 0h8m-4-4v8',
  cancel: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0zM9 9l6 6m0-6-6 6',
  change: 'M3 8h17m-4-4 4 4-4 4m5 4H4m4-4-4 4 4 4',
  layers: 'm12 3 9 5-9 5-9-5zm-9 9 9 5 9-5M3 16l9 5 9-5',
  package: 'm12 3 9 5v8l-9 5-9-5V8zm-9 5 9 5 9-5m-9 5v8M7.5 5.5l9 5',
  coins: 'M20 7c0 2-3.6 4-8 4S4 9 4 7s3.6-4 8-4 8 2 8 4zm0 0v10c0 2-3.6 4-8 4s-8-2-8-4V7m16 5c0 2-3.6 4-8 4s-8-2-8-4',
  education: 'm2 9 10-5 10 5-10 5zm4 2v6q6 5 12 0v-6m4-2v7',
  shield: 'm12 22 4-3q4-3 4-8V5l-8-3-8 3v6q0 5 4 8zm-3-10 2 2 4-4',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0zM4 21v-2a8 5 0 0 1 16 0v2z',
  pin: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0zm-5 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0z',
  phone: 'M4 3h4l2 5-3 2c2 3 4 5 7 7l2-3 5 2v4q0 2-2 2C10 21 3 14 2 5q0-2 2-2z',
  printer: 'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zm12-3h1',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0zM2 12h20m-10-10c5 5 5 15 0 20m0-20c-5 5-5 15 0 20',
};

function DetailIcon({ name, size = 19 }: { name: keyof typeof iconPaths; size?: number }) {
  return <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={iconPaths[name]} />
  </svg>;
}

const feeLabels = [
  ['franchiseFee', '가맹금', 'coins'], ['educationFee', '교육비', 'education'], ['deposit', '보증금', 'shield'],
  ['otherFees', '기타 비용', 'layers'], ['total', '합계', 'file'],
] as const;

function openingDate(value: string | null) {
  const match = value?.match(/^([1-9]\d{3})(?:-(\d{2})-(\d{2})|(\d{2})(\d{2}))$/);
  if (!match) return null;
  const date = `${match[1]}-${match[2] ?? match[4]}-${match[3] ?? match[5]}`;
  const parsed = new Date(date);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().startsWith(date) ? date : null;
}

const load = cache(async (code: string) => {
  if (!/^[A-Za-z0-9_-]{1,2048}$/.test(code)) notFound();
  try { return await getPublicApi<Detail>(`/franchise/${code}`); }
  catch (error) {
    if (error instanceof PublicApiError && error.status === 404) notFound();
    throw error;
  }
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { brandCode } = await params;
  const { brand } = await load(brandCode);
  const title = `${brand.name} 프랜차이즈 정보`;
  const description = `공정거래위원회 ${brand.year}년 공시의 ${brand.name}${brand.industry ? `(${brand.industry})` : ''} 브랜드 정보와 확인 가능한 가맹점 현황, 창업비용 및 부담금을 확인하세요.`;
  const canonical = `/franchise/${brand.code}`;
  return { title, description, alternates: { canonical }, openGraph: { title, description, url: canonical } };
}

export default async function FranchiseDetailPage({ params, searchParams }: Props) {
  const { brandCode } = await params;
  const { brand, storeStats, headquarters, operatingCosts, startupBurden: burden, presentation } = await load(brandCode);
  const isAdmin = await isDetailAdmin();
  const query = await searchParams;
  const listParams = new URLSearchParams();
  for (const key of ['q', 'sector', 'minStores', 'sort', 'page']) {
    const value = query[key];
    if (typeof value === 'string' && value.length <= 500 && value.trim()) listParams.set(key, value);
  }
  const listing = `/franchise${listParams.size ? `?${listParams}` : ''}`;
  const count = (value: number | null) => value === null ? null : `${formatNumber.format(value)}개`;
  const site = websiteHref(presentation?.homepageUrl ?? headquarters?.website);
  const safeSite = site && !new URL(site).username && !new URL(site).password ? site : null;
  const logoUrl = safeFranchiseLogoUrl(presentation?.logoUrl);
  const phone = phoneHref(headquarters?.phone);
  const industry = [brand.industry, brand.subindustry].filter(Boolean).join(' · ');
  const storeCount = count(storeStats?.storeCount ?? null);
  const averageSales = won(storeStats?.averageSalesThousandWon ?? null);
  const monthlySales = estimatedMonthlySales(storeStats?.averageSalesThousandWon ?? null);
  const burdenValue = (value: string) => `${formatNumber.format(BigInt(value))}원`;
  const burdenSource = {
    year: burden.year ?? undefined, attribution: burden.attribution.name, isAdmin,
    href: burden.attribution.dataset === 'allotment' ? source.allotments
      : burden.attribution.dataset === 'startup_stats' ? source.startup : undefined,
    tables: burden.attribution.dataset === 'startup_stats' ? sectionTables['startup-costs']
      : burden.attribution.dataset === 'allotment' ? sectionTables.allotments : [],
  };

  const currentYear = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric' }).format(new Date()));
  return <main className="franchise-page franchise-detail">
    <nav className="franchise-breadcrumb" aria-label="현재 위치">
      <a href="/">홈</a><span aria-hidden="true"> / </span><a href={listing}>프랜차이즈</a>
      <span aria-hidden="true"> / </span><span aria-current="page">{brand.name}</span>
    </nav>
    <div className="franchise-detail-heading">
      <h1>{brand.name}</h1>
      <div className="franchise-edit-actions">
        {isAdmin && <FranchiseEditDialog key={brand.code} code={brand.code} homepageUrl={presentation?.homepageUrl ?? null} logoUrl={logoUrl} />}
        <a className="franchise-back" href={listing}><DetailIcon name="list" size={16} /> 목록</a>
      </div>
    </div>
    <section className="franchise-section franchise-overview" aria-labelledby="brand-summary">
      <div className={logoUrl ? 'franchise-logo-fallback has-brand-logo' : 'franchise-logo-fallback'}>
        {logoUrl ? <img className="franchise-brand-logo" src={logoUrl} alt={`${brand.name} 로고`} /> : <DetailIcon name="store" size={38} />}
      </div>
      <div className="franchise-overview-summary">
        <SourceHeading id="brand-summary" title="브랜드 기본 정보" year={storeStats?.year} href={source.stores} isAdmin={isAdmin} />
        <dl className="franchise-facts">
          <OverviewMetric label="가맹점 수" value={storeCount} icon="store" />
          <OverviewMetric label="가맹점 연평균 매출" value={averageSales} icon="chart" />
          <OverviewMetric label="가맹점 월평균 매출" value={monthlySales} icon="coins" monthly />
        </dl>
      </div>
      <div className="franchise-overview-info">
        <Facts fields={[
          ['업종', industry, 'store'], ['가맹본부', headquarters?.name, 'building'],
          ['가맹사업 개시일', openingDate(brand.startDate), 'calendar'],
          ['주요 상품', brand.products?.trim() ? brand.products : <span className="franchise-missing">정보 없음</span>, 'package'],
        ]} />
      </div>
    </section>
    <section className="franchise-section" aria-labelledby="startup-guide">
      <SourceHeading id="startup-guide" title="창업 예상 부담금" {...burdenSource} />
      <dl className="franchise-guide">
        <div className="franchise-guide-average">
          <dt><DetailIcon name="moneyBag" size={36} />{burden.summary.primary.label}</dt>
          <dd>{burden.summary.primary.won === null ? <MissingCost /> : burdenValue(burden.summary.primary.won)}</dd>
        </div>
        <div>
          <dt>{burden.summary.minimum.label}</dt>
          <dd>{burden.summary.minimum.won === null ? <MissingCost /> : burdenValue(burden.summary.minimum.won)}</dd>
        </div>
        <div>
          <dt>{burden.summary.maximum.label}</dt>
          <dd>{burden.summary.maximum.won === null ? <MissingCost /> : burdenValue(burden.summary.maximum.won)}</dd>
        </div>
      </dl>
    </section>
    <SourceSection id="allotments" title="창업 예상 부담금 (상세)" {...burdenSource}>
      {burden.kind !== 'none' && <>
        {isAdmin && burden.originalUnit && <p className="franchise-source">원문 단위 {burden.originalUnit}</p>}
        <Facts fields={feeLabels.map(([key, label, Icon]) => {
          const { amount, original } = burden.details[key];
          if (!amount) return [label, <MissingCost />, Icon];
          return [label, <>{burdenValue(amount.minimumWon)}
            {amount.maximumWon !== null && ` ~ ${burdenValue(amount.maximumWon)}`}{isAdmin && original !== null &&
            <small className="franchise-original">원문 {original}</small>}</>, Icon];
        })} />
      </>}
    </SourceSection>
    <SourceSection id="headquarters" title="가맹본부 정보" year={headquarters?.year} href={source.headquarters} isAdmin={isAdmin}>
      {headquarters && <Facts fields={[
        ['상호', headquarters.name, 'user'], ['주소', [headquarters.address, headquarters.addressDetail].filter(Boolean).join(' ') || null, 'pin'],
        ['전화', phone ? <a href={phone}>{headquarters.phone}</a> : headquarters.phone, 'phone'], ['팩스', headquarters.fax, 'printer'],
        ['홈페이지', safeSite ? <a href={safeSite} rel="noopener noreferrer">{safeSite}</a> : null, 'globe'],
      ]} />}
      {!headquarters && safeSite && <Facts fields={[
        ['홈페이지', <a href={safeSite} rel="noopener noreferrer">{safeSite}</a>, 'globe'],
      ]} />}
    </SourceSection>
    <SourceSection id="store-statistics" title="가맹점 현황" year={storeStats?.year} href={source.stores} isAdmin={isAdmin}>
      {storeStats && <Facts fields={[
        ['가맹점 수', storeCount, 'store'], ['신규 등록', count(storeStats.newStores), 'add'],
        ['계약 종료', count(storeStats.contractEndings), 'file'], ['계약 해지', count(storeStats.contractCancellations), 'cancel'],
        ['명의 변경', count(storeStats.nameChanges), 'change'], ['가맹점 평균 매출', averageSales, 'chart'],
        ['면적 단위 평균 매출', won(storeStats.areaSalesThousandWon), 'layers'],
      ]} />}
    </SourceSection>
    <SourceSection id="operating-costs" title="영업 중 부담금" year={operatingCosts?.year} href={source.operations} isAdmin={isAdmin}>
      {operatingCosts && operatingCosts.items.length > 0 && <ul className="franchise-expenses">{operatingCosts.items.map(item => <li key={item.serial}>
        <h3>{item.category || '비용 구분 미공개'}</h3>
        <Facts fields={[
          ['지급 대상', item.recipient], ['금액', item.amount], ['지급 기한', item.deadline],
          ['반환 조건', item.refundCondition], ['반환 불가 사유', item.nonRefundReason],
        ]} />
      </li>)}</ul>}
    </SourceSection>
    <aside className="franchise-statistics-notice" aria-labelledby="franchise-statistics-notice-title">
      <DetailIcon name="info" size={18} />
      <div>
        <strong id="franchise-statistics-notice-title">통계 자료 안내</strong>
        <FranchiseStatisticsDisclaimer>
          {`통계 및 데이터는 공정거래위원회 ${currentYear}년 공식 데이터를 기준으로 합니다. 단, 데이터가 없는 경우 ${currentYear - 1}년 기준으로 작성되었습니다. 표기된 정보는 현재와 다를 수 있으므로 참고용으로만 활용하시기 바랍니다.`}
        </FranchiseStatisticsDisclaimer>
      </div>
    </aside>
    <Suspense fallback={<FranchiseListSkeleton />}>
      <FranchiseList query={query} currentCode={brand.code} />
    </Suspense>
  </main>;
}

// 카드에 표시되는 원본 테이블과 통계 매칭에 쓰이는 브랜드 테이블을 함께 표시한다.
const sectionTables = {
  'brand-summary': ['franchise_brands', 'franchise_store_stats', 'franchise_headquarters'],
  'startup-guide': ['franchise_brand_allotments'],
  'store-statistics': ['franchise_brands', 'franchise_store_stats'],
  'startup-costs': ['franchise_brands', 'franchise_startup_costs'],
  allotments: ['franchise_brand_allotments'],
  headquarters: ['franchise_headquarters'],
  'operating-costs': ['franchise_operating_costs'],
} as const;

type SourceHeadingProps = { id: keyof typeof sectionTables; title: string; year?: string; href?: string;
  isAdmin: boolean; attribution?: string; tables?: readonly string[] };

function SourceSection({ children, ...heading }: SourceHeadingProps & { children: ReactNode }) {
  return <section className="franchise-section" aria-labelledby={heading.id}>
    <SourceHeading {...heading} />
    {children || <p className="franchise-empty"><DetailIcon name="file" />현재 확인된 공개 자료가 없습니다.</p>}
  </section>;
}

function SourceHeading({ id, title, tables = sectionTables[id], ...sourceNote }: SourceHeadingProps) {
  return <div className="franchise-section-heading">
    <h2 id={id}>{title}</h2>
    <SourceNote {...sourceNote} tables={tables} />
  </div>;
}

function SourceNote({ href, year, isAdmin, tables, attribution = '공정거래위원회' }: Pick<SourceHeadingProps, 'href' | 'year' | 'isAdmin' | 'attribution'> & { tables: readonly string[] }) {
  const label = year ? `${year}년 · ${attribution}` : attribution;
  return <p className="franchise-source">{isAdmin && href
    ? <><a href={href} target="_blank" rel="noopener noreferrer">{label}</a>
      <span className="franchise-source-tables"> · {tables.join(', ')}</span></>
    : label}</p>;
}

function MissingCost() {
  return <span className="franchise-missing">정보 없음</span>;
}

type Fact = [string, ReactNode, (keyof typeof iconPaths)?];

function estimatedMonthlySales(annualThousandWon: string | null) {
  if (!annualThousandWon || !/^\d+$/.test(annualThousandWon)) return null;
  const annualWon = BigInt(annualThousandWon) * BigInt(1000);
  if (annualWon === BigInt(0)) return null;
  // 연평균 매출을 원으로 환산한 뒤 12로 나누고 원 단위에서 반올림한다.
  return `약 ${formatNumber.format((annualWon + BigInt(6)) / BigInt(12))}원`;
}

function OverviewMetric({ label, value, icon, monthly }: {
  label: string; value: string | null; icon: keyof typeof iconPaths; monthly?: boolean;
}) {
  return <div className={monthly ? 'franchise-overview-monthly' : undefined}>
    <dt><span className="franchise-fact-icon"><DetailIcon name={icon} size={19} /></span>{label}</dt>
    <dd>{value ?? <span className="franchise-missing">자료 없음</span>}</dd>
  </div>;
}

function Facts({ fields }: { fields: Fact[] }) {
  return <dl className="franchise-facts">{fields.map(([label, value, icon]) =>
    <div key={label} className={icon ? 'has-icon' : undefined}>
      <dt>{icon && <span className="franchise-fact-icon"><DetailIcon name={icon} size={23} /></span>}{label}</dt>
      <dd>{value || <span className="franchise-missing">자료 없음</span>}</dd>
    </div>
  )}</dl>;
}
