# Codex 계정 전환 인수인계

기준: 2026-11-21 (Asia/Seoul). 두 계정은 같은 `D:\www\opendamoa` 작업 폴더와 Git 저장소를 사용하며 동시에 개발하지 않는다. 이 문서는 **상태 스냅샷**이다. 새 세션은 먼저 `AGENTS.md`, 이 문서, 해당 기능 문서를 읽고 `git status`와 실제 소스를 다시 확인한다. 아래의 운영 상태는 별도로 검증한 것만 확정한다.

## 1. 저장소와 현재 작업 상태

- npm workspaces: `apps/web` Next.js 16 App Router, `apps/api` NestJS, MySQL/MariaDB 및 Kysely + mysql2. 웹 로컬 포트 81, API 3001. 관리자 웹 `/odadmin`, 관리자 API `/admin/*`.
- Git: `main`, HEAD 및 `origin/main` 모두 `12d52ca9a3d90eb4c3267220445621cc578149b4` (`버튼 텍스트 수정`). 이 문서를 작성하기 직전 `git status --porcelain=v1 --untracked-files=all`, staged/unstaged diff는 비어 있었다. 이번 작업의 예상 변경은 **이 문서 추가와 AGENTS.md의 한 줄 규칙 추가뿐**이다. 전환 직전 다시 상태를 확인한다.
- 현재 요청은 계정 전환 문서화다. 소스 수정, DB 조작, 커밋, 푸시, 배포를 하지 않는다. 그 직전 개발 요청은 공개 업체 이미지가 없을 때 `/images/icon-noimage.png`를 표시하고 그 이미지의 불투명도를 60%로 하는 것이었다. 현재 `BusinessImage.tsx`에서 `opacity: 0.6`을 확인했다. 더 이상의 기능 개발이 이 턴에 진행 중인 것은 아니다.
- 최근 커밋에는 Toss POS 페이지/카카오 문의/이미지 및 전화 클릭 카운트 수정이 있다. 커밋 제목만으로 운영 배포나 실제 기능 성공을 단정하지 않는다.

## 2. 확인된 구현 범위와 보존할 계약

| 영역 | 현재 소스에서 확인할 핵심 | 상세 기록 |
| --- | --- | --- |
| 업체/포트폴리오 | 공개 목록·검색·상세, My Page 등록/관리, 관리자 심사·관리. 공개 권한은 승인·게시·운영 상태와 관리 연결로 판단하며 내부 `idx`를 공개 URL에 쓰지 않는다. | [업체 등록](business-registration.md), [간판 목록](sign-listing.md), [DB](database.md) |
| 게시판/Story | 공개 게시판과 글, 관리자 관리, Story HTML 본문·업로드. | [게시판](boards.md) |
| CMS | Git 추적 `pages/test1.html`, `pages/toss-pos.html`, `pages/websites.html`; 웹/API 빌드의 `scripts/copy-cms-html.cjs` 포함. `/pages/{slug}` 및 Toss POS 전용 페이지가 있다. | [CMS 과거 기록](cms-html.md) |
| Toss POS | 상담 폼/모달, NestJS 접수, 관리자 상담관리, 전화번호 암호화. 유효성·약관 게시 조건·중복/알림을 우회하지 않는다. | [전화 암호화](toss-pos-phone-encryption.md) |
| 계정/약관 | 일반·사업자 가입, Kakao/Naver 소셜, 관리자 인증, 약관 3종, 선택 마케팅 동의, 계정 복구 라우트와 SQL 054–056이 소스에 있다. 운영 DB 적용 및 실제 외부 OAuth·SMTP 성공은 이 문서 작성 시 재검증하지 않았다. | [DB](database.md), `database/migrations/054_*.sql`–`056_*.sql` |
| SEO/라우팅 | `/sitemap.xml`, `/sitemaps/[segment]`, `/robots.txt`, 공용 404 파일이 있다. `/rbbs/board.php` 전용 라우트는 현재 파일 목록에 없다. 현재 운영 응답은 재검증하지 않았다. | 실제 라우트·설정 소스 확인 |
| 이미지/통계 | 업체 이미지 공용 `BusinessImage.tsx`의 no-image fallback은 `/images/icon-noimage.png`, `objectFit: contain`, `opacity: 0.6`. 일반 이미지는 원래 표시 규칙 유지. 전화 이벤트는 `BusinessPhoneLink.tsx`에서 `sendBeacon`/`fetch keepalive`로 전송하고 DB `business_stat_events` 및 `businesses.phone_click_count`에 기록하는 코드가 있다. | [통계](business-statistics.md) |

기존 HTML, 관리자/공개 UI, 인증·권한, 유료업체 우선순위, 페이지네이션, Toss POS 상담 보안, 사업자등록증 비공개, 업로드 영구 저장소는 관련 요청 없이 바꾸지 않는다. `AGENTS.md`의 공통 규칙이 우선이며, [페이지네이션 지침](ui/pagination.md)과 [업로드 지침](ui/upload.md)을 새 화면 구현 전 확인한다. `pages/`의 백업 HTML, 실제 업로드, `.env`, 개인 정보, 비밀키를 Git에 넣지 않는다.

## 3. 최근 수정 파일과 이유

- `apps/web/src/components/BusinessImage.tsx`: 업체 이미지가 없는 경우 공통 fallback 사용. 현재 소스에서 60% 불투명도와 `contain` 확인. 이 컴포넌트를 쓰는 공개 업체 카드·상세 이미지의 opt-in 경로만 영향받도록 설계됐다. 포트폴리오 이미지에는 적용하지 않는다.
- `apps/web/src/components/BusinessCard.tsx`, `BusinessDetailCarousel.tsx`: no-image fallback을 공개 업체 화면에 연결한 파일로 현재 사용 여부를 후속 작업 전에 확인한다.
- `apps/web/public/images/icon-noimage.png`: 이미 저장소가 추적하는 원본 아이콘. 파일 자체의 알파 채널 변경이 아니라 렌더링 CSS opacity 0.6이다.
- `pages/toss-pos.html`과 최근 관련 커밋은 별도 최신 HTML 콘텐츠이며, 현재 문서화 작업에서 수정하지 않는다. Toss POS 런타임 HTML 소스/복사 방식은 후속 수정 시 `apps/web/src/lib/tossPosHtmlSource.ts`, 전용 페이지, 빌드 스크립트를 함께 추적한다.

## 4. 미완료·검토 항목과 알려진 오류

1. **운영 전화문의 표시 확인은 미완료.** 이전 대화에서 로컬 홈페이지·업체 목록·상세의 클릭 1회당 이벤트/카운터가 각각 1 증가한 브라우저 검증이 있었으나, 운영 관리자 카드가 0으로 보인 원인은 확정되지 않았다. 읽기 전용 운영 DB 확인에서는 `전주몬스터디자인`(`business_code=IVBfTfCRvheH`)의 `phone_click_count`와 `business_stat_events` 수가 서로 일치하고 조사 중 증가한 정황이 있었다. 특정 브라우저 클릭의 HTTP 응답과 해당 관리자 API 응답은 같은 시점에 대조하지 못했다. 관리자 카드의 갱신 시점, 식별자, 기간 필터 및 API 배포 버전을 확인해야 한다. 운영에서 인위적인 클릭이나 통계 데이터 수정은 하지 않는다. 로컬 테스트 업체와 운영 업체 데이터는 혼동하지 않는다.
2. `docs/cms-html.md`는 **초기 설계 기록**으로 `pages/`를 Git 제외, 런타임 `CMS_HTML_DIR` 영구 폴더라고 설명한다. 현재 `git ls-files pages`는 세 활성 HTML 파일을 추적하며 빌드 복사 스크립트가 있다. 새 작업은 문서의 역사적 설명을 그대로 현재 배포 설정으로 취급하지 말고 실제 CMS reader/build/config를 확인한다. 기존 문서는 이번 인수인계에서 수정하지 않았다.
3. `docs/database.md`에도 001–011 당시의 가입/약관 미게시 상태 등 **과거 시점 기록**이 있다. 현재 마이그레이션 파일은 056까지 존재한다. 로컬·운영 DB 각각의 실제 적용 여부와 약관 게시 상태는 접속·조회하기 전까지 미확인이다.
4. Hostinger 자동 배포는 이전 대화에서 설정된 것으로 알려졌지만 이번 턴에 배포 대시보드와 실서비스를 확인하지 않았다. Git 푸시만으로 운영 반영이나 API/웹 동시 성공을 단정하지 않는다.
5. 토스 POS 운영 상담 제출, 외부 OAuth·메일·새 약관 게시, 실제 스토리지 지속성은 이번 문서화에서 재검증하지 않았다. 기능 검토 시 운영 데이터 변경 없는 안전한 확인부터 한다.

## 5. DB, SQL, 라우트와 환경 주의

- 구조 읽기용 `database/schema.sql`, 번호별 실행 파일 `database/migrations/`. 현재 마지막 파일 `056_account_recovery.sql`; 052 앱 아이콘, 053 소셜 선택 이메일, 054 마케팅 동의, 055 필수 약관 버전, 056 계정 복구. **파일 존재는 DB 적용 증거가 아니다.** 새 환경은 스키마·백업·적용 이력을 먼저 조사한다. 운영 DB 마이그레이션은 별도 명시 승인 전 금지.
- 주요 테이블: `users`, `business_managers`, `businesses`, `business_images`, `business_portfolios`, `business_stat_events`, `site_settings`, `toss_pos_leads`, `user_social_accounts`, `user_marketing_consent_events`, `account_recovery_requests`, `legacy_sign_mappings`. 전화 통계는 누적 열과 이벤트 집계를 구분하고 한국 시간 일별 집계 기준은 [통계 문서](business-statistics.md)를 따른다.
- 주요 공개 경로: `/`, `/signs`, `/pos`, `/search`, `/business/{business_code}`, `/signs/portfolio`, `/signs/portfolio/{code}`, `/pos/portfolio`, `/boards/{code}`, `/pages/{slug}`, `/pages/toss-pos`, `/privacy`, `/terms`, `/marketing-consent`. 비공개/관리 경로: `/login`, `/signup`, `/signup/social`, `/signup/business`, `/mypage`, `/account-recovery`, `/odadmin`, API `/admin/*`. 실제 API 전역 prefix와 공개 URL은 각 controller/route에서 확인한다.
- 로컬 설정값과 운영 비밀정보는 이 문서에 기록하지 않는다. 환경 변수 이름·필수 여부는 `.env.example`과 실제 코드에서 확인한다. `DB_*`와 운영 `LIVE_DB_*`/`PROD_DB_*`를 혼동하지 말고, 운영 DB는 명시적 승인 없이는 읽기 외 작업 금지. 프런트와 API는 분리된 배포이며 업로드 경로를 배포 빌드 폴더로 되돌리지 않는다.

## 6. 검증 근거와 다음 순서

- 이번 턴에서 `AGENTS.md`, `docs/`의 기존 Markdown 11개, Git 추적/상태, 루트 및 앱 스크립트, 라우트 파일 목록, schema 테이블 목록, no-image 및 통계·약관 관련 소스 참조를 읽었다. 기능 테스트·빌드는 **실행하지 않았다**. 앞선 턴의 로컬 이미지/전화 클릭 브라우저 검증은 기록으로만 보존하며 현 HEAD와 운영의 재검증 결과라고 주장하지 않는다.
- 우선순위 1: 새 세션에서 `git status`, HEAD/원격, `AGENTS.md`와 이 문서를 다시 확인한다. 이어서 **운영 전화문의 카운트 표시 문제**를 다룬다면 운영 API의 실제 클릭 응답, 읽기 전용 DB 누적값/이벤트, 관리자 API 응답과 카드 데이터·새로고침을 동일 업체 코드로 비교해 저장 문제인지 표시 문제인지 확정한다.
- 우선순위 2: 다음 사용자의 구체적인 기능 요청을 관련 `docs/`와 현재 소스에 대조하고, 미커밋 작업을 보존하며 좁은 범위로 구현·검증한다. 이전 대화의 검토 아이디어나 오류 추정은 새 요청 없이 기능 변경으로 실행하지 않는다.
- 우선순위 3: CMS/DB 문서와 현 구현의 차이는 별도 문서 정비 작업에서 검증 후 갱신한다. 이 인수인계에서 기존 문서를 통합·삭제하거나 과거 기록을 지우지 않았다.

## 7. 계정 전환 시 잊기 쉬운 맥락

- 같은 로컬 폴더·Git이므로 새 계정은 저장소를 다시 초기화하거나 reset/stash/clean하지 않는다. 이 문서 작성 시 작업 트리는 깨끗했지만 이후 변경은 반드시 재확인한다.
- 사용자는 이전에 추적 중인 완료 파일을 임의로 커밋 대상에서 제외하지 말라고 요청했다. 다만 **커밋·푸시는 명시적으로 요청된 경우에만** 하며, 비밀 파일·업로드·백업은 제외한다.
- 공개 상담/등록 신청 제출 결과에 대한 기본 사용자 선호는 `AGENTS.md`에 기록된 `window.alert()` 규칙이다. 서버 저장 확인 전 성공 알림은 금지다.
- 운영 도메인·임시 Hostinger 주소, DB 접근 정보, 전화번호·인증키는 문서나 로그에 복사하지 않는다. 실제 운영 상태와 개발 기록을 명확히 구분한다.
