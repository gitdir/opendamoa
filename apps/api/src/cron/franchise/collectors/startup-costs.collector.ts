// 브랜드별 창업 금액 현황 제공 서비스
// https://apis.data.go.kr/1130000/FftcBrandFntnStatsService/getBrandFntnStats
// 연도별 브랜드 가맹금·교육비·보증금 등 창업비용 조회. 기본 기준연도 2025.
// 요청 변수는 serviceKey, pageNo, numOfRows, resultType=json, yr.
export const startupCostsCollector = {
  path: 'FftcBrandFntnStatsService/getBrandFntnStats',
  year: 'yr',
  defaultYear: '2025',
} as const;
