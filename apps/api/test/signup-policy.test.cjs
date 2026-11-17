const { test } = require('node:test');
const assert = require('node:assert/strict');
const { signupPolicyStatus } = require('../dist/account/signup-policy.js');

test('로컬 초안 가입은 명시적 설정과 로컬 DB에서만 가능하며 소셜 가입은 열지 않는다', () => {
  const keys = ['NODE_ENV','DB_HOST','DB_NAME','LOCAL_DRAFT_SIGNUP_ENABLED','GENERAL_SIGNUP_ENABLED','BUSINESS_SIGNUP_ENABLED','SOCIAL_SIGNUP_ENABLED','LEGAL_DOCUMENTS_PUBLISHED','TERMS_POLICY_VERSION','PRIVACY_POLICY_VERSION','BUSINESS_PRIVACY_DOCUMENT_PUBLISHED','BUSINESS_PRIVACY_POLICY_VERSION'];
  const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  try {
    for (const key of keys) delete process.env[key];
    assert.equal(signupPolicyStatus('general').available, false);
    Object.assign(process.env, { NODE_ENV:'development', DB_HOST:'127.0.0.1', DB_NAME:'opendamoa', LOCAL_DRAFT_SIGNUP_ENABLED:'true' });
    assert.deepEqual(signupPolicyStatus('general'), { available:true, draftMode:true });
    assert.deepEqual(signupPolicyStatus('business'), { available:true, draftMode:true });
    assert.equal(signupPolicyStatus('social').available, false);
    process.env.DB_HOST = 'production.example';
    assert.equal(signupPolicyStatus('general').available, false);
    process.env.DB_HOST = '127.0.0.1'; process.env.NODE_ENV = 'production';
    assert.equal(signupPolicyStatus('general').available, false);
    assert.equal(signupPolicyStatus('business').available, false);
  } finally { for (const key of keys) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; } }
});

test('운영 가입은 승인된 문서 게시와 각 가입 유형 설정을 모두 요구한다', () => {
  const keys = ['NODE_ENV','LOCAL_DRAFT_SIGNUP_ENABLED','GENERAL_SIGNUP_ENABLED','BUSINESS_SIGNUP_ENABLED','SOCIAL_SIGNUP_ENABLED','LEGAL_DOCUMENTS_PUBLISHED','TERMS_POLICY_VERSION','PRIVACY_POLICY_VERSION','BUSINESS_PRIVACY_DOCUMENT_PUBLISHED','BUSINESS_PRIVACY_POLICY_VERSION'];
  const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  try {
    Object.assign(process.env, { NODE_ENV:'production', LOCAL_DRAFT_SIGNUP_ENABLED:'true', GENERAL_SIGNUP_ENABLED:'true', BUSINESS_SIGNUP_ENABLED:'true', SOCIAL_SIGNUP_ENABLED:'true', TERMS_POLICY_VERSION:'approved-test', PRIVACY_POLICY_VERSION:'approved-test', BUSINESS_PRIVACY_POLICY_VERSION:'approved-test' });
    delete process.env.LEGAL_DOCUMENTS_PUBLISHED;
    assert.equal(signupPolicyStatus('general').available, false);
    process.env.LEGAL_DOCUMENTS_PUBLISHED = 'true';
    assert.equal(signupPolicyStatus('general').available, true);
    assert.equal(signupPolicyStatus('social').available, true);
    assert.equal(signupPolicyStatus('business').available, false);
    process.env.BUSINESS_PRIVACY_DOCUMENT_PUBLISHED = 'true';
    assert.equal(signupPolicyStatus('business').available, true);
  } finally { for (const key of keys) { if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key]; } }
});
