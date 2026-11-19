import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateTossPosLead, submitTossPosLead } from '../src/lib/tossPosLeadValidation.ts';

const valid = () => ({
  stage: '창업 준비 중', history: '가입·사용 이력 없음', businessNumber: '0123456789',
  industry: '카페·디저트', contact: '홍길동', phone: '01012345678', memo: '',
  privacyConsent: true, thirdPartyConsent: true,
});
const reply = (status, body) => async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

test('invalid phone, business number and separate consent fields have specific errors', () => {
  const errors = validateTossPosLead({ ...valid(), phone: '01012345', businessNumber: '', privacyConsent: false, thirdPartyConsent: false });
  assert.match(errors.phone, /10~11자리/);
  assert.match(errors.businessNumber, /10자리/);
  assert.match(errors.privacyConsent, /수집/);
  assert.match(errors.thirdPartyConsent, /제3자/);
});

test('unknown POS history is eligible; experienced history and invalid name are rejected', () => {
  assert.deepEqual(validateTossPosLead({ ...valid(), history: '잘 모르겠음' }), {});
  assert.match(validateTossPosLead({ ...valid(), history: '과거 또는 현재 가입 이력 있음' }).history, /신청할 수 없습니다/);
  assert.match(validateTossPosLead({ ...valid(), contact: 'A' }).contact, /2~5자/);
});

test('successful API acknowledgment is required; malformed success and server error fail safely', async () => {
  await submitTossPosLead(reply(201, { message: '상담 신청이 접수되었습니다.' }), '/toss-pos/consultations/landing', valid(), 'request-id');
  await assert.rejects(submitTossPosLead(reply(200, {}), '/api', valid(), 'request-id'), /접수 결과/);
  await assert.rejects(submitTossPosLead(reply(500, { message: 'SQL internal error' }), '/api', valid(), 'request-id'), /잠시 후/);
});

test('policy rejection, validation rejection and network failure preserve useful errors', async () => {
  await assert.rejects(submitTossPosLead(reply(400, { message: '개인정보처리방침 게시 후 상담 신청을 접수할 수 있습니다.' }), '/api', valid(), 'request-id'), /개인정보처리방침/);
  await assert.rejects(submitTossPosLead(reply(400, { message: '사업자등록번호는 숫자 10자리로 입력해 주세요.' }), '/api', valid(), 'request-id'), /사업자등록번호/);
  await assert.rejects(submitTossPosLead(async () => { throw new Error('network'); }, '/api', valid(), 'request-id'), /연결하지 못했습니다/);
});
