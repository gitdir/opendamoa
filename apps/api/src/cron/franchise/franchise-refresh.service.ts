import { Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import { DatabaseService } from '../../database/database.service';
import { franchiseEndpoints } from './franchise-endpoints';
import { franchiseReportingYear } from './franchise-reporting-year';
import { FranchiseImportRepository, type ImportDb } from './persistence/import-repository';
import { FranchiseImportService } from './persistence/import-service';

type RefreshDataset = 'headquarters' | 'operating-costs' | 'brand-allotments';
export type FranchiseSourceBrand = {
  reporting_year: string; brand_mnno: string; jnghdqrtrs_mnno: string;
  brand_nm: string; corp_nm: string | null; induty_lclas_nm: string | null; induty_mlsfc_nm: string | null;
};

@Injectable()
export class FranchiseRefreshService {
  constructor(
    private readonly database: DatabaseService,
    private readonly repository: FranchiseImportRepository,
    private readonly importer: FranchiseImportService,
  ) {}

  // 앞으로 상세 서비스가 서버에서 확인한 내부 PK로 호출한다. 외부 HTTP에서 이 PK를 받지 않는다.
  async readVisibleDetail(brandIdx: string) {
    if (!/^[1-9]\d{0,19}$/.test(brandIdx) || BigInt(brandIdx) > 18446744073709551615n) return null;
    return this.database.db.transaction().execute(async db => {
      const { rows: [brand] } = await sql<FranchiseSourceBrand>`
        SELECT reporting_year, brand_mnno, jnghdqrtrs_mnno, brand_nm, corp_nm, induty_lclas_nm, induty_mlsfc_nm
        FROM franchise_brands WHERE idx = ${brandIdx} AND is_visible = 1 LOCK IN SHARE MODE
      `.execute(db);
      if (!brand) return null;
      const { rows: [expenseYear] } = await sql<{ year: string }>`
        SELECT reporting_year AS year FROM franchise_sync_logs
        WHERE dataset = 'operating-costs' AND status = 'success' ORDER BY reporting_year DESC, idx DESC LIMIT 1
      `.execute(db);
      const year = expenseYear?.year ?? franchiseEndpoints['operating-costs'].defaultYear;
      const headquarters = await sql`
        SELECT reporting_year, jnghdqrtrs_mnno, jnghdqrtrs_conm_nm, lctn_addr, hmpg_urladr
        FROM franchise_headquarters WHERE reporting_year = ${brand.reporting_year}
          AND jnghdqrtrs_mnno = ${brand.jnghdqrtrs_mnno}
      `.execute(db);
      const operatingCosts = await sql`
        SELECT reporting_year, brand_mnno, jnghdqrtrs_mnno, bnd_ct_sn, bnd_ct_se_nm, bnd_ct_give_trgt_nm,
          bnd_ct_give_amt_cn, bnd_ct_give_ddln_date_cn, bnd_ct_gvbk_cnd_cn, bnd_ct_gvbk_imprty_rsn_cn
        FROM franchise_operating_costs WHERE reporting_year = ${year} AND brand_mnno = ${brand.brand_mnno}
          AND BINARY jnghdqrtrs_mnno = BINARY ${brand.jnghdqrtrs_mnno}
        ORDER BY bnd_ct_sn
      `.execute(db);
      // 부담금은 상세 브랜드의 공시 연도로 확인하며 가맹본부가 다른 원본을 합치지 않는다.
      const { rows: [brandAllotments] } = await sql`
        SELECT reporting_year, brand_mnno, jnghdqrtrs_mnno, brand_nm, induty_lclas_nm, induty_mlsfc_nm,
          jng_amt_scope_val, edu_amt_scope_val, assrnc_amt_scope_val, etc_amt_scope_val,
          smtn_amt_scope_val, crrncy_unit_cd_nm
        FROM franchise_brand_allotments WHERE reporting_year = ${brand.reporting_year}
          AND brand_mnno = ${brand.brand_mnno} AND BINARY jnghdqrtrs_mnno = BINARY ${brand.jnghdqrtrs_mnno}
      `.execute(db);
      // 상세 요청은 보류 작업만 커밋하고 외부 요청은 워커가 별도 연결에서 실행한다.
      await this.enqueueDetail(db, brand, true);
      const statistics = await this.readUnambiguousStatistics(db, brand);
      return { brand, headquarters: headquarters.rows[0] ?? null, operatingCosts: operatingCosts.rows,
        brandAllotments: brandAllotments ?? null, ...statistics };
    });
  }

  // 공개 상세는 가시성과 식별 관계를 확인한 뒤 이 함수로 DB 작업만 예약한다.
  async enqueueDetail(db: ImportDb, brand: {
    brand_mnno: string; jnghdqrtrs_mnno: string | null;
  }, canRefreshOperatingCosts: boolean) {
    const year = franchiseReportingYear();
    if (brand.jnghdqrtrs_mnno) {
      await this.enqueue(db, 'headquarters', brand.jnghdqrtrs_mnno, year);
      // 이전 연도 자료는 화면의 대체 자료로만 사용하며 상세 조회에서는 최신 대상 연도만 예약한다.
      await this.enqueue(db, 'brand-allotments', brand.brand_mnno, year);
    }
    if (canRefreshOperatingCosts) await this.enqueue(db, 'operating-costs', brand.brand_mnno, year);
  }

  private async readUnambiguousStatistics(db: ImportDb, brand: FranchiseSourceBrand) {
    // 원본 연도와 명칭 조합이 같은 브랜드가 정확히 하나일 때만 조회 결과를 연결한다.
    // 숨김 상태는 원본 식별의 모호성을 없애지 않으며 향후 관리자 연결은 별도 관계에서 관리한다.
    const identity = sql`reporting_year = ${brand.reporting_year}
      AND BINARY brand_nm <=> BINARY ${brand.brand_nm} AND BINARY corp_nm <=> BINARY ${brand.corp_nm}
      AND BINARY induty_lclas_nm <=> BINARY ${brand.induty_lclas_nm}
      AND BINARY induty_mlsfc_nm <=> BINARY ${brand.induty_mlsfc_nm}`;
    const candidates = await sql`SELECT idx FROM franchise_brands WHERE ${identity} LIMIT 2`.execute(db);
    if (candidates.rows.length !== 1) return { startupCosts: null, storeStats: null };
    const startup = await sql`
      SELECT reporting_year, jng_bzmn_jng_amt, jng_bzmn_edu_amt, jng_bzmn_assrnc_amt, jng_bzmn_etc_amt, smtn_amt
      FROM franchise_startup_costs WHERE ${identity}
    `.execute(db);
    const stores = await sql`
      SELECT reporting_year, frcs_cnt, new_frcs_rgs_cnt, ctrt_end_cnt, ctrt_cncltn_cnt, nm_chg_cnt,
        avrg_sls_amt, ar_unit_avrg_sls_amt FROM franchise_store_stats WHERE ${identity}
    `.execute(db);
    return { startupCosts: startup.rows[0] ?? null, storeStats: stores.rows[0] ?? null };
  }

  private async enqueue(db: ImportDb, dataset: RefreshDataset, id: string, year: string) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id ?? '')) return;
    await sql`
      INSERT INTO franchise_refresh_jobs (dataset, source_id, reporting_year, requested_at)
      VALUES (${dataset}, ${id}, ${year}, UTC_TIMESTAMP(6))
      ON DUPLICATE KEY UPDATE requested_at = IF(requested_at IS NULL
        AND (last_fetched_at IS NULL OR last_fetched_at <= UTC_TIMESTAMP(6) - INTERVAL 24 HOUR)
        AND (retry_after_at IS NULL OR retry_after_at <= UTC_TIMESTAMP(6)), UTC_TIMESTAMP(6), requested_at)
    `.execute(db);
  }

  async workOne() {
    return this.repository.withLock(async db => {
      const { rows: [job] } = await sql<{ idx: string; dataset: RefreshDataset; source_id: string; reporting_year: string }>`
        SELECT CAST(idx AS CHAR) AS idx, dataset, source_id, reporting_year FROM franchise_refresh_jobs
        WHERE requested_at IS NOT NULL ORDER BY requested_at, idx LIMIT 1
      `.execute(db);
      if (!job) return;
      const visibility = job.dataset === 'headquarters'
        ? sql`BINARY jnghdqrtrs_mnno = BINARY ${job.source_id}`
        : sql`BINARY brand_mnno = BINARY ${job.source_id}`;
      const visible = await sql`
        SELECT 1 FROM (
          SELECT brand_mnno, jnghdqrtrs_mnno, is_visible,
            ROW_NUMBER() OVER (PARTITION BY BINARY brand_mnno, BINARY brand_nm
              ORDER BY reporting_year DESC, is_visible DESC, idx) AS display_rank
          FROM franchise_brands
        ) AS current_brands
        WHERE display_rank = 1 AND is_visible = 1 AND ${visibility} LIMIT 1
      `.execute(db);
      if (!visible.rows.length) {
        await sql`UPDATE franchise_refresh_jobs SET requested_at = NULL WHERE idx = ${job.idx}`.execute(db);
        return;
      }
      // 실행 동안 DB 잠금을 유지한다. 프로세스 중단 시 보류 행이 남아 다른 인스턴스가 다시 처리한다.
      return this.importer.runLocked(db, job.dataset, [job.reporting_year], [job.source_id]);
    });
  }
}
