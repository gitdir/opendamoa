# 프랜차이즈 운영 수집

공개 목록과 상세 API는 저장된 DB 자료만 조회한다. 외부 수집은 API 프로세스와 분리된 Cron에서 실행한다. 이전 배포와 교대하는 동안 `FRANCHISE_DAILY_SYNC_ENABLED`와 `FRANCHISE_REFRESH_WORKER_ENABLED`는 모두 `false`로 유지한다.

공통·상세 수집 실행 결과는 [Cron 텍스트 로그](cron-logs.md)의 `franchise-daily`, `franchise-detail` 폴더에 저장한다.

| 주기 | 빌드된 API 디렉터리 기준 실행 | hPanel UTC 일정 예시 |
| --- | --- | --- |
| 월 1회 공통 데이터 | `node dist/cron/franchise/daily-command.js --run` | `30 20 1 * *` (매월 한국시간 2일 05:30) |
| 월간 상세 데이터, 10일 분할 | `node dist/cron/franchise/detail-command.js --run` | 아래 10개 일정 (매월 한국시간 5~14일 09:00) |

공통 수집은 브랜드 목록·창업비용 통계·가맹점 현황을 서울 기준 월별로 한 번 시도한다. 올해 자료가 없으면 기존 DB 자료를 보존한다. 상세 수집은 매월 서울 기준 5~14일 04:00 이후에만 실행한다. 가맹본부·창업 부담금·영업 중 부담금은 각각의 식별번호·기준연도로 완료 여부를 관리한다. 해당 월에 검증과 DB 저장을 마친 대상은 후속 실행에서 건너뛴다. 정상 빈 응답도 확인 이력을 갱신한다. 실패한 대상은 기존 자료를 보존하고 24시간 뒤 다시 후보가 되며, 다른 대상에 우선순위를 준다. 실행 한도로 미완료된 대상은 다음 회차에서 첫 페이지부터 다시 검증한다. 14일까지 남은 대상은 다음 달에도 후보에 포함된다.

상세 명령의 `--run`은 필수다. 기본값은 실행당 실제 HTTP 요청 8,000회이며, 운영 할당량에 맞춰 `--run 2000`처럼 더 낮은 값(1~8,000)을 지정할 수 있다. 페이지·재시도·실패를 포함한 실제 전송 시도만 차감한다. 24분 30초에 외부 요청을 중단하고 DB 종료 시간을 확보한다. 전체 프로세스는 25분에 종료한다. 기존 순차 실행과 기본 500ms 요청 간격에서 이론상 회차당 약 2,940회까지 가능하며, 네트워크·DB 처리·재시도에 따라 줄어든다. 로컬 적격 대상 26,953건을 10일 동안 처리하려면 하루 평균 약 2,696건을 완료해야 한다. 10일 내 완료 여부는 운영 할당량과 실측 처리량에 따라 달라진다. 출력 요약의 `remaining`에는 실패·대기 중인 미완료 대상도 포함된다. 잠금 경합으로 조회하지 못한 경우에는 `null`이다.

### hPanel 상세 수집 일정

UTC 기준 아래 10개 작업을 각각 등록하고, 모든 작업에 같은 상세 명령을 입력한다.

```cron
0 0 5 * *
0 0 6 * *
0 0 7 * *
0 0 8 * *
0 0 9 * *
0 0 10 * *
0 0 11 * *
0 0 12 * *
0 0 13 * *
0 0 14 * *
```

운영 절대 경로를 확인한 뒤 아래 형식에서 각 경로를 바꿔 등록한다.

```text
<Node.js 24 절대 경로> --env-file=<비공개 환경 파일 절대 경로> <배포 API 디렉터리>/dist/cron/franchise/detail-command.js --run
```

hPanel에서 Node.js 24 바이너리, API 사이트의 `hbuilds/current` 아래 두 빌드 파일, Cron 계정이 읽을 수 있는 `--env-file` 절대 경로를 확인한 뒤 등록한다. Cron은 API 환경 변수를 자동 상속하지 않는다. 기존 운영 `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `FRANCHISE_PUBLIC_DATA_SERVICE_KEY`를 재사용하고 환경 파일은 공개 경로와 Git 밖에서 소유자만 읽도록 관리한다. 공식 문서의 [Hostinger Node.js Cron 제한](https://www.hostinger.com/support/how-to-run-cron-jobs-for-node-js-websites-at-hostinger/)은 30분이다.
