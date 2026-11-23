const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ConfigService } = require('@nestjs/config');
const { NestFactory } = require('@nestjs/core');
const { Global, Module } = require('@nestjs/common');
const { FranchiseCollectionModule } = require('../dist/cron/franchise/franchise-collection.module.js');
const { FranchiseCollectorService } = require('../dist/cron/franchise/franchise-collector.service.js');
const { mapImportRow } = require('../dist/cron/franchise/persistence/import-records.js');
const { CollectionBudgetExhausted, PublicDataClient } = require('../dist/cron/franchise/public-data.client.js');

test('proposed brand identity uses exact management number and name', () => {
  const source = { jngBizCrtraYr: '2026', brandMnno: 'BRD_TEST', brandNm: 'Brand', jnghdqrtrsMnno: 'JNG_ONE',
    brno: null, crno: null, jnghdqrtrsRprsvNm: null, indutyLclasNm: null, indutyMlsfcNm: null,
    majrGdsNm: null, jngBizStrtDate: null, corpNm: null };
  const identity = changes => {
    const row = { ...source, ...changes };
    return mapImportRow('brands', row, 'jngBizCrtraYr', row.jngBizCrtraYr).key;
  };
  assert.equal(identity({ jnghdqrtrsMnno: 'JNG_TWO' }), identity({}));
  assert.equal(identity({ jngBizCrtraYr: '2025' }), identity({}));
  assert.notEqual(identity({ brandMnno: 'BRD_NEXT' }), identity({}));
  assert.notEqual(identity({ brandNm: 'brand' }), identity({}));
});

const key = 'fixture+public-data/key=';

test('detail request budget counts pages and failed attempts and prevents extra fetches', async t => {
  const client = new PublicDataClient(new ConfigService({ FRANCHISE_PUBLIC_DATA_SERVICE_KEY: key, FRANCHISE_PUBLIC_DATA_REQUEST_DELAY_MS: '1' }));
  const budget = client.limitRun(2, 1000);
  const fetch = t.mock.method(globalThis, 'fetch', async url => url.searchParams.get('pageNo') === '1'
    ? Response.json({ resultCode: '00' }) : new Response(null, { status: 503 }));
  const [first, second, third] = await Promise.allSettled(['1', '2', '3'].map(pageNo => client.get('fixture', {}, { pageNo })));
  assert.equal(first.status, 'fulfilled');
  for (const result of [second, third]) {
    assert.equal(result.status, 'rejected');
    assert.ok(result.reason instanceof CollectionBudgetExhausted);
    assert.equal(result.reason.reason, 'request limit');
  }
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal(budget.used(), 2);
  assert.equal(budget.exhausted(), true);
});

test('detail time budget cancels an in-flight request without retrying', async t => {
  const client = new PublicDataClient(new ConfigService({ FRANCHISE_PUBLIC_DATA_SERVICE_KEY: key }));
  const budget = client.limitRun(100, 25);
  const fetch = t.mock.method(globalThis, 'fetch', async (_url, { signal }) => {
    await require('node:timers/promises').setTimeout(1000, undefined, { signal });
  });
  await assert.rejects(client.get('fixture', {}, {}), { reason: 'time limit' });
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(budget.stopReason(), 'time limit');
});

test('shared client retries 429 with backoff and holds subsequent requests in sequence', async t => {
  const { collect } = await startCollector(t);
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push({ path: url.pathname, time: performance.now() });
    if (calls.length === 1) return new Response(null, { status: 429 });
    if (calls.length === 4) return new Response(null, { status: 403 });
    return Response.json({ resultCode: '00' });
  });
  await Promise.all([collect('startup-costs', {}), collect('stores', {})]);
  assert.equal(calls.length, 3);
  assert.equal(calls[0].path, calls[1].path);
  assert.notEqual(calls[1].path, calls[2].path);
  assert.ok(calls[1].time - calls[0].time >= 1900);
  assert.ok(calls[2].time - calls[1].time >= 450);
  await assert.rejects(collect('stores', {}), /403/);
  assert.equal(calls.length, 4);
});

async function startCollector(t) {
  const config = {
    FRANCHISE_PUBLIC_DATA_SERVICE_KEY: key,
  };
  class TestConfig {}
  Module({ providers: [{ provide: ConfigService, useValue: new ConfigService(config) }], exports: [ConfigService] })(TestConfig);
  Global()(TestConfig);
  class TestApp {}
  Module({ imports: [TestConfig, FranchiseCollectionModule] })(TestApp);
  const app = await NestFactory.createApplicationContext(TestApp, { logger: false });
  t.after(() => app.close());
  const collector = app.get(FranchiseCollectorService);
  return { config, collect: async (dataset, query = {}) => collector.collect(dataset, query) };
}

test('brand allotments collector sends the official endpoint and preserves raw ranges', async t => {
  const { collect } = await startCollector(t);
  const raw = '{"resultCode":"00","items":[{"jngAmtScopeVal":"2600~2900","crrncyUnitCdNm":"(단위 :천원)"}]}';
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url.pathname, '/1130000/FftcBrandFrcsAlotmInfo2_Service/getbrandFrcsbzmnAlotminfo');
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      brandMnno: 'BRD_TEST', jngBizCrtraYr: '2026', pageNo: '2', numOfRows: '7', resultType: 'json', serviceKey: key,
    });
    return new Response(raw);
  });
  await assert.rejects(collect('brand-allotments'), /brandMnno/);
  assert.equal(await collect('brand-allotments', { brandMnno: 'BRD_TEST', pageNo: '2', numOfRows: '7' }), raw);
});

test('all collectors send their documented parameters and return the original JSON', async t => {
  const { collect } = await startCollector(t);
  const raw = '{ "resultCode":"00", "items":[{"sourceId":9007199254740993,"bndCtGiveAmtCn":"월 ***"},{"bndCtGiveAmtCn":"비공개"}] }\n';
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);
    return new Response(raw);
  });
  for (const [route, operation, expected] of [
    ['brands', 'FftcBrandRlsInfo2_Service/getBrandinfo', { jngBizCrtraYr: '2026' }],
    ['headquarters?jnghdqrtrsMnno=JNG_000001', 'FftcJnghdqrtrsGnrlDtl3_Service/getjnghdqrtrsGnlinfo2',
      { jngBizCrtraYr: '2026', jnghdqrtrsMnno: 'JNG_000001' }],
    ['startup-costs', 'FftcBrandFntnStatsService/getBrandFntnStats', { yr: '2025' }],
    ['stores', 'FftcBrandFrcsStatsService/getBrandFrcsStats', { yr: '2025' }],
    ['stores?yr=2026&pageNo=2&numOfRows=5', 'FftcBrandFrcsStatsService/getBrandFrcsStats', { yr: '2026' }],
    ['operating-costs?brandMnno=BRD_20080100007',
      'FftcbrandfrcsbzmnbndctinfoService/getbrandFrcsBzmnBndctinfo', { jngBizCrtraYr: '2025', brandMnno: 'BRD_20080100007' }],
    ['operating-costs?brandMnno=BRD_20080100007&jngBizCrtraYr=2026',
      'FftcbrandfrcsbzmnbndctinfoService/getbrandFrcsBzmnBndctinfo', { jngBizCrtraYr: '2026', brandMnno: 'BRD_20080100007' }],
    ['startup-costs?yr=2024&pageNo=2&numOfRows=5&serviceKey=browser-value',
      'FftcBrandFntnStatsService/getBrandFntnStats', { yr: '2024' }],
  ]) {
    const [dataset, search] = route.split('?');
    assert.equal(await collect(dataset, Object.fromEntries(new URLSearchParams(search))), raw);
    const url = calls.pop();
    assert.equal(url.origin, 'https://apis.data.go.kr');
    assert.equal(url.pathname, `/1130000/${operation}`);
    const customPage = route.includes('pageNo=2');
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      ...expected, pageNo: customPage ? '2' : '1', numOfRows: customPage ? '5' : '10',
      resultType: 'json', serviceKey: key,
    });
  }
});

test('collectors reject invalid parameters and expose safe upstream errors', async t => {
  const { config, collect } = await startCollector(t);
  let upstreamCalls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    upstreamCalls++;
    return Response.json({ diagnostic: key });
  });
  for (const [dataset, query, field] of [
    ['headquarters', {}, 'jnghdqrtrsMnno'],
    ['operating-costs', {}, 'brandMnno'],
    ['startup-costs', { yr: '22' }, 'yr'],
    ['brands', { pageNo: '0' }, 'pageNo'],
    ['brands', { pageNo: ['1', '2'] }, 'pageNo'],
    ['brands', { numOfRows: '1001' }, 'numOfRows'],
  ]) {
    await assert.rejects(collect(dataset, query), error => error.getStatus() === 400 && error.message.includes(field));
  }
  assert.equal(upstreamCalls, 0);
  await assert.rejects(collect('startup-costs'), error => error.getStatus() === 502 && !error.message.includes(key));
  config.FRANCHISE_PUBLIC_DATA_SERVICE_KEY = ' ';
  await assert.rejects(collect('startup-costs'), error => error.getStatus() === 503 &&
    error.message === 'apps/api/.env에 FRANCHISE_PUBLIC_DATA_SERVICE_KEY 설정이 필요합니다.');
  assert.equal(upstreamCalls, 1);
});
