import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PublicLoadingOverlay } from '../../../components/PublicLoadingOverlay';
import { FranchiseListSkeleton } from '../../../components/PublicSkeletons';
import { FranchiseList, pageNumber, type FranchiseQuery } from './franchise-list';

type Props = { searchParams: Promise<FranchiseQuery> };
const title = '프랜차이즈 브랜드';
const description = '공정거래위원회 공공데이터로 프랜차이즈 브랜드와 업종별 가맹점 수, 창업비용, 평균 매출을 찾아보세요.';

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const query = await searchParams;
  const page = pageNumber(query);
  const filtered = ['q', 'sector', 'minStores', 'sort'].some(key => Boolean(query[key]));
  const canonical = !filtered && page > 1 ? `/franchise?page=${page}` : '/franchise';
  const pageTitle = page > 1 ? `${title} ${page}페이지` : title;
  return {
    title: pageTitle, description, alternates: { canonical },
    openGraph: { title: pageTitle, description, url: canonical },
    ...(filtered ? { robots: { index: false } } : {}),
  };
}

export default async function FranchisePage({ searchParams }: Props) {
  const query = await searchParams;
  const listing = <FranchiseList query={query} />;
  return <main className="franchise-page">
    <h1>{title}</h1>
    <p className="franchise-intro">업종과 가맹점 규모로 브랜드를 찾아보고 공개된 창업비용과 매출을 비교하세요.</p>
    <Suspense key={JSON.stringify(query)} fallback={<><FranchiseListSkeleton /><PublicLoadingOverlay /></>}>{listing}</Suspense>
  </main>;
}
