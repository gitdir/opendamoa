const { test } = require('node:test');
const assert = require('node:assert/strict');
const { BadRequestException, NotFoundException } = require('@nestjs/common');
const { Kysely, MysqlDialect } = require('kysely');
const { createPool } = require('mysql2');
const { BusinessService } = require('../dist/businesses/business.service.js');
const { BusinessRepository, PUBLIC_BUSINESS_CONDITION } = require('../dist/businesses/business.repository.js');
const { CategoryService } = require('../dist/categories/category.service.js');

test('public visibility condition requires approval and publication', () => {
  const db = new Kysely({ dialect: new MysqlDialect({ pool: createPool({}) }) });
  const compiled = PUBLIC_BUSINESS_CONDITION.compile(db);
  assert.match(compiled.sql, /approval_status = 'approved'/);
  assert.match(compiled.sql, /publication_status = 'published'/);
  db.destroy();
});

test('repository search uses parameterized name, description, location, and service filters', () => {
  const db = new Kysely({ dialect: new MysqlDialect({ pool: createPool({}) }) });
  const repository = new BusinessRepository({ db });
  const compiled = repository.conditions({ keyword: '간판', category: 'signs', region: '전북', district: '전주시', page: 1, pageSize: 12 }).compile(db);
  for (const field of ['b.name', 'b.description', 'b.address', 'b.address_detail', 'bs.name', 'c.code']) assert.ok(compiled.sql.includes(field));
  assert.ok(compiled.parameters.includes('%간판%'));
  assert.ok(compiled.parameters.includes('signs'));
  assert.ok(!compiled.sql.includes('간판'));
  db.destroy();
});

test('business list validates pagination and passes filters', async () => {
  let received;
  const service = new BusinessService({
    list: async filters => { received = filters; return { rows: [], total: 0 }; },
    enrich: async () => [],
  });
  assert.deepEqual(await service.list({ category: 'signs', region: '전북', district: '전주시', page: '2', pageSize: '50' }), {
    items: [], pagination: { page: 2, pageSize: 50, total: 0, totalPages: 0 },
  });
  assert.equal(received.category, 'signs');
  assert.equal(received.region, '전북');
  assert.equal(received.district, '전주시');
  await assert.rejects(service.list({ pageSize: '51' }), BadRequestException);
  await assert.rejects(service.list({ page: '0' }), BadRequestException);
  await assert.rejects(service.list({ district: '전주시' }), BadRequestException);
  await assert.rejects(service.list({ page: ['1', '2'] }), BadRequestException);
});

test('search trims keyword and returns empty results', async () => {
  let received;
  const service = new BusinessService({ list: async filters => { received = filters; return { rows: [], total: 0 }; }, enrich: async () => [] });
  const result = await service.list({ q: '  간판  ' }, true);
  assert.equal(received.keyword, '간판');
  assert.deepEqual(result.items, []);
  await assert.rejects(service.list({ q: '   ' }, true), BadRequestException);
  await assert.rejects(service.list({ q: 'x'.repeat(101) }, true), BadRequestException);
});

test('sign production types use parameterized OR conditions before pagination', async () => {
  const db = new Kysely({ dialect: new MysqlDialect({ pool: createPool({}) }) });
  const repository = new BusinessRepository({ db });
  const compiled = repository.conditions({ legacySign: true, productionTypes: ['현수막', 'LED간판'], region: '서울', page: 2, pageSize: 12 }).compile(db);
  assert.match(compiled.sql, /business_services bs/);
  assert.match(compiled.sql, / OR /);
  assert.ok(compiled.parameters.includes('%현수막%'));
  assert.ok(compiled.parameters.includes('%LED간판%'));
  assert.ok(!compiled.sql.includes('현수막'));
  const service = new BusinessService({ list: async filters => { assert.deepEqual(filters.productionTypes, ['현수막', 'LED간판']); return { rows: [], total: 0 }; }, enrich: async () => [] });
  await service.list({ legacySign: 'true', type: ['현수막', 'LED간판'] });
  await assert.rejects(service.list({ legacySign: 'true', type: '없는종류' }), BadRequestException);
  await assert.rejects(service.list({ type: '현수막' }), BadRequestException);
  db.destroy();
});

test('detail uses public code and missing business returns 404', async () => {
  let lookedUp;
  const service = new BusinessService({ findByCode: async code => { lookedUp = code; return null; } });
  await assert.rejects(service.detail('AbC123Def456'), NotFoundException);
  assert.equal(lookedUp, 'AbC123Def456');
  await assert.rejects(service.detail('123'), NotFoundException);
});

test('public detail response excludes internal business and user identifiers', async () => {
  const service = new BusinessService({
    findByCode: async () => ({ idx: 42, businessCode: 'AbC123Def456' }),
    enrich: async () => [{ businessCode: 'AbC123Def456', name: '업체', services: [], categories: [], representativeImage: null }],
  });
  const result = await service.detail('AbC123Def456');
  assert.equal(result.businessCode, 'AbC123Def456');
  assert.equal('idx' in result, false);
  assert.equal('userIdx' in result, false);
});

test('categories preserve repository hierarchy and ordering', async () => {
  const ordered = [{ idx: 1, parentIdx: null, code: 'signs', name: '간판', displayOrder: 0 }, { idx: 2, parentIdx: 1, code: 'led', name: 'LED', displayOrder: 1 }];
  const service = new CategoryService({ list: async () => ordered });
  assert.deepEqual(await service.list(), ordered);
});
