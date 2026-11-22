// 가맹본부 일반 정보 상세 제공 서비스
// https://apis.data.go.kr/1130000/FftcJnghdqrtrsGnrlDtl3_Service/getjnghdqrtrsGnlinfo2
// 관리번호로 가맹본부 기본 정보 조회. 기본 기준연도 2026.
// 요청 변수는 serviceKey, pageNo, numOfRows, resultType=json, jngBizCrtraYr, jnghdqrtrsMnno.
// 로컬 조회에서는 단일 가맹본부를 확인할 수 있도록 관리번호 입력을 필수로 둔다.
export const headquartersCollector = {
  path: 'FftcJnghdqrtrsGnrlDtl3_Service/getjnghdqrtrsGnlinfo2',
  year: 'jngBizCrtraYr',
  defaultYear: '2026',
  requiredId: 'jnghdqrtrsMnno',
} as const;
