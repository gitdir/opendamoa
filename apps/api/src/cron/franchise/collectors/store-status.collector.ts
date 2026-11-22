// 공정거래위원회 브랜드별 가맹점 현황 제공 서비스
// https://apis.data.go.kr/1130000/FftcBrandFrcsStatsService/getBrandFrcsStats
// 브랜드별 가맹점 운영 현황과 매출 통계 조회. yr 생략 시 2025년을 요청하고, 지정된 연도는 그대로 사용한다.
// 요청 변수는 serviceKey, pageNo, numOfRows, resultType=json, yr.
// 응답의 resultCode, resultMsg, pageNo, numOfRows, totalCount, items를 원문 그대로 전달한다.
// 항목은 기준연도(yr), 업종 대·중분류(indutyLclasNm, indutyMlsfcNm), 법인명(corpNm), 브랜드명(brandNm).
// 가맹점 수(frcsCnt), 신규 등록 수(newFrcsRgsCnt), 계약 종료·해지 수(ctrtEndCnt, ctrtCncltnCnt),
// 명의 변경 수(nmChgCnt), 평균 매출액(avrgSlsAmt), 면적 단위 평균 매출액(arUnitAvrgSlsAmt).
export const storeStatusCollector = {
  path: 'FftcBrandFrcsStatsService/getBrandFrcsStats',
  year: 'yr',
  defaultYear: '2025',
} as const;
