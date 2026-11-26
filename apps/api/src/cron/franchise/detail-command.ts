import { performance } from 'node:perf_hooks';
import { createFranchiseCronContext } from './franchise-cron-context';
import { detailRunProgress, FranchiseRefreshService } from './franchise-refresh.service';
import { franchiseDetailCycle } from './franchise-schedule';
import { PublicDataClient } from './public-data.client';
import { cronErrorReason, openCronLog } from '../cron-file-logger';

const maximumRequests = 8000;
const runtimeMs = 25 * 60_000;
const cleanupMs = 30_000;
const log = openCronLog('franchise-detail');
const stopReasons = {
  completed: '대상 처리 종료', 'request limit': '요청 한도 도달', 'time limit': '실행 시간 한도 도달',
  error: '실행 오류', 'lock conflict': '다른 실행이 잠금 사용 중',
};

async function main(): Promise<void> {
  const [run, limit, extra] = process.argv.slice(2);
  const requestLimit = limit === undefined ? maximumRequests : Number(limit);
  if (run !== '--run' || (limit !== undefined && !/^[1-9]\d{0,3}$/.test(limit)) || requestLimit > maximumRequests || extra !== undefined) {
    log.finish('인자 오류. 사용법은 node detail-command.js --run [요청 상한 1~8000, 기본 8000]');
    process.exitCode = 1;
    return;
  }

  const startedAt = new Date();
  const started = performance.now();
  const cycle = franchiseDetailCycle(startedAt);
  if (!cycle) {
    log.finish('건너뜀 · 서울 시간 매월 5~14일 04:00 이후에만 실행');
    return;
  }

  const summary = detailRunProgress();
  let app: Awaited<ReturnType<typeof createFranchiseCronContext>> | undefined;
  let client: PublicDataClient | undefined;
  const report = () => log.finish(`${stopReasons[summary.stopReason]} · 실제 API 요청 ${client?.runRequestCount ?? '집계 없음'}`
    + (summary.remaining === null ? ' · 대상 건수 확인 불가'
      : `회 · 선택 ${summary.selected}건, 성공 ${summary.success}건, 정상 빈 응답 ${summary.empty}건, 실패 ${summary.failed}건, 건너뜀 ${summary.skipped}건, 미완료 ${summary.remaining}건`)
    + (summary.deferred ? ' · 다음 실행으로 이월' : ''));
  log.write(`이번 실행의 실제 HTTP 요청 상한 ${requestLimit}회`);
  // 외부 요청의 취소 이후 DB 커밋·롤백과 연결 종료에 30초를 남긴다. 종료가 멈춘 경우만 최종 제한을 강제한다.
  const watchdog = setTimeout(() => {
    summary.stopReason = 'time limit';
    summary.deferred = true;
    report();
    process.exit(1);
  }, runtimeMs).unref();
  try {
    app = await createFranchiseCronContext();
    client = app.get(PublicDataClient);
    const remainingMs = Math.floor(started + runtimeMs - cleanupMs - performance.now());
    if (remainingMs <= 0) {
      summary.stopReason = 'time limit';
      summary.deferred = true;
    } else {
      await app.get(FranchiseRefreshService).runBatch(cycle, requestLimit, remainingMs, summary);
    }
    if (summary.failed || summary.stopReason === 'error' || summary.stopReason === 'lock conflict') process.exitCode = 1;
  } catch (error) {
    summary.stopReason = 'error';
    process.exitCode = 1;
    log.write(cronErrorReason(error));
  } finally {
    try { await app?.close(); }
    catch (error) { summary.stopReason = 'error'; process.exitCode = 1; log.write(cronErrorReason(error)); }
    finally { clearTimeout(watchdog); report(); }
  }
}

void main().catch(error => {
  log.finish(`실패 · ${cronErrorReason(error)}`);
  process.exitCode = 1;
});
