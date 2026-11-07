const { test } = require('node:test');
const assert = require('node:assert/strict');
const { AccountService } = require('../dist/account/account.service.js');
const { hashPassword, verifyPassword } = require('../dist/admin/auth/password.js');

test('회원 프로필에는 공개 가능한 필드만 포함한다', async () => {
  const service = new AccountService({ memberProfile: async idx => {
    assert.equal(idx, 7);
    return { loginId: 'member1', displayName: '회원', email: 'member@example.com', memberType: 'general', hasPassword: 1, passwordHash: 'private' };
  } });
  assert.deepEqual(await service.memberProfile(7), { loginId: 'member1', displayName: '회원', email: 'member@example.com', memberType: 'general', hasPassword: true });
});

test('프로필 수정은 세션 사용자에게만 적용하고 잘못된 값과 중복 이메일을 거절한다', async () => {
  let saved;
  const repository = {
    updateMemberProfile: async (idx, name, email) => { saved = { idx, name, email }; if (email === 'taken@example.com') throw { code: 'ER_DUP_ENTRY', sqlMessage: 'uq_users_email' }; },
    memberProfile: async () => ({ loginId: 'member1', displayName: saved.name, email: saved.email, memberType: 'general', hasPassword: 0 }),
  };
  const service = new AccountService(repository);
  assert.deepEqual(await service.updateMemberProfile(7, { displayName: ' 새 이름 ', email: ' New@Example.com ' }), { loginId: 'member1', displayName: '새 이름', email: 'new@example.com', memberType: 'general', hasPassword: false });
  assert.equal(saved.idx, 7);
  await assert.rejects(service.updateMemberProfile(7, { displayName: '', email: 'bad' }), { status: 400 });
  await assert.rejects(service.updateMemberProfile(7, { displayName: '회원', email: 'taken@example.com' }), { status: 409 });
});

test('비밀번호 변경은 현재 비밀번호를 확인하고 8~20자 정책과 동시 수정을 검사한다', async () => {
  let oldHash = await hashPassword('existing123');
  const service = new AccountService({
    memberPasswordHash: async () => oldHash,
    replaceMemberPassword: async (idx, expected, next) => { assert.equal(idx, 7); assert.equal(expected, oldHash); assert.equal(await verifyPassword('abcdefgh', next), true); oldHash = next; return true; },
  });
  await assert.rejects(service.changeMemberPassword(7, { currentPassword: 'existing123', newPassword: '1234567', confirmPassword: '1234567' }), { status: 400 });
  await assert.rejects(service.changeMemberPassword(7, { currentPassword: 'wrong', newPassword: 'abcdefgh', confirmPassword: 'abcdefgh' }), { status: 401 });
  assert.deepEqual(await service.changeMemberPassword(7, { currentPassword: 'existing123', newPassword: 'abcdefgh', confirmPassword: 'abcdefgh' }), { status: 'updated' });
  await assert.rejects(new AccountService({ memberPasswordHash: async () => null }).changeMemberPassword(7, { currentPassword: 'x', newPassword: 'abcdefgh', confirmPassword: 'abcdefgh' }), { status: 400 });
});
