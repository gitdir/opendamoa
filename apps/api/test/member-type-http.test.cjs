const { test } = require('node:test');
const assert = require('node:assert/strict');
require('reflect-metadata');
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app.module.js');
const { signupPolicyStatus } = require('../dist/account/signup-policy.js');

test('사업자 신청 관리와 회원 상태 API는 인증 없이 접근할 수 없다', async () => {
  const app = await NestFactory.create(AppModule, { logger: false });
  try {
    app.enableCors({ origin:process.env.WEB_ORIGIN ?? 'http://localhost:81', credentials:true });
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address();
    const base = `http://127.0.0.1:${address.port}`;
    for (const path of ['/admin/partner-applications', '/admin/partner-applications/1/certificate', '/account/business-application', '/account/auth/profile']) {
      assert.equal((await fetch(`${base}${path}`)).status, 401, path);
    }
    assert.equal((await fetch(`${base}/admin/partner-applications/1/review`, { method:'POST', headers:{ Origin:process.env.WEB_ORIGIN ?? 'http://localhost:81', 'Content-Type':'application/json' }, body:JSON.stringify({ decision:'approve', businessIdx:1 }) })).status, 401);
    const status = await fetch(`${base}/account/business-signup/status`);
    assert.equal(status.status, 200);
    assert.deepEqual(await status.json(), signupPolicyStatus('business'));
    const generalStatus = await fetch(`${base}/account/auth/signup-status`);
    assert.equal(generalStatus.status, 200);
    assert.deepEqual(await generalStatus.json(), signupPolicyStatus('general'));
    const availability = await fetch(`${base}/account/auth/login-id-availability?loginId=available_test_2026`, { headers:{ Origin:process.env.WEB_ORIGIN ?? 'http://localhost:81' } });
    assert.equal(availability.status, 200);
    assert.deepEqual(await availability.json(), { available:true });
    assert.equal(availability.headers.get('access-control-allow-origin'), process.env.WEB_ORIGIN ?? 'http://localhost:81');
    assert.equal((await fetch(`${base}/account/auth/login-id-availability?loginId=3invalid`)).status, 400);
    assert.equal((await fetch(`${base}/account/email-verification/general/send`, { method:'POST', headers:{ Origin:process.env.WEB_ORIGIN ?? 'http://localhost:81', 'Content-Type':'application/json' }, body:JSON.stringify({ email:'invalid' }) })).status, 400);
  } finally { await app.close(); }
});
