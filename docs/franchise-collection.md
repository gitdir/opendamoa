# 프랜차이즈 운영 수집

공개 목록과 상세 API는 저장된 DB 자료만 조회한다. 외부 수집은 API 프로세스와 분리된 Cron에서 실행한다. 이전 배포와 교대하는 동안 `FRANCHISE_DAILY_SYNC_ENABLED`와 `FRANCHISE_REFRESH_WORKER_ENABLED`는 모두 `false`로 유지한다.

| 주기 | 빌드된 API 디렉터리 기준 실행 | hPanel UTC 일정 예시 |
| --- | --- | --- |
| 월 1회 공통 데이터 | `node dist/cron/franchise/daily-command.js --run` | `30 20 1 * *` (매월 한국시간 2일 05:30) |
| 월 1회 상세 데이터, 3일 분할 | `node dist/cron/franchise/detail-command.js --run <요청상한>` | `5 19-23 4-6 * *` 및 `5 0-6 5-7 * *` (매월 한국시간 5~7일 04:05~15:05, 매시간) |

공통 수집은 브랜드 목록·창업비용 통계·가맹점 현황을 서울 기준 월별로 한 번 시도한다. 올해 자료가 없으면 기존 DB 자료를 보존한다. 상세 수집은 매월 서울 기준 5~7일 04:00 이후에만 실행한다. 가맹본부·창업 부담금·영업 중 부담금의 식별번호와 올해 기준연도별로 해당 월에 정상 확인을 마친 대상은 후속 실행에서 건너뛴다. 정상 빈 응답도 확인 이력을 갱신하며, 실패한 대상은 기존 자료를 보존하고 24시간 뒤 다시 후보가 된다. 수집 한도에 걸린 미완료 대상은 다음 실행에서 첫 페이지부터 다시 검증한다. 7일까지 남은 대상은 다음 달에도 후보에 포함된다.

상세 명령의 상한은 실행당 실제 HTTP 요청 수(1~999)이며, 페이지와 재시도를 모두 포함한다. 외부 요청 시간은 실행당 20분으로 제한한다. 기존 로컬 적격 대상 26,953건 기준으로 하루 약 8,985건의 대상을 처리해야 한다. 예시 일정은 하루 12회 실행하며, 회차별 상한을 999로 잡을 때 일일 최대 11,988회의 HTTP 요청을 허용한다. 운영 계정의 서비스별 잔여 한도 및 실제 페이지·재시도 비율과 처리 시간을 확인하고 회차별 상한과 슬롯 수를 정한다. 예시만으로 3일 내 완료를 보장할 수 없다.

hPanel에서 Node.js 24 바이너리, API 사이트의 `hbuilds/current` 아래 두 빌드 파일, Cron 계정이 읽을 수 있는 `--env-file` 절대 경로를 확인한 뒤 등록한다. Cron은 API 환경 변수를 자동 상속하지 않는다. 기존 운영 `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `FRANCHISE_PUBLIC_DATA_SERVICE_KEY`를 재사용하고 환경 파일은 공개 경로와 Git 밖에서 소유자만 읽도록 관리한다. 공식 문서의 [Hostinger Node.js Cron 제한](https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/)은 30분이다.
