const assert = require('node:assert/strict');
const { test } = require('node:test');
const { RecoveryService } = require('../dist/account/recovery.service.js');

process.env.EMAIL_VERIFICATION_SECRET = 'local-test-only-recovery-secret-123456789';

test('비밀번호 재설정은 비밀번호 규칙과 일회성 토큰 소비를 확인한다', async () => {
  let consumed = false;
  const service = new RecoveryService({ consumeReset: async () => { if (consumed) return false; consumed = true; return true; } });
  const token = 'a'.repeat(43);
  await assert.rejects(service.reset(token, 'short', 'short'));
  await assert.rejects(service.reset(token, 'validpass123', 'different'));
  assert.deepEqual(await service.reset(token, 'validpass123', 'validpass123'), { reset:true });
  await assert.rejects(service.reset(token, 'validpass123', 'validpass123'));
});

test('아이디 조회는 인증번호를 확인하고 결과를 가린다', async () => {
  const service = new RecoveryService({ verifyId: async (_email, hash) => hash.length === 64 ? 'store123' : null });
  assert.deepEqual(await service.verifyId('store@example.com', '123456'), { loginId:'st*****3' });
  await assert.rejects(service.verifyId('store@example.com', '12345'));
});

test('비밀번호 요청은 계정 유무를 같은 응답으로 처리하고 일치 계정에만 메일을 보낸다', async () => {
  let user = null;
  let sent = 0;
  let savedHash = '';
  let resetText = '';
  const repository = {
    limited: async () => false,
    findMember: async () => user,
    replace: async (_email, _purpose, _idx, hash) => { savedHash = hash; },
    sent: async () => {},
  };
  const service = new RecoveryService(repository);
  service.mail = async (_to, _subject, text) => { sent++; resetText = text; };
  const unknown = await service.requestPassword('store1', 'store@example.com', '127.0.0.1');
  assert.equal(sent, 0);
  user = { idx:1, loginId:'store1' };
  const known = await service.requestPassword('store1', 'store@example.com', '127.0.0.1');
  assert.deepEqual(known, unknown);
  assert.equal(sent, 1);
  assert.match(savedHash, /^[a-f0-9]{64}$/);
  assert.match(resetText, /\/account-recovery\/reset#[A-Za-z0-9_-]{43}/);
});
