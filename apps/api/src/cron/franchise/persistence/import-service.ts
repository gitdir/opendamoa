import { HttpException, Injectable, Logger } from '@nestjs/common';
import { sql } from 'kysely';
import { FranchiseCollectorService, type FranchiseDataset } from '../franchise-collector.service';
import { franchiseEndpoints } from '../franchise-endpoints';
import { collectImportRows, maxImportIds } from './import-pages';
import { FranchiseImportError } from './import-records';
import { FranchiseImportRepository, type ImportCounts, type ImportDb } from './import-repository';
import { CollectionBudgetExhausted } from '../public-data.client';

export const bulkDatasets = ['brands', 'startup-costs', 'stores'] as const;
export type BulkDataset = typeof bulkDatasets[number];

@Injectable()
export class FranchiseImportService {
  private readonly logger = new Logger(FranchiseImportService.name);
  constructor(
    private readonly collector: FranchiseCollectorService,
    private readonly repository: FranchiseImportRepository,
  ) {}

  async run(dataset: FranchiseDataset, year: string, requestedIds: string[]) {
    const ids = [...new Set(requestedIds)];
    if (!/^[1-9]\d{3}$/.test(year)) throw new FranchiseImportError('기준연도는 네 자리 숫자');
    const needsIds = 'requiredId' in franchiseEndpoints[dataset];
    if ((needsIds && !ids.length) || (!needsIds && ids.length) ||
        ids.length > maxImportIds || ids.some(id => !/^[A-Za-z0-9_-]{1,64}$/.test(id))) {
      throw new FranchiseImportError('관리번호 조회는 1~50개의 유효한 관리번호 필요, 목록 조회는 관리번호 생략');
    }

    const result = await this.repository.withLock(db => this.runLocked(db, dataset, [year], ids));
    return result ?? { dataset, year, status: 'busy' as const, fetched: 0, inserted: 0, updated: 0, unchanged: 0 };
  }

  async runDaily(dataset: BulkDataset, date: string, monthly = false) {
    return this.repository.withLock(async db => {
      const logs = await sql<{ attempted: number }>`
        SELECT 1 AS attempted FROM franchise_sync_logs
        WHERE dataset = ${dataset} AND schedule_date >= ${monthly ? `${date.slice(0, 7)}-01` : date}
          AND schedule_date <= ${date} LIMIT 1
      `.execute(db);
      if (logs.rows.length) return 'already-attempted' as const;
      // 올해 미공개 여부만 확인한다. 이전 연도 자료는 화면 조회 단계에서 계속 제공한다.
      return this.runLocked(db, dataset, [date.slice(0, 4)], [], date);
    });
  }

  async runLocked(db: ImportDb, dataset: FranchiseDataset, years: string[], ids: string[], scheduleDate: string | null = null, cooldownMinutes = 15) {
    let year = years[0];
    const counts: ImportCounts = { fetched: 0, inserted: 0, updated: 0, unchanged: 0 };
    const logId = await this.repository.start(db, dataset, year, ids, scheduleDate);
    try {
      let batch: Awaited<ReturnType<typeof collectImportRows>> = { rows: [], duplicateRows: 0, conflicts: [] };
      for (const candidate of years) {
        year = candidate;
        batch = await collectImportRows(this.collector, dataset, year, ids, count => { counts.fetched += count; });
        if (batch.rows.length || batch.conflicts.length) break;
      }
      // 마지막 페이지까지 검증한 뒤 데이터와 완료 기록을 같은 트랜잭션에서 커밋한다.
      const committed = await db.transaction().execute(async trx => {
        const { conflicts: storedConflicts, ...changes } = await this.repository.save(trx, dataset, year, batch.rows, ids);
        const conflicts = [...batch.conflicts, ...storedConflicts];
        const finalCounts = { ...counts, ...changes };
        const status = changes.inserted + changes.updated + changes.unchanged > 0 ? 'success' as const
          : conflicts.length ? 'failed' as const : 'empty' as const;
        const summary = batch.duplicateRows || conflicts.length
          ? `브랜드 중복 제외 행 ${batch.duplicateRows}건, 미해결 그룹 ${conflicts.length}건`
          : null;
        await this.repository.fetched(trx, dataset, year, ids);
        await this.repository.finish(trx, logId, year, status, finalCounts, summary);
        return { status, finalCounts, conflicts, summary };
      });
      // 기존 로그 열에는 집계를 남기고, 로그 ID로 상관 조회할 수 있게 식별자와 필드명만 기록한다.
      for (const conflict of committed.conflicts) {
        this.logger.warn(JSON.stringify({ logId, year, ...conflict, identity: JSON.parse(conflict.identity) }));
      }
      return { dataset, year, status: committed.status, ...committed.finalCounts,
        ...(dataset === 'brands' ? { duplicateRows: batch.duplicateRows, conflicts: committed.conflicts } : {}),
        ...(committed.status === 'failed' ? { error: committed.summary } : {}) };
    } catch (error) {
      if (error instanceof CollectionBudgetExhausted) {
        // 완결되지 않은 응답은 저장하지 않고 작업을 보류해 다음 실행에서 다시 조회한다.
        const message = error.reason === 'error' ? '공공데이터 API 재시도 대기 한도 초과'
          : error.reason === 'time limit' ? 'Cron 실행 시간 한도 도달' : 'Cron 요청 수 한도 도달';
        await this.repository.finish(db, logId, year, 'failed', counts, message);
        throw error;
      }
      const message = error instanceof FranchiseImportError ? error.message : error instanceof HttpException
        ? `공공데이터 요청 실패 (HTTP ${error.getStatus()})` : '가져오기 또는 DB 저장 실패';
      await db.transaction().execute(async trx => {
        if (ids.length) {
          await sql`UPDATE franchise_refresh_jobs SET requested_at = NULL,
            retry_after_at = TIMESTAMPADD(MINUTE, ${cooldownMinutes}, UTC_TIMESTAMP(6))
            WHERE dataset = ${dataset} AND reporting_year = ${year} AND source_id IN (${sql.join(ids)})`.execute(trx);
        }
        await this.repository.finish(trx, logId, year, 'failed', counts, message);
      });
      return { dataset, year, status: 'failed' as const, ...counts, error: message };
    }
  }
}
