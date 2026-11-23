SQL migrations for MySQL 8.4 are ordered by filename. The local `opendamoa` database has the schema through 019; the public-code backfill script ran between 002 and 003. Migration 005 requires existing users to be assigned unique login IDs before applying it in a populated environment. Migration 013 adds menu and CMS page tables and inserts existing navigation only when absent. Migration 014 adds HTML file content settings without changing existing editor pages. Migration 015 defaults existing CMS pages to visible titles. Migration 016 adds business profile fields without changing existing records. Check the target database and its tables before applying migrations elsewhere. See `docs/database.md` for verification details.
Migration 017 adds shared list/gallery boards, posts, attachments, and a board target for existing menus. It does not change existing records. Migration 018 adds optional postcode and address detail fields to business member applications so new addresses survive approval without changing old applications. Migration 019 adds a business/type/time index for daily statistics without changing existing events. Apply migrations in order before starting the updated API. Local `opendamoa` has been migrated through 019.
Migration 025 stores up to four additional images for a pending business registration while retaining its existing representative image column. Migration 026 adds an optional business email to registration applications. Apply both before running the updated business registration API; neither changes existing applications.
Migration 027 adds an optional rejection reason to business registration applications. Existing application statuses and records remain unchanged.
Migration 028 backfills `businesses.service_regions` from the read-only legacy `gg5_write_sign.wr_6` snapshot through `legacy_sign_mappings.source_record_id`. It updates only empty JSON values, so reruns preserve manual edits. The snapshot and local-only verification runner are in `migration/backfill-sign-regions.mjs`; no schema change is required.

## 프랜차이즈 동기화 058

- 057의 원본·로그 이력을 백업하고, 로컬 가져오기 잠금과 실행 중 로그, 원본 중복, NULL 및 길이 제약을 확인한 후 058을 적용한다. 브랜드 수집은 관리번호·이름 조합으로 묶어 모든 원본 필드가 같은 재전송 행을 한 번만 처리한다. 본부·사업자 정보 등이 다른 경우 정본을 확인할 근거가 없어 해당 그룹만 건너뛰며, 같은 연도의 저장본이 여럿인 그룹도 수정하지 않는다. 수집 로그에는 제외 행과 미해결 그룹 수를, 애플리케이션 로그에는 실행 ID·브랜드 식별자·차이 필드명을 기록한다. 기존 해시 제약과 연도별 행은 보존한다.
- 일일 설정 `FRANCHISE_DAILY_SYNC_ENABLED`는 기본 false다. 활성화하면 Asia/Seoul 04:00 이후 한국 날짜별 1회씩 브랜드 목록, 창업비용, 가맹점 현황을 순차 시도한다. 한국시간 기준 올해 자료만 요청하고 정상 0건은 `empty`로 기록한다. 이전 연도에 저장된 원본은 유지한다.
- 공개 상세 페이지는 저장 자료를 먼저 표시하고 응답 후 갱신 요청을 보낸다. API는 공개 브랜드의 정확한 식별쌍을 확인한 뒤 DB에 작업을 기록한다. `FRANCHISE_REFRESH_WORKER_ENABLED`는 기본 false다. 활성화하면 가맹본부·영업 중 부담금·가맹점 사업자 부담금 작업을 30초마다 하나씩 처리한다. 같은 수집기·관리번호·연도의 정상 확인 시각은 24시간 동안 재사용하고, 실패 후 15분 동안 재요청을 막는다. 프로세스 중단 시 보류 작업은 남는다.
- 수집기가 갱신하는 값은 원본 열과 원본 변경 시각이다. 관리자 가시성은 독립적으로 관리하며, 향후 공개 페이지·검색·순위·사이트맵에서는 숨김 브랜드를 제외한다. 향후 수동 등록과 표시 수정은 별도 출처 또는 별도 표시값으로 보관하고, 읽을 때 관리자 값을 우선한다. 원본 통계에 관리번호가 없으면 같은 연도·원본 명칭 조합의 후보가 하나인 경우만 연결한다. 모호한 연결은 별도의 관리자 연결로 처리할 수 있도록 원본 행을 유지한다.

## 브랜드 가맹점 부담금 059

- 세 번째 상세 갱신 대상인 `brand-allotments`는 한국시간 기준 올해 자료를 조회한다. 로컬 수동 실행 예시는 `npm run franchise:import -w @opendamoa/api -- brand-allotments 2026 BRD_20080100006`이다.
- 같은 브랜드·연도에 여러 행이 반환되면 가져오기를 실패 처리한다. 실제 응답 표본에서 식별값의 유일성과 범위 문자열을 검증한 뒤 자동 갱신을 사용한다.
- 다섯 범위와 통화 단위를 원문으로 저장한다. 단위가 천원인 값을 원으로 표시할 때는 해석 가능한 범위의 각 끝값을 1,000배하며 비공개 등 해석할 수 없는 표기는 원문을 유지한다.

### 프랜차이즈 운영 반영 전 확인

- 대상 MySQL 8.4의 적용 이력을 확인하고 057 → 058 → 059 순으로 적용한다. 057 기저 데이터가 있으면 058의 새 유일 키 충돌, 필수 열의 NULL·길이와 작업 이관 대상 식별자를 먼저 점검한다. 058은 일부 기존 해시 열을 제거하는 DDL을 포함하므로 백업과 복원 절차를 준비하고 데이터가 있는 검증 환경에서 먼저 시험한다.
- SQL 파일은 원본 API 데이터를 채우지 않는다. 운영용 초기 적재 방법과 필요한 이전 연도 원본을 별도로 준비해 데이터 건수와 공개 상태를 검증한다. 기존 `franchise:import` 명령은 로컬 DB 전용이다.
- 운영 서버 환경에 승인된 공공데이터 키를 별도로 설정한다. API 승인·한도, 적재 결과와 대기 작업을 확인한 뒤 일일 수집과 상세 워커를 각각 활성화하고 첫 실행 로그를 확인한다.

## 브랜드 관리자 표시 정보 060

- `060_franchise_brand_presentation.sql`을 새 API 시작 전에 적용한다. 기존 원본 테이블과 수집 데이터는 변경하지 않는다.
- 로고는 기존 `SITE_ASSET_STORAGE_ROOT` 저장소를 재사용한다. 운영에서는 재배포와 독립된 영구 경로를 사용한다.
- 관리자 홈페이지가 있으면 공개 상세에 우선 표시한다. 비워 저장하면 가맹본부 원본 주소를 표시한다. 수집기는 표시 설정을 갱신하지 않는다.
