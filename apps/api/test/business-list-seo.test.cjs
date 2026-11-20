const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Kysely, DummyDriver, MysqlAdapter, MysqlIntrospector, MysqlQueryCompiler } = require('kysely');
const { BusinessRepository } = require('../dist/businesses/business.repository.js');

test('public list selects a short description while detail selects the complete text', async () => {
  const queries = [];
  class RecordingDriver extends DummyDriver {
    async acquireConnection() {
      return { executeQuery: async query => {
        queries.push(query.sql);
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
  } finally {
    await db.destroy();
  }
});
