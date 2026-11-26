import { franchiseScheduleDate } from './franchise-schedule';
import { bulkDatasets, FranchiseImportService } from './persistence/import-service';
import { createFranchiseCronContext } from './franchise-cron-context';
import { cronErrorReason, openCronLog } from '../cron-file-logger';

const log = openCronLog('franchise-daily');
const labels = { brands: '브랜드 목록', 'startup-costs': '창업비용 통계', stores: '가맹점 현황' };
const statuses: Record<string, string> = {
  succeeded: '저장 완료', success: '저장 완료', empty: '정상 응답 0건', failed: '실패',
  busy: '다른 실행이 잠금 사용 중', 'already-attempted': '이번 달 처리 시도 기록 있음',
};
let summary = '완료';

async function main(): Promise<void> {
  if (process.argv.slice(2).join(' ') !== '--run') {
    summary = '인자 오류. 사용법은 node daily-command.js --run';
    process.exitCode = 1;
    return;
  }
  const date = franchiseScheduleDate(new Date());
  if (!date) {
    summary = '건너뜀 · 서울 시간 04:00 이전';
    return;
  }

  const app = await createFranchiseCronContext();
  try {
    const imports = app.get(FranchiseImportService);
    let passed = 0, skipped = 0, failed = 0;
    for (const dataset of bulkDatasets) {
      const label = labels[dataset];
      log.write(`${label} · ${date} 기준 작업 확인`);
      const result = await imports.runDaily(dataset, date, true);
      const status = typeof result === 'string' ? result : result?.status ?? 'busy';
      const counts = result && typeof result !== 'string'
        ? ` · 조회 ${result.fetched}건, 추가 ${result.inserted}건, 변경 ${result.updated}건, 동일 ${result.unchanged}건`
          + ('duplicateRows' in result ? `, 입력 중복 ${result.duplicateRows}건, 충돌 그룹 ${result.conflicts?.length ?? 0}건` : '')
          + ('error' in result && result.error ? ` · ${result.error}` : '')
        : '';
      log.write(`${label} · ${statuses[status] ?? status}${counts}`);
      if (status === 'busy' || status === 'failed') { failed++; process.exitCode = 1; }
      else if (status === 'already-attempted') skipped++;
      else passed++;
    }
    summary = `작업 성공 ${passed}개, 실패 ${failed}개, 건너뜀 ${skipped}개 · 실제 API 요청 수와 남은 레코드 수 집계 없음`;
  } finally {
    await app.close();
  }
}

void main().catch(error => {
  summary = `실패 · ${cronErrorReason(error)}`;
  process.exitCode = 1;
}).finally(() => log.finish(summary));
