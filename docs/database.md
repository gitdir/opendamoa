# OpenDamoa 데이터베이스

MySQL 8.4 / InnoDB / utf8mb4. `database/migrations/`의 번호순 SQL 파일이 실행 원본이며 `database/schema.sql`은 현재 구조의 읽기용 사본이다. 로컬 `127.0.0.1:3306`의 `opendamoa` 데이터베이스에 001–009를 순서대로 적용했다. 005는 로그인 아이디와 소셜 계정 연결 구조를 추가하고, 006은 제공자 ID 비교를 대소문자 구분 방식으로 고정한다. 007은 사이트 공개 페이지 방문 기록을 추가한다. 008은 계정 세션, 업체 신청, 운영 상태, 레거시 매핑을 추가한다. 009는 소셜 가입 대기와 비밀번호 없는 계정을 준비한다. 운영 환경에는 적용하지 않았다.

| 테이블 | 목적 |
| --- | --- |
| users | 일반 사용자, 파트너, 관리자 |
| user_social_accounts | Naver·Kakao 계정과 내부 사용자 연결 |
| pending_social_auth | 짧은 수명의 소셜 인증 완료 대기 정보 |
| admin_sessions | 관리자 로그인 세션 토큰 해시와 만료 시각 |
| account_sessions | 일반 사용자·파트너 로그인 세션 |
| business_applications | 사용자 업체 등록 신청과 심사 결과 |
| legacy_sign_mappings | 레거시 업체·사례의 안정적인 원본 식별자 매핑 |
| categories | 계층형 카테고리 |
| businesses | 업체 공개 정보, 주소, 누적 통계 |
| business_managers | 업체 소유자 및 관리자 |
| business_categories | 업체와 카테고리 관계 |
| business_services | 업체 서비스 |
| business_images | 대표 및 갤러리 이미지 |
| business_minihomes | 업체당 하나의 미니홈 |
| business_portfolios | 업체 작성 시공 사례 |
| business_portfolio_images | 사례 사진 |
| business_stat_events | 조회 및 전화 클릭 이벤트 |
| site_page_views | 공개 페이지별 익명 방문 기록과 UV/PV 계산 |
| referral_partners | 외부 추천 제휴사 |
| inquiries | 상담 문의 및 유입 정보 |
| inquiry_commissions | 문의별 수수료 |
| favorites | 사용자 업체 찜 |

모든 관계는 `*_idx` 외래 키를 사용한다. 업체 관리자 관계는 `(business_idx,user_idx)`, 업체 카테고리와 찜도 쌍 고유 키로 중복을 막는다. 한 파트너는 여러 업체를 관리할 수 있다. `business_minihomes.business_idx`와 `inquiry_commissions.inquiry_idx`는 각각 고유하다. 공개 주소는 사용자 `/member/{user_code}`, 업체 `/business/{business_code}`, 미니홈 `/minihome/{public_code}`를 사용한다. 사용자와 업체 코드는 각각 12자리 Base62로 서버에서 암호학적 난수로 생성하고 생성 후 변경하지 않는다. 내부 `idx`는 관계와 조인에만 사용하며 공개 식별자로 사용하지 않는다. 공개 코드는 인증·인가 수단이 아니다.

업체는 연결 사용자가 0명이어도 유효하다. `business_managers`의 `(business_idx,user_idx)` 고유 키가 중복 연결을 막는다. 일반 사용자와 파트너는 계정 세션을 통해 본인을 확인하고 연결된 업체만 수정한다. 시공사례 수정·삭제·공개 변경은 사례의 `business_idx`와 관리자 연결을 함께 확인한다. 관리자는 모든 업체를 관리한다. 신청 승인에서는 `business_applications` 행을 잠그고 업체, 카테고리, 신청자 관리 관계를 한 트랜잭션에서 만든다. 중복 심사는 거절한다. 업체 운영 상태 `active/suspended/deleted` 중 공개 목록에는 `active`만 포함한다. 업체와 시공사례의 `deleted`는 관계와 이관 기록을 보존하는 논리 삭제다.

공개 코드 변경은 `002_prepare_public_codes.sql` → `node --env-file=apps/api/.env apps/api/scripts/backfill-public-codes.mjs` → `003_finalize_public_codes.sql` 순서로 적용한다. 백필은 필요한 기존 행에만 코드를 부여하며, 기존 업체 코드가 정책 형식에 맞으면 우선 보존한다. 새 계정·업체 생성 시 각 고유 키 충돌에 한해 최대 10회 재시도한다. 로컬 DB에는 두 마이그레이션이 적용되었으며 당시 사용자와 업체 행은 각각 0개였다.

주요 코드 권장 값: 사용자 권한 `user/partner/admin`, 계정 `active/suspended/closed`, 업체 심사 `pending/approved/rejected`, 공개 `hidden/published`, 이벤트 `phone_click/detail_view/minihome_view`, 출처 페이지 `business_detail/minihome`, 문의 유입 `website/business_detail/minihome/pos_referral`, 문의 처리 `new/in_progress/closed`, 적격 `pending/qualified/rejected`, 정산 `unsettled/settled`. 코드 유효성과 업체당 소유자 한 명, 수수료 제휴사와 문의 제휴사의 일치 여부는 향후 서비스 트랜잭션에서 검증한다. 공개 업체는 승인 및 공개 상태를 모두 확인한다.

## 로그인 아이디와 소셜 계정 준비

모든 사용자는 이메일과 분리된 고유 `login_id`를 가진다. 비밀번호 로그인 계정은 해시를 저장하고 소셜 전용 계정은 비밀번호를 명시적으로 설정하기 전까지 NULL이다. 로그인 아이디는 4–40자의 영문 시작·영문/숫자/밑줄 조합으로 입력받아 소문자로 저장한다. 이메일은 연락과 복구에 사용한다. 관리자 로그인은 아이디·비밀번호만 허용한다. `user_social_accounts`는 제공자 `naver` 또는 `kakao`와 제공자 사용자 ID를 기존 `users.idx`에 연결한다. `(provider, provider_user_id)`와 `(user_idx, provider)` 고유 키가 중복 연결을 막는다. 제공자 ID는 대소문자를 구분한다. 제공자 액세스 토큰은 저장하지 않는다.

009는 소셜 전용 계정의 `password_hash`를 NULL로 허용하고 동의 시각을 기록할 nullable 열과 10분 만료 `pending_social_auth`를 추가한다. 기존 비밀번호 해시는 변경하지 않는다. 제공자 인증 후 이미 연결된 계정은 기존 사용자 세션을 발급한다. 미연결 신원은 대기 토큰의 해시와 최소 프로필 정보를 잠시 저장하고 `/signup/social`로 보낸다. 새 사용자와 소셜 연결, 세션 생성, 대기 정보 삭제는 한 트랜잭션에서 처리한다. 기존 계정 연결은 로그인된 사용자와 명시적 확인이 모두 필요하며 이메일 일치만으로 연결하지 않는다. 만료 대기 정보는 새 인증 저장 시 삭제한다.

필수 이용약관·개인정보 수집 및 이용 동의의 실제 문서는 아직 게시되지 않았다. 소셜 신규 가입은 기본적으로 비활성화되어 있으며 문서 게시와 정책 버전 설정 후에만 `SOCIAL_SIGNUP_ENABLED=true`를 사용할 수 있다. 마케팅 동의는 선택이며 동의한 경우에만 시각을 저장한다. 제공자 키와 비밀키는 환경 변수로만 관리하고 제공자 액세스 토큰은 저장하지 않는다. 제공자 이메일은 입력 추천값일 뿐 계정 자동 연결이나 검증 완료 증거로 사용하지 않는다.

이벤트는 단일 트랜잭션에서 고유 `dedupe_key`를 삽입한 다음 `UPDATE businesses SET ...count = ...count + 1`로 원자적 증가한다. 중복 키 충돌 시 증가하지 않는다. 전화 버튼 클릭은 통화 완료가 아니다. 상세와 미니홈의 전화 클릭 모두 업체 총계에 포함되며 출처는 이벤트에 보존한다. 중복 키는 익명 방문 토큰, 업체, 종류, 출처, 짧은 시간 구간을 서버 비밀키로 HMAC-SHA256 처리한다. IP, 전화번호, 원시 토큰은 저장하지 않는다. 보존 기간은 운영 정책 확정 후 정한다.

사이트 방문은 업체 이벤트와 별도인 `site_page_views`에만 기록한다. 공개 페이지의 실제 로드·클라이언트 이동마다 PV 한 건을 기록하며 같은 방문자의 같은 이동 UUID는 고유 키로 중복 제거한다. UV는 한국 시간 기준 날짜별 `visitor_hash`의 고유 개수다. 방문자 쿠키는 서버가 생성한 무작위 값이며 DB에는 SHA-256 해시만 저장한다. 원시 IP, 사용자·업체 내부 식별자, 제공자 토큰은 저장하지 않는다. 현재 공개 경로만 허용하고 일반적인 봇 User-Agent와 방문자당 시간당 60건 초과 요청은 기록하지 않는다. 방문 기록의 보존 기간은 90일로 정하고, 운영 배치에서 90일 초과 행을 정기 삭제한다. 현재 자동 삭제 작업은 없다.

향후 주소 검색으로 우편번호와 주소를 저장하고 좌표를 해석해 위도·경도를 갱신한다. 확인된 카카오 장소만 장소 ID를 기록한다. 지도 마커와 길찾기는 저장 좌표를 사용하며 좌표가 없으면 주소만 표시한다. 지도 연동은 현재 없다.

제휴사 외부 문의 코드는 제휴사별 고유하며 일반 웹 문의는 고유 `public_code`로 중복 제출을 구별한다. 문의당 수수료 기록은 하나만 허용한다. Toss POS의 현재 120,000원은 계약 정보이며 SQL 기본값이나 제약으로 고정하지 않는다. 시공 사례는 업체 작성물이며 검증 고객 리뷰와 구분한다.

다른 환경에 적용할 때는 별도 승인 후 OpenDamoa 전용 MySQL 8.4 데이터베이스와 최소 권한 계정을 생성한다. 예: `CREATE DATABASE opendamoa CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;` 전용 DB를 선택한 뒤 번호순 마이그레이션을 한 번씩 실행한다. 005는 기존 사용자에게 고유 로그인 아이디를 안전하게 부여한 뒤 적용해야 하므로, 행이 있는 환경에서는 별도 백필 계획이 필요하다. 로컬 DB는 적용 전 사용자 0명으로 확인했다. 관리자 계정은 자동 생성되지 않았다. IdolRanking DB에는 접속하지 않는다. 이미지 저장소, 전화번호 공개 정책, 이벤트 보존 기간, 제휴 계약 조건은 추후 확정한다.
# 회원 유형과 사업자회원 신청 (010)

`users.member_type`은 일반회원 `general`, 사업자회원 `business`, 관리자 `NULL`이다. 가입 시 저장하며 회원 수정 API에서는 변경하지 않는다. 로그인 아이디와 이메일은 기존처럼 전체 회원 사이에서 각각 고유하다. 따라서 같은 이메일로 일반회원과 사업자회원을 따로 만들 수 없다. 필요한 경우 별도 연락 이메일을 사용해야 하며 계정 자동 병합은 하지 않는다.

`partner_applications`는 회원당 하나의 사업자회원 심사 신청을 저장한다. `business_registration_number`, 담당자 이름·연락처, 비공개 등록증 저장 키는 관리자 심사와 신청자 본인 조회에만 사용한다. 파일은 `apps/api/private/certificates`에 저장하며 웹 공개 업로드 경로에 두지 않는다. 승인 시 기존 활성 업체 연결 또는 새 비공개 업체 생성·카테고리 연결·업체 관리자 연결·심사 결과 저장을 하나의 DB 트랜잭션으로 처리한다. 반려 시 사유를 기록한다. 신규 사업자회원은 신청 승인과 `business_managers` 연결이 모두 있어야 업체 관리 API에 접근할 수 있다.

로컬 `127.0.0.1:3306/opendamoa`에 010 마이그레이션을 적용했다. 적용 전 조사에서 활성 관리자 1명, 일반·사업자 회원 0명, 업체 관리자 연결 0건, 소셜 계정 0건, 업체 신청 0건이었다. 기존 회원의 유형 판정 예외는 없었다. 운영 데이터에 기존 관리자 연결이 있는 환경에서는 유형을 자동 분류하지 말고 관리자 검토 후 별도 이관 계획을 세운다.

필수 이용약관·개인정보 문서와 사업자등록증·등록번호·담당자 정보 처리 고지가 검토·게시되기 전에는 `GENERAL_SIGNUP_ENABLED`와 `BUSINESS_SIGNUP_ENABLED`를 켜지 않는다. 게시 후 `TERMS_POLICY_VERSION`, `PRIVACY_POLICY_VERSION`, `BUSINESS_PRIVACY_POLICY_VERSION`을 로컬 비밀 설정에 지정하고 가입 UI의 실제 문서 내용을 연결해야 한다. 현재 `SignupAgreements`의 필수 문서는 준비 중이므로 가입 버튼은 비활성이다.

`011_signup_email_verifications.sql`은 가입 전 이메일 인증 요청을 저장한다. 일반·사업자·소셜 가입은 각 가입 유형의 HttpOnly 요청 쿠키와 정확한 이메일 주소에 묶인 5분 유효 일회용 증명을 계정 생성 트랜잭션에서 소비한다. 6자리 코드는 저장하지 않고 서버 비밀키를 사용하는 HMAC 해시만 저장한다. 재발송은 이전 요청을 무효화하며 60초 대기, 이메일당 시간당 5회, 주소 해시당 시간당 20회, 코드당 확인 5회를 제한한다. 운영 시 만료·소비된 요청은 7일 뒤 정리한다. 정리 작업은 별도 운영 배치로 구성한다. SMTP 설정이나 검토된 필수 약관이 없는 동안 가입은 불가능하다.

메일 발송에는 로컬 비밀 설정의 `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE`, `SMTP_REQUIRE_TLS`, `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME`, `EMAIL_VERIFICATION_SECRET`이 필요하다. 마지막 비밀키는 32자 이상의 임의 값으로 지정한다. `POST /account/email-verification/{general|business|social}/send`와 `/verify`는 출처를 검사하고, 설정이 없거나 발송에 실패하면 인증 완료 상태를 발급하지 않는다. 사업자 가입은 별도 사업자 정보 처리 고지 동의를 요구하며 검토된 문서가 준비되기 전까지 해당 화면에서 선택할 수 없다.

## 필수 약관 버전 설정

이용약관과 개인정보 수집·이용 동의 문서를 게시한 뒤 API 환경에 TERMS_POLICY_VERSION=1.0, PRIVACY_POLICY_VERSION=1.0처럼 버전을 설정한다. 버전은 영문·숫자로 시작하는 최대 64자의 영문·숫자·점·밑줄·하이픈이다. 문서 내용이 바뀌면 해당 환경 변수의 버전도 올린다. 신규 가입에는 설정 버전을 저장하며 기존 해시 기록은 그대로 둔다. 가입 도중 문서가 바뀌었는지는 별도 내용 확인값으로 검증한다. 선택 마케팅 동의의 버전과 이력은 기존 방식대로 처리한다. 운영에서는 새 가입 화면과 API를 함께 반영한 뒤 단순 버전 문자열을 설정한다.

## 네이버 로그인 설정

NestJS API 환경에 `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`, `NAVER_REDIRECT_URI`를 설정한다. NAVER Developers의 웹 서비스 URL과 Callback URL을 환경별로 정확히 등록한다.

| 환경 | 웹 서비스 URL | Callback URL |
| --- | --- | --- |
| 로컬 | `http://localhost:81` | `http://localhost:3001/account/social/naver/callback` |
| 운영 | `https://opendamoa.com` | `https://api.opendamoa.com/account/social/naver/callback` |

`SOCIAL_API_ORIGIN`은 콜백의 API 출처, `WEB_ORIGIN`은 표의 웹 출처와 일치시킨다. 콜백 끝에 슬래시를 붙이지 않는다. 프로필은 제공자 식별자를 사용하며 별명과 이메일을 제공받는 경우 선택 항목으로 처리한다. 카카오와 마찬가지로 이메일 추가는 선택이다. 가입에 입력한 주소는 오픈다모아에서 별도 인증하고, 이미 등록된 주소는 중복 저장하지 않는다. 기존 계정을 연결하려면 일반회원으로 로그인한 뒤 명시적으로 확인한다.

새 계정을 만들려면 필수 약관을 게시하고 `SOCIAL_SIGNUP_ENABLED=true`, `LEGAL_DOCUMENTS_PUBLISHED=true`, `TERMS_POLICY_VERSION`, `PRIVACY_POLICY_VERSION`을 설정한다. 기존 연결 계정 로그인과 신규 가입 설정은 별도로 확인한다. `/account/social/providers`에서 `naver: true`로 설정 반영을 확인할 수 있으며, 실제 인증에는 NAVER Developers에서 앱 접근이 허용된 계정이 필요하다.
