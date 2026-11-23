import { franchiseScheduleDate } from './franchise-schedule';
import { bulkDatasets, FranchiseImportService } from './persistence/import-service';
import { createFranchiseCronContext } from './franchise-cron-context';

async function main(): Promise<void> {
  if (process.argv.slice(2).join(' ') !== '--run') {
    console.error('사용법: node daily-command.js --run');
    process.exitCode = 1;
    return;
  }
  const date = franchiseScheduleDate(new Date());
  if (!date) {
    console.log('서울 시간 04:00 이전이므로 일일 수집을 건너뜁니다.');
    return;
  }

  const app = await createFranchiseCronContext();
  try {
    const imports = app.get(FranchiseImportService);
    for (const dataset of bulkDatasets) {
      const result = await imports.runDaily(dataset, date, true);
      const status = typeof result === 'string' ? result : result?.status ?? 'busy';
      console.log(JSON.stringify({ dataset, date, status }));
      if (status === 'busy' || status === 'failed') process.exitCode = 1;
    }
  } finally {
    await app.close();
  }
}

void main().catch(() => {
  console.error('일일 수집 실행 실패. DB 연결과 환경 설정을 확인하세요.');
  process.exitCode = 1;
});
