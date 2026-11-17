# 업체 통계 집계 기준

`businesses.detail_view_count`, `minihome_view_count`, `phone_click_count`는 전체 기간 누적값이다. 일반 상세 조회, 미니홈 조회, 전화 링크 클릭은 각각 별도의 `business_stat_events.event_type`으로 기록한다. 관리자 화면의 상세 모달은 조회 이벤트를 보내지 않으며, 관리자 세션에서 보낸 공개 조회 이벤트도 기록하지 않는다.

이벤트의 `occurred_at`은 UTC `DATETIME(6)`이다. 일별 보고서는 **Asia/Seoul (UTC+09:00)** 기준 날짜로 묶는다. 예: `DATE(DATE_ADD(occurred_at, INTERVAL 9 HOUR))`. `business_idx`, `event_type`, `source_page`로 업체·지표·출처를 구분한다. 기존 누적값과 이벤트는 보존하며 과거 날짜의 이벤트를 임의 생성하지 않는다. 따라서 과거 일별 이벤트 합계가 기존 누적값과 다를 수 있다.

현재 공개 미니홈 페이지가 없어 `minihome_view` 전송은 아직 연결되지 않았다. 미니홈을 공개할 때 페이지 진입 시 `source: 'minihome'`으로 이벤트를 보내면 현재 저장 구조를 그대로 사용할 수 있다.
