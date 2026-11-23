import { createFranchiseCronContext } from './franchise-cron-context';
import { FranchiseRefreshService } from './franchise-refresh.service';
import { franchiseDetailCycle } from './franchise-schedule';

async function main(): Promise<void> {
  const [run, limit, extra] = process.argv.slice(2);
  if (run !== '--run' || !limit || !/^[1-9]\d{0,2}$/.test(limit) || extra !== undefined) {
    console.error('사용법: node detail-command.js --run <실제 HTTP 요청 상한 1~999>');
    process.exitCode = 1;
    return;
  }

  const cycle = franchiseDetailCycle(new Date());
  if (!cycle) {
    console.log('상세 수집은 매월 5~7일 서울 시간 04:00 이후에 실행합니다.');
    return;
  }

  const app = await createFranchiseCronContext();
  try {
    // 호스팅의 30분 제한 전에 외부 요청을 멈추고 작업 기록과 연결을 정리할 시간을 확보한다.
    const summary = await app.get(FranchiseRefreshService).runBatch(cycle, Number(limit), 20 * 60_000);
    console.log(JSON.stringify(summary ?? { status: 'busy' }));
    if (!summary || summary.failed) process.exitCode = 1;
  } finally {
    await app.close();
  }
}

void main().catch(() => {
  console.error('상세 수집 실행 실패. DB 연결과 환경 설정을 확인하세요.');
  process.exitCode = 1;
});
