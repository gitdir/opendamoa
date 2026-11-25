const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Kysely, DummyDriver, MysqlAdapter, MysqlIntrospector, MysqlQueryCompiler } = require('kysely');
const { BusinessRepository } = require('../dist/businesses/business.repository.js');

test('public list selects a short description while detail selects the complete text', async () => {
  const queries = [];
  const parameters = [];
  class RecordingDriver extends DummyDriver {
    async acquireConnection() {
      return { executeQuery: async query => {
        queries.push(query.sql);
        parameters.push(query.parameters);
        return { rows: query.sql.includes('COUNT(*)') ? [{ total: 0 }] : [] };
      } };
    }
  }
  const driver = new RecordingDriver();
  const db = new Kysely({ dialect: {
    createAdapter: () => new MysqlAdapter(), createDriver: () => driver,
    createIntrospector: database => new MysqlIntrospector(database), createQueryCompiler: () => new MysqlQueryCompiler(),
  } });
  try {
    const repository = new BusinessRepository({ db }, {});
    await repository.list({ page: 1, pageSize: 12 });
    await repository.findByCode('AbC123Def456');
    assert.match(queries[1], /LEFT\(TRIM\(b\.description\), 180\) AS description/);
    assert.match(queries[1], /ORDER BY .* LIMIT \?/);
    assert.match(queries[2], /b\.name, b\.description, b\.service_regions/);
    assert.doesNotMatch(queries[2], /LEFT\(TRIM\(b\.description\)/);
    assert.doesNotMatch(queries[0], /JSON_CONTAINS/);
    await repository.list({ page: 1, pageSize: 12, region: '서울특별시', district: '중구' });
    for (const index of [3, 4]) {
      assert.match(queries[index], /AND \(b\.address LIKE \? ESCAPE '!' OR JSON_CONTAINS\(b\.service_regions, JSON_QUOTE\(\?\)\) = 1\)/);
      assert.ok(parameters[index].includes('서울특별시 중구%'));
      assert.ok(parameters[index].includes('전지역'));
    }
  } finally {
    await db.destroy();
  }
});
