const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Kysely, MysqlDialect } = require('kysely');
const { createPool } = require('mysql2');
const { publicListOrder } = require('../dist/businesses/public-list-order.js');

test('business order keeps paid/date priority and checks only the displayed first image before daily random and pagination', async () => {
  const db = new Kysely({ dialect: new MysqlDialect({ pool: createPool({}) }) });
  try {
    const { sql, parameters } = publicListOrder('business', '2026-11-21').compile(db);
    const imagePosition = sql.indexOf('REGEXP');
    assert.ok(sql.indexOf('b.paid_until > UTC_TIMESTAMP(6)') < sql.indexOf('DATE(b.paid_until'));
    assert.ok(sql.indexOf('DATE(b.paid_until') < imagePosition);
    assert.ok(imagePosition < sql.indexOf('CRC32('));
    assert.ok(sql.indexOf('CRC32(') < sql.lastIndexOf('`b`.`idx` ASC'));
    assert.match(sql, /COALESCE\(LOWER\(/);
    assert.match(sql, /COLLATE utf8mb4_bin\) REGEXP/);
    assert.doesNotMatch(sql, /REGEXP_LIKE/);
    assert.match(sql, /SELECT bi\.image_url FROM business_images bi WHERE bi\.business_idx = b\.idx ORDER BY CASE WHEN bi\.image_role = 'representative' THEN 0 ELSE 1 END, bi\.display_order, bi\.idx LIMIT 1/);
    assert.equal(parameters.filter(value => value === '2026-11-21').length, 1);
    const repeated = publicListOrder('business', '2026-11-21').compile(db);
    assert.equal(repeated.sql, sql);
    assert.deepEqual(repeated.parameters, parameters);
    assert.notDeepEqual(publicListOrder('business', '2026-11-22').compile(db).parameters, parameters);

    const [legacyPattern, imagePattern] = parameters.filter(value => typeof value === 'string' && value.startsWith('^/'));
    const accepts = url => new RegExp(legacyPattern, 'i').test(url ?? '') || new RegExp(imagePattern).test(url ?? '');
    const valid = `/business-images/${'a'.repeat(64)}.jpg`;
    assert.ok(accepts(valid));
    assert.ok(accepts(`/uploads/legacy/signshops/sign/${'A'.repeat(64)}.WEBP`));
    for (const invalid of [null, '', '/business-images/no-image.jpg', 'https://example.com/image.jpg', `/business-images/${'A'.repeat(64)}.jpg`]) assert.equal(accepts(invalid), false);

    // 이미지 선택과 정렬 기준이 같아야 첫 이미지가 잘못된 업체를 앞세우지 않는다.
    const imageRows = [
      { role: 'representative', order: 1, idx: 3, url: '/invalid.jpg' },
      { role: 'gallery', order: 0, idx: 2, url: valid },
    ];
    imageRows.sort((a, b) => Number(b.role === 'representative') - Number(a.role === 'representative') || a.order - b.order || a.idx - b.idx);
    assert.equal(accepts(imageRows[0].url), false);
  } finally {
    await db.destroy();
  }
});

test('portfolio order is unchanged by business image priority', async () => {
  const db = new Kysely({ dialect: new MysqlDialect({ pool: createPool({}) }) });
  try {
    const { sql } = publicListOrder('portfolio', '2026-11-21').compile(db);
    assert.doesNotMatch(sql, /business_images|REGEXP_LIKE/);
    assert.match(sql, /CRC32/);
  } finally {
    await db.destroy();
  }
});
