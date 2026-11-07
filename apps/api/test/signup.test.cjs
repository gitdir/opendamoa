const { test } = require('node:test');
const assert = require('node:assert/strict');
const { AccountService } = require('../dist/account/account.service.js');
const { isValidNewPassword } = require('../dist/admin/auth/password.js');

test('회원 아이디 중복확인은 서버의 아이디 규칙과 저장된 값을 사용한다', async () => {
  const service = new AccountService({ loginIdExists: async id => id === 'taken_user' });
  assert.deepEqual(await service.loginIdAvailability('NEW_USER'), { available: true });
  assert.deepEqual(await service.loginIdAvailability('taken_user'), { available: false });
  await assert.rejects(service.loginIdAvailability('3bad'), { status: 400 });
  await assert.rejects(service.loginIdAvailability('a'.repeat(41)), { status: 400 });
});

test('신규 비밀번호 경계값은 8–20자이다', () => {
  for (const [length, valid] of [[7, false], [8, true], [20, true], [21, false]]) {
    assert.equal(isValidNewPassword('x'.repeat(length)), valid);
  }
});
