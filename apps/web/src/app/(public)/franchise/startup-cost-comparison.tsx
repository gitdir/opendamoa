import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { PublicLoadingOverlay } from '../../../components/PublicLoadingOverlay';
import { Pagination } from '../../../components/Pagination';
import { getPublicApi, PublicApiError } from '../../../lib/businessApi';
import { formatNumber, won } from './money';
import './franchise.css';
import './startup-cost-comparison.css';

const sorts = {
  asc: '총비용 낮은 순',
  desc: '총비용 높은 순',
  name: '브랜드명 순',
  'stores-desc': '가맹점 수 많은 순',
  'stores-asc': '가맹점 수 적은 순',
  'sales-ratio': '창업비용 대비 연평균 매출 높은 순',
};
const ratioFormat = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 });
export type ComparisonPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };
type Comparison = { pathname: string; title: string; description: string; basis: string };
type Result = {
  year: string | null; lowest: string | null; comparable: number; page: number; totalPages: number;
  items: {
    brandCode: string; name: string; fee: string | null; education: string | null; deposit: string | null; other: string | null; total: string | null;
    storeCount: number | null; annualSales: string | null; salesRatio: string | null;
  }[];
};

export async function comparisonMetadata({ searchParams }: ComparisonPageProps, { pathname, title, description }: Comparison): Promise<Metadata> {
  const { q, sort, page } = await searchParams;
  const filtered = Boolean(q) || Boolean(sort && sort !== 'asc');
  const canonical = !filtered && typeof page === 'string' && /^[1-9]\d{0,5}$/.test(page) && page !== '1'
    ? `${pathname}?page=${page}` : pathname;
  return { title, description, alternates: { canonical }, ...(filtered ? { robots: { index: false } } : {}) };
}

export async function StartupCostComparison({ searchParams, comparison }: ComparisonPageProps & { comparison: Comparison }) {
  const { pathname, title, description, basis } = comparison;
  const raw = await searchParams;
  const q = typeof raw.q === 'string' ? raw.q.trim().slice(0, 100) : '';
  const sort = typeof raw.sort === 'string' && Object.hasOwn(sorts, raw.sort) ? raw.sort : 'asc';
  const page = typeof raw.page === 'string' && /^[1-9]\d{0,5}$/.test(raw.page) ? raw.page : '1';
  const params = new URLSearchParams({ q, sort, page });
  const data = getPublicApi<Result>(`${pathname}?${params}`).catch((error: unknown) => {
    // 사용자 문구는 유지하되, 서버 로그에서는 HTTP 오류와 연결·시간 초과를 구분한다.
    const reason = error instanceof PublicApiError ? `HTTP ${error.status}`
      : error instanceof Error ? error.name : 'unknown';
    console.error(`창업비용 API 조회 실패: ${pathname} (${reason})`);
    return null;
  });

  return <main className="franchise-page cafe-cost">
    <h1>{title}</h1>
    <p className="franchise-intro">{description} {basis}</p>
    <Suspense fallback={<ComparisonSummary />} key={`summary:${params}`}>
      <LoadedSummary data={data} />
    </Suspense>
    <form action={pathname} className="cafe-cost-filters" aria-label="창업비용 검색">
      <label>브랜드명<input name="q" type="search" defaultValue={q} maxLength={100} placeholder="브랜드명을 입력하세요" /></label>
      <label>정렬<select name="sort" defaultValue={sort}>{Object.entries(sorts).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <button type="submit">검색</button>
    </form>
    <Suspense fallback={<><p role="status">창업비용 자료를 불러오는 중입니다.</p><PublicLoadingOverlay /></>} key={`results:${params}`}>
      <ComparisonResults data={data} pathname={pathname} q={q} sort={sort} />
    </Suspense>
  </main>;
}

function ComparisonSummary({ result }: { result?: Result }) {
  return <dl className="cafe-cost-summary" aria-busy={!result}>
    <div><dt>비교 가능 브랜드</dt><dd>{result ? `${formatNumber.format(result.comparable)}개` : '–'}</dd></div>
    <div><dt>보고된 최저 창업비용</dt><dd>{result ? (won(result.lowest) ?? '-') : '–'}</dd></div>
    <div><dt>자료 기준연도</dt><dd>{result?.year ? `${result.year}년` : '-'}</dd></div>
  </dl>;
}

async function LoadedSummary({ data }: { data: Promise<Result | null> }) {
  const result = await data;
  return result && <ComparisonSummary result={result} />;
}

async function ComparisonResults({ data, pathname, q, sort }: { data: Promise<Result | null>; pathname: string; q: string; sort: string }) {
  const result = await data;
  return !result ? <p role="status">창업비용 자료를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>
      : result.items.length === 0 ? <p>조건에 맞는 비교 자료가 없습니다.</p>
      : <>
        <div className="cafe-cost-scroll" tabIndex={0} role="region" aria-label="창업비용 비교표">
          <table className="cafe-cost-table">
            <caption>공정거래위원회 · {result.year}년 기준 · 원 단위</caption>
            <thead><tr><th scope="col">브랜드</th><th scope="col">가맹점 수</th><th scope="col">가맹금</th><th scope="col">교육비</th><th scope="col">보증금</th><th scope="col">기타비용</th><th scope="col">총 창업비용</th><th scope="col">연평균 매출</th><th scope="col">매출 / 창업비용</th></tr></thead>
            <tbody>{result.items.map(item => <tr key={item.brandCode}>
              <th scope="row"><Link href={`/franchise/${item.brandCode}`}>{item.name}</Link></th>
              <td>{item.storeCount == null ? '-' : `${formatNumber.format(item.storeCount)}개`}</td>
              <td>{won(item.fee) ?? '-'}</td><td>{won(item.education) ?? '-'}</td><td>{won(item.deposit) ?? '-'}</td>
              <td>{won(item.other) ?? '-'}</td><td className="cafe-cost-total"><strong>{won(item.total) ?? '-'}</strong></td>
              <td>{won(item.annualSales ?? null) ?? '-'}</td>
              <td>{item.salesRatio == null ? '-' : `${ratioFormat.format(Number(item.salesRatio))}배`}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <p className="cafe-cost-note">매출 배수 = 같은 해 연평균 매출 ÷ 공시 창업비용. 운영비·순이익은 반영되지 않으며 실제 비용과 다를 수 있습니다.</p>
        <Pagination pathname={pathname} query={{ ...(q ? { q } : {}), ...(sort !== 'asc' ? { sort } : {}) }} page={result.page} totalPages={result.totalPages} />
      </>;
}
