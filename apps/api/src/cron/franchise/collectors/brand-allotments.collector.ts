// 공정거래위원회 브랜드 가맹점 사업자의 부담금정보 제공 서비스
// https://apis.data.go.kr/1130000/FftcBrandFrcsAlotmInfo2_Service/getbrandFrcsbzmnAlotminfo
// 브랜드별 가맹금·교육비·보증금·기타 부담금과 합계의 공개 범위를 조회한다.
// 요청 변수는 serviceKey, pageNo, numOfRows, resultType=json, jngBizCrtraYr(기본 2026), brandMnno(필수).
// 다섯 금액 범위와 통화 단위는 원문을 보존한다. '(단위 :천원)'의 수치는 천원 기준이며 원으로 해석하지 않는다.
export const brandAllotmentsCollector = {
  path: 'FftcBrandFrcsAlotmInfo2_Service/getbrandFrcsbzmnAlotminfo',
  year: 'jngBizCrtraYr',
  defaultYear: '2026',
  requiredId: 'brandMnno',
} as const;
