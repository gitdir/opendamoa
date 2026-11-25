const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseBusinessProfile } = require('../dist/management/business-profile.js');
const { parseBusinessInput } = require('../dist/admin/businesses/admin-business.service.js');
const { imageKey, saveBusinessImage } = require('../dist/management/business-image-storage.js');
const { ManagementService } = require('../dist/management/management.service.js');

const valid = () => ({ name: '테스트 업체', phone: '02-1234-5678', postcode: '12345', address: '서울특별시 중구 세종대로 1', categoryIdx: 1, description: '업체 소개', services: ['간판 제작'], serviceRegions: ['서울', '경기'], keywords: ['간판'], snsLinks: ['https://example.com'], latitude: 37.5, longitude: 127.0 });

test('업체 관리와 관리자 등록은 전지역만 단독으로 허용한다', () => {
  const allowed = ['서울', '경기'];
  const adminInput = { name: '테스트 업체', categoryIds: [1], services: [], images: [], approvalStatus: 'approved', publicationStatus: 'published' };
  for (const parse of [
    serviceRegions => parseBusinessProfile({ ...valid(), serviceRegions }, allowed),
    serviceRegions => parseBusinessInput({ ...adminInput, serviceRegions }, 5, allowed),
  ]) {
    assert.deepEqual(parse(['전지역']).serviceRegions, ['전지역']);
    assert.throws(() => parse(['전지역', '서울']), { status: 400, message: /전지역은 다른/ });
  }
});

test('등록 입력은 지역 최대 3개와 안전한 SNS 주소를 검증한다', () => {
  assert.equal(parseBusinessProfile(valid()).serviceRegions.length, 2);
  assert.throws(() => parseBusinessProfile({ ...valid(), serviceRegions: ['서울', '경기', '인천', '부산'] }), { status: 400 });
  assert.throws(() => parseBusinessProfile({ ...valid(), snsLinks: ['javascript:alert(1)'] }), { status: 400 });
  assert.throws(() => parseBusinessProfile({ ...valid(), latitude: 37.5, longitude: null }), { status: 400 });
});

test('미승인 계정은 이미지 저장이나 신청 DB 쓰기 전에 거절한다', async () => {
  const service = new ManagementService({ activeAdmin: async () => false, approvedBusinessMember: async () => false, createProfileApplication: async () => assert.fail('database write') });
  await assert.rejects(service.registerProfile(1, valid(), { buffer: Buffer.from('not an image'), size: 12, originalname: 'fake.jpg', mimetype: 'image/jpeg' }), { status: 403 });
});

test('승인된 계정의 신청은 심사 대기로 저장되며 관리 관계는 승인 전까지 만들지 않는다', async () => {
  let received;
  const service = new ManagementService({
    activeAdmin: async () => false,
    approvedBusinessMember: async () => true,
    createProfileApplication: async (userIdx, profile) => { received = { userIdx, profile }; return 42; },
  });
  assert.deepEqual(await service.registerProfile(7, valid()), { idx: 42, statusCode: 'pending' });
  assert.equal(received.userIdx, 7);
  assert.deepEqual(received.profile.serviceRegions, ['서울', '경기']);
});

test('관리자는 사업자회원 승인 없이 기존 관리자 저장 경로로 업체를 등록한다', async () => {
  const service = new ManagementService({ activeAdmin: async () => true, approvedBusinessMember: async () => assert.fail('member check') }, { createFromProfile: async profile => ({ idx: 9, businessCode: 'AbC123Def456', name: profile.name }) });
  assert.deepEqual(await service.registrationEligibility(1), { approved: true });
  assert.deepEqual(await service.registerProfile(1, valid()), { idx: 9, businessCode: 'AbC123Def456', statusCode: 'approved' });
});

test('연결되지 않은 업체 코드는 수정 전에 차단한다', async () => {
  const service = new ManagementService({
    managedBusinessIdx: async () => null,
    updateManagedProfile: async () => assert.fail('unauthorized update'),
  });
  await assert.rejects(service.saveManagedProfile(7, 'AbC123Def456', valid()), { status: 404 });
});

test('대표이미지는 선언 MIME과 실제 이미지 파일 서명이 일치해야 한다', async () => {
  await assert.rejects(saveBusinessImage({ buffer: Buffer.from('<script>alert(1)</script>'), size: 25, originalname: 'fake.jpg', mimetype: 'image/jpeg' }), { status: 400 });
  assert.equal(imageKey('/business-images/' + 'a'.repeat(64) + '.jpg'), 'a'.repeat(64) + '.jpg');
  assert.equal(imageKey('/business-images/../private.jpg'), null);
});
