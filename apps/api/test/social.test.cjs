const { test } = require('node:test');
const assert = require('node:assert/strict');
const { SocialService } = require('../dist/account/social.service.js');
const { SocialController } = require('../dist/account/social.controller.js');
const { SocialOAuthService } = require('../dist/account/social-oauth.service.js');
const { AccountService } = require('../dist/account/account.service.js');
const { hashPassword } = require('../dist/admin/auth/password.js');

const identity = provider => ({ provider, providerUserId: 'provider-id-1', suggestedName: '닉네임', suggestedEmail: 'member@example.test' });

test('새 Kakao/Naver 신원은 사용자 생성 없이 인증 대기로 남는다', async () => {
  for (const provider of ['kakao', 'naver']) {
    let pending;
    const service = new SocialService({ findLinked: async () => null, createPending: async (hash, value) => { pending = { hash, value }; } }, { verifyCode: async () => identity(provider) });
    const result = await service.finishOAuth(provider, 'provider-code', 'state');
    assert.equal(result.kind, 'pending');
    assert.equal(pending.value.provider, provider);
    assert.equal(pending.hash.length, 64);
    assert.notEqual(pending.hash, result.token);
  }
});

test('기존 연결 신원은 새 사용자를 만들지 않고 계정 세션을 발급한다', async () => {
  let sessionUser;
  const service = new SocialService({ findLinked: async () => ({ idx: 5, roleCode: 'user', memberType: 'general', statusCode: 'active' }), createLinkedSession: async idx => { sessionUser = idx; }, createPending: async () => assert.fail('new pending session') }, { verifyCode: async () => identity('naver') });
  const result = await service.finishOAuth('naver', 'provider-code', 'state');
  assert.equal(result.kind, 'linked');
  assert.equal(sessionUser, 5);
});

test('카카오·네이버 인증 거부와 복귀 경로를 같은 규칙으로 처리한다', async () => {
  for (const provider of ['kakao', 'naver']) {
    let calls=0, location;
    const cookies = new Map();
    const response = { cookie(name,value){cookies.set(name,value);}, clearCookie(name){cookies.delete(name);}, redirect(_status,url){location=url;} };
    const request = () => ({ headers:{ cookie:[...cookies].map(([key,value])=>key+'='+value).join('; ') } });
    const controller = new SocialController({
      authorizationUrl:(_provider,state)=>'https://nid.naver.com/oauth2.0/authorize?state='+state,
      finishOAuth:async()=>{ calls++; return {kind:calls === 1 ? 'linked' : 'pending', token:'test-token'}; },
    });
    const stateCookie = `opendamoa_oauth_${provider}`;
    controller.start(provider,response,'/mypage?tab=business');
    const state=cookies.get(stateCookie);
    await controller.callback(provider,undefined,state,'access_denied',request(),response);
    assert.equal(new URL(location).searchParams.get('social'),'failed');
    await controller.callback(provider,'code',state,undefined,request(),response);
    assert.equal(new URL(location).searchParams.get('social'),'failed');
    assert.equal(calls,0);
    controller.start(provider,response,'/mypage?tab=business');
    await controller.callback(provider,'code',cookies.get(stateCookie),undefined,request(),response);
    assert.equal(new URL(location).pathname + new URL(location).search,'/mypage?tab=business');
    controller.start(provider,response,'//untrusted.example');
    await controller.callback(provider,'code',cookies.get(stateCookie),undefined,request(),response);
    assert.equal(new URL(location).pathname,'/signup/social');
    assert.equal(new URL(location).search,'');
  }
});

test('소셜 로그인은 사업자 계정과 중복 연결을 차단한다', async () => {
  for (const provider of ['kakao', 'naver']) {
    const repository = {
      findPending: async () => ({ provider }),
      findLinked: async () => ({ idx:5, roleCode:'partner', memberType:'business', statusCode:'active' }),
      createLinkedSession: async () => assert.fail('business OAuth session'),
      link: async () => { throw { code:'ER_DUP_ENTRY', errno:1062, sqlMessage:'uq_user_social_provider_identity' }; },
    };
    const service = new SocialService(repository, { verifyCode:async()=>identity(provider) });
    await assert.rejects(service.finishOAuth(provider,'code','state'), {status:401});
    await assert.rejects(service.link('a'.repeat(43),5,true), {status:409});
  }
});

test('대기 세션 없이 가입·연결 불가, 연결에는 명시적 확인 필요', async () => {
  const service = new SocialService({ findPending: async () => null }, {});
  await assert.rejects(service.pending(undefined), { status: 401 });
  await assert.rejects(service.register(undefined, {}), { status: 401 });
  await assert.rejects(service.link(undefined, 1, true), { status: 401 });
  await assert.rejects(service.link('x'.repeat(43), 1, false), { status: 400 });
});

test('가입은 필수 문서 설정과 필수 동의가 있어야 하고 마케팅은 선택이다', async () => {
  const previous = { enabled: process.env.SOCIAL_SIGNUP_ENABLED, terms: process.env.TERMS_POLICY_VERSION, privacy: process.env.PRIVACY_POLICY_VERSION, published: process.env.LEGAL_DOCUMENTS_PUBLISHED };
  const token = 'a'.repeat(43);
  let created;
  let provider = 'naver';
  const repository = { hasPublishedRequiredDocuments: async () => true, findPending: async () => ({ provider, suggestedEmail: 'existing@example.test' }), register: async (_hash, input, _session, _expires, proofHash) => {
    if (input.email === 'existing@example.test') throw {code:'ER_DUP_ENTRY', errno:1062, sqlMessage:'uq_users_email'};
    created = { ...input, proofHash };
    return { userCode: 'AbC123Def456', loginId: null, displayName: input.displayName };
  } };
  const service = new SocialService(repository, {}, { requireToken: token => token ? 'proof-hash' : (() => { throw new Error('missing proof'); })() });
  try {
    delete process.env.SOCIAL_SIGNUP_ENABLED;
    await assert.rejects(service.register(token, {}), { status: 503 });
    process.env.SOCIAL_SIGNUP_ENABLED = 'true'; process.env.TERMS_POLICY_VERSION = 'approved-test'; process.env.PRIVACY_POLICY_VERSION = 'approved-test'; process.env.LEGAL_DOCUMENTS_PUBLISHED = 'true';
    const body = { displayName: '회원', email: 'member@example.test', termsAccepted: true, privacyAccepted: true };
    for (const displayName of [' 한 ', '가'.repeat(21)]) {
      await assert.rejects(service.register(token, { ...body, displayName }), /닉네임은 2~20자/);
    }
    await assert.rejects(service.register(token, { ...body, privacyAccepted: false }), { status: 400 });
    await assert.rejects(service.register(token, { ...body, email: 'invalid' }), { status: 400 });
    await assert.rejects(service.register(token, body), /missing proof/);
    const result = await service.register(token, body, 'b'.repeat(43));
    assert.equal(result.account.loginId, null);
    assert.equal(created.proofHash, 'proof-hash');
    const withoutEmail = await service.register(token, { displayName: '가'.repeat(20), termsAccepted: true, privacyAccepted: true });
    assert.equal(withoutEmail.account.loginId, null);
    assert.equal(created.email, null);
    assert.equal(created.proofHash, null);
    assert.equal(created.marketing, false);
    assert.equal('password' in created, false);
    for (provider of ['kakao', 'naver']) {
      await assert.rejects(service.register(token, { ...body, email:'existing@example.test' }, 'b'.repeat(43)), {status:409});
      await service.register(token, { ...body, email:'' });
      assert.equal(created.email, null);
    }
  } finally {
    for (const [name, value] of Object.entries({ SOCIAL_SIGNUP_ENABLED: previous.enabled, TERMS_POLICY_VERSION: previous.terms, PRIVACY_POLICY_VERSION: previous.privacy, LEGAL_DOCUMENTS_PUBLISHED: previous.published })) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});

test('같은 대기 인증으로 중복 가입을 요청해도 두 번째 요청은 거절된다', async () => {
  const previous = { enabled: process.env.SOCIAL_SIGNUP_ENABLED, terms: process.env.TERMS_POLICY_VERSION, privacy: process.env.PRIVACY_POLICY_VERSION, published: process.env.LEGAL_DOCUMENTS_PUBLISHED };
  process.env.SOCIAL_SIGNUP_ENABLED = 'true'; process.env.TERMS_POLICY_VERSION = 'approved-test'; process.env.PRIVACY_POLICY_VERSION = 'approved-test'; process.env.LEGAL_DOCUMENTS_PUBLISHED = 'true';
  let pending = true;
  let created = 0;
  const repository = { hasPublishedRequiredDocuments: async () => true, findPending: async () => pending ? { provider: 'kakao' } : null, register: async () => { created++; pending = false; return { userCode: 'AbC123Def456', loginId: null, displayName: '회원' }; } };
  const service = new SocialService(repository, {}, { requireToken: token => token ? 'proof-hash' : (() => { throw new Error('missing proof'); })() });
  const body = { loginId: 'member123', displayName: '회원', email: 'member@example.test', termsAccepted: true, privacyAccepted: true };
  try {
    await service.register('a'.repeat(43), body, 'b'.repeat(43));
    await assert.rejects(service.register('a'.repeat(43), body, 'b'.repeat(43)), { status: 401 });
    assert.equal(created, 1);
  } finally {
    for (const [name, value] of Object.entries({ SOCIAL_SIGNUP_ENABLED: previous.enabled, TERMS_POLICY_VERSION: previous.terms, PRIVACY_POLICY_VERSION: previous.privacy, LEGAL_DOCUMENTS_PUBLISHED: previous.published })) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});

test('기존 계정 연결은 이메일과 관계없이 인증된 사용자와 확인을 요구한다', async () => {
  let linkedUser;
  const service = new SocialService({ findPending: async () => ({ provider: 'kakao', suggestedEmail: 'other@example.test' }), link: async (_hash, idx) => { linkedUser = idx; } }, {});
  const result = await service.link('a'.repeat(43), 42, true);
  assert.equal(result.status, 'linked');
  assert.equal(linkedUser, 42);
});

test('콜백 state 위조는 제공자 인증을 시작하지 않는다', async () => {
  let called = false;
  const controller = new SocialController({ finishOAuth: async () => { called = true; } });
  let location;
  await controller.callback('kakao', 'code', 'wrong-state', undefined, { headers: { cookie: `opendamoa_oauth_kakao=${'a'.repeat(43)}` } }, { clearCookie() {}, redirect(_status, url) { location = url; } });
  assert.equal(called, false);
  assert.match(location, /\/login\?social=failed$/);
});

test('비밀번호 없는 소셜 전용 계정은 아이디·비밀번호 로그인을 통과할 수 없다', async () => {
  const accounts = new AccountService({ findByLoginId: async () => ({ idx: 1, passwordHash: null, roleCode: 'user', statusCode: 'active' }) });
  await assert.rejects(accounts.login('member123', 'any-password'), { status: 401 });
});

test('기존 비밀번호 계정의 로그인은 계속 동작한다', async () => {
  const passwordHash = await hashPassword('member-pass-12');
  const accounts = new AccountService({ findByLoginId: async () => ({ idx: 1, userCode: 'AbC123Def456', loginId: 'member123', displayName: '회원', passwordHash, roleCode: 'user', memberType: 'general', statusCode: 'active' }), createSession: async () => undefined });
  const result = await accounts.login('member123', 'member-pass-12');
  assert.equal(result.account.loginId, 'member123');
});

test('프로필 이메일 추가·변경은 인증 증명을 전달하고 비운 소셜 이메일은 허용한다', async () => {
  const calls = [];
  const repository = {
    updateMemberProfile: async (...args) => { calls.push(args); },
    memberProfile: async () => ({ loginId: null, email: null, displayName: '소셜회원', memberType: 'general', hasPassword: 0 }),
  };
  const service = new AccountService(repository, { requireToken: token => token === 'valid-proof' ? 'hashed-proof' : (() => { throw new Error('invalid proof'); })() });
  await service.updateMemberProfile(7, { displayName: '소셜회원', email: '' });
  assert.deepEqual(calls[0], [7, '소셜회원', null, null]);
  await service.updateMemberProfile(7, { displayName: '소셜회원', email: 'VERIFIED@example.test' }, 'valid-proof');
  assert.deepEqual(calls[1], [7, '소셜회원', 'verified@example.test', 'hashed-proof']);
  await assert.rejects(service.updateMemberProfile(7, { displayName: '소셜회원', email: 'bad-address' }), { status: 400 });
  const denied = new AccountService({ updateMemberProfile: async () => { throw new Error('EMAIL_NOT_VERIFIED'); } }, { requireToken: () => 'stale-proof' });
  await assert.rejects(denied.updateMemberProfile(7, { displayName: '소셜회원', email: 'new@example.test' }), { status: 400 });
});

test('제공자 응답에서 검증된 ID만 사용하고 이메일은 추천값으로 취급한다', async t => {
  const naverCallback = process.env.NAVER_REDIRECT_URI;
  process.env.NAVER_REDIRECT_URI = 'http://localhost:3001/account/social/naver/callback';
  t.after(() => { if (naverCallback === undefined) delete process.env.NAVER_REDIRECT_URI; else process.env.NAVER_REDIRECT_URI = naverCallback; });
  const previous = { kakaoId: process.env.KAKAO_REST_API_KEY, kakaoSecret: process.env.KAKAO_CLIENT_SECRET, kakaoCallback: process.env.KAKAO_REDIRECT_URI, naverId: process.env.NAVER_CLIENT_ID, naverSecret: process.env.NAVER_CLIENT_SECRET };
  const originalFetch = global.fetch;
  process.env.KAKAO_REST_API_KEY = 'test-id'; process.env.KAKAO_CLIENT_SECRET = 'test-secret'; process.env.KAKAO_REDIRECT_URI = 'http://localhost:3001/account/social/kakao/callback'; process.env.NAVER_CLIENT_ID = 'test-id'; process.env.NAVER_CLIENT_SECRET = 'test-secret';
  try {
    global.fetch = async (url, options) => {
      if (url === 'https://nid.naver.com/oauth2.0/token') {
        assert.equal(options.method, 'POST');
        assert.equal(options.body.get('state'), 'state');
        assert.equal(options.body.get('client_secret'), 'test-secret');
      }
      if (url === 'https://openapi.naver.com/v1/nid/me') assert.equal(options.headers.Authorization, 'Bearer mock-token');
      return { ok: true, json: async () => ({ access_token: 'mock-token' }), text: async () => url.includes('kakao') ? '{"id":9007199254740993,"kakao_account":{"email":"suggested@example.test","profile":{"nickname":"카카오"}}}' : '{"resultcode":"00","response":{"id":"naver-id"}}' };
    };
    const oauth = new SocialOAuthService();
    assert.equal((await oauth.verifyCode('kakao', 'code', 'state')).providerUserId, '9007199254740993');
    assert.deepEqual(await oauth.verifyCode('naver', 'code', 'state'), { provider:'naver', providerUserId:'naver-id', suggestedEmail:null, suggestedName:null });
    assert.equal(new URL(oauth.authorizationUrl('naver','state')).searchParams.get('redirect_uri'), process.env.NAVER_REDIRECT_URI);
    process.env.NAVER_REDIRECT_URI = 'https://other.example/account/social/naver/callback';
    assert.equal(oauth.configured('naver'), false);
  } finally {
    global.fetch = originalFetch;
    for (const [name, value] of Object.entries({ KAKAO_REST_API_KEY: previous.kakaoId, KAKAO_CLIENT_SECRET: previous.kakaoSecret, KAKAO_REDIRECT_URI: previous.kakaoCallback, NAVER_CLIENT_ID: previous.naverId, NAVER_CLIENT_SECRET: previous.naverSecret })) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});

test('카카오 콜백은 설정한 API 출처의 정확한 경로일 때만 활성화된다', () => {
  const names = ['KAKAO_REST_API_KEY', 'KAKAO_CLIENT_SECRET', 'KAKAO_REDIRECT_URI', 'SOCIAL_API_ORIGIN', 'WEB_ORIGIN'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  try {
    process.env.KAKAO_REST_API_KEY = 'test-id';
    process.env.KAKAO_CLIENT_SECRET = 'test-secret';
    process.env.SOCIAL_API_ORIGIN = 'https://api.opendamoa.com';
    process.env.WEB_ORIGIN = 'https://opendamoa.com';
    process.env.KAKAO_REDIRECT_URI = 'https://api.opendamoa.com/account/social/kakao/callback';
    const oauth = new SocialOAuthService();
    assert.equal(oauth.configured('kakao'), true);
    const url = new URL(oauth.authorizationUrl('kakao', 'test-state'));
    assert.equal(url.origin, 'https://kauth.kakao.com');
    assert.equal(url.searchParams.get('redirect_uri'), process.env.KAKAO_REDIRECT_URI);
    assert.equal(url.searchParams.get('state'), 'test-state');
    for (const invalid of ['https://evil.example/account/social/kakao/callback', 'https://api.opendamoa.com/account/social/kakao/callback/']) {
      process.env.KAKAO_REDIRECT_URI = invalid;
      assert.equal(oauth.configured('kakao'), false);
    }
    delete process.env.KAKAO_REDIRECT_URI;
    assert.equal(oauth.configured('kakao'), false);
  } finally {
    for (const name of names) previous[name] === undefined ? delete process.env[name] : process.env[name] = previous[name];
  }
});

test('카카오 인증코드는 서버에서만 교환하고 실패 응답은 세션을 만들지 않는다', async () => {
  const names = ['KAKAO_REST_API_KEY', 'KAKAO_CLIENT_SECRET', 'KAKAO_REDIRECT_URI', 'SOCIAL_API_ORIGIN'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  const originalFetch = global.fetch;
  try {
    process.env.KAKAO_REST_API_KEY = 'test-id';
    process.env.KAKAO_CLIENT_SECRET = 'test-secret';
    process.env.SOCIAL_API_ORIGIN = 'http://localhost:3001';
    process.env.KAKAO_REDIRECT_URI = 'http://localhost:3001/account/social/kakao/callback';
    let calls = 0;
    global.fetch = async (url, options) => {
      calls++;
      if (calls === 1) {
        assert.equal(url, 'https://kauth.kakao.com/oauth/token');
        assert.equal(options.method, 'POST');
        assert.equal(options.body.get('client_secret'), 'test-secret');
        assert.equal(options.body.get('redirect_uri'), process.env.KAKAO_REDIRECT_URI);
        return { ok: true, json: async () => ({ access_token: 'mock-token' }) };
      }
      assert.equal(url, 'https://kapi.kakao.com/v2/user/me');
      assert.equal(options.headers.Authorization, 'Bearer mock-token');
      return { ok: true, text: async () => '{"id":12345}' };
    };
    const identity = await new SocialOAuthService().verifyCode('kakao', 'one-use-code', 'state');
    assert.equal(identity.providerUserId, '12345');
    assert.equal(identity.suggestedEmail, null);
    global.fetch = async () => ({ ok: false });
    await assert.rejects(new SocialOAuthService().verifyCode('kakao', 'reused-code', 'state'), { status: 401 });
  } finally {
    global.fetch = originalFetch;
    for (const name of names) previous[name] === undefined ? delete process.env[name] : process.env[name] = previous[name];
  }
});
