const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { mkdtemp, rmdir } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { parseEnv } = require('node:util');
const { Kysely, MysqlDialect, sql } = require('kysely');
const { createPool } = require('mysql2');
const { FranchiseListingRepository } = require('../dist/franchise/franchise.module.js');
const { FranchiseImportRepository } = require('../dist/cron/franchise/persistence/import-repository.js');
const { FranchiseImportService } = require('../dist/cron/franchise/persistence/import-service.js');
const { franchiseReportingYear } = require('../dist/cron/franchise/franchise-reporting-year.js');
const { discardSiteAsset, readSiteAsset } = require('../dist/admin/settings/site-asset-storage.js');
const code = (id, name) => Buffer.from(JSON.stringify([id, name])).toString('base64url');

test('franchise listing hides current hidden identities and suppresses ambiguous statistics', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-22T00:00:00Z') });
  const env = parseEnv(readFileSync(join(__dirname, '../.env'), 'utf8'));
  assert.ok(env.DB_HOST === '127.0.0.1' && Number(env.DB_PORT) === 3306 && env.DB_NAME === 'opendamoa');
  const db = new Kysely({ dialect: new MysqlDialect({ pool: createPool({
    host: env.DB_HOST, port: 3306, database: env.DB_NAME, user: env.DB_USER, password: env.DB_PASSWORD,
  }) }) });
  try {
    await db.connection().execute(async connection => {
      const { rows: [sample] } = await sql`
        SELECT brand_nm, corp_nm, induty_lclas_nm, induty_mlsfc_nm, frcs_cnt
        FROM franchise_store_stats WHERE reporting_year = (SELECT MAX(reporting_year) FROM franchise_store_stats)
          AND frcs_cnt > 0 AND LENGTH(corp_nm) > 0 AND LENGTH(induty_lclas_nm) > 0 AND LENGTH(induty_mlsfc_nm) > 0
        LIMIT 1
      `.execute(connection);
      const tuple = [sample.brand_nm, sample.corp_nm, sample.induty_lclas_nm, sample.induty_mlsfc_nm];
      // 연결에만 존재하는 브랜드 표본으로 실제 원본과 가시성 플래그를 보존한다.
      await sql`CREATE TEMPORARY TABLE franchise_brands (
        idx BIGINT UNSIGNED PRIMARY KEY, reporting_year CHAR(4), brand_mnno TEXT, brand_nm TEXT,
        corp_nm TEXT, induty_lclas_nm TEXT, induty_mlsfc_nm TEXT, is_visible TINYINT NOT NULL,
        jnghdqrtrs_mnno TEXT, majr_gds_nm TEXT, jng_biz_strt_date TEXT
      )`.execute(connection);
      for (const name of ['franchise_refresh_jobs', 'franchise_headquarters', 'franchise_operating_costs',
        'franchise_brand_allotments', 'franchise_sync_logs', 'franchise_brand_presentation']) {
        const { rows: [definition] } = await sql`SHOW CREATE TABLE ${sql.table(name)}`.execute(connection);
        await sql.raw(definition['Create Table'].replace('CREATE TABLE', 'CREATE TEMPORARY TABLE')).execute(connection);
      }
      await sql`INSERT INTO franchise_brands VALUES
        (1, '2026', 'BRD_TEST', ${sql.join(tuple)}, 1, 'JNG_TEST', '상품', NULL),
        (2, '2026', 'BRD_HIDDEN', '숨김', '법인', '숨김 업종', '중분류', 0, 'JNG_HIDDEN', NULL, NULL),
        (3, '2025', 'BRD_HIDDEN', '숨김', '법인', '숨김 업종', '중분류', 1, 'JNG_HIDDEN', NULL, NULL)
      `.execute(connection);
      await sql`INSERT INTO franchise_headquarters (reporting_year, jnghdqrtrs_mnno, jnghdqrtrs_conm_nm)
        VALUES ('2026', 'JNG_TEST', '테스트 본부'), ('2025', 'JNG_TEST', '이전 본부')`.execute(connection);
      await sql`INSERT INTO franchise_operating_costs (reporting_year, brand_mnno, jnghdqrtrs_mnno, bnd_ct_sn, bnd_ct_give_amt_cn)
        VALUES ('2025', 'BRD_TEST', 'JNG_OTHER', 1, '다른 본부'), ('2025', 'BRD_TEST', 'JNG_TEST', 2, '월 ***')`.execute(connection);
      const repository = new FranchiseListingRepository({ db: connection });
      const query = { q: '', industry: '', subindustry: '', minStores: 0, page: 1, sort: 'stores-desc' };
      const unique = await repository.list(query);
      assert.equal(unique.items[0].logoUrl, null);
      assert.deepEqual(await repository.list({ ...query, q: sample.brand_nm.replace(/\s+/g, '') }), unique);
      assert.deepEqual(await repository.list({ ...query, q: Array.from(sample.brand_nm.trim()).join(' ') }), unique);
      assert.equal(unique.pagination.total, 1);
      assert.equal(unique.pagination.pageSize, 32);
      assert.equal(unique.items[0].storeCount, Number(sample.frcs_cnt));
      assert.ok(!(await repository.industries()).some(row => row.industry === '숨김 업종'));
      const brandCode = unique.items[0].brandCode;
      const detail = await repository.detail(brandCode);
      assert.deepEqual(detail.presentation, { logoUrl: null, homepageUrl: null });
      await assert.rejects(repository.savePresentation(brandCode, 'javascript:alert(1)'), { status: 400 });
      const storage = await mkdtemp(join(tmpdir(), 'opendamoa-franchise-logo-'));
      const previousAssetRoot = process.env.SITE_ASSET_STORAGE_ROOT;
      process.env.SITE_ASSET_STORAGE_ROOT = storage;
      let logoUrl;
      try {
        const buffer = readFileSync(join(__dirname, '../../../docs/ui/franchise-list-card.png'));
        await repository.savePresentation(brandCode, 'https://override.example/',
          { buffer, size: buffer.length, originalname: 'logo.png', mimetype: 'image/png' });
        logoUrl = (await repository.detail(brandCode)).presentation.logoUrl;
        assert.equal((await repository.list(query)).items[0].logoUrl, logoUrl);
        assert.deepEqual((await readSiteAsset(logoUrl.split('/').pop())).buffer, buffer);
        await sql`UPDATE franchise_headquarters SET hmpg_urladr='https://source.example/' WHERE reporting_year='2026'`.execute(connection);
        const afterRefresh = await repository.detail(brandCode);
        assert.equal(afterRefresh.headquarters.website, 'https://source.example/');
        assert.deepEqual(afterRefresh.presentation, { logoUrl, homepageUrl: 'https://override.example/' });
        await repository.savePresentation(brandCode, '');
        assert.deepEqual((await repository.detail(brandCode)).presentation, { logoUrl, homepageUrl: null });
      } finally {
        await discardSiteAsset(logoUrl);
        if (previousAssetRoot === undefined) delete process.env.SITE_ASSET_STORAGE_ROOT;
        else process.env.SITE_ASSET_STORAGE_ROOT = previousAssetRoot;
        await rmdir(storage);
      }
      assert.equal(detail.brand.year, '2026');
      assert.equal(detail.storeStats.storeCount, Number(sample.frcs_cnt));
      assert.equal(detail.headquarters.name, '테스트 본부');
      assert.equal(detail.operatingCosts.items.length, 1);
      assert.equal(detail.operatingCosts.items[0].amount, '월 ***');
      await sql`INSERT INTO franchise_brands VALUES
        (99, '2025', 'BRD_TEST', '이전 다른 이름', NULL, NULL, NULL, 0, 'JNG_TEST', NULL, NULL)`.execute(connection);
      const sharedExpenseIdentity = await repository.detail(brandCode);
      assert.equal(sharedExpenseIdentity.operatingCosts, null);
      assert.deepEqual(sharedExpenseIdentity.storeStats, detail.storeStats);
      await sql`DELETE FROM franchise_brands WHERE idx = 99`.execute(connection);
      assert.equal(detail.allotments, null);
      assert.equal(franchiseReportingYear(new Date('2026-12-31T15:00:00Z')), '2027');
      assert.equal((await sql`SELECT COUNT(*) AS n FROM franchise_refresh_jobs`.execute(connection)).rows[0].n, 0);
      const notFound = error => error.getStatus() === 404;
      await assert.rejects(repository.detail(code('BRD_HIDDEN', '숨김')), notFound);
      await assert.rejects(repository.detail(code('BRD_TEST', '다른 이름')), notFound);
      await assert.rejects(repository.detail('invalid-code'), notFound);
      assert.equal((await sql`SELECT COUNT(*) AS n FROM franchise_refresh_jobs`.execute(connection)).rows[0].n, 0);
      await sql`INSERT INTO franchise_brand_allotments
        (reporting_year, brand_mnno, jnghdqrtrs_mnno, brand_nm, jng_amt_scope_val, smtn_amt_scope_val, crrncy_unit_cd_nm)
        VALUES ('2026', 'BRD_TEST', 'JNG_TEST', '다른 이름', '2600~2900', '30000~33000', '(단위 :천원)')`.execute(connection);
      assert.equal((await repository.detail(brandCode)).allotments, null);
      await sql`UPDATE franchise_brand_allotments SET brand_nm=${sample.brand_nm}`.execute(connection);
      const accepted = (await repository.detail(brandCode)).allotments;
      assert.deepEqual([accepted.year, accepted.franchiseFee, accepted.total, accepted.currencyUnit],
        ['2026', '2600~2900', '30000~33000', '(단위 :천원)']);
      assert.deepEqual(accepted.range, { minimumWon: '30000000', midpointWon: '31500000', maximumWon: '33000000' });
      const currentList = (await repository.list(query)).items[0];
      assert.deepEqual([currentList.startupBurdenWon, currentList.startupBurdenYear], ['31500000', '2026']);
      assert.deepEqual((await repository.detail(brandCode)).startupBurden.summary.primary,
        { label: '부담금 중간값', won: '31500000' });

      const prior = { jngBizCrtraYr: '2025', brandMnno: 'BRD_TEST', jnghdqrtrsMnno: 'JNG_TEST',
        brandNm: sample.brand_nm, indutyLclasNm: null, indutyMlsfcNm: null,
        jngAmtScopeVal: null, eduAmtScopeVal: null, assrncAmtScopeVal: null, etcAmtScopeVal: null,
        smtnAmtScopeVal: ' 70,000 ~ 78,001 ', crrncyUnitCdNm: '(단위 :천원)' };
      let upstreamFailed = false;
      const imports = new FranchiseImportService({ collect: async () => {
        if (upstreamFailed) return '{"resultCode":"30"}';
        return JSON.stringify({ resultCode: '00', totalCount: 1, pageNo: 1, numOfRows: 1000, items: [prior] });
      } }, new FranchiseImportRepository({ db: connection }));
      // 한 임시 테이블 연결에서만 실행하며 실제 백필의 DB 잠금과 원본 행에는 영향을 주지 않는다.
      const importPrior = () => imports.runLocked(connection, 'brand-allotments', ['2025'], ['BRD_TEST']);
      assert.equal((await importPrior()).inserted, 1);
      const timestamp = async () => (await sql`SELECT CAST(updated_at AS CHAR) AS modified
        FROM franchise_brand_allotments WHERE reporting_year='2025'`.execute(connection)).rows[0].modified;
      const before = await timestamp();
      const repeated = await importPrior();
      assert.deepEqual([repeated.inserted, repeated.updated, repeated.unchanged], [0, 0, 1]);
      assert.equal(await timestamp(), before);
      assert.deepEqual((await repository.detail(brandCode)).allotments, accepted);

      await sql`UPDATE franchise_brand_allotments SET smtn_amt_scope_val='33000~30000'
        WHERE reporting_year='2026'`.execute(connection);
      const fallback = (await repository.detail(brandCode)).allotments;
      assert.equal(fallback.year, '2025');
      assert.equal(fallback.franchiseFee, null);
      assert.deepEqual(fallback.range, { minimumWon: '70000000', midpointWon: '74000500', maximumWon: '78001000' });
      const previousList = (await repository.list(query)).items[0];
      assert.deepEqual([previousList.startupBurdenWon, previousList.startupBurdenYear], ['74000500', '2025']);
      await sql`DELETE FROM franchise_brand_allotments WHERE reporting_year='2026'`.execute(connection);
      upstreamFailed = true;
      assert.equal((await imports.runLocked(connection, 'brand-allotments', ['2026'], ['BRD_TEST'])).status, 'failed');
      assert.deepEqual((await repository.detail(brandCode)).allotments, fallback);
      assert.equal(await timestamp(), before);
      assert.equal((await repository.detail(brandCode)).startupBurden.year, '2025');
      const startupFixture = new FranchiseListingRepository({ db: connection });
      const verifiedBrand = await repository.detailSource(brandCode, connection, true);
      // 기존 통계 응답은 미리 읽어 고정한다. MySQL은 같은 임시 테이블을 한 쿼리에서 두 번 열 수 없다.
      startupFixture.detailSource = async () => verifiedBrand;
      const { rows: [startupDefinition] } = await sql`SHOW CREATE TABLE franchise_startup_costs`.execute(connection);
      await sql.raw(startupDefinition['Create Table'].replace('CREATE TABLE', 'CREATE TEMPORARY TABLE')).execute(connection);
      await sql`INSERT INTO franchise_startup_costs
        (reporting_year, brand_nm, corp_nm, induty_lclas_nm, induty_mlsfc_nm,
          jng_bzmn_jng_amt, jng_bzmn_edu_amt, jng_bzmn_assrnc_amt, jng_bzmn_etc_amt, smtn_amt)
        VALUES ('2025', ${sql.join(tuple)}, 2, 0, 4, 6, 13),
          ('2026', ${sql.join(tuple)}, 1, 0, 3, 5, NULL)`.execute(connection);
      assert.equal((await startupFixture.detail(brandCode)).startupBurden.kind, 'allotment');
      await sql`UPDATE franchise_brand_allotments SET brand_nm='다른 이름'`.execute(connection);
      const stats = (await startupFixture.detail(brandCode)).startupBurden;
      assert.equal(stats.kind, 'startup_stats');
      assert.equal(stats.year, '2025');
      assert.equal(stats.midpointApplicable, false);
      assert.deepEqual(stats.summary.primary, { label: '창업비용 합계', won: '13000' });
      assert.equal(stats.summary.minimum.won, null);
      assert.equal(stats.summary.maximum.won, null);
      assert.deepEqual(Object.values(stats.details).map(field => field.amount), ['2000', '0', '4000', '6000', '13000']
        .map(minimumWon => ({ minimumWon, maximumWon: null })));
      await sql`UPDATE franchise_startup_costs SET smtn_amt=0 WHERE reporting_year='2026'`.execute(connection);
      const zero = (await startupFixture.detail(brandCode)).startupBurden;
      assert.equal(zero.year, '2026');
      assert.equal(zero.summary.primary.won, '0');
      await sql`DELETE FROM franchise_startup_costs`.execute(connection);
      const missing = (await startupFixture.detail(brandCode)).startupBurden;
      assert.deepEqual([missing.kind, missing.year, missing.summary.primary.won], ['none', null, null]);
      await sql`DROP TEMPORARY TABLE franchise_startup_costs`.execute(connection);
      await sql`INSERT INTO franchise_brands VALUES (4, '2026', 'BRD_OTHER', ${sql.join(tuple)}, 0, 'JNG_OTHER', NULL, NULL)`.execute(connection);
      const ambiguous = await repository.list(query);
      assert.equal(ambiguous.pagination.total, 1);
      assert.equal(ambiguous.items[0].storeCount, null);
      assert.equal(ambiguous.items[0].startupCostThousandWon, null);
      assert.equal((await repository.detail(brandCode)).storeStats, null);
      assert.equal((await repository.detail(brandCode)).startupBurden.kind, 'none');
      assert.equal((await repository.list(query)).items[0].startupBurdenWon, null);
      await sql`INSERT INTO franchise_brands VALUES (5, '2026', 'BRD_TEST', ${sql.join(tuple)}, 1, 'JNG_SECOND', NULL, NULL)`.execute(connection);
      const duplicate = await repository.list(query);
      assert.equal(duplicate.pagination.total, 1);
      assert.equal(duplicate.items[0].brandCode, unique.items[0].brandCode);
      const empty = await repository.list({ ...query, q: '존재하지 않는 브랜드 표본', page: 2 });
      assert.deepEqual(empty.pagination, { total: 0, page: 1, pageSize: 32, totalPages: 0 });
    });
  } finally {
    await db.destroy();
  }
});
