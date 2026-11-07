const { test } = require('node:test');
const assert = require('node:assert/strict');
const { AccountService } = require('../dist/account/account.service.js');
const { SocialService } = require('../dist/account/social.service.js');
const { BusinessMembershipService } = require('../dist/management/business-membership.service.js');
const { ManagementService } = require('../dist/management/management.service.js');
const { hashPassword } = require('../dist/admin/auth/password.js');
const { readFile, unlink } = require('node:fs/promises');
const { join } = require('node:path');

test('회원 유형은 로그인 탭과 서버에서 일치해야 한다', async () => {
  const passwordHash = await hashPassword('abcdefgh');
  let sessions = 0;
  const accounts = new AccountService({ findByLoginId: async () => ({ idx: 3, userCode: 'AbC123Def456', loginId: 'company1', displayName: '업체', passwordHash, roleCode: 'user', memberType: 'business', statusCode: 'active' }), createSession: async () => { sessions++; } });
  await assert.rejects(accounts.login('company1', 'abcdefgh', 'general'), { status: 401 });
  await assert.rejects(accounts.login('company1', 'abcdefgh', 'bogus'), { status: 401 });
  assert.equal(sessions, 0);
  assert.equal((await accounts.login('company1', 'abcdefgh', 'business')).account.memberType, 'business');
  assert.equal(sessions, 1);
});

test('일반 가입 API로 사업자 유형을 선택할 수 없다', async () => {
  await assert.rejects(new AccountService({}).register({ memberType: 'business' }), { status: 400 });
});

test('이미 연결된 사업자 계정은 소셜 로그인할 수 없다', async () => {
  const social = new SocialService({ findLinked: async () => ({ idx: 3, roleCode: 'user', memberType: 'business', statusCode: 'active' }), createLinkedSession: async () => assert.fail('business session') }, { verifyCode: async () => ({ provider:'kakao', providerUserId:'123' }) });
  await assert.rejects(social.finishOAuth('kakao','code','state'), { status: 401 });
});

test('사업자 정보 고지가 준비되기 전에는 신청 파일과 계정을 저장하지 않는다', async () => {
  const before = process.env.BUSINESS_SIGNUP_ENABLED;
  delete process.env.BUSINESS_SIGNUP_ENABLED;
  try { await assert.rejects(new BusinessMembershipService({ register: async () => assert.fail('write') }).register({}, undefined), { status: 503 }); }
  finally { if (before === undefined) delete process.env.BUSINESS_SIGNUP_ENABLED; else process.env.BUSINESS_SIGNUP_ENABLED = before; }
});

test('등록증은 선언 MIME과 실제 파일 서명이 일치해야 한다', async () => {
  const keys = ['BUSINESS_SIGNUP_ENABLED','TERMS_POLICY_VERSION','PRIVACY_POLICY_VERSION','BUSINESS_PRIVACY_POLICY_VERSION'];
  const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  try {
    for (const key of keys) process.env[key] = 'true';
    const service = new BusinessMembershipService({ register: async () => assert.fail('invalid file saved') });
    const body = { loginId:'company1', password:'abcdefgh', confirmPassword:'abcdefgh', displayName:'담당자', email:'business@example.test', businessName:'업체', registrationNumber:'1234567890', contactName:'담당자', contactPhone:'010-1234-5678', termsAccepted:'true', privacyAccepted:'true', businessPrivacyAccepted:'true' };
    await assert.rejects(service.register(body, { buffer:Buffer.from('not a PDF'), mimetype:'application/pdf', size:9, originalname:'certificate.pdf' }), { status:400 });
  } finally { for (const key of keys) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; } }
});

test('유효한 등록증은 비공개 디렉터리에 보관하고 세션 발급값은 응답 계정과 분리한다', async () => {
  const keys = ['BUSINESS_SIGNUP_ENABLED','TERMS_POLICY_VERSION','PRIVACY_POLICY_VERSION','BUSINESS_PRIVACY_POLICY_VERSION'];
  const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  let storageKey;
  try {
    for (const key of keys) process.env[key] = 'true';
    const file = Buffer.from('%PDF-1.4\n%%EOF');
    const service = new BusinessMembershipService({ register: async (input, hash, _expires, proof) => { storageKey = input.certificateKey; assert.equal(input.registrationNumber, '1234567890'); assert.equal(hash.length, 64); assert.equal(proof, 'proof-hash'); return { userCode:'AbC123Def456', statusCode:'pending' }; }, detail: async () => ({ userIdx:7, certificateKey:storageKey }) }, { requireToken: token => token ? 'proof-hash' : (() => { throw new Error('missing proof'); })() });
    const body = { loginId:'company1', password:'abcdefgh', confirmPassword:'abcdefgh', displayName:'담당자', email:'business@example.test', businessName:'업체', registrationNumber:'123-45-67890', contactName:'담당자', contactPhone:'010-1234-5678', termsAccepted:'true', privacyAccepted:'true', businessPrivacyAccepted:'true' };
    const result = await service.register(body, { buffer:file, mimetype:'application/pdf', size:file.length, originalname:'../../unsafe.pdf' }, 'b'.repeat(43));
    assert.equal(result.statusCode, 'pending'); assert.equal(result.token.length, 43);
    assert.match(storageKey, /^[a-f0-9]{48}\.pdf$/);
    assert.deepEqual(await readFile(join(__dirname,'../private/certificates',storageKey)), file);
    assert.deepEqual((await service.certificate(1,7)).bytes, file);
    await assert.rejects(service.certificate(1,8), { status:403 });
  } finally {
    if (storageKey) await unlink(join(__dirname,'../private/certificates',storageKey)).catch(() => undefined);
    for (const key of keys) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
  }
});

test('관리자 승인에는 연결할 업체나 신규 카테고리가 필요하고 중복 심사는 거절한다', async () => {
  const service = new BusinessMembershipService({ review: async () => 'reviewed' });
  await assert.rejects(service.review(1,'AbC123Def456',{ decision:'approve' }), { status:400 });
  await assert.rejects(service.review(1,'AbC123Def456',{ decision:'reject' }), { status:400 });
  await assert.rejects(service.review(1,'AbC123Def456',{ decision:'approve', businessIdx:3 }), { status:409 });
});

test('일반회원에 신규 업체 관리 연결을 부여하지 않는다', async () => {
  const service = new ManagementService({ businessExists: async () => true, userByCode: async () => ({ idx:3, statusCode:'active', memberType:'general' }), linkManager: async () => assert.fail('link') });
  await assert.rejects(service.linkManager(1,'AbC123Def456'), { status:404 });
});
