const { test } = require('node:test');
const assert = require('node:assert/strict');
const { AdminSiteSettingsController, PublicLegalDocumentController } = require('../dist/admin/settings/site-settings.controller');
const { SiteSettingsService } = require('../dist/admin/settings/site-settings.service');
const { legalDocumentVersion, consentVersions, assertRequiredConsentVersions } = require('../dist/account/legal-consent');
const { AccountService } = require('../dist/account/account.service');
const { recordInitialMarketingConsent } = require('../dist/account/marketing-consent');

test('개인정보처리방침, 이용약관, 마케팅 동의 문서를 각각 저장하고 다시 읽는다', async () => {
  const documents = new Map([
    ['privacy', { content: '<p>기존 개인정보처리방침</p>', format: 'html', published: true }],
    ['terms', { content: '<p>기존 이용약관</p>', format: 'html', published: true }],
    ['marketing', { content: null, format: 'html', published: false }],
  ]);
  const repository = {
    legalDocument: async kind => documents.get(kind),
    saveLegalDocument: async (kind, content, actorCode, published) => {
      assert.equal(actorCode, 'admin-code');
      documents.set(kind, { content, format: 'html', published: kind === 'marketing' ? Boolean(published) : Boolean(content) });
    },
  };
  const service = new SiteSettingsService(repository);
  const admin = new AdminSiteSettingsController(service);
  const publicController = new PublicLegalDocumentController(service);
  const request = { admin: { userCode: 'admin-code' } };

  await admin.saveLegal('marketing', '<p>선택 동의 문서</p>', false, request);
  assert.deepEqual(await publicController.get('marketing'), { content: null, format: 'html', published: false, version: null });
  await admin.saveLegal('marketing', '<p>선택 동의 문서</p>', true, request);
  assert.equal((await publicController.get('marketing')).content, '<p>선택 동의 문서</p>');
  assert.equal((await publicController.get('marketing')).published, true);
  assert.equal((await publicController.get('marketing')).version, legalDocumentVersion('<p>선택 동의 문서</p>'));
  assert.equal((await publicController.get('privacy')).content, '<p>기존 개인정보처리방침</p>');
  assert.equal((await publicController.get('terms')).content, '<p>기존 이용약관</p>');

  await admin.saveLegal('privacy', '<p>개정 개인정보처리방침</p>', undefined, request);
  await admin.saveLegal('terms', '<p>개정 이용약관</p>', undefined, request);
  assert.equal((await publicController.get('privacy')).content, '<p>개정 개인정보처리방침</p>');
  assert.equal((await publicController.get('terms')).content, '<p>개정 이용약관</p>');
  assert.equal((await publicController.get('marketing')).content, '<p>선택 동의 문서</p>');
  assert.throws(() => publicController.get('unknown'), /약관 종류/);
  await assert.rejects(admin.saveLegal('marketing', '', true, request), /게시할 동의 문서/);
  assert.equal((await publicController.get('marketing')).published, true);
});

test('동의 문서 종류와 버전 형식을 구분하고 게시 HTML을 안전하게 제공한다', async () => {
  const contents = new Map([
    ['terms', { content: '<p>이용약관</p>', format: 'html', published: true }],
    ['privacy', { content: '<p>개인정보 수집 및 이용 동의</p>', format: 'html', published: true }],
    ['marketing', { content: '<p>선택 동의</p>', format: 'html', published: true }],
  ]);
  const service = new SiteSettingsService({ legalDocument: async kind => contents.get(kind) });
  const publicController = new PublicLegalDocumentController(service);
  for (const kind of ['terms', 'privacy', 'marketing']) {
    const document = await publicController.get(kind);
    assert.equal(document.content, contents.get(kind).content);
    assert.equal(document.version, legalDocumentVersion(contents.get(kind).content));
  }
  contents.set('privacy', { content: '<p>안전한 내용</p><script>alert(1)</script>', format: 'html', published: true });
  assert.doesNotMatch((await publicController.get('privacy')).content, /<script/);
  assert.deepEqual(consentVersions({ terms: 'a'.repeat(64), privacy: 'b'.repeat(64), marketing: false }), { terms: 'a'.repeat(64), privacy: 'b'.repeat(64), marketing: null });
  const current = { terms: 'a'.repeat(64), privacy: 'b'.repeat(64) };
  assert.doesNotThrow(() => assertRequiredConsentVersions(current, { ...current, marketing: null }));
  assert.throws(() => assertRequiredConsentVersions(current, { terms: current.terms, privacy: 'c'.repeat(64), marketing: null }), /LEGAL_DOCUMENTS_CHANGED/);
});

test('필수 문서가 없으면 가입을 막고 선택 마케팅 거부는 저장을 요구하지 않는다', async () => {
  const previous = {
    GENERAL_SIGNUP_ENABLED: process.env.GENERAL_SIGNUP_ENABLED,
    LEGAL_DOCUMENTS_PUBLISHED: process.env.LEGAL_DOCUMENTS_PUBLISHED,
    TERMS_POLICY_VERSION: process.env.TERMS_POLICY_VERSION,
    PRIVACY_POLICY_VERSION: process.env.PRIVACY_POLICY_VERSION,
  };
  try {
    Object.assign(process.env, { GENERAL_SIGNUP_ENABLED: 'true', LEGAL_DOCUMENTS_PUBLISHED: 'true', TERMS_POLICY_VERSION: 'test-terms', PRIVACY_POLICY_VERSION: 'test-privacy' });
    const repository = { hasPublishedRequiredDocuments: async () => false };
    const service = new AccountService(repository, {}, {});
    assert.equal((await service.signupStatus()).available, false);
    await assert.rejects(service.register({ termsAccepted: true, privacyAccepted: true }), /필수 약관 문서가 게시되지 않아/);
    repository.hasPublishedRequiredDocuments = async () => true;
    assert.equal((await service.signupStatus()).available, true);
    await recordInitialMarketingConsent({}, 1, false, null);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
