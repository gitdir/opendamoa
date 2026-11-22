const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { parseEnv } = require('node:util');
const { Kysely, MysqlDialect, sql } = require('kysely');
const { createPool } = require('mysql2');
const { FranchiseImportRepository } = require('../dist/cron/franchise/persistence/import-repository.js');
const { FranchiseImportService } = require('../dist/cron/franchise/persistence/import-service.js');
const { FranchiseRefreshService } = require('../dist/cron/franchise/franchise-refresh.service.js');
const { franchiseScheduleDate, FranchiseSyncModule } = require('../dist/cron/franchise/franchise-sync.module.js');

const brand = 'BRD_TEST';
const year = '2026';

function expense(serial, amount) {
  return {
    jngBizCrtraYr: year, brandMnno: brand, jnghdqrtrsMnno: 'JNG_TEST', bndCtSn: serial,
    bndCtSeNm: '비용', bndCtGiveTrgtNm: null, bndCtGiveAmtCn: amount,
    bndCtGiveDdlnDateCn: null, bndCtGvbkCndCn: '', bndCtGvbkImprtyRsnCn: null,
  };
}

async function useTemporaryTables(db, names) {
  // 테스트 테이블은 같은 연결에서만 보이고 종료 시 자동 제거된다.
  for (const name of names) {
    const table = sql.table('franchise_' + name);
    const { rows: [definition] } = await sql`SHOW CREATE TABLE ${table}`.execute(db);
    await sql.raw(definition['Create Table'].replace('CREATE TABLE', 'CREATE TEMPORARY TABLE')).execute(db);
  }
}

async function verifyImports(db, poolDb, timers) {
  await useTemporaryTables(db, ['operating_costs', 'headquarters', 'startup_costs', 'store_stats',
    'sync_logs', 'refresh_jobs', 'brand_allotments']);

  let rows = [expense(1, '월 ***'), expense(2, '비공개'), expense(3, null)];
  let failPageTwo = false;
  let requests = 0;
  const collector = {
    collect: async (dataset, query) => {
      if (dataset === 'headquarters') {
        assert.equal(query.jnghdqrtrsMnno, 'JNG_TEST');
        assert.equal(query.jngBizCrtraYr, '2027');
        const { importDefinitions } = require('../dist/cron/franchise/persistence/import-records.js');
        const definition = importDefinitions.headquarters;
        const item = Object.fromEntries([...definition.text, ...definition.number].map(key => [key, null]));
        Object.assign(item, { jngBizCrtraYr: '2027', jnghdqrtrsMnno: 'JNG_TEST' });
        return JSON.stringify({ resultCode: '00', totalCount: 1, pageNo: 1, numOfRows: 1, items: [item] });
      }
      requests++;
      assert.equal(query.brandMnno, brand);
      const page = Number(query.pageNo);
      if (failPageTwo && page === 2) return JSON.stringify({ resultCode: '30' });
      return JSON.stringify({
        resultCode: '00', totalCount: rows.length, pageNo: page, numOfRows: 2,
        items: rows.slice((page - 1) * 2, page * 2),
      });
    },
  };
  const repository = new FranchiseImportRepository({ db });
  const service = new FranchiseImportService(collector, repository);
  const other = new FranchiseImportService(collector, new FranchiseImportRepository({ db: poolDb }));
  const run = () => service.run('operating-costs', year, [brand, brand]);
  const snapshot = async () => (await sql`
    SELECT bnd_ct_sn, bnd_ct_give_amt_cn, CAST(updated_at AS CHAR) AS modified
    FROM franchise_operating_costs ORDER BY bnd_ct_sn
  `.execute(db)).rows;

  const first = await run();
  assert.equal(first.inserted, 3);
  assert.equal(requests, 2);
  const before = await snapshot();
  const repeat = await run();
  assert.deepEqual([repeat.inserted, repeat.updated, repeat.unchanged], [0, 0, 3]);
  assert.deepEqual(await snapshot(), before);

  rows[1] = expense(2, '월 *** + 비공개');
  const changed = await run();
  assert.deepEqual([changed.inserted, changed.updated, changed.unchanged], [0, 1, 2]);
  const after = await snapshot();
  assert.equal(after[1].bnd_ct_give_amt_cn, '월 *** + 비공개');
  assert.notEqual(after[1].modified, before[1].modified);
  assert.deepEqual([after[0], after[2]], [before[0], before[2]]);

  rows[0] = expense(1, '저장하면 안 되는 값');
  failPageTwo = true;
  const failed = await run();
  assert.deepEqual([failed.status, failed.fetched, failed.inserted, failed.updated], ['failed', 2, 0, 0]);
  assert.deepEqual(await snapshot(), after);
  failPageTwo = false;
  rows = [];
  assert.equal((await run()).status, 'empty');
  assert.deepEqual(await snapshot(), after);
  assert.equal((await repository.withLock(() => other.run('operating-costs', year, [brand]))).status, 'busy');

  const logs = await sql`SELECT status, inserted_count, updated_count FROM franchise_sync_logs ORDER BY idx`.execute(db);
  assert.deepEqual(logs.rows.map(r => [r.status, r.inserted_count, r.updated_count]), [
    ['success', 3, 0], ['success', 0, 0], ['success', 0, 1], ['failed', 0, 0], ['empty', 0, 0],
  ]);

  await sql`CREATE TEMPORARY TABLE franchise_brands (
    idx BIGINT PRIMARY KEY, reporting_year CHAR(4), brand_mnno TEXT, jnghdqrtrs_mnno TEXT,
    brand_nm TEXT, corp_nm TEXT, induty_lclas_nm TEXT, induty_mlsfc_nm TEXT, is_visible TINYINT DEFAULT 1
  )
  `.execute(db);
  await sql`INSERT INTO franchise_brands VALUES
    (1, '2025', ${brand}, 'JNG_TEST', '표본 브랜드', '표본 법인', '외식', '한식', 1),
    (2, '2025', 'BRD_OTHER', 'JNG_OTHER', '표본 브랜드', '표본 법인', '외식', '한식', 0)
  `.execute(db);
  const refresh = new FranchiseRefreshService({ db }, repository, service);
  assert.equal(await refresh.readVisibleDetail('2'), null);
  assert.equal(await refresh.readVisibleDetail('3'), null);
  assert.equal((await refresh.readVisibleDetail('1')).startupCosts, null);
  const job = async () => (await sql`SELECT requested_at IS NOT NULL AS pending,
    CAST(last_fetched_at AS CHAR) AS fetched, retry_after_at > UTC_TIMESTAMP(6) AS cooling
    FROM franchise_refresh_jobs WHERE dataset='operating-costs' AND source_id=${brand}`.execute(db)).rows[0];
  assert.equal((await job()).pending, 0);
  await sql`UPDATE franchise_refresh_jobs SET last_fetched_at=UTC_TIMESTAMP(6)-INTERVAL 24 HOUR
    WHERE dataset='operating-costs' AND source_id=${brand}`.execute(db);
  const oldFetch = (await job()).fetched;
  await Promise.all([refresh.readVisibleDetail('1'), refresh.readVisibleDetail('1')]);
  assert.equal((await job()).pending, 1);
  const { rows: queued } = await sql`SELECT dataset, reporting_year FROM franchise_refresh_jobs
    WHERE requested_at IS NOT NULL ORDER BY dataset`.execute(db);
  assert.deepEqual(queued.map(row => [row.dataset, row.reporting_year]),
    [['headquarters', '2026'], ['operating-costs', '2026'], ['brand-allotments', '2026']]);
  assert.equal((await sql`SELECT COUNT(*) AS n FROM franchise_refresh_jobs WHERE dataset='operating-costs'`.execute(db)).rows[0].n, 1);
  await sql`UPDATE franchise_refresh_jobs SET requested_at=NULL WHERE dataset<>'operating-costs'`.execute(db);
  rows = [expense(1, '월 ***'), expense(2, '월 *** + 비공개'), expense(3, null)];
  const [left, right] = await Promise.all([refresh.workOne(), refresh.workOne()]);
  const completed = [left, right].filter(Boolean);
  assert.equal(completed.length, 1);
  assert.equal(completed[0].unchanged, 3);
  assert.notEqual((await job()).fetched, oldFetch);
  assert.deepEqual(await snapshot(), after);
  const freshFetch = (await job()).fetched;
  await sql`UPDATE franchise_refresh_jobs SET requested_at=UTC_TIMESTAMP(6) WHERE dataset='operating-costs'`.execute(db);
  failPageTwo = true;
  assert.equal((await refresh.workOne()).status, 'failed');
  assert.equal((await job()).fetched, freshFetch);
  assert.equal((await job()).cooling, 1);
  await refresh.readVisibleDetail('1');
  assert.equal((await job()).pending, 0);
  assert.deepEqual(await snapshot(), after);
  // 실제 Nest 모듈에 등록된 워커의 타이머가 큐 작업을 꺼내 처리하는지 확인한다.
  const Worker = Reflect.getMetadata('providers', FranchiseSyncModule)
    .find(provider => typeof provider.prototype.onApplicationBootstrap === 'function');
  assert.ok(Worker);
  await sql`UPDATE franchise_refresh_jobs SET requested_at=NULL WHERE dataset<>'operating-costs'`.execute(db);
  await sql`UPDATE franchise_refresh_jobs SET requested_at=UTC_TIMESTAMP(6) WHERE dataset='operating-costs'`.execute(db);
  failPageTwo = false;
  const worker = new Worker({ get: key => key === 'FRANCHISE_REFRESH_WORKER_ENABLED' ? 'true' : 'false' }, service, refresh);
  worker.onApplicationBootstrap();
  timers.tick(30_000);
  await worker.beforeApplicationShutdown();
  assert.equal((await job()).pending, 0);
  assert.equal((await job()).cooling, null);
  assert.deepEqual(await snapshot(), after);

  assert.equal((await sql`SELECT is_visible FROM franchise_brands WHERE idx=2`.execute(db)).rows[0].is_visible, 0);
  assert.equal(franchiseScheduleDate(new Date('2026-11-21T18:59:00Z')), null);
  assert.equal(franchiseScheduleDate(new Date('2026-11-21T19:00:00Z')), '2026-11-22');
  assert.equal(franchiseScheduleDate(new Date('2026-12-31T15:00:00Z')), null);
  assert.equal(franchiseScheduleDate(new Date('2026-12-31T19:00:00Z')), '2027-01-01');
  const store = { yr: '2025', brandNm: '표본 브랜드', corpNm: '표본 법인', indutyLclasNm: '외식', indutyMlsfcNm: '한식',
    frcsCnt: 1, newFrcsRgsCnt: 0, ctrtEndCnt: 0, ctrtCncltnCnt: 0, nmChgCnt: 0, avrgSlsAmt: null, arUnitAvrgSlsAmt: null };
  const startup = { yr: '2025', brandNm: '표본 브랜드', corpNm: '표본 법인', indutyLclasNm: '외식', indutyMlsfcNm: '한식',
    jngBzmnJngAmt: 1, jngBzmnEduAmt: null, jngBzmnAssrncAmt: null, jngBzmnEtcAmt: 0, smtnAmt: 1 };
  const bulkRequests = [];
  const bulk = new FranchiseImportService({ collect: async (dataset, query) => {
    bulkRequests.push(query.yr);
    const items = query.yr === '2025' ? [dataset === 'stores' ? store : startup] : [];
    return JSON.stringify({ resultCode: '00', totalCount: items.length, pageNo: 1, numOfRows: 1000, items });
  } }, repository);
  for (const dataset of ['startup-costs', 'stores']) {
    assert.equal((await bulk.run(dataset, '2025', [])).inserted, 1);
    const day = await bulk.runDaily(dataset, '2026-11-22');
    assert.deepEqual([day.status, day.year, day.inserted], ['empty', '2026', 0]);
    assert.equal(await bulk.runDaily(dataset, '2026-11-22'), 'already-attempted');
    assert.equal((await bulk.runDaily(dataset, '2027-01-01')).status, 'empty');
  }
  assert.deepEqual(bulkRequests, ['2025', '2026', '2027', '2025', '2026', '2027']);
  const ambiguous = await refresh.readVisibleDetail('1');
  assert.equal(ambiguous.startupCosts, null);
  assert.equal(ambiguous.storeStats, null);
  await sql`UPDATE franchise_brands SET corp_nm='다른 법인' WHERE idx=2`.execute(db);
  const unique = await refresh.readVisibleDetail('1');
  assert.equal(Number(unique.startupCosts.smtn_amt), 1);
  assert.equal(Number(unique.storeStats.frcs_cnt), 1);
  await sql`UPDATE franchise_refresh_jobs SET requested_at=NULL`.execute(db);
  timers.setTime(Date.parse('2026-12-31T15:00:00Z'));
  await refresh.readVisibleDetail('1');
  const { rows: rollover } = await sql`SELECT dataset, reporting_year FROM franchise_refresh_jobs
    WHERE requested_at IS NOT NULL ORDER BY dataset`.execute(db);
  assert.deepEqual(rollover.map(row => [row.dataset, row.reporting_year]),
    [['headquarters', '2027'], ['operating-costs', '2027'], ['brand-allotments', '2027']]);
  assert.equal((await refresh.workOne()).inserted, 1);
  const { rows: [headquarters] } = await sql`SELECT reporting_year FROM franchise_headquarters
    WHERE jnghdqrtrs_mnno='JNG_TEST'`.execute(db);
  assert.equal(headquarters.reporting_year, '2027');
}

async function withLocalDatabase(verify) {
  const env = parseEnv(readFileSync(join(__dirname, '../.env'), 'utf8'));
  assert.ok(env.NODE_ENV !== 'production' && env.DB_HOST === '127.0.0.1' &&
    Number(env.DB_PORT) === 3306 && env.DB_NAME === 'opendamoa', '로컬 DB 전용 테스트');
  const pool = createPool({
    host: env.DB_HOST, port: 3306, database: env.DB_NAME, user: env.DB_USER, password: env.DB_PASSWORD,
  });
  const db = new Kysely({ dialect: new MysqlDialect({ pool }) });
  try {
    await db.connection().execute(connection => verify(connection, db));
  } finally {
    await db.destroy();
  }
}

test('local import updates only changed rows and preserves data on failures and empty pages', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: new Date('2026-11-22T00:00:00Z') });
  await withLocalDatabase((db, poolDb) => verifyImports(db, poolDb, t.mock.timers));
});

test('brand import folds exact duplicates and isolates unresolved groups across pages', async () => {
  await withLocalDatabase(async db => {
    await useTemporaryTables(db, ['brands', 'sync_logs']);
    const source = (id, year, changes = {}) => ({
      jngBizCrtraYr: year, brandMnno: id, brandNm: id, jnghdqrtrsMnno: 'HQ1', brno: null,
      crno: null, jnghdqrtrsRprsvNm: null, indutyLclasNm: null, indutyMlsfcNm: null,
      majrGdsNm: '원본', jngBizStrtDate: null, corpNm: null, ...changes,
    });
    let items = ['BRD_KEEP', 'BRD_CHANGE', 'BRD_CONFLICT', 'BRD_STORED'].map(id => source(id, '2026'));
    let incomplete = false;
    const importer = new FranchiseImportService({ collect: async (_, query) => {
      const pageNo = Number(query.pageNo);
      return JSON.stringify({ resultCode: '00', totalCount: items.length, numOfRows: 2, pageNo,
        items: incomplete && pageNo === 2 ? [] : items.slice((pageNo - 1) * 2, pageNo * 2) });
    } }, new FranchiseImportRepository({ db }));
    assert.equal((await importer.run('brands', '2026', [])).inserted, 4);
    await sql`UPDATE franchise_brands SET is_visible=0, updated_at='2026-01-01'
      WHERE brand_mnno IN ('BRD_KEEP','BRD_CHANGE')`.execute(db);
    await sql`INSERT INTO franchise_brands (reporting_year,source_key,content_hash,brand_mnno,brand_nm,jnghdqrtrs_mnno)
      VALUES ('2026',UNHEX(SHA2('legacy source',256)),UNHEX(SHA2('legacy content',256)),'BRD_STORED','BRD_STORED','HQ2')`.execute(db);
    const read = async () => (await sql`SELECT idx, reporting_year, brand_mnno, is_visible, majr_gds_nm,
      CAST(updated_at AS CHAR) AS modified FROM franchise_brands ORDER BY idx`.execute(db)).rows;
    const before = await read();
    items = [
      source('BRD_KEEP', '2026'), source('BRD_CONFLICT', '2026'),
      source('BRD_KEEP', '2026'), source('BRD_CONFLICT', '2026', { jnghdqrtrsMnno: 'HQ2' }),
      source('BRD_CHANGE', '2026', { majrGdsNm: '변경' }), source('BRD_NEW', '2026'),
      source('BRD_STORED', '2026'),
    ];
    incomplete = true;
    assert.equal((await importer.run('brands', '2026', [])).status, 'failed');
    assert.deepEqual(await read(), before);
    incomplete = false;
    const result = await importer.run('brands', '2026', []);
    assert.deepEqual([result.status, result.fetched, result.inserted, result.updated, result.unchanged, result.duplicateRows],
      ['success', 7, 1, 1, 1, 1]);
    assert.deepEqual(result.conflicts.map(x => [JSON.parse(x.identity)[0], x.reason, x.fields]),
      [['BRD_CONFLICT', 'source', ['jnghdqrtrsMnno']], ['BRD_STORED', 'stored', ['jnghdqrtrsMnno', 'majrGdsNm']]]);
    const after = await read();
    for (const row of before.filter(row => row.brand_mnno !== 'BRD_CHANGE')) assert.deepEqual(after.find(r => r.idx === row.idx), row);
    const changed = after.find(row => row.brand_mnno === 'BRD_CHANGE');
    assert.equal(changed.idx, before.find(row => row.brand_mnno === 'BRD_CHANGE').idx);
    assert.equal(changed.is_visible, 0);
    assert.equal(changed.majr_gds_nm, '변경');
    assert.notEqual(changed.modified, before.find(row => row.idx === changed.idx).modified);
    const repeat = await importer.run('brands', '2026', []);
    assert.deepEqual([repeat.inserted, repeat.updated, repeat.unchanged], [0, 0, 3]);
    assert.deepEqual(await read(), after);
    const { rows: [log] } = await sql`SELECT error_message FROM franchise_sync_logs ORDER BY idx DESC LIMIT 1`.execute(db);
    assert.match(log.error_message, /중복 제외 행 1건, 미해결 그룹 2건/);
    items = [source('BRD_KEEP', '2027')];
    assert.equal((await importer.run('brands', '2027', [])).inserted, 1);
    const history = (await read()).filter(row => row.brand_mnno === 'BRD_KEEP');
    assert.deepEqual(history.map(row => [row.reporting_year, row.is_visible]), [['2026', 0], ['2027', 0]]);
    assert.deepEqual(history[0], before[0]);
  });
});

test('brand allotments preserve ranges, reject duplicate identities and refresh after 24 hours', async () => {
  await withLocalDatabase(async db => {
    await useTemporaryTables(db, ['brand_allotments', 'headquarters', 'operating_costs',
      'startup_costs', 'store_stats', 'sync_logs', 'refresh_jobs']);
    await sql`CREATE TEMPORARY TABLE franchise_brands (
      idx BIGINT PRIMARY KEY, reporting_year CHAR(4), brand_mnno TEXT, jnghdqrtrs_mnno TEXT,
      brand_nm TEXT, corp_nm TEXT, induty_lclas_nm TEXT, induty_mlsfc_nm TEXT, is_visible TINYINT
    )`.execute(db);
    await sql`INSERT INTO franchise_brands VALUES
      (1, '2026', 'BRD_TEST', 'JNG_TEST', '표본 브랜드', NULL, '외식', '한식', 1)
    `.execute(db);
    const original = {
      jngBizCrtraYr: '2026', brandMnno: 'BRD_TEST', jnghdqrtrsMnno: 'JNG_TEST',
      brandNm: '표본 브랜드', indutyLclasNm: '외식', indutyMlsfcNm: '한식',
      jngAmtScopeVal: '2600~2900', eduAmtScopeVal: '비공개', assrncAmtScopeVal: null,
      etcAmtScopeVal: ' 확인 필요 ', smtnAmtScopeVal: '3100~3900', crrncyUnitCdNm: '(단위 :천원)',
    };
    let items = [original];
    const collector = { collect: async (dataset, query) => {
      assert.equal(dataset, 'brand-allotments');
      assert.equal(query.jngBizCrtraYr, '2026');
      assert.equal(query.brandMnno, 'BRD_TEST');
      return JSON.stringify({ resultCode: '00', totalCount: items.length, pageNo: 1, numOfRows: 1000, items });
    } };
    const repository = new FranchiseImportRepository({ db });
    const importer = new FranchiseImportService(collector, repository);
    const refresh = new FranchiseRefreshService({ db }, repository, importer);
    const read = async () => (await sql`SELECT jng_amt_scope_val, edu_amt_scope_val, assrnc_amt_scope_val,
      etc_amt_scope_val, smtn_amt_scope_val, crrncy_unit_cd_nm, CAST(updated_at AS CHAR) AS modified
      FROM franchise_brand_allotments`.execute(db)).rows[0];
    const run = () => importer.run('brand-allotments', '2026', ['BRD_TEST']);
    assert.equal((await run()).inserted, 1);
    const before = await read();
    assert.deepEqual(Object.values(before).slice(0, 6),
      ['2600~2900', '비공개', null, ' 확인 필요 ', '3100~3900', '(단위 :천원)']);
    const repeated = await run();
    assert.deepEqual([repeated.updated, repeated.unchanged], [0, 1]);
    assert.deepEqual(await read(), before);
    items = [{ ...original, jngAmtScopeVal: ' 2700~3100 ' }];
    assert.equal((await run()).updated, 1);
    const after = await read();
    assert.notEqual(after.modified, before.modified);
    assert.equal(after.jng_amt_scope_val, ' 2700~3100 ');
    items.push({ ...original, jnghdqrtrsMnno: 'JNG_OTHER' });
    assert.match((await run()).error, /브랜드·연도 중복/);
    assert.deepEqual(await read(), after);

    const status = async () => (await sql`SELECT requested_at IS NOT NULL AS pending,
      CAST(last_fetched_at AS CHAR) AS fetched
      FROM franchise_refresh_jobs WHERE dataset='brand-allotments'`.execute(db)).rows[0];
    assert.equal((await refresh.readVisibleDetail('1')).brandAllotments.crrncy_unit_cd_nm, '(단위 :천원)');
    assert.equal((await status()).pending, 0);
    await sql`UPDATE franchise_refresh_jobs SET last_fetched_at=UTC_TIMESTAMP(6)-INTERVAL 24 HOUR
      WHERE dataset='brand-allotments'`.execute(db);
    await refresh.readVisibleDetail('1');
    assert.equal((await status()).pending, 0); // 직전 중복 응답 실패의 대기 시간이 우선
    const olderFetch = (await status()).fetched;
    await sql`UPDATE franchise_refresh_jobs SET retry_after_at=NULL WHERE dataset='brand-allotments'`.execute(db);
    await Promise.all([refresh.readVisibleDetail('1'), refresh.readVisibleDetail('1')]);
    assert.equal((await status()).pending, 1);
    await sql`UPDATE franchise_refresh_jobs SET requested_at=NULL WHERE dataset<>'brand-allotments'`.execute(db);
    items = [items[0]];
    assert.equal((await refresh.workOne()).unchanged, 1);
    assert.notEqual((await status()).fetched, olderFetch);
    assert.deepEqual(await read(), after);
  });
});
