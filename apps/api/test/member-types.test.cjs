const { test } = require('node:test');
const assert = require('node:assert/strict');
const { AccountService } = require('../dist/account/account.service.js');
const { AccountController } = require('../dist/account/account.controller.js');
const { AuthService, SESSION_COOKIE } = require('../dist/admin/auth/auth.service.js');
const { SocialService } = require('../dist/account/social.service.js');
const { BusinessMembershipService } = require('../dist/management/business-membership.service.js');
const { ManagementService } = require('../dist/management/management.service.js');
const { hashPassword } = require('../dist/admin/auth/password.js');
const { readFile, unlink } = require('node:fs/promises');
const { join } = require('node:path');

test('관리자는 두 회원 로그인 탭에서 같은 관리자 세션으로 인증된다', async () => {
  const password = 'admin-fixture-password';
  const admin = { idx: 7, loginId: 'admin_fixture', roleCode: 'admin', statusCode: 'active', passwordHash: await hashPassword(password) };
  const sessions = new Set();
  const repository = { findByLoginId: async () => admin, createSession: async (_idx, hash) => sessions.add(hash),
    findSession: async hash => sessions.has(hash) ? admin : null };
  const auth = new AuthService(repository);
  const controller = new AccountController(new AccountService(repository, undefined, auth));
  const req = { method: 'POST', headers: { origin: process.env.WEB_ORIGIN ?? 'http://localhost:81' } };
  for (const memberType of ['general', 'business']) {
    let token;
    const result = await controller.login(req, { loginId: admin.loginId, password, memberType }, {
      cookie: (name, value, options) => { assert.equal(name, SESSION_COOKIE); assert.equal(options.httpOnly, true); token = value; },
      clearCookie: () => {},
    });
    assert.equal(result.roleCode, 'admin');
    assert.equal(result.memberType, null);
    assert.equal((await auth.current(token)).loginId, admin.loginId);
  }
  assert.equal(sessions.size, 2);
});

test('회원 유형은 로그인 탭과 서버에서 일치해야 한다', async () => {
  const passwordHash = await hashPassword('abcdefgh');
  let sessions = 0;
  const accounts = new AccountService({ findByLoginId: async () => ({ idx: 3, userCode: 'AbC123Def456', loginId: 'company1', displayName: '업체', passwordHash, roleCode: 'user', memberType: 'business', statusCode: 'active' }), businessApprovalStatus: async () => 'approved', createSession: async () => { sessions++; } });
  await assert.rejects(accounts.login('company1', 'abcdefgh', 'general'), { status: 401 });
  await assert.rejects(accounts.login('company1', 'abcdefgh', 'bogus'), { status: 401 });
  assert.equal(sessions, 0);
  assert.equal((await accounts.login('company1', 'abcdefgh', 'business')).account.memberType, 'business');
  assert.equal(sessions, 1);
});

test('사업자 로그인은 승인 후 허용하고 이전 미승인 세션도 거부한다', async () => {
  const passwordHash = await hashPassword('abcdefgh');
  for (const [approval, statusCode, message] of [
    ['pending', 'active', '사업자회원 승인 심사 중입니다. 승인 완료 후 로그인할 수 있습니다.'],
    ['rejected', 'active', '사업자회원 가입 신청이 반려되었습니다. 자세한 내용은 관리자에게 문의해 주세요.'],
    ['approved', 'suspended', '이용이 제한된 계정입니다. 관리자에게 문의해 주세요.'],
  ]) {
    const row = { idx: 3, userCode: 'AbC123Def456', loginId: 'company1', displayName: '업체', passwordHash, roleCode: 'user', memberType: 'business', statusCode };
    const service = new AccountService({ findByLoginId: async () => row, findSession: async () => row, businessApprovalStatus: async () => approval, createSession: async () => assert.fail('session created') });
    await assert.rejects(service.login('company1', 'abcdefgh', 'business'), error => error.status === 401 && error.message === message);
    await assert.rejects(service.current('a'.repeat(43)), { status: 401 });
  }
  const approved = { idx: 3, userCode: 'AbC123Def456', loginId: 'company1', displayName: '업체', passwordHash, roleCode: 'user', memberType: 'business', statusCode: 'active' };
  const service = new AccountService({ findByLoginId: async () => approved, findSession: async () => approved, businessApprovalStatus: async () => 'approved', createSession: async () => undefined });
  assert.equal((await service.login('company1', 'abcdefgh', 'business')).account.memberType, 'business');
  assert.equal((await service.current('a'.repeat(43))).memberType, 'business');
});

test('관리자 승인 후 사업자 로그인이 가능해지고 일반회원 로그인은 유지된다', async () => {
  const passwordHash = await hashPassword('abcdefgh');
  let approval = 'pending';
  const business = { idx: 3, userCode: 'AbC123Def456', loginId: 'company1', displayName: '업체', passwordHash, roleCode: 'user', memberType: 'business', statusCode: 'active' };
  const businessAccount = new AccountService({ findByLoginId: async () => business, businessApprovalStatus: async () => approval, createSession: async () => undefined });
  await assert.rejects(businessAccount.login('company1', 'abcdefgh', 'business'), { status: 401 });
  approval = 'approved';
  assert.equal((await businessAccount.login('company1', 'abcdefgh', 'business')).account.memberType, 'business');
  const general = new AccountService({ findByLoginId: async () => ({ ...business, memberType: 'general' }), createSession: async () => undefined, businessApprovalStatus: async () => assert.fail('general approval check') });
  assert.equal((await general.login('company1', 'abcdefgh', 'general')).account.memberType, 'general');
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
  const keys = ['BUSINESS_SIGNUP_ENABLED','TERMS_POLICY_VERSION','PRIVACY_POLICY_VERSION','BUSINESS_PRIVACY_POLICY_VERSION','LEGAL_DOCUMENTS_PUBLISHED','BUSINESS_PRIVACY_DOCUMENT_PUBLISHED'];
  const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  try {
    for (const key of keys) process.env[key] = 'true';
    const service = new BusinessMembershipService({ register: async () => assert.fail('invalid file saved') });
    const body = { loginId:'company1', password:'abcdefgh', confirmPassword:'abcdefgh', displayName:'담당자', email:'business@example.test', businessName:'업체', registrationNumber:'1234567890', contactName:'담당자', contactPhone:'010-1234-5678', termsAccepted:'true', privacyAccepted:'true', businessPrivacyAccepted:'true' };
    await assert.rejects(service.register(body, { buffer:Buffer.from('not a PDF'), mimetype:'application/pdf', size:9, originalname:'certificate.pdf' }), { status:400 });
  } finally { for (const key of keys) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; } }
});

test('유효한 등록증은 비공개 디렉터리에 보관하고 가입 세션은 발급하지 않는다', async () => {
  const keys = ['BUSINESS_SIGNUP_ENABLED','TERMS_POLICY_VERSION','PRIVACY_POLICY_VERSION','BUSINESS_PRIVACY_POLICY_VERSION','LEGAL_DOCUMENTS_PUBLISHED','BUSINESS_PRIVACY_DOCUMENT_PUBLISHED'];
  const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  let storageKey;
  try {
    for (const key of keys) process.env[key] = 'true';
    const file = Buffer.from('%PDF-1.4\n%%EOF');
    const service = new BusinessMembershipService({ register: async (input, proof) => { storageKey = input.certificateKey; assert.equal(input.registrationNumber, '1234567890'); assert.equal(proof, 'proof-hash'); return { userCode:'AbC123Def456', statusCode:'pending' }; }, detail: async () => ({ userIdx:7, certificateKey:storageKey }) }, { requireToken: token => token ? 'proof-hash' : (() => { throw new Error('missing proof'); })() });
    const body = { loginId:'company1', password:'abcdefgh', confirmPassword:'abcdefgh', displayName:'담당자', email:'business@example.test', businessName:'업체', registrationNumber:'123-45-67890', contactName:'담당자', contactPhone:'010-1234-5678', termsAccepted:'true', privacyAccepted:'true', businessPrivacyAccepted:'true' };
    const result = await service.register(body, { buffer:file, mimetype:'application/pdf', size:file.length, originalname:'../../unsafe.pdf' }, 'b'.repeat(43));
    assert.equal(result.statusCode, 'pending'); assert.equal(result.token, undefined);
    assert.match(storageKey, /^[a-f0-9]{48}\.pdf$/);
    assert.deepEqual(await readFile(join(__dirname,'../private/certificates',storageKey)), file);
    assert.deepEqual((await service.certificate(1,7)).bytes, file);
    await assert.rejects(service.certificate(1,8), { status:403 });
  } finally {
    if (storageKey) await unlink(join(__dirname,'../private/certificates',storageKey)).catch(() => undefined);
    for (const key of keys) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; }
  }
});

test('관리자 승인은 업체 연결 없이 가능하고 중복 심사는 거절한다', async () => {
  let received;
  const service = new BusinessMembershipService({ review: async (_idx, _reviewer, input) => { received = input; return 'approved'; } });
  await service.review(1,'AbC123Def456',{ decision:'approve' });
  assert.deepEqual(received, { decision:'approve', reason:'' });
  await assert.rejects(service.review(1,'AbC123Def456',{ decision:'reject' }), { status:400 });
  const reviewed = new BusinessMembershipService({ review: async () => 'reviewed' });
  await assert.rejects(reviewed.review(1,'AbC123Def456',{ decision:'approve' }), { status:409 });
});

test('일반회원에 신규 업체 관리 연결을 부여하지 않는다', async () => {
  const service = new ManagementService({ businessExists: async () => true, userByCode: async () => ({ idx:3, statusCode:'active', memberType:'general' }), linkManager: async () => assert.fail('link') });
  await assert.rejects(service.linkManager(1,'AbC123Def456'), { status:404 });
});
