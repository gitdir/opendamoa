const test = require('node:test');
const assert = require('node:assert/strict');
const { BusinessMembershipService } = require('../dist/management/business-membership.service.js');
const { businessApprovalEmail, signupVerificationEmail } = require('../dist/account/signup-email-template.js');
const { EmailVerificationService } = require('../dist/account/email-verification.service.js');
const nodemailer = require('nodemailer');

test('approval template reuses site logo and business login URL', () => {
  const previous = process.env.PUBLIC_SITE_URL;
  process.env.PUBLIC_SITE_URL = 'https://opendamoa.example';
  try {
    const mail = businessApprovalEmail();
    assert.equal(mail.subject, '[오픈다모아] 사업자회원 승인이 완료되었습니다');
    assert.equal(mail.logoUrl, signupVerificationEmail('123456').logoUrl);
    assert.equal(mail.loginUrl, 'https://opendamoa.example/login?type=business');
    assert.match(mail.html, /사업자회원 승인이 완료되었습니다/);
    assert.match(mail.text, /https:\/\/opendamoa\.example\/login\?type=business/);
  } finally { if (previous === undefined) delete process.env.PUBLIC_SITE_URL; else process.env.PUBLIC_SITE_URL = previous; }
});

test('approval notification uses existing SMTP transport and checks acceptance', async () => {
  const names = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM_EMAIL', 'SMTP_SECURE', 'PUBLIC_SITE_URL'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  const oldTransport = nodemailer.createTransport;
  let sent;
  try {
    Object.assign(process.env, { SMTP_HOST: 'smtp.gmail.com', SMTP_PORT: '587', SMTP_USER: 'mock', SMTP_PASSWORD: 'mock', SMTP_FROM_EMAIL: 'sender@example.test', SMTP_SECURE: 'false', PUBLIC_SITE_URL: 'https://opendamoa.example' });
    nodemailer.createTransport = () => ({ sendMail: async mail => { sent = mail; return { accepted: [mail.to] }; } });
    await new EmailVerificationService({}).sendBusinessApproval('recipient@example.test');
    assert.equal(sent.to, 'recipient@example.test');
    assert.match(sent.html, /opendamoa-logo\.png/);
    assert.match(sent.text, /login\?type=business/);
  } finally {
    nodemailer.createTransport = oldTransport;
    for (const name of names) { if (previous[name] === undefined) delete process.env[name]; else process.env[name] = previous[name]; }
  }
});

test('approval sends once after committed transition; repeat does not send', async () => {
  let sends = 0;
  let approved = false;
  const service = new BusinessMembershipService({ review: async () => approved ? 'reviewed' : (approved = true, { statusCode: 'approved', email: 'approved@example.test' }) }, { sendBusinessApproval: async email => { assert.equal(approved, true); assert.equal(email, 'approved@example.test'); sends++; } });
  assert.deepEqual(await service.review(7, 'AdminCode123', { decision: 'approve' }), { statusCode: 'approved', emailNotification: 'sent' });
  await assert.rejects(service.review(7, 'AdminCode123', { decision: 'approve' }), { status: 409 });
  assert.equal(sends, 1);
});

test('SMTP failure reports failure but keeps approval committed', async () => {
  let approved = false;
  const service = new BusinessMembershipService({ review: async () => (approved = true, { statusCode: 'approved', email: 'approved@example.test' }) }, { sendBusinessApproval: async () => { throw new Error('private SMTP error'); } });
  const result = await service.review(8, 'AdminCode123', { decision: 'approve' });
  assert.equal(approved, true);
  assert.equal(result.statusCode, 'approved');
  assert.equal(result.emailNotification, 'failed');
  assert.doesNotMatch(result.message, /private SMTP error/);
});
