import { comparisonMetadata, StartupCostComparison, type ComparisonPageProps } from '../startup-cost-comparison';

const comparison = {
  pathname: '/franchise/under-100m',
  title: '1억 원 이하 창업',
  description: '공정거래위원회 공시 창업비용 합계가 1억 원 이하인 프랜차이즈 브랜드를 비교하세요.',
  basis: '업종 구분 없이 유효한 공시 합계가 1억 원 이하인 브랜드를 표시합니다. 실제 개점에 필요한 전체 예산은 별도로 확인하세요.',
};

export function generateMetadata(props: ComparisonPageProps) {
  return comparisonMetadata(props, comparison);
}

export default function Page(props: ComparisonPageProps) {
  return <StartupCostComparison {...props} comparison={comparison} />;
}
