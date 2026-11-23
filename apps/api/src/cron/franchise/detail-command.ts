import { writeSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { createFranchiseCronContext } from './franchise-cron-context';
import { detailRunProgress, FranchiseRefreshService } from './franchise-refresh.service';
import { franchiseDetailCycle } from './franchise-schedule';
import { PublicDataClient } from './public-data.client';

const maximumRequests = 8000;
const runtimeMs = 25 * 60_000;
const cleanupMs = 30_000;
const seoul = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'medium' });

async function main(): Promise<void> {
  const [run, limit, extra] = process.argv.slice(2);
  const requestLimit = limit === undefined ? maximumRequests : Number(limit);
  if (run !== '--run' || (limit !== undefined && !/^[1-9]\d{0,3}$/.test(limit)) || requestLimit > maximumRequests || extra !== undefined) {
    console.error('사용법: node detail-command.js --run [실제 HTTP 요청 상한 1~8000, 기본 8000]');
    process.exitCode = 1;
    return;
  }

  const startedAt = new Date();
  const started = performance.now();
  const cycle = franchiseDetailCycle(startedAt);
  if (!cycle) {
    console.log('상세 수집은 매월 5~14일 서울 시간 04:00 이후에 실행합니다.');
    return;
  }

  const summary = detailRunProgress();
  let app: Awaited<ReturnType<typeof createFranchiseCronContext>> | undefined;
  let client: PublicDataClient | undefined;
  const log = () => writeSync(1, `${JSON.stringify({
    startedAtSeoul: seoul.format(startedAt), finishedAtSeoul: seoul.format(new Date()),
    durationMs: Math.round(performance.now() - started), requests: client?.runRequestCount ?? 0, ...summary,
  })}\n`);
  console.log(JSON.stringify({ event: 'started', startedAtSeoul: seoul.format(startedAt), requestLimit }));
  // 외부 요청의 취소 이후 DB 커밋·롤백과 연결 종료에 30초를 남긴다. 종료가 멈춘 경우만 최종 제한을 강제한다.
  const watchdog = setTimeout(() => {
    summary.stopReason = 'time limit';
    summary.deferred = true;
    log();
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
  } catch {
    summary.stopReason = 'error';
    process.exitCode = 1;
    console.error('상세 수집 실행 실패. DB 연결과 환경 설정을 확인하세요.');
  } finally {
    try { await app?.close(); }
    catch { summary.stopReason = 'error'; process.exitCode = 1; }
    finally { clearTimeout(watchdog); log(); }
  }
}

void main().catch(() => {
  console.error('상세 수집 실행 실패. DB 연결과 환경 설정을 확인하세요.');
  process.exitCode = 1;
});
