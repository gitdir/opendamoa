import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { FranchiseImportRepository } from './persistence/import-repository';
import { FranchiseImportService } from './persistence/import-service';
import { CollectionBudgetExhausted, PublicDataClient } from './public-data.client';

type DetailDataset = 'headquarters' | 'operating-costs' | 'brand-allotments';

@Injectable()
export class FranchiseRefreshService {
  constructor(
    private readonly repository: FranchiseImportRepository,
    private readonly importer: FranchiseImportService,
    private readonly client: PublicDataClient,
  ) {}

  async runBatch({ year, sinceUtc }: { year: string; sinceUtc: string }, maxRequests: number, maxMilliseconds: number) {
    return this.repository.withLock(async db => {
      // 현재 공개 상태를 기준으로 본부 ID를 중복 제거한다. 영업 중 부담금은 원본 브랜드 번호가 모호하면 제외한다.
      const { rows: jobs } = await sql<{ dataset: DetailDataset; source_id: string }>`
        WITH ranked AS (
          SELECT brand_mnno, brand_nm, jnghdqrtrs_mnno, is_visible,
            DENSE_RANK() OVER (PARTITION BY BINARY brand_mnno, BINARY brand_nm ORDER BY reporting_year DESC) AS year_rank
          FROM franchise_brands WHERE reporting_year <= ${year}
        ), brands AS (
          SELECT *, COUNT(*) OVER (PARTITION BY BINARY brand_mnno) AS number_count,
            COUNT(*) OVER (PARTITION BY BINARY brand_mnno, BINARY brand_nm) AS pair_count
          FROM ranked WHERE year_rank = 1
        ), targets AS (
          SELECT d.dataset,
            IF(d.dataset = 'headquarters', b.jnghdqrtrs_mnno, b.brand_mnno) AS source_id
          FROM brands b
          CROSS JOIN (SELECT 'headquarters' AS dataset UNION ALL SELECT 'brand-allotments' UNION ALL SELECT 'operating-costs') d
          WHERE b.is_visible = 1 AND b.pair_count = 1 AND b.jnghdqrtrs_mnno IS NOT NULL
            AND (d.dataset <> 'operating-costs' OR b.number_count = 1)
        ), eligible AS (
          SELECT DISTINCT dataset, CONVERT(source_id USING ascii) COLLATE ascii_bin AS source_id
          FROM targets WHERE source_id REGEXP '^[A-Za-z0-9_-]{1,64}$'
        )
        SELECT e.dataset, e.source_id FROM eligible e
        LEFT JOIN franchise_refresh_jobs j ON j.dataset = e.dataset AND j.source_id = e.source_id AND j.reporting_year = ${year}
        WHERE (j.last_fetched_at IS NULL OR j.last_fetched_at < ${sinceUtc})
          AND (j.retry_after_at IS NULL OR j.retry_after_at <= UTC_TIMESTAMP(6))
        ORDER BY COALESCE(j.last_fetched_at, j.retry_after_at), e.dataset, e.source_id
        LIMIT ${maxRequests}
      `.execute(db);
      const summary = { selected: jobs.length, success: 0, empty: 0, failed: 0, deferred: false };
      const budget = this.client.limitRun(maxRequests, maxMilliseconds);
      for (const job of jobs) {
        if (budget.exhausted()) {
          summary.deferred = true;
          break;
        }
        // 한 연결의 잠금을 대상 선정부터 저장까지 유지한다. 정상 완료된 작업은 다음 실행에서 자동 제외된다.
        await sql`
          INSERT INTO franchise_refresh_jobs (dataset, source_id, reporting_year, requested_at)
          VALUES (${job.dataset}, ${job.source_id}, ${year}, UTC_TIMESTAMP(6))
          ON DUPLICATE KEY UPDATE requested_at = COALESCE(requested_at, UTC_TIMESTAMP(6))
        `.execute(db);
        try {
          const result = await this.importer.runLocked(db, job.dataset, [year], [job.source_id], null, 1440);
          summary[result.status]++;
        } catch (error) {
          if (!(error instanceof CollectionBudgetExhausted)) throw error;
          summary.deferred = true;
          break;
        }
      }
      return { ...summary, requests: budget.used() };
    });
  }
}
