// 브랜드 목록 정보 제공 서비스
// https://apis.data.go.kr/1130000/FftcBrandRlsInfo2_Service/getBrandinfo
// 가맹 브랜드 목록 조회. 기본 기준연도 2026.
// 요청 변수는 serviceKey, pageNo, numOfRows, resultType=json, jngBizCrtraYr.
export const brandListCollector = {
  path: 'FftcBrandRlsInfo2_Service/getBrandinfo',
  year: 'jngBizCrtraYr',
  defaultYear: '2026',
} as const;
