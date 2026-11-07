# 레거시 간판업체 조사

현재 로컬 이관 업체 347건은 STEP 11에서 승인·공개 상태로 반영했다. 아래 STEP 09–10 절은 당시의 준비·실행 기록이다.

## 접속과 안전 범위

레거시 접속 정보는 Git에서 제외된 `apps/api/.env`의 `OLD_DB_*`, `OLD_FTP_*` 변수에 있다. 신규 로컬 `opendamoa` 연결은 별도의 `DB_*` 변수를 사용한다. `migration/.env`를 추가로 만들지 않는다. 조사 명령은 `node migration/inspect-signshops.mjs`이다. 조사 스크립트는 읽기 전용 트랜잭션에서 `information_schema`와 `SELECT COUNT(*)`만 실행한다. 이번 조사에서 원본·대상 DB와 원본 파일은 변경하지 않았다.

## 확인된 원본 구조 (2026-11-04)

| 게시판 테이블 | 행 수 | 기본 키 | 주요 필드 |
| --- | ---: | --- | --- |
| `gg5_write_sign` | 347 | `wr_id int(11)` | `wr_subject varchar(255)`, `wr_content longtext`, `wr_link1`–`wr_link5 text`, `wr_file tinyint(4)`, `ca_name varchar(255)`, `wr_1`–`wr_20 varchar(255)` |
| `gg5_write_sign_portfolio` | 1 | `wr_id int(11)` | 업체 게시판과 같은 GnuBoard 게시물 열 구조 |

두 테이블 모두 `wr_id` 기본 키, `wr_is_comment` 인덱스, `wr_num/wr_reply/wr_parent` 복합 인덱스, `wr_seo_title` 인덱스가 있다. `ca_name`은 양쪽 모두 모든 행에서 비어 있다. 업체명 후보는 `wr_subject`(347/347건), 소개 후보는 `wr_content`(347/347건)이다. 업체의 `wr_1`은 전화번호 형태, `wr_2`는 5자리 우편번호 형태, `wr_3`은 주소 형태, `wr_4`는 상세 주소 형태로 관찰됐다. 레거시 `theme/gx_ptop/skin/board/sign/write.skin.php`와 `view.skin.php`에서 각각 대표 전화·우편번호·기본 주소·상세 주소로 확인했다. 레거시 입력 화면에서 `wr_5`는 쉼표 구분 제작 종류, `wr_6`은 선택 지역, `wr_8`은 키워드로 확인했다. `wr_7`은 담당자 휴대전화 입력 필드이나 현재 업체 347건에서 비어 있다. `wr_8`의 비어 있지 않은 4건은 좌표가 아니라 간판 관련 검색어이다. 레거시 업체 상세 화면은 링크 1을 홈페이지 URL로 표시한다. `wr_link1`은 230건, `wr_link2`는 1건 사용된다. HTML 본문에서 URL 또는 `src`/`href` 패턴은 업체 1건에서 발견됐다.

시공사례 1건에서 `wr_18='sign'`, `wr_19='1'`이다. `wr_19` 값은 업체 `wr_id=1`과 일치한다. `wr_parent=1`도 일치하지만 GnuBoard 게시물 자체의 부모 ID이므로 업체 참조로 사용하면 안 된다. `sign_portfolio/write.skin.php`의 숨김 입력과 `sign/view.skin.php`의 `wr_18`·`wr_19` 조건 조회에서 `wr_18`이 원본 게시판 이름, `wr_19`가 업체 `wr_id`임을 확인했다. 현 시공사례 1건도 이 관계를 만족한다.

## 이미지와 좌표

실제 첨부 메타데이터 테이블은 `gg5_board_file`이다. `bo_table='sign'` 340행, `bo_table='sign_portfolio'` 2행이 있으며 `wr_id`, `bf_no`, `bf_source`, `bf_file`, `bf_fileurl`, `bf_thumburl`, `bf_storage`, 크기·가로·세로 정보를 갖는다. 해당 342행 모두 `bf_file`이 있고 `bf_fileurl`·`bf_thumburl`은 비어 있으며 `bf_storage`도 비어 있다. `bf_file` 표본은 확장자가 있는 파일명으로, FTP 읽기 전용 목록 조회에서 `/data/file/sign/` 디렉터리 345개 항목과 `/data/file/sign_portfolio/` 디렉터리 7개 항목을 확인했다. 이번 드라이런에서 각 첨부 파일명은 FTP 목록과 일치했다. 실제 파일 바이트·크기·MIME은 아직 대조하지 않았다. 이 메타데이터를 각 게시판의 `wr_id`와 결합해야 한다. 원본 파일 복사나 대상 이미지 행 삽입은 수행하지 않았다.

레거시 `sign/view.skin.php`는 `wr_3` 주소를 Kakao Geocoder의 `addressSearch`에 전달해 렌더링 시 좌표를 얻는다. 게시물에 저장된 위도·경도 필드는 확인되지 않았다. 이관 시 `latitude`, `longitude`, `kakao_place_id`는 NULL로 두고, 후속 지도 기능에서 주소를 지오코딩해 성공한 좌표만 저장·재사용한다. 실패하면 원본 주소를 계속 표시한다. 이번 단계에서는 지도 API를 호출하지 않는다.

## STEP 09 당시 남은 확인 사항

- 업체 `wr_id=84`의 비표준 웹사이트 값 처리 방침을 확정한다.
- 첨부파일 검증 범위는 다음 승인 단계에서 확정한다.
- 대상에서 공개 전 관리자 검토를 거치며, HTML 렌더링 도입 시 정화 규칙을 마련한다.

## STEP 09 대상 매핑과 드라이런

현재 읽기 전용 재조회 결과는 업체 347건, 시공사례 1건, 관련 첨부 메타데이터 342건(업체 340건, 시공사례 2건)이다. 로컬 `opendamoa`의 `businesses`, `business_images`, `business_portfolios`, `business_portfolio_images`, `legacy_sign_mappings`, `categories`는 조사 시 모두 0건이었다. 원본 건수는 실행 시마다 재조회한다.

| 원본 | 대상 | 처리 |
| --- | --- | --- |
| `sign.wr_id` | `legacy_sign_mappings(source_table,source_record_id)` | 원본 업체 고유 식별자, 업체 이름으로 중복 판단 금지 |
| `sign.wr_subject` / `wr_content` | `businesses.name` / `description` | 제목과 본문 원문 보존, 길이 검증 |
| `sign.wr_1` / `wr_2` / `wr_3` / `wr_4` | `phone` / `postcode` / `address` / `address_detail` | 원본 문자열 보존, 빈 값은 NULL |
| `sign.wr_link1` | `website_url` | HTTP(S) URL만 허용, 미확인 형식은 차단 |
| `sign.wr_5` | `business_services.name` | 쉼표 구분 제작 종류, 순서 유지·중복 제거 |
| `sign_portfolio.wr_18='sign'`, `wr_19` | `business_portfolios.business_idx` | `wr_19`가 참조하는 원본 업체 ID를 매핑으로 해석 |
| 시공사례 `wr_subject` / `wr_content` | `title` / `description` | 원본 제목·본문 보존 |
| `gg5_board_file`의 `bo_table`, `wr_id`, `bf_no`, `bf_file` | 각 이미지 테이블 | 원본 첨부 순서로 첫 업체 이미지를 대표로 지정, 이미지 복사·검증 후 URL 삽입 |

`ca_name`은 양쪽 게시판 모두 비어 있어 카테고리를 만들거나 임의 연결하지 않는다. 업체 `wr_6`은 서비스 지역 목록이며 대상 스키마에 대응 열이 없어 미이관이다. `wr_8` 키워드, 시공사례의 견적·시공 위치·평가 입력 값도 현 대상 스키마에 전용 필드가 없어 미이관이다. 레거시 회원·비밀번호·`business_managers` 관계는 이관하지 않는다. 원본 공개·심사 상태를 확정할 근거가 없어 업체는 `pending/hidden/active`, 사례는 `hidden`으로 준비한다. 관리자가 승인·공개 상태를 검토해야 한다.

레거시 지도는 저장 좌표 대신 주소를 렌더링 시 지오코딩한다. 모든 업체의 기본 주소와 우편번호가 있으며, 좌표 누락으로 업체를 제외하지 않는다. 새 공개 상세 페이지는 현재 `description`을 React 텍스트로 렌더링하므로 HTML을 실행하지 않는다. 향후 HTML 렌더링을 도입한다면 허용 태그·URL을 서버 또는 렌더러에서 정화해야 한다. 이번 드라이런에서 HTML 태그 형태의 업체 본문은 0건이었다.

FTP 읽기 전용 목록과 첨부 메타데이터의 **파일명**을 대조한 결과 누락 0건, 지원하지 않는 확장자 0건, 연결 게시물 없는 첨부 0건이었다. 실제 파일 바이트·MIME·메타데이터 크기 일치는 아직 검증하지 않았다. APPLY 코드는 원본을 각 파일별로 다운로드할 때 크기와 생성 여부를 확인하고, 원본 게시판·게시물 ID·첨부 번호·파일명에서 SHA-256 대상명을 만든다. 경로는 `apps/web/public/uploads/legacy/signshops/{sign|sign_portfolio}/`이며 중복 실행 때 기존 파일 크기·서명을 확인한다. 썸네일 URL은 원본 첨부 메타데이터에 없고 원본 파일만 대상으로 한다. 이번에 파일 복사는 0건이다.

`node migration/migrate-signshops.mjs --dry-run` 결과: 신규 업체 후보 347건, 사례 후보 1건, 기존 매핑 0건, 고아 사례·첨부 0건, FTP 파일명 누락 0건, 주소·우편번호 누락 0건, DB 쓰기 0건, 파일 복사 0건. **업체 `wr_id=84`의 웹사이트 값 1건이 HTTP(S) URL로 확인되지 않아 매핑 오류 1건이다.** 그 값을 임의로 고치거나 누락시키지 않으며 APPLY는 차단된다. 해당 값의 의미와 안전한 처리 방침을 확인하면 예상 업체 347건·시공사례 1건을 별도 승인 후 가져올 수 있다.

APPLY 코드는 `node migration/migrate-signshops.mjs --apply --confirm-local-opendamoa` 경로로 준비했지만 이번 작업에서 실행하지 않았다. 별도 명시적 승인 후에만 `OPENDAMOA_LEGACY_APPLY_APPROVED=YES`를 실행 환경에 일시 설정한다. 스크립트는 대상 `127.0.0.1:3306/opendamoa`를 강제하고 드라이런 오류가 있으면 중단한다. 업체·제작 종류·이미지·매핑과 사례·이미지·매핑은 각각 트랜잭션으로 기록하며 기존 매핑은 건너뛴다. 코드는 암호학적 난수로 생성한 12자리 Base62를 쓰고 해당 고유 키 충돌에만 최대 10회 재시도한다. 적용 전 웹사이트 형식 문제 해결, 파일별 크기·MIME 확인, 로컬 대상 백업, 원본 읽기 권한과 대상만 쓰기 권한 재확인, 승인 범위 확정이 필요하다. 이번 단계에서는 대상 DB나 파일을 변경하지 않았다.




## STEP 10 로컬 이관 실행 결과 (2026-11-04)

명시적 승인에 따라 대상 `127.0.0.1:3306/opendamoa`에만 APPLY를 실행했다. 직전 원본 재조회는 업체 347건, 시공사례 1건, 첨부 메타데이터 342건(업체 340건·시공사례 2건)이었다. 대상은 실행 전 업체·사례·이미지·매핑 0건, 사용자 1건, 업체 관리자 연결 0건이었다. 원본 DB 트랜잭션은 읽기 전용이며 원본 FTP에서는 목록 조회와 해당 342개 파일의 다운로드만 수행했다.

### 백업

쓰기 전 `mysqldump`의 일관된 단일 트랜잭션으로 로컬 DB 전체를 `migration/backups/opendamoa_20261104120958.sql`에 백업했다. 크기 42,738바이트, SHA-256 `c0b9609c15704d0d7fe25b62fd0a2d0a8276a2e70a1907c89c1c65d62582e3ff`를 확인했다. 이 경로는 Git 제외 대상이다. 복원 시 기존 DB에 덮어쓰지 말고 별도로 생성한 빈 `opendamoa_restore` 데이터베이스에 MySQL 클라이언트의 `SOURCE D:/www/opendamoa/migration/backups/opendamoa_20261104120958.sql`을 실행한 뒤 내용을 검증한다. 백업에는 기존 계정·세션 데이터가 포함되므로 비공개로 보관한다.

### 실제 이관과 검증

| 항목 | 결과 |
| --- | ---: |
| 신규 업체 및 업체 원본 매핑 | 347건 |
| 신규 시공사례 및 사례 원본 매핑 | 1건 |
| 복사된 업체 원본 이미지 및 DB 연결 | 340건 |
| 복사된 시공사례 원본 이미지 및 DB 연결 | 2건 |
| 누락·실패·건너뛴 참조 이미지 | 0건 |
| 기존 사용자 수 / 신규 업체 관리자 연결 | 1건 유지 / 0건 |

업체 347건의 이름, 소개, 전화번호, 우편번호, 기본·상세 주소, 웹사이트, 제작 종류와 대상 값을 원본과 대조했다. 업체 공개 코드는 모두 고유한 12자리 Base62 형식이다. 모든 업체의 위도·경도·카카오 장소 ID는 NULL이고 심사 상태 `pending`, 공개 상태 `hidden`이다. 시공사례 1건은 원본 `wr_18='sign'`, `wr_19`가 가리키는 이관 업체에 연결됐으며 공개 상태는 `hidden`이다. 이미지 342건은 각 원본 첨부와 대상 DB 연결·로컬 파일 존재·메타데이터에 있는 파일 크기를 확인했다. 사용자 요청에 따라 이미지 내용, 디코딩, MIME 검사는 수행하지 않았다.

업체 원본 `wr_id=84`의 비정상 웹사이트 값은 `businesses.website_url=NULL`로 저장하고 원본 ID와 사유를 APPLY 결과에 기록했다. 그 외 해당 업체 필드는 정상 이관했다. 원본 DB 값은 변경하지 않았다.

사후 읽기 전용 드라이런에서 신규 업체 0건, 신규 사례 0건, 기존 원본 매핑 348건, 매핑 충돌 0건으로 확인해 재실행 중복 방지를 검증했다. 공개 API `GET /businesses`와 `GET /businesses/search?q=간판`은 각각 HTTP 200에 0건이며, 임의의 이관 업체 코드로 조회한 `GET /businesses/:business_code`는 HTTP 404였다. 이는 이관 업체의 `pending/hidden` 상태에 따른 기존 공개 정책이며, 공개를 우회하지 않았다.

남은 운영 작업은 관리자의 업체 심사·공개 결정과 필요 시 주소의 후속 지오코딩이다. 카테고리 원본 `ca_name`은 비어 있어 임의 카테고리나 관리자 연결을 만들지 않았다. 이관된 이미지는 로컬 `apps/web/public/uploads/legacy/signshops/`에 있으며 Git에서는 제외된다. 다른 환경으로 배포할 때는 이미지 파일을 별도로 전달해야 한다.


## STEP 11 레거시 공개 업체 상태 반영 (2026-11-04)

기존 사이트의 공개 간판 업체는 새 업체 신청 심사를 다시 거치지 않는다. 원본 `gg5_board`의 `sign` 게시판은 비회원 목록·읽기 레벨이 각각 1이고 비밀글 기능을 사용하지 않는다. 원본 347건 모두 `wr_option='html2'`, `wr_is_comment=0`, `wr_parent=wr_id`, 답글 코드 없음으로 확인했다. `theme/gx_ptop/skin/board/sign/list.skin.php`는 받은 게시물 목록을 순회하며 별도 숨김·정지 상태 필터가 없다. 따라서 현재 원본에서 확인된 공개 대상은 347건이고, 숨김·정지·삭제 예외는 0건이다. 원본 DB에는 읽기 전용으로만 접속했다.

로컬 대상의 `legacy_sign_mappings.source_table='gg5_write_sign'` 업체 매핑은 347건이고, 모두 업데이트 전 `pending/hidden/active`였다. [상태 반영 스크립트](../migration/publish-legacy-signshops.mjs)의 `--plan`은 대상 347건·예외 0건을 출력했다. 쓰기 전 상태 347건과 상태 외 업체 내용 해시를 Git 제외 파일 `migration/backups/legacy_status_before_20261104123114.json`에 저장하고 검증했다. `--apply`는 이 매핑과 확인된 원본 ID를 함께 조건으로 사용해 **347건을 `approved/published/active`로 변경**했다. 기존 운영 상태는 변경하지 않았다. 추가 업체 생성, 업체 신청, 업체 관리자 연결 또는 사례·이미지 수정은 없다.

[독립 검증 스크립트](../migration/verify-legacy-publication.mjs)는 업체 347건, 업체 매핑 347건, 사례 매핑 1건, 업체 이미지 340건, 사례 이미지 2건, 시공사례 1건, 사용자 1건, 업체 관리자 0건, 업체 신청 0건을 확인했다. 상태 외 업체 내용 해시는 스냅샷과 일치한다. 상태 반영을 다시 실행한 결과 `updated=0`, 추가 스냅샷 없음으로 멱등성을 확인했다.

공개 API 검증 결과: `GET /businesses` HTTP 200·기본 페이지 12건, `GET /businesses/search?q=간판` HTTP 200·기본 페이지 12건, 이관 업체 코드의 `GET /businesses/:business_code` HTTP 200이다. 목록의 12건은 기본 페이지 크기이며 DB의 공개 대상 총수는 347건이다.

### 되돌리기

상태 스냅샷은 원본 ID, 대상 업체 `idx`, 이전 `approval_status`, `publication_status`, `operational_status`, 상태 외 내용 해시를 보존한다. 되돌리기가 필요하면 **이후 관리자가 상태를 변경하지 않았는지 먼저 확인**하고, 스냅샷의 347개 업체 ID와 `legacy_sign_mappings.source_table='gg5_write_sign'`를 함께 조건으로 삼아 단일 트랜잭션에서 이전 `pending/hidden/active` 상태로 복원한다. 현재 공개 상태와 스냅샷의 대상 ID가 다르면 중단한다. 전체 로컬 DB를 별도의 빈 복원 DB에서 확인하려면 STEP 10의 `opendamoa_20261104120958.sql` 백업을 사용한다. 두 백업 모두 Git에서 제외되며 기존 DB에 무조건 덮어쓰지 않는다.


