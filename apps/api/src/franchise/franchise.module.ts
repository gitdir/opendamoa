import { BadRequestException, Body, Controller, Get, Header, Injectable, Logger, Module, NotFoundException, Param, Put, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { FileInterceptor } from '@nestjs/platform-express';
import { sql, type RawBuilder } from 'kysely';
import { DatabaseService } from '../database/database.service';
import { AdminModule } from '../admin/admin.module';
import { AdminGuard } from '../admin/auth/admin.guard';
import { discardSiteAsset, saveSiteAsset, type SiteAssetFile } from '../admin/settings/site-asset-storage';
import { compactSearchColumn, compactSearchText } from '../database/search-whitespace';
import { franchiseReportingYear } from '../cron/franchise/franchise-reporting-year';

const ordering = {
  'stores-desc': sql`store_count IS NULL, store_count DESC`,
  'stores-asc': sql`store_count IS NULL, store_count ASC`,
  'startup-asc': sql`brand_nm`,
  'startup-desc': sql`brand_nm`,
  'sales-desc': sql`average_sales IS NULL, average_sales DESC`,
  name: sql`brand_nm ASC`,
};
const pageSize = 32;
type ComparisonTiming = { connectionMs?: number; sqlMs?: number; mappingMs?: number };
const comparisonLogger = new Logger('FranchiseComparisonTiming');
const cafeCostOrder = {
  asc: sql`total IS NULL, total ASC`,
  desc: sql`total IS NULL, total DESC`,
  name: sql`brand_nm ASC`,
  'sales-ratio': sql`salesRatio IS NULL, salesRatio DESC`,
  'stores-desc': sql`storeCount IS NULL, storeCount DESC`,
  'stores-asc': sql`storeCount IS NULL, storeCount ASC`,
};

type CostRow = {
  year: string; franchiseFee: string | null; educationFee: string | null;
  deposit: string | null; otherFees: string | null; total: string | null;
};
type AllotmentRow = CostRow & { currencyUnit: string | null };
const costFields = ['franchiseFee', 'educationFee', 'deposit', 'otherFees', 'total'] as const;

function allotmentAmount(value: string | null, unit: string | null) {
  if (!value || !unit || !/^\(단위\s*:\s*천원\)$/.test(unit.trim())) return null;
  const range = value.trim().match(/^(\d+|\d{1,3}(?:,\d{3})+)(?:\s*[~～]\s*(\d+|\d{1,3}(?:,\d{3})+))?$/);
  if (!range) return null;
  const minimum = BigInt(range[1].replaceAll(',', '')) * 1000n;
  const maximum = range[2] ? BigInt(range[2].replaceAll(',', '')) * 1000n : null;
  return maximum !== null && minimum > maximum ? null : { minimum, maximum };
}

function allotmentRange(row: AllotmentRow) {
  const amount = allotmentAmount(row.total, row.currencyUnit);
  if (!amount || amount.maximum === null) return null;
  const { minimum, maximum } = amount;
  // 원 단위로 환산한 뒤 계산해 천원 단위 끝값의 차이가 홀수여도 500원을 보존한다.
  return { minimumWon: String(minimum), midpointWon: String((minimum + maximum) / 2n), maximumWon: String(maximum) };
}

type BurdenAmount = { minimumWon: string; maximumWon: string | null };
type BurdenKind = 'allotment' | 'startup_stats' | 'none';

function startupBurden(kind: BurdenKind, row: CostRow | null, allotment: AllotmentRow & { range: NonNullable<ReturnType<typeof allotmentRange>> } | null) {
  const details = Object.fromEntries(costFields.map(field => {
    const original = row?.[field] ?? null;
    let amount: BurdenAmount | null = null;
    if (allotment) {
      const parsed = allotmentAmount(original, allotment.currencyUnit);
      if (parsed) amount = { minimumWon: String(parsed.minimum), maximumWon: parsed.maximum?.toString() ?? null };
    } else if (original !== null && /^\d+$/.test(original)) {
      amount = { minimumWon: String(BigInt(original) * 1000n), maximumWon: null };
    }
    return [field, { amount, original: allotment ? original : null }] as const;
  })) as Record<(typeof costFields)[number], { amount: BurdenAmount | null; original: string | null }>;
  return {
    kind, year: row?.year ?? null,
    attribution: { name: '공정거래위원회', dataset: kind === 'none' ? null : kind },
    midpointApplicable: allotment !== null,
    summary: {
      primary: { label: allotment ? '부담금 중간값' : row ? '창업비용 합계' : '부담금', won: allotment?.range.midpointWon ?? details.total.amount?.minimumWon ?? null },
      minimum: { label: '최소 부담금', won: allotment?.range.minimumWon ?? null },
      maximum: { label: '최대 부담금', won: allotment?.range.maximumWon ?? null },
    },
    details,
    originalUnit: allotment?.currencyUnit ?? null,
  };
}

function brandCode(id: string, name: string) {
  return Buffer.from(JSON.stringify([id, name]), 'utf8').toString('base64url');
}

function decodeBrandCode(code: string): [string, string] {
  if (/^[A-Za-z0-9_-]{1,2048}$/.test(code)) {
    let pair: unknown;
    try { pair = JSON.parse(Buffer.from(code, 'base64url').toString('utf8')); } catch { /* 잘못된 공개 식별자는 404 */ }
    if (Array.isArray(pair) && pair.length === 2 && typeof pair[0] === 'string' && pair[0] &&
        typeof pair[1] === 'string' && pair[1] && brandCode(pair[0], pair[1]) === code) return [pair[0], pair[1]];
  }
  throw new NotFoundException('브랜드를 찾을 수 없습니다.');
}

function parseQuery(query: Record<string, unknown>) {
  function field(name: string, maximum = 100) {
    const value = Object.hasOwn(query, name) ? query[name] : '';
    if (typeof value !== 'string' || value.length > maximum) throw new BadRequestException('검색 조건을 확인해 주세요.');
    return value;
  }
  const q = field('q').trim(), industry = field('industry'), subindustry = field('subindustry');
  const page = field('page', 6) || '1';
  const minStores = field('minStores', 4) || '0';
  const sort = field('sort', 20) || 'stores-desc';
  if (!/^[1-9]\d*$/.test(page) || !['0', '100', '200', '300', '500', '1000'].includes(minStores) ||
      !Object.hasOwn(ordering, sort) || (subindustry && !industry)) {
    throw new BadRequestException('검색 조건을 확인해 주세요.');
  }
  return { q, industry, subindustry, page: Number(page), minStores: Number(minStores), sort: sort as keyof typeof ordering };
}

// 최신 공시의 정확한 식별쌍마다 한 행만 대표로 삼고, 최신 행이 모두 숨김이면 과거 행도 되살리지 않는다.
function brandRows(mode: 'detail' | 'listing' | 'filters', target?: { id: string; name: string }, comparisonNames?: RawBuilder<unknown>) {
  const detail = mode === 'detail';
  const filters = mode === 'filters';
  return sql`
  WITH ranked AS (
    SELECT idx, brand_mnno, brand_nm, induty_lclas_nm, induty_mlsfc_nm, reporting_year, is_visible,
      ${filters ? sql`` : sql`corp_nm, jnghdqrtrs_mnno,`}
      ${detail ? sql`majr_gds_nm, jng_biz_strt_date,
        MIN(BINARY brand_nm) OVER (source_pair) = MAX(BINARY brand_nm) OVER (source_pair) AS source_name_unique,` : sql``}
      FIRST_VALUE(reporting_year) OVER brand_order AS latest_year,
      ROW_NUMBER() OVER brand_order AS display_rank
    FROM franchise_brands
    ${comparisonNames ? sql`JOIN (${comparisonNames}) AS comparison_names
      ON comparison_names.name_identity = CONCAT(0x01, CAST(franchise_brands.brand_nm AS BINARY))` : sql``}
    WHERE brand_mnno IS NOT NULL AND OCTET_LENGTH(brand_mnno) > 0 AND brand_nm IS NOT NULL AND OCTET_LENGTH(brand_nm) > 0
      ${target ? sql`AND (BINARY brand_nm = BINARY ${target.name} OR BINARY brand_mnno = BINARY ${target.id})` : sql``}
    WINDOW brand_order AS (PARTITION BY BINARY brand_mnno, BINARY brand_nm ORDER BY reporting_year DESC, is_visible DESC, idx)
      ${detail ? sql`, source_pair AS (PARTITION BY BINARY brand_mnno, BINARY jnghdqrtrs_mnno)` : sql``}
  ), candidates AS (
    SELECT ranked.*,
      ${filters ? sql`` : sql`COUNT(*) OVER (brand_pair) AS pair_count,
        MIN(IF(is_visible = 1, BINARY corp_nm, NULL)) OVER (brand_pair)
          = MAX(IF(is_visible = 1, BINARY corp_nm, NULL)) OVER (brand_pair) AS same_corp,
        COUNT(*) OVER (PARTITION BY BINARY brand_nm, BINARY corp_nm, BINARY induty_lclas_nm,
          BINARY induty_mlsfc_nm) AS tuple_count,`}
      MIN(IF(is_visible = 1, BINARY induty_lclas_nm, NULL)) OVER (brand_pair)
        = MAX(IF(is_visible = 1, BINARY induty_lclas_nm, NULL)) OVER (brand_pair) AS same_industry,
      MIN(IF(is_visible = 1, BINARY induty_mlsfc_nm, NULL)) OVER (brand_pair)
        = MAX(IF(is_visible = 1, BINARY induty_mlsfc_nm, NULL)) OVER (brand_pair) AS same_subindustry
    FROM ranked WHERE reporting_year = latest_year
      ${target ? sql`AND BINARY brand_nm = BINARY ${target.name}` : sql``}
    WINDOW brand_pair AS (PARTITION BY BINARY brand_mnno, BINARY brand_nm)
  ), visible AS (
    SELECT ${filters ? sql`` : sql`idx, brand_mnno, brand_nm, reporting_year, pair_count, tuple_count,
        IF(pair_count = 1, jnghdqrtrs_mnno, NULL) AS jnghdqrtrs_mnno,
        IF(same_corp, corp_nm, NULL) AS corp_nm,`}
      ${detail ? sql`IF(pair_count = 1 AND source_name_unique, 1, 0) AS expense_identity_unique,
        IF(pair_count = 1, majr_gds_nm, NULL) AS majr_gds_nm,
        IF(pair_count = 1, jng_biz_strt_date, NULL) AS jng_biz_strt_date,` : sql``}
      IF(same_industry, induty_lclas_nm, NULL) AS induty_lclas_nm,
      IF(same_industry AND same_subindustry, induty_mlsfc_nm, NULL) AS induty_mlsfc_nm
    FROM candidates WHERE display_rank = 1 AND is_visible = 1
  )
`;
}

// 통계에는 관리번호가 없으므로 숨김 자료까지 모호성 판단에만 사용하고, 한 후보의 정확한 명칭 조합만 연결한다.
// 058의 원본 바이트 식별 열과 기준연도 인덱스를 사용해 통계 테이블 두 곳을 각각 조회한다.
function matchStatistics(alias: string, table: string, latestOnly = true, year?: RawBuilder<unknown>) {
  const fields = ['brand_nm', 'corp_nm', 'induty_lclas_nm', 'induty_mlsfc_nm'];
  return sql`
    LEFT JOIN ${sql.table(table)} AS ${sql.ref(alias)} ON
      v.pair_count = 1 AND v.tuple_count = 1
      AND OCTET_LENGTH(TRIM(v.corp_nm)) > 0 AND OCTET_LENGTH(TRIM(v.induty_lclas_nm)) > 0
      AND OCTET_LENGTH(TRIM(v.induty_mlsfc_nm)) > 0
      ${year ? sql`AND ${sql.ref(alias + '.reporting_year')} = ${year}`
        : latestOnly ? sql`AND ${sql.ref(alias + '.reporting_year')} = (SELECT MAX(reporting_year) FROM ${sql.table(table)})` : sql``}
      AND ${sql.join(fields.map(field => sql`${sql.ref(alias + '.' + field + '_identity')}
        = CONCAT(0x01, CAST(${sql.ref('v.' + field)} AS BINARY))`), sql` AND `)}
  `;
}

type BurdenTarget = {
  brand_idx: string;
  brand_mnno: string; brand_nm: string; corp_nm: string | null;
  induty_lclas_nm: string | null; induty_mlsfc_nm: string | null;
  jnghdqrtrs_mnno: string | null; pair_count: number | string; tuple_count: number | string;
};
function burdenTargets(rows: BurdenTarget[]) {
  return sql`
    JSON_TABLE(${JSON.stringify(rows.map(row => [row.brand_idx, row.brand_mnno, row.brand_nm,
      row.jnghdqrtrs_mnno, row.corp_nm, row.induty_lclas_nm, row.induty_mlsfc_nm,
      Number(row.pair_count), Number(row.tuple_count)]))}, '$[*]' COLUMNS (
      idx BIGINT UNSIGNED PATH '$[0]', brand_mnno TEXT PATH '$[1]', brand_nm TEXT PATH '$[2]',
      jnghdqrtrs_mnno TEXT PATH '$[3]', corp_nm TEXT PATH '$[4]', induty_lclas_nm TEXT PATH '$[5]',
      induty_mlsfc_nm TEXT PATH '$[6]', pair_count INT PATH '$[7]', tuple_count INT PATH '$[8]'
    )) AS v
  `;
}

type ListingRow = BurdenTarget & {
  reporting_year: string;
  store_count: number | string | null; startup_cost: number | string | null; average_sales: number | string | null;
  store_year: string | null; startup_year: string | null; total: number | string; page: number | string;
};

type DetailSource = BurdenTarget & {
  reporting_year: string; expense_identity_unique: number;
  majr_gds_nm: string | null; jng_biz_strt_date: string | null;
  storeStats?: unknown; startupCosts?: unknown;
};

const detailStatistics = sql`
  -- 기준연도 ASCII 열과 UTF-8 문자열의 정렬 규칙을 MariaDB JSON_OBJECT에서 통일한다.
  , IF(s.reporting_year IS NULL, NULL, JSON_OBJECT(
    'year', CONVERT(s.reporting_year USING utf8mb4) COLLATE utf8mb4_bin,
    'storeCount', s.frcs_cnt, 'newStores', s.new_frcs_rgs_cnt,
    'contractEndings', s.ctrt_end_cnt, 'contractCancellations', s.ctrt_cncltn_cnt, 'nameChanges', s.nm_chg_cnt,
    'averageSalesThousandWon', CAST(NULLIF(s.avrg_sls_amt, 0) AS CHAR),
    'areaSalesThousandWon', CAST(NULLIF(s.ar_unit_avrg_sls_amt, 0) AS CHAR)
  )) AS storeStats, IF(c.reporting_year IS NULL, NULL, JSON_OBJECT(
    'year', CONVERT(c.reporting_year USING utf8mb4) COLLATE utf8mb4_bin,
    'franchiseFee', CAST(c.jng_bzmn_jng_amt AS CHAR),
    'educationFee', CAST(c.jng_bzmn_edu_amt AS CHAR), 'deposit', CAST(c.jng_bzmn_assrnc_amt AS CHAR),
    'otherFees', CAST(c.jng_bzmn_etc_amt AS CHAR), 'total', CAST(NULLIF(c.smtn_amt, 0) AS CHAR)
  )) AS startupCosts
`;

@Injectable()
export class FranchiseListingRepository {
  constructor(private readonly database: DatabaseService) {}

  async startupComparison(query: Record<string, unknown>, kind: 'cafe' | 'chicken' | 'under-100m', timing?: ComparisonTiming) {
    const q = query.q ?? '';
    const sort = query.sort ?? 'asc';
    const page = query.page ?? '1';
    if (typeof q !== 'string' || q.length > 100 || typeof sort !== 'string' || !Object.hasOwn(cafeCostOrder, sort)
      || typeof page !== 'string' || !/^[1-9]\d{0,5}$/.test(page)) {
      throw new BadRequestException('검색 조건을 확인해 주세요.');
    }
    const search = compactSearchText(q);
    const subindustry = kind === 'cafe' ? '커피' : kind === 'chicken' ? '치킨' : null;
    // 공시 합계 원본은 천원 단위이므로 1억 원을 100,000천원으로 비교한다.
    const budget = kind === 'under-100m' ? sql`AND c.smtn_amt BETWEEN 1 AND 100000` : sql``;
    // 원본 바이트 식별 키를 한 번 중복 제거해 조인한다. 업체별로 비용 후보를 다시 읽지 않는다.
    // 같은 이름의 과거·숨김 행도 조인에 남겨 기존 모호성 검사를 유지한다.
    const comparisonNames = sql`SELECT DISTINCT c.brand_nm_identity AS name_identity FROM franchise_startup_costs c WHERE c.brand_nm IS NOT NULL
      ${subindustry ? sql`AND BINARY c.induty_lclas_nm = BINARY '외식' AND BINARY c.induty_mlsfc_nm = BINARY ${subindustry}` : sql``}
      ${budget}
      ${search ? sql`AND LOCATE(${search}, ${compactSearchColumn('c.brand_nm')}) > 0` : sql``}`;
    // 통계로 정렬할 때만 전체 후보에 통계를 붙인다. 나머지는 페이지를 확정한 뒤 조회한다.
    const needsStoreSort = sort === 'stores-asc' || sort === 'stores-desc' || sort === 'sales-ratio';
    const storeFields = (cost: RawBuilder<unknown>) => sql`
      CASE WHEN s.frcs_cnt >= 0 THEN s.frcs_cnt END AS storeCount,
      CASE WHEN s.avrg_sls_amt > 0 THEN s.avrg_sls_amt END AS annualSales,
      CASE WHEN s.avrg_sls_amt > 0 AND ${cost} > 0
        THEN CAST(s.avrg_sls_amt AS DECIMAL(40,16)) / NULLIF(${cost}, 0) END AS salesRatio`;
    const storeJoin = matchStatistics('s', 'franchise_store_stats', false, sql`y.year`);
    // 전체 업종을 보는 1억 이하 조회는 MariaDB에서 윈도 집계가 약 10초로 급증한다.
    // 치킨·카페는 검증된 단일 패스를 유지하고, 1억 이하만 별도 요약으로 페이지를 계산한다.
    const comparisonWindow = kind === 'under-100m' ? sql`
      numbered AS (
        SELECT matched.*, ROW_NUMBER() OVER (ORDER BY ${cafeCostOrder[sort as keyof typeof cafeCostOrder]}, brand_nm, idx) AS rowNumber FROM matched
      ), summary AS (
        SELECT COUNT(*) AS totalRows, COUNT(total) AS comparable, MIN(total) AS lowest,
          LEAST(${Number(page)}, GREATEST(1, CEIL(COUNT(*) / ${pageSize}))) AS page FROM matched
      ), selected AS (
        SELECT n.*, y.year, s.lowest, s.totalRows, s.comparable, s.page
        FROM source_year y CROSS JOIN summary s LEFT JOIN numbered n
          ON n.rowNumber > (s.page - 1) * ${pageSize} AND n.rowNumber <= s.page * ${pageSize}
        ${needsStoreSort ? sql`` : sql`LIMIT ${pageSize}`}
      )` : sql`
      numbered AS (
        SELECT matched.*, ROW_NUMBER() OVER (ORDER BY ${cafeCostOrder[sort as keyof typeof cafeCostOrder]}, brand_nm, idx) AS rowNumber,
          COUNT(*) OVER () AS _totalRows, COUNT(total) OVER () AS _comparable, MIN(total) OVER () AS _lowest
        FROM matched
      ), selected AS (
        -- 빈 결과에도 source_year의 한 행을 남겨 기존 0건 요약과 마지막 페이지 보정을 유지한다.
        SELECT n.*, y.year, n._lowest AS lowest, COALESCE(n._totalRows, 0) AS totalRows,
          COALESCE(n._comparable, 0) AS comparable,
          LEAST(${Number(page)}, GREATEST(1, CEIL(COALESCE(n._totalRows, 0) / ${pageSize}))) AS page
        FROM source_year y LEFT JOIN numbered n
          ON n.rowNumber > (LEAST(${Number(page)}, GREATEST(1, CEIL(n._totalRows / ${pageSize}))) - 1) * ${pageSize}
          AND n.rowNumber <= LEAST(${Number(page)}, GREATEST(1, CEIL(n._totalRows / ${pageSize}))) * ${pageSize}
        ${needsStoreSort ? sql`` : sql`LIMIT ${pageSize}`}
      )`;
    const statement = sql<{
      brand_mnno: string | null; brand_nm: string | null; year: string | null; lowest: string | null;
      totalRows: number; comparable: number; page: number;
      fee: string | null; education: string | null; deposit: string | null; other: string | null; total: string | null;
      storeCount: number | string | null; annualSales: string | null; salesRatio: string | null;
    }>`
      ${brandRows('listing', undefined, comparisonNames)}, source_year AS (
        SELECT MAX(reporting_year) AS year FROM franchise_startup_costs
        ${subindustry ? sql`WHERE BINARY induty_lclas_nm = BINARY '외식' AND BINARY induty_mlsfc_nm = BINARY ${subindustry}` : sql``}
      ), matched AS (
        SELECT v.idx, v.brand_mnno, v.brand_nm, c.jng_bzmn_jng_amt AS fee, c.jng_bzmn_edu_amt AS education,
          c.jng_bzmn_assrnc_amt AS deposit, c.jng_bzmn_etc_amt AS other, CASE WHEN c.smtn_amt > 0 THEN c.smtn_amt END AS total
          ${needsStoreSort ? sql`, ${storeFields(sql`c.smtn_amt`)}`
            : sql`, v.corp_nm, v.induty_lclas_nm, v.induty_mlsfc_nm, v.pair_count, v.tuple_count`}
        FROM visible v CROSS JOIN source_year y
        ${matchStatistics('c', 'franchise_startup_costs', false, sql`y.year`)}
        ${needsStoreSort ? storeJoin : sql``}
        WHERE c.idx IS NOT NULL
          ${subindustry ? sql`AND BINARY v.induty_lclas_nm = BINARY '외식' AND BINARY v.induty_mlsfc_nm = BINARY ${subindustry}` : sql``}
          ${budget}
          ${search ? sql`AND LOCATE(${search}, ${compactSearchColumn('v.brand_nm')}) > 0` : sql``}
      ), ${comparisonWindow}, display_rows AS (
        SELECT v.* ${needsStoreSort ? sql`` : sql`, ${storeFields(sql`v.total`)}`}
        FROM selected v
        ${needsStoreSort ? sql`` : sql`CROSS JOIN source_year y ${storeJoin}`}
      )
      SELECT n.brand_mnno, n.brand_nm, n.year, CAST(n.lowest AS CHAR) AS lowest, n.totalRows, n.comparable, n.page,
        CAST(n.fee AS CHAR) AS fee, CAST(n.education AS CHAR) AS education, CAST(n.deposit AS CHAR) AS deposit,
        CAST(n.other AS CHAR) AS other, CAST(n.total AS CHAR) AS total,
        n.storeCount, CAST(n.annualSales AS CHAR) AS annualSales, CAST(n.salesRatio AS CHAR) AS salesRatio
      FROM display_rows n
      ORDER BY n.rowNumber
    `;
    const rows = timing ? await (async () => {
      // 한 요청의 연결 대기와 SQL 실행을 분리한다. 연결을 잡은 동안에만 이 SQL을 실행한다.
      const connectionStart = performance.now();
      return this.database.db.connection().execute(async connection => {
        timing.connectionMs = Math.round(performance.now() - connectionStart);
        const sqlStart = performance.now();
        try { return (await statement.execute(connection)).rows; }
        finally { timing.sqlMs = Math.round(performance.now() - sqlStart); }
      });
    })() : (await statement.execute(this.database.db)).rows;
    const mappingStart = performance.now();
    const summary = rows[0];
    const result = {
      year: summary.year, lowest: summary.lowest, comparable: Number(summary.comparable), page: Number(summary.page),
      totalPages: Math.ceil(Number(summary.totalRows) / pageSize),
      items: rows.flatMap(row => row.brand_mnno && row.brand_nm ? [{
        brandCode: brandCode(row.brand_mnno, row.brand_nm), name: row.brand_nm,
        fee: row.fee, education: row.education, deposit: row.deposit, other: row.other, total: row.total,
        storeCount: row.storeCount == null ? null : Number(row.storeCount), annualSales: row.annualSales, salesRatio: row.salesRatio,
      }] : []),
    };
    if (timing) timing.mappingMs = Math.round(performance.now() - mappingStart);
    return result;
  }

  private async presentation(code: string) {
    const { rows: [row] } = await sql<{ logoUrl: string | null; homepageUrl: string | null }>`
      SELECT logo_url AS logoUrl, homepage_url AS homepageUrl FROM franchise_brand_presentation WHERE brand_code = ${code}
    `.execute(this.database.db);
    return row ?? { logoUrl: null, homepageUrl: null };
  }

  async savePresentation(code: string, homepage: unknown, image?: SiteAssetFile) {
    if (typeof homepage !== 'string' || homepage.length > 2048) throw new BadRequestException('홈페이지 주소를 확인해 주세요.');
    const text = homepage.trim();
    let url: URL | undefined;
    if (text) {
      try { url = new URL(text); } catch { throw new BadRequestException('http:// 또는 https://로 시작하는 주소를 입력해 주세요.'); }
      if (!/^https?:\/\//i.test(text) || !['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.href.length > 2048) {
        throw new BadRequestException('홈페이지 주소를 확인해 주세요.');
      }
    }
    await this.detailSource(code);
    const logoUrl = image ? await saveSiteAsset(image, 'og') : null;
    const homepageUrl = url?.href ?? null;
    try {
      // 연도별 원본과 분리해 새 공시가 들어와도 관리자 표시값을 유지한다.
      await sql`
        INSERT INTO franchise_brand_presentation (brand_code, logo_url, homepage_url)
        VALUES (${code}, ${logoUrl}, ${homepageUrl})
        ON DUPLICATE KEY UPDATE logo_url = COALESCE(${logoUrl}, logo_url), homepage_url = ${homepageUrl}
      `.execute(this.database.db);
    } catch (error) {
      if (logoUrl) await discardSiteAsset(logoUrl);
      throw error;
    }
    return { saved: true };
  }

  async list(query: ReturnType<typeof parseQuery>) {
    const { q, industry, subindustry, minStores, sort } = query;
    const burdenSort = sort === 'startup-asc' || sort === 'startup-desc';
    const filters = [sql`1 = 1`];
    const searchName = compactSearchText(q ?? '');
    if (searchName) filters.push(sql`LOCATE(${searchName}, ${compactSearchColumn('v.brand_nm')}) > 0`);
    if (industry) filters.push(sql`BINARY v.induty_lclas_nm = BINARY ${industry}`);
    if (subindustry) filters.push(sql`BINARY v.induty_mlsfc_nm = BINARY ${subindustry}`);
    if (minStores) filters.push(sql`s.frcs_cnt >= ${minStores}`);
    const needsStores = sort.startsWith('stores-') || sort === 'sales-desc' || minStores > 0;
    const order = sql`${ordering[sort]}, brand_nm, BINARY brand_nm, BINARY brand_mnno`;
    const storeCount = sql`CASE WHEN s.frcs_cnt >= 0 THEN s.frcs_cnt END`;
    const averageSales = sql`CASE WHEN s.avrg_sls_amt > 0 THEN s.avrg_sls_amt END`;
    // 정렬과 필터에 필요한 통계만 순위를 매기기 전에 조회한다.
    const { rows } = await sql<ListingRow>`
      ${brandRows('listing')}, filtered AS (
        SELECT v.*
          ${needsStores && !burdenSort ? sql`, ${storeCount} AS store_count, ${averageSales} AS average_sales,
            s.reporting_year AS store_year` : sql``}
        FROM visible AS v
        ${needsStores ? matchStatistics('s', 'franchise_store_stats') : sql``}
        WHERE ${sql.join(filters, sql` AND `)}
      )
      ${burdenSort ? sql`
        SELECT filtered.*, CAST(idx AS CHAR) AS brand_idx FROM filtered ORDER BY ${order}
      ` : sql`
        , numbered AS (
          SELECT filtered.*, ROW_NUMBER() OVER (ORDER BY ${order}) AS row_no, COUNT(*) OVER () AS total
          FROM filtered
        ), paged AS (
          SELECT numbered.*, LEAST(${query.page}, CEIL(total / ${pageSize})) AS page FROM numbered
        )
        SELECT v.*, CAST(v.idx AS CHAR) AS brand_idx
          ${needsStores ? sql`` : sql`, ${storeCount} AS store_count, ${averageSales} AS average_sales,
            s.reporting_year AS store_year`},
          CAST(CASE WHEN c.smtn_amt > 0 THEN c.smtn_amt END AS CHAR) AS startup_cost,
          c.reporting_year AS startup_year
        FROM paged AS v
        ${needsStores ? sql`` : matchStatistics('s', 'franchise_store_stats')}
        ${matchStatistics('c', 'franchise_startup_costs')}
        WHERE row_no BETWEEN (page - 1) * ${pageSize} + 1 AND page * ${pageSize}
        ORDER BY row_no
      `}
    `.execute(this.database.db);
    const total = burdenSort ? rows.length : Number(rows[0]?.total ?? 0);
    const page = burdenSort ? Math.max(1, Math.min(query.page, Math.ceil(total / pageSize))) : Number(rows[0]?.page ?? 1);
    const burdens = await this.selectBurdens(rows, franchiseReportingYear(), false);
    // ??? ??? ??? ??? ?? ??? ????. ??? SQL? ???? ??? ????.
    const items = burdenSort ? rows.map(row => {
      return { row, amount: burdens.get(row.brand_idx)?.won ?? null };
    }).sort((a, b) => {
      if (a.amount === b.amount) return 0;
      if (a.amount === null) return 1;
      if (b.amount === null) return -1;
      return (a.amount < b.amount ? -1 : 1) * (sort === 'startup-asc' ? 1 : -1);
    }).slice((page - 1) * pageSize, page * pageSize).map(item => item.row) : rows;
    if (burdenSort && items.length) {
      const { rows: display } = await sql<ListingRow>`
        SELECT CAST(v.idx AS CHAR) AS brand_idx, ${storeCount} AS store_count, ${averageSales} AS average_sales,
          s.reporting_year AS store_year, CAST(CASE WHEN c.smtn_amt > 0 THEN c.smtn_amt END AS CHAR) AS startup_cost,
          c.reporting_year AS startup_year
        FROM ${burdenTargets(items)}
        ${matchStatistics('s', 'franchise_store_stats')}
        ${matchStatistics('c', 'franchise_startup_costs')}
      `.execute(this.database.db);
      const stats = new Map(display.map(row => [row.brand_idx, row]));
      for (const row of items) Object.assign(row, stats.get(row.brand_idx));
    }
    const codes = items.map(row => brandCode(row.brand_mnno, row.brand_nm));
    const logos = new Map<string, string>();
    if (codes.length) {
      // 페이지가 확정된 뒤 공개 식별값으로 로고를 한 번에 조회한다.
      const { rows: assets } = await sql<{ code: string; logoUrl: string }>`
        SELECT CONVERT(brand_code USING ascii) AS code, logo_url AS logoUrl
        FROM franchise_brand_presentation WHERE brand_code IN (${sql.join(codes)}) AND logo_url IS NOT NULL
      `.execute(this.database.db);
      for (const asset of assets) logos.set(asset.code, asset.logoUrl);
    }
    return {
      items: items.map((row, index) => ({
        // 내부 PK 없이 정확한 원본 식별쌍을 가역 인코딩해 URL 충돌과 해시 충돌을 피한다.
        brandCode: codes[index], logoUrl: logos.get(codes[index]) ?? null,
        brandName: row.brand_nm, corporation: row.corp_nm, industry: row.induty_lclas_nm,
        subindustry: row.induty_mlsfc_nm, brandYear: row.reporting_year,
        storeCount: row.store_count === null ? null : Number(row.store_count),
        storeYear: row.store_year, startupYear: row.startup_year,
        // 금액 원본은 천원 단위이며 문자열로 반환해 정수 정밀도를 보존한다.
        startupCostThousandWon: row.startup_cost === null ? null : String(row.startup_cost),
        startupBurdenWon: burdens.get(row.brand_idx)?.won.toString() ?? null,
        startupBurdenYear: burdens.get(row.brand_idx)?.row.year ?? null,
        averageSalesThousandWon: row.average_sales === null ? null : String(row.average_sales),
      })),
      pagination: { total, page, pageSize, totalPages: Math.ceil(total / pageSize) },
    };
  }

  private async detailSource(code: string, db = this.database.db, includeStatistics = false) {
    const [id, name] = decodeBrandCode(code);
    // 같은 이름의 타 브랜드까지 통계 모호성을 확인한다. 영업 중 부담금은 이름이 다른 원본도 별도로 확인한다.
    const { rows: [row] } = await sql<DetailSource>`
      ${brandRows('detail', { id, name })}
      SELECT v.*, CAST(v.idx AS CHAR) AS brand_idx ${includeStatistics ? detailStatistics : sql``} FROM visible AS v
      ${includeStatistics ? matchStatistics('s', 'franchise_store_stats') : sql``}
      ${includeStatistics ? matchStatistics('c', 'franchise_startup_costs') : sql``}
      WHERE BINARY v.brand_mnno = BINARY ${id} AND BINARY v.brand_nm = BINARY ${name}
    `.execute(db);
    if (!row) throw new NotFoundException('브랜드를 찾을 수 없습니다.');
    return row;
  }

  private async operatingYear(brand: DetailSource, currentYear: string) {
    if (!brand.expense_identity_unique || !brand.jnghdqrtrs_mnno) return null;
    const { rows: [record] } = await sql<{ year: string | null }>`
      SELECT MAX(reporting_year) AS year FROM franchise_operating_costs
      WHERE reporting_year <= ${currentYear} AND brand_mnno = ${brand.brand_mnno}
        AND BINARY jnghdqrtrs_mnno = BINARY ${brand.jnghdqrtrs_mnno}
    `.execute(this.database.db);
    return record?.year ?? null;
  }

  async detail(code: string) {
    const brand = await this.detailSource(code, this.database.db, true);
    const { brand_mnno: id, brand_nm: name, reporting_year: year, jnghdqrtrs_mnno: headquartersId } = brand;
    const db = this.database.db;
    const currentYear = franchiseReportingYear();
    const expensesYear = await this.operatingYear(brand, currentYear);
    const [headquarters, operating, burdens, presentation] = await Promise.all([
      headquartersId ? sql`
        SELECT reporting_year AS year, jnghdqrtrs_conm_nm AS name, lctn_addr AS address,
          lctn_daddr AS addressDetail, jnghdqrtrs_rprs_telno AS phone,
          jnghdqrtrs_rprs_fxno AS fax, hmpg_urladr AS website
        FROM franchise_headquarters WHERE reporting_year <= ${currentYear} AND jnghdqrtrs_mnno = ${headquartersId}
        ORDER BY reporting_year DESC LIMIT 1
      `.execute(db) : null,
      expensesYear ? sql`
        SELECT reporting_year AS year, CAST(bnd_ct_sn AS CHAR) AS serial, bnd_ct_se_nm AS category,
          bnd_ct_give_trgt_nm AS recipient, bnd_ct_give_amt_cn AS amount, bnd_ct_give_ddln_date_cn AS deadline,
          bnd_ct_gvbk_cnd_cn AS refundCondition, bnd_ct_gvbk_imprty_rsn_cn AS nonRefundReason
        FROM franchise_operating_costs WHERE reporting_year = ${expensesYear} AND brand_mnno = ${id}
          AND BINARY jnghdqrtrs_mnno = BINARY ${headquartersId} ORDER BY bnd_ct_sn
      `.execute(db) : null,
      this.selectBurdens([brand], currentYear),
      this.presentation(code),
    ]);
    const selected = burdens.get(brand.brand_idx);
    const allotment = selected?.allotment ?? null;
    const burden = startupBurden(allotment ? 'allotment' : selected ? 'startup_stats' : 'none', selected?.row ?? null, allotment);
    return {
      brand: { code, name, year, corporation: brand.corp_nm, industry: brand.induty_lclas_nm,
        subindustry: brand.induty_mlsfc_nm, products: brand.majr_gds_nm, startDate: brand.jng_biz_strt_date },
      storeStats: brand.storeStats ?? null, startupCosts: brand.startupCosts ?? null,
      headquarters: headquarters?.rows[0] ?? null,
      operatingCosts: operating?.rows.length ? { year: expensesYear, items: operating.rows } : null,
      allotments: allotment,
      startupBurden: burden,
      presentation,
    };
  }

  private async selectBurdens(brands: BurdenTarget[], currentYear: string, includeDetails = true) {
    const selected = new Map<string, { row: CostRow; won: bigint;
      allotment: (AllotmentRow & { range: NonNullable<ReturnType<typeof allotmentRange>> }) | null;
    }>();
    if (!brands.length) return selected;
    // 목록과 상세가 같은 식별 검증과 원본 선택을 사용하며, 목록 조회는 브랜드 개수와 무관하게 두 번 이하로 묶는다.
    const previousYear = String(Number(currentYear) - 1);
    const { rows: allotments } = await sql<AllotmentRow & { brand_idx: string }>`
      SELECT CAST(v.idx AS CHAR) AS brand_idx, a.reporting_year AS year,
        ${includeDetails ? sql`a.jng_amt_scope_val AS franchiseFee, a.edu_amt_scope_val AS educationFee,
          a.assrnc_amt_scope_val AS deposit, a.etc_amt_scope_val AS otherFees,` : sql``}
        a.smtn_amt_scope_val AS total, a.crrncy_unit_cd_nm AS currencyUnit
      FROM ${burdenTargets(brands)}
      CROSS JOIN (SELECT ${currentYear} AS year UNION ALL SELECT ${previousYear}) AS years
      STRAIGHT_JOIN franchise_brand_allotments AS a ON a.reporting_year = CONVERT(years.year USING ascii) COLLATE ascii_bin
        AND a.brand_mnno = v.brand_mnno COLLATE utf8mb4_0900_bin AND BINARY a.brand_nm = BINARY v.brand_nm
        AND BINARY a.jnghdqrtrs_mnno = BINARY v.jnghdqrtrs_mnno
      ORDER BY a.reporting_year DESC
    `.execute(this.database.db);
    for (const { brand_idx, ...row } of allotments) {
      if (selected.has(brand_idx)) continue;
      const range = allotmentRange(row);
      if (!range) continue;
      const allotment = { ...row, range };
      selected.set(brand_idx, { row, won: BigInt(range.midpointWon), allotment });
    }
    const remaining = brands.filter(row => !selected.has(row.brand_idx) &&
      Number(row.pair_count) === 1 && Number(row.tuple_count) === 1);
    if (!remaining.length) return selected;
    const { rows } = await sql<CostRow & { brand_idx: string; matches: number | string }>`
      SELECT CAST(v.idx AS CHAR) AS brand_idx, c.reporting_year AS year,
        ${includeDetails ? sql`CAST(c.jng_bzmn_jng_amt AS CHAR) AS franchiseFee, CAST(c.jng_bzmn_edu_amt AS CHAR) AS educationFee,
          CAST(c.jng_bzmn_assrnc_amt AS CHAR) AS deposit, CAST(c.jng_bzmn_etc_amt AS CHAR) AS otherFees,` : sql``}
        CAST(c.smtn_amt AS CHAR) AS total,
        COUNT(*) OVER (PARTITION BY v.idx, c.reporting_year) AS matches
      FROM ${burdenTargets(remaining)}
      ${matchStatistics('c', 'franchise_startup_costs', false)}
      WHERE c.reporting_year IS NOT NULL
      ORDER BY c.reporting_year DESC
    `.execute(this.database.db);
    for (const row of rows) {
      if (!selected.has(row.brand_idx) && Number(row.matches) === 1 && row.total !== null && /^\d+$/.test(row.total)) {
        selected.set(row.brand_idx, { row, won: BigInt(row.total) * 1000n, allotment: null });
      }
    }
    return selected;
  }

  async industries() {
    const { rows } = await sql<{ industry: string; subindustry: string | null }>`
      ${brandRows('filters')}
      SELECT DISTINCT induty_lclas_nm COLLATE utf8mb4_0900_bin AS industry,
        induty_mlsfc_nm COLLATE utf8mb4_0900_bin AS subindustry FROM visible
      WHERE OCTET_LENGTH(TRIM(induty_lclas_nm)) > 0 ORDER BY industry, subindustry
    `.execute(this.database.db);
    return rows;
  }
}

@Controller('franchise')
class FranchiseListingController {
  constructor(private readonly repository: FranchiseListingRepository) {}

  @Get()
  list(@Query() query: Record<string, unknown>) { return this.repository.list(parseQuery(query)); }

  @Get('filters')
  filters() { return this.repository.industries(); }

  @Get('cafe-cost')
  cafeCosts(@Query() query: Record<string, unknown>) { return this.repository.startupComparison(query, 'cafe'); }

  @Get('chicken-cost')
  async chickenCosts(@Query() query: Record<string, unknown>) {
    const requestId = randomUUID();
    const start = performance.now();
    const timing: ComparisonTiming = {};
    try { return await this.repository.startupComparison(query, 'chicken', timing); }
    finally {
      const totalMs = Math.round(performance.now() - start);
      // 1초 이상 걸린 요청만 한 줄로 기록해 운영 로그 양을 제한한다.
      if (totalMs >= 1000 || process.env.FRANCHISE_TIMING_ENABLED === 'true') comparisonLogger.warn(JSON.stringify({ requestId, totalMs, ...timing }));
    }
  }

  @Get('under-100m')
  under100m(@Query() query: Record<string, unknown>) { return this.repository.startupComparison(query, 'under-100m'); }

  @Get(':brandCode')
  detail(@Param('brandCode') code: string) { return this.repository.detail(code); }

}

@Controller('admin/franchise')
@UseGuards(AdminGuard)
class FranchisePresentationController {
  constructor(private readonly repository: FranchiseListingRepository) {}

  @Get(':brandCode/editor')
  @Header('Cache-Control', 'private, no-store')
  async editor(@Param('brandCode') code: string) {
    const { startupBurden } = await this.repository.detail(code);
    const stores = 'https://www.data.go.kr/data/15110241/openapi.do';
    return {
      sources: {
        'brand-summary': { href: stores, tables: ['franchise_brands', 'franchise_store_stats', 'franchise_headquarters'] },
        'store-statistics': { href: stores, tables: ['franchise_brands', 'franchise_store_stats'] },
        'startup-costs': { href: 'https://www.data.go.kr/data/15110265/openapi.do', tables: ['franchise_brands', 'franchise_startup_costs'] },
        allotments: { href: 'https://www.data.go.kr/data/15125475/openapi.do', tables: ['franchise_brand_allotments'] },
        headquarters: { href: 'https://www.data.go.kr/data/15125450/openapi.do', tables: ['franchise_headquarters'] },
        'operating-costs': { href: 'https://www.data.go.kr/data/15125483/openapi.do', tables: ['franchise_operating_costs'] },
      },
      originalUnit: startupBurden.originalUnit,
      originals: Object.fromEntries(Object.entries(startupBurden.details).map(([key, value]) => [key, value.original])),
    };
  }

  @Put(':brandCode/presentation')
  @UseInterceptors(FileInterceptor('logo', { limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1, fieldSize: 8192 } }))
  save(@Param('brandCode') code: string, @Body('homepageUrl') url: unknown, @UploadedFile() logo?: SiteAssetFile) {
    return this.repository.savePresentation(code, url, logo);
  }
}

@Module({ imports: [AdminModule], controllers: [FranchiseListingController, FranchisePresentationController], providers: [FranchiseListingRepository] })
export class FranchiseListingModule {}
