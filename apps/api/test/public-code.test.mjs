import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWithPublicCode, generatePublicCode } from '../src/public-code/public-code.ts';

test('codes are 12 Base62 characters', () => {
  for (let index = 0; index < 100; index++) assert.match(generatePublicCode(), /^[A-Za-z0-9]{12}$/);
});

test('retries only the relevant unique-index collision', async () => {
  let attempts = 0;
  const result = await createWithPublicCode('uq_users_user_code', async code => {
    attempts++;
    if (attempts === 1) throw { code: 'ER_DUP_ENTRY', errno: 1062, sqlMessage: "Duplicate entry for key 'uq_users_user_code'" };
    return code;
  }, () => 'Aa0123456789');
  assert.equal(result, 'Aa0123456789');
  assert.equal(attempts, 2);
  await assert.rejects(createWithPublicCode('uq_users_user_code', async () => { throw { code: 'ER_DUP_ENTRY', errno: 1062, sqlMessage: "Duplicate entry for key 'uq_users_email'" }; }), error => error.code === 'ER_DUP_ENTRY');
});

test('stops after ten relevant collisions', async () => {
  let attempts = 0;
  await assert.rejects(createWithPublicCode('uq_businesses_business_code', async () => {
    attempts++;
    throw { code: 'ER_DUP_ENTRY', errno: 1062, sqlMessage: "Duplicate entry for key 'uq_businesses_business_code'" };
  }), /retry limit/);
  assert.equal(attempts, 10);
});
