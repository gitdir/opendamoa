import { comparisonMetadata, StartupCostComparison, type ComparisonPageProps } from '../startup-cost-comparison';

const comparison = {
  pathname: '/franchise/cafe-cost',
  title: '프랜차이즈 카페 창업비용 비교',
  description: '공정거래위원회 브랜드별 창업비용 통계로 커피 프랜차이즈의 가맹금, 교육비, 보증금, 기타비용과 보고된 합계를 비교하세요.',
  basis: '공시 업종이 ‘외식 · 커피’인 브랜드를 대상으로 합니다.',
};

export function generateMetadata(props: ComparisonPageProps) {
  return comparisonMetadata(props, comparison);
}

export default function Page(props: ComparisonPageProps) {
  return <StartupCostComparison {...props} comparison={comparison} />;
}
