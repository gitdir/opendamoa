// 공정거래위원회 브랜드 가맹점 사업자 영업중부담금 정보 제공 서비스
// https://apis.data.go.kr/1130000/FftcbrandfrcsbzmnbndctinfoService/getbrandFrcsBzmnBndctinfo
// 가맹사업 기준연도와 브랜드 관리번호로 영업 중 부담비용의 지급·반환 조건을 조회한다.
// 요청 변수는 serviceKey, pageNo(기본 1), numOfRows(기본 10), resultType=json,
// jngBizCrtraYr(기본 2025), brandMnno(필수)이며 지정된 연도를 그대로 사용한다.
// 응답 항목은 기준연도(jngBizCrtraYr), 브랜드·가맹본부 관리번호(brandMnno, jnghdqrtrsMnno),
// 비용 일련번호·구분명(bndCtSn, bndCtSeNm), 지급 대상·금액·기한(bndCtGiveTrgtNm, bndCtGiveAmtCn, bndCtGiveDdlnDateCn),
// 반환 조건·반환 불가 사유(bndCtGvbkCndCn, bndCtGvbkImprtyRsnCn).
// 한 브랜드의 여러 비용 항목과 '월 ***', '비공개' 같은 금액 문구를 포함한 JSON 원문을 그대로 전달한다.
export const operatingCostsCollector = {
  path: 'FftcbrandfrcsbzmnbndctinfoService/getbrandFrcsBzmnBndctinfo',
  year: 'jngBizCrtraYr',
  defaultYear: '2025',
  requiredId: 'brandMnno',
} as const;
