import { comparisonMetadata, StartupCostComparison, type ComparisonPageProps } from '../startup-cost-comparison';

const comparison = {
  pathname: '/franchise/chicken-cost',
  title: '치킨 창업비용 비교',
  description: '공정거래위원회 공시 자료로 치킨 프랜차이즈의 창업비용, 가맹점 수와 연평균 매출을 비교하세요.',
  basis: '공시 업종이 ‘외식 · 치킨’인 브랜드를 대상으로 합니다.',
};

export function generateMetadata(props: ComparisonPageProps) {
  return comparisonMetadata(props, comparison);
}

export default function Page(props: ComparisonPageProps) {
  return <StartupCostComparison {...props} comparison={comparison} />;
}
