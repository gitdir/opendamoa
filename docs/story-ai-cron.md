# AI 스토리 발행

- API 빌드 명령은 `npm run build:api`다. 산출물은 `apps/api/dist/cron/story/story-command.js`이며, 배포 API 루트 기준 경로는 `dist/cron/story/story-command.js`다.
- `node dist/cron/story/story-command.js --dry-run`은 서울 날짜와 CLI 실행 가능 여부를 출력한다. DB, 업로드 저장소, 외부 API에 접근하지 않는다. `npm run build:api` 후 루트에서 `node --test apps/api/test/story-ai.test.cjs`로 모의 흐름을 검증한다.
- 실제 발행은 `--run`이 필요하다. API 루트의 기존 환경 로딩 규칙을 따르며 Cron용 값은 `--env-file`로 전달한다. DB 변수 `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`과 `GEMINI_API_KEY`, `STORY_AI_AUTHOR_LOGIN_ID`, `BOARD_UPLOAD_DIR`를 설정한다.
- 작성자 설정 예시는 `STORY_AI_AUTHOR_LOGIN_ID=story_admin`이다. 실제 활성 관리자 계정의 로그인 아이디(`users.login_id`)를 설정한다. 이메일, 닉네임, 내부 번호는 사용할 수 없다. 활성 관리자 계정을 찾지 못하면 외부 API를 호출하기 전에 종료한다.
- Google AI Studio에서 Gemini Developer API 키를 만들어 서버 전용 `GEMINI_API_KEY`에 설정한다. `STORY_GEMINI_TEXT_MODEL` 기본값은 `gemini-3.1-flash-lite`, `STORY_GEMINI_IMAGE_MODEL` 기본값은 `gemini-3.1-flash-lite-image`다.
- 기본 텍스트 모델은 일반 텍스트에 무료 티어가 있다. 기본 모델의 Google Search Grounding과 이미지 생성은 결제가 활성화된 프로젝트가 필요하다. 검색은 유료 티어의 포함 할당량을 초과하면 검색 질의별로 과금될 수 있다. 기본 이미지 모델의 1K 이미지 출력 예시는 장당 약 US$0.0336이며 입력과 기타 출력 비용은 별도다. 실제 권한과 한도는 프로젝트별로 확인한다. [Gemini 공식 가격표](https://ai.google.dev/gemini-api/docs/pricing)
- 조사 요청 한 건에 `googleSearch` 도구를 켠다. Gemini 응답에 검색 질의와 출처 URL이 모두 있어야 다음 단계로 진행한다. 별도 검색 키는 필요 없다. [Google Search Grounding](https://ai.google.dev/gemini-api/docs/google-search)
- 게시판 스키마를 확인하고 `061_story_ai_publication.sql` 이후 `062_story_ai_attempt_history.sql`을 적용한 DB에서 새 CLI를 사용한다. 062는 개별 시도 테이블만 추가한다. 전환할 때는 기존 CLI 실행을 마친 뒤 같은 DB에 구버전과 신버전 CLI를 혼용하지 않는다. 공개 활성 `story` 게시판과 활성 관리자 작성자, API와 Cron에서 함께 접근 가능한 비공개 영구 업로드 디렉터리가 필요하다.

## Hostinger hPanel

1. Node.js 24 바이너리, 배포 API의 안정 경로(기존 `hbuilds/current` 관례), 빌드 산출물 및 Cron 계정의 파일 권한을 확인한다. Cron 프로세스가 웹 앱의 환경을 상속한다고 가정하지 않는다.
2. 환경 파일의 절대 경로를 공개 디렉터리와 Git 밖에 두고 소유자만 읽을 수 있게 한다. 경로는 운영 계정에서 확인한다.
3. Node Cron 입력이 스크립트와 인자를 분리하는 경우 스크립트는 API 애플리케이션 루트 기준 `dist/cron/story/story-command.js`, 스크립트 인자는 `--run`이다. Node 런타임 환경 파일 옵션을 전달할 수 없는 UI라면 사용자 지정 명령에 아래 형식을 사용한다.

```text
<Node.js 24 절대 경로> --env-file=<비공개 환경 파일 절대 경로> <API 배포 절대 경로>/dist/cron/story/story-command.js --run
```

4. 일일 06:00 Asia/Seoul. 스케줄러가 UTC인 경우 `0 21 * * *`이며 한국 날짜는 UTC의 다음 날이다. 스케줄러가 KST라면 `0 6 * * *`를 사용한다.

## 발행 간격

Cron은 매일 실행하고, 선택 설정 `STORY_AI_INTERVAL_DAYS`로 실제 발행 간격을 조절한다. 생략하면 2일이며 `1`은 매일, `2`는 이틀마다, `3`은 사흘마다다. 0, 음수, 소수, 빈 설정값은 오류로 처리한다.

DB 잠금 안에서 마지막으로 성공한 AI 발행의 서울 날짜와 오늘 날짜를 비교한다. 예를 들어 11월 26일에 발행했고 간격이 2일이면 11월 27일은 외부 API 호출 없이 `interval_not_elapsed`로 종료하고, 11월 28일부터 다시 시도한다. 수동 글과 실패 기록은 간격 계산에 포함하지 않는다. 성공 기록이 없으면 첫 실행부터 발행할 수 있다.

같은 서울 날짜에 이미 성공한 글이 있어도 시도 한도가 남아 있으면 그날의 추가 실행에서 발행할 수 있다. 같은 날짜에 글을 여러 편 발행해도 다음 발행 가능일은 동일하다. CLI는 한 번에 한 건을 시도하며 Hostinger의 매일 실행 일정은 유지한다.

## 결과 및 실패 확인

- 새 AI 글은 짧은 도입과 주제별 소제목 4~6개를 사용한다. 섹션마다 2~3문단을 쓰고, 제목·소제목·이미지 정보를 제외한 문단 본문을 약 1,500자로 요청한다. 본문이 1,500자 미만이면 실제 글자 수를 로그에 남기고 삽화 요청과 발행을 중단한다. 1,500자 이상의 본문에는 전체 글자 수 상한을 적용하지 않으며, 통과 시에도 실제 글자 수를 기록한다. 검증 후 서버가 소제목과 문단을 각각 `h2`, `p`로 변환하고 기존 스토리 HTML 정제기를 적용한다.

- 한국어 일별 파일은 [Cron 텍스트 로그](cron-logs.md)의 `story-ai` 폴더에 저장한다.

- 로그의 `published`와 글 번호로 `/boards/story/{번호}` 및 목록 대표 이미지를 확인한다. 기존 이력은 `story_ai_publications`에 그대로 남고, 전환 후의 각 시도는 `story_ai_attempts`에 기록된다. 글을 수동 삭제해도 AI 발행 완료 기록은 유지된다.
- 같은 DB의 실행은 세션 잠금으로 겹치지 않는다. `STORY_AI_MAX_DAILY_ATTEMPTS`는 서울 날짜별 성공과 실패 등 시작된 모든 생성 시도의 유일한 상한이다. 기본은 2회이며 1~255 정수를 허용한다. 이전 방식으로 같은 날짜에 기록한 시도도 합산하고, 한도에 도달하면 외부 API 호출 없이 종료한다.
- 시도당 조사 요청 1건, 글·비교 텍스트 기본 요청 최대 4건, 가로 16:9 1K 삽화 요청 1건으로 제한한다. 한 조사 요청에서 Google이 여러 검색 질의를 실행할 수 있다.
- 구조화 텍스트의 일시적 503에만 1.5초 뒤 한 번 재시도한다. 429는 할당량이나 요청 제한으로 기록하고 종료한다. 검색과 이미지 요청은 자동 반복하지 않는다. 호출마다 모델, 요청 횟수, 제공되는 토큰 사용량을 기록한다.
- 첫 확인은 배포 컨텍스트의 `--dry-run`과 모의 테스트로 수행한다. 실제 글 생성은 결제 및 게시를 수반하므로 운영 Cron 등록 전에 권한과 저장 경로를 준비하고, 승인된 검증 환경에서만 `--run`을 실행해 검색 근거, 이미지 및 발행 상태를 확인한다.
- 실패 로그의 단계와 원인을 해결한 후 한도가 남았을 때 같은 명령을 다시 실행할 수 있다. 글·첨부·발행 상태는 같은 트랜잭션에서 저장한다. 연결 단절로 커밋 결과가 불명확하면 게시 이미지 파손을 피하기 위해 파일을 남긴다.
- 의미 비교는 전체 아카이브를 로컬에서 순위화한 뒤 관련도 상위 텍스트만 모델에 전달하는 방식이다. 자동 판단에는 누락 가능성이 있으므로 발행 로그와 게시된 글을 운영자가 점검한다.
