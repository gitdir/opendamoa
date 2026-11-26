const { test } = require('node:test');
const assert = require('node:assert/strict');
require('reflect-metadata');
const nodemailer = require('nodemailer');
const { EmailVerificationService, emailProofHash } = require('../dist/account/email-verification.service.js');
const { signupVerificationEmail } = require('../dist/account/signup-email-template.js');
const { AccountService } = require('../dist/account/account.service.js');
const { BusinessMembershipService } = require('../dist/management/business-membership.service.js');
const { EmailVerificationRepository } = require('../dist/account/email-verification.repository.js');
const { DatabaseService } = require('../dist/database/database.service.js');
const { AppModule } = require('../dist/app.module.js');
const { NestFactory } = require('@nestjs/core');
const { sql } = require('kysely');
const { access } = require('node:fs/promises');
const { join } = require('node:path');

test('인증 메일은 홈페이지 로고 URL과 HTML·텍스트 본문을 함께 제공한다', () => {
  const previous = process.env.PUBLIC_SITE_URL;
  process.env.PUBLIC_SITE_URL = 'https://example.test';
  try {
    const message = signupVerificationEmail('123456');
    assert.equal(message.logoUrl, 'https://example.test/opendamoa-logo.png');
    assert.match(message.subject, /오픈다모아.*이메일 인증번호 안내/);
    assert.match(message.html, /<table role="presentation"/);
    assert.match(message.html, /src="https:\/\/example\.test\/opendamoa-logo\.png"/);
    assert.match(message.html, /123456/);
    assert.match(message.text, /123456/);
    assert.match(message.text, /5분 이내/);
  } finally { if (previous === undefined) delete process.env.PUBLIC_SITE_URL; else process.env.PUBLIC_SITE_URL = previous; }
});

test('메일 설정이 없으면 인증 성공을 발급하지 않는다', async () => {
  const old = process.env.SMTP_HOST;
  delete process.env.SMTP_HOST;
  try { await assert.rejects(new EmailVerificationService({}).send('member@example.test', 'general', '127.0.0.1'), { status: 503 }); }
  finally { if (old === undefined) delete process.env.SMTP_HOST; else process.env.SMTP_HOST = old; }
});

test('Gmail 587은 STARTTLS와 인증서 검증을 강제한다', async () => {
  const keys = ['SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASSWORD','SMTP_FROM_EMAIL','SMTP_SECURE','SMTP_REQUIRE_TLS','EMAIL_VERIFICATION_SECRET'];
  const saved = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  const oldTransport = nodemailer.createTransport;
  let options;
  try {
    Object.assign(process.env, { SMTP_HOST:'smtp.gmail.com', SMTP_PORT:'587', SMTP_USER:'mock-user', SMTP_PASSWORD:'mock-password', SMTP_FROM_EMAIL:'mock@example.test', SMTP_SECURE:'false', SMTP_REQUIRE_TLS:'true', EMAIL_VERIFICATION_SECRET:'x'.repeat(48) });
    nodemailer.createTransport = value => { options = value; return { sendMail:async () => ({ accepted:['mock@example.test'] }) }; };
    const repository = { emailExists:async () => false, sendingLimits:async () => ({ row:null, ipCount:0 }), replace:async () => {}, sent:async () => {} };
    await new EmailVerificationService(repository).send('mock@example.test', 'business', '127.0.0.1');
    assert.equal(options.host, 'smtp.gmail.com');
    assert.equal(options.port, 587);
    assert.equal(options.secure, false);
    assert.equal(options.requireTLS, true);
    assert.equal(options.tls.rejectUnauthorized, true);
    process.env.SMTP_REQUIRE_TLS = 'false';
    await assert.rejects(new EmailVerificationService(repository).send('mock@example.test', 'business', '127.0.0.1'), { status:503 });
  } finally {
    nodemailer.createTransport = oldTransport;
    for (const k of keys) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
  }
});

test('6자리 코드를 실제 SMTP 호출에 전달하고 재발송과 제한을 적용한다', async () => {
  const keys = ['SMTP_HOST','SMTP_PORT','SMTP_USER','SMTP_PASSWORD','SMTP_FROM_EMAIL','SMTP_REQUIRE_TLS','EMAIL_VERIFICATION_SECRET'];
  const saved = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  const oldTransport = nodemailer.createTransport;
  let latestCode, sends = 0, state;
  const repository = {
    emailExists: async () => false,
    sendingLimits: async () => ({ row: state ? { ...state, secondsSinceSent:state.sentAt ? Math.floor((Date.now()-state.sentAt.getTime())/1000) : null, secondsSinceWindow:Math.floor((Date.now()-state.windowStartedAt.getTime())/1000) } : null, ipCount: 0 }),
    replace: async (email, purpose, tokenHash, codeHash, ipHash, count, windowStartedAt) => { state = { email, purpose, tokenHash, codeHash, ipHash, sendCount: count, windowStartedAt, expiresAt: new Date(Date.now()+300000), attemptCount:0, verifiedAt:null, consumedAt:null, sentAt:null }; },
    sent: async tokenHash => { assert.equal(tokenHash, state.tokenHash); state.sentAt = new Date(); },
    failed: async () => assert.fail('SMTP mock should accept'),
    verify: async (tokenHash, codeHash) => {
      if (tokenHash !== state.tokenHash || Date.now() >= state.expiresAt.getTime()) return 'expired';
      if (state.attemptCount >= 5) return 'limited';
      if (codeHash !== state.codeHash) { state.attemptCount++; return 'invalid'; }
      state.verifiedAt = new Date(); return 'ok';
    },
  };
  try {
    Object.assign(process.env, { SMTP_HOST:'127.0.0.1', SMTP_PORT:'2525', SMTP_USER:'test', SMTP_PASSWORD:'test', SMTP_FROM_EMAIL:'test@example.test', SMTP_REQUIRE_TLS:'false', EMAIL_VERIFICATION_SECRET:'x'.repeat(48) });
    nodemailer.createTransport = () => ({ sendMail: async mail => { sends++; latestCode = mail.text.match(/\b\d{6}\b/)[0]; assert.match(mail.text, /5분/); assert.match(mail.html, /이메일 인증번호 안내/); assert.match(mail.html, new RegExp(latestCode)); } });
    const service = new EmailVerificationService(repository);
    const first = await service.send(' Member@Example.test ', 'general', '127.0.0.1');
    assert.match(latestCode, /^\d{6}$/);
    assert.equal(state.email, 'member@example.test');
    assert.notEqual(state.codeHash, latestCode);
    assert.equal(state.tokenHash, emailProofHash(first.token));
    await assert.rejects(service.send('member@example.test', 'general', '127.0.0.1'), { status:429 });
    await assert.rejects(service.verify(first.token, '000000'), { status:400 });
    assert.deepEqual(await service.verify(first.token, latestCode), { verified:true });
    state.sentAt = new Date(Date.now()-61000);
    const second = await service.send('member@example.test', 'general', '127.0.0.1');
    assert.equal(sends, 2);
    await assert.rejects(service.verify(first.token, latestCode), { status:400 });
    assert.deepEqual(await service.verify(second.token, latestCode), { verified:true });
    state.attemptCount = 5;
    await assert.rejects(service.verify(second.token, latestCode), { status:429 });
    state.attemptCount = 0;
    state.expiresAt = new Date(Date.now()-1);
    await assert.rejects(service.verify(second.token, latestCode), { status:400 });
    repository.emailExists = async () => true;
    await assert.rejects(service.send('member@example.test', 'general', '127.0.0.1'), { status:409 });
  } finally {
    nodemailer.createTransport = oldTransport;
    for (const k of keys) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
  }
});

test('가입은 확인 비밀번호와 이메일 증명을 요구하고 사업자등록증은 필수다', async () => {
  const keys = ['GENERAL_SIGNUP_ENABLED','BUSINESS_SIGNUP_ENABLED','TERMS_POLICY_VERSION','PRIVACY_POLICY_VERSION','BUSINESS_PRIVACY_POLICY_VERSION','LEGAL_DOCUMENTS_PUBLISHED','BUSINESS_PRIVACY_DOCUMENT_PUBLISHED'];
  const saved = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  try {
    for (const k of keys) process.env[k] = 'true';
    const email = { requireToken: token => { if (!token) { const err = new Error('proof'); err.status = 400; throw err; } return 'proof-hash'; } };
    const account = new AccountService({ hasPublishedRequiredDocuments: async () => true, createUser: async () => assert.fail('no unverified user') }, email);
    const body = { loginId:'member123', password:'abcdefgh', confirmPassword:'abcdefgh', displayName:'회원', email:'member@example.test', termsAccepted:true, privacyAccepted:true };
    await assert.rejects(account.register(body), { status:400 });
    await assert.rejects(account.register({ ...body, confirmPassword:'different' }, 'token'), { status:400 });
    let created;
    const validAccount = new AccountService({ hasPublishedRequiredDocuments: async () => true, createUser: async (...args) => { created = args; return 'AbC123Def456'; } }, email);
    assert.deepEqual(await validAccount.register(body, 'token'), { userCode:'AbC123Def456' });
    assert.equal(created[1], 'member@example.test');
    assert.equal(created[5], 'proof-hash');
    const business = new BusinessMembershipService({ hasPublishedRequiredDocuments: async () => true, register:async () => assert.fail('certificate required') }, email);
    await assert.rejects(business.register({ ...body, businessName:'업체', registrationNumber:'1234567890', contactName:'담당자', contactPhone:'01012345678', termsAccepted:'true', privacyAccepted:'true', businessPrivacyAccepted:'true' }, undefined, 'token'), { status:400 });
    await assert.rejects(business.register({ ...body, businessName:'업체', registrationNumber:'1234567890', contactName:'담당자', contactPhone:'', termsAccepted:'true', privacyAccepted:'true', businessPrivacyAccepted:'true' }, undefined, 'token'), { status:400 });
  } finally { for (const k of keys) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } }
});

test('두 가입 유형은 중복 계정을 거절하고 사업자 가입 실패 시 등록증 파일을 정리한다', async () => {
  const keys = ['GENERAL_SIGNUP_ENABLED','BUSINESS_SIGNUP_ENABLED','TERMS_POLICY_VERSION','PRIVACY_POLICY_VERSION','BUSINESS_PRIVACY_POLICY_VERSION','LEGAL_DOCUMENTS_PUBLISHED','BUSINESS_PRIVACY_DOCUMENT_PUBLISHED'];
  const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  try {
    for (const key of keys) process.env[key] = 'true';
    const duplicate = { code:'ER_DUP_ENTRY' };
    const proof = { requireToken: () => 'proof-hash' };
    const account = new AccountService({ hasPublishedRequiredDocuments: async () => true, createUser: async () => { throw duplicate; } }, proof);
    const body = { loginId:'member123', password:'abcdefgh', confirmPassword:'abcdefgh', displayName:'회원', email:'member@example.test', termsAccepted:true, privacyAccepted:true };
    await assert.rejects(account.register(body, 'token'), { status:409 });
    let certificateKey;
    const business = new BusinessMembershipService({ hasPublishedRequiredDocuments: async () => true, register: async input => { certificateKey = input.certificateKey; throw duplicate; } }, proof);
    const businessBody = { ...body, businessName:'업체', registrationNumber:'1234567890', contactName:'담당자', contactPhone:'01012345678', termsAccepted:'true', privacyAccepted:'true', businessPrivacyAccepted:'true' };
    await assert.rejects(business.register(businessBody, { buffer:Buffer.from('%PDF-1.4\n%%EOF'), mimetype:'application/pdf', size:14, originalname:'certificate.pdf' }, 'token'), { status:409 });
    assert.match(certificateKey, /^[a-f0-9]{48}\.pdf$/);
    await assert.rejects(access(join(__dirname, '../private/certificates', certificateKey)), { code:'ENOENT' });
  } finally { for (const key of keys) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; } }
});

test('로컬 DB에서 이메일·가입 유형·만료·일회용 증명을 트랜잭션 안에서 검증한다', async () => {
  const app = await NestFactory.create(AppModule, { logger:false });
  try {
    await app.init();
    const database = app.get(DatabaseService);
    const repository = app.get(EmailVerificationRepository);
    const tokenHash = 'f'.repeat(64);
    const email = 'verification-rollback@example.invalid';
    const rollback = new Error('ROLLBACK_TEST_FIXTURE');
    await assert.rejects(database.db.transaction().execute(async trx => {
      await sql`INSERT INTO signup_email_verifications (email,purpose,token_hash,code_hash,ip_hash,expires_at,sent_at,window_started_at,verified_at) VALUES (${email},'general',${tokenHash},${'a'.repeat(64)},${'b'.repeat(64)},DATE_ADD(NOW(6),INTERVAL 5 MINUTE),NOW(6),NOW(6),NOW(6))`.execute(trx);
      assert.equal(await repository.consume(trx, tokenHash, email, 'business'), false);
      assert.equal(await repository.consume(trx, tokenHash, 'different@example.invalid', 'general'), false);
      assert.equal(await repository.consume(trx, tokenHash, email, 'general'), true);
      assert.equal(await repository.consume(trx, tokenHash, email, 'general'), false);
      throw rollback;
    }), error => error === rollback);
    assert.equal((await sql`SELECT 1 FROM signup_email_verifications WHERE token_hash=${tokenHash}`.execute(database.db)).rows.length, 0);
  } finally { await app.close(); }
});
