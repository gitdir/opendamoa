import assert from 'node:assert/strict';
import test from 'node:test';
import { generateBusinessCode, imageFileName, inspectReferences, mapBusiness, mapPortfolio, mapServices, portfolioBusinessId, validExistingMapping } from './signshop-rules.mjs';

test('업체 주소는 원문으로 보존하고 좌표와 공개 상태는 안전한 기본값을 사용한다', () => {
  const result = mapBusiness({ wr_subject: '실제 업체명', wr_content: '<p>소개</p>', wr_1: '02-123-4567', wr_2: '12345', wr_3: '서울 원본 주소', wr_4: '상세', wr_link1: 'https://example.test' });
  assert.equal(result.address, '서울 원본 주소');
  assert.equal(result.address_detail, '상세');
  assert.equal(result.description, '<p>소개</p>');
  assert.equal(result.latitude, null);
  assert.equal(result.longitude, null);
  assert.equal(result.kakao_place_id, null);
  assert.equal(result.publication_status, 'hidden');
  assert.equal(result.approval_status, 'pending');
  assert.equal(mapBusiness({ wr_subject: '이름' }).address, null);
});

test('시공사례는 확인된 원본 참조 형식만 연결 후보로 취급한다', () => {
  assert.equal(portfolioBusinessId({ wr_18: 'sign', wr_19: '1', wr_parent: 99 }), '1');
  assert.equal(portfolioBusinessId({ wr_18: 'other', wr_19: '1' }), null);
  assert.equal(portfolioBusinessId({ wr_18: 'sign', wr_19: 'invalid' }), null);
  assert.equal(mapPortfolio({ wr_subject: '시공사례' }).visibility_status, 'hidden');
});

test('공개 코드는 Base62 12자리이며 파일명은 경로 주입을 거부한다', () => {
  for (let index = 0; index < 100; index++) assert.match(generateBusinessCode(), /^[A-Za-z0-9]{12}$/);
  assert.equal(imageFileName('원본 사진.jpg'), '원본 사진.jpg');
  assert.equal(imageFileName('../secret.jpg'), null);
  assert.equal(imageFileName('file.php'), 'file.php');
});

test('필수 정보와 위험한 URL은 조용히 변환하지 않는다', () => {
  assert.throws(() => mapBusiness({ wr_subject: '' }));
  const invalid = [];
  const mapped = mapBusiness({ wr_id: 84, wr_subject: '업체', wr_link1: 'javascript:alert(1)' }, issue => invalid.push(issue));
  assert.equal(mapped.website_url, null);
  assert.deepEqual(invalid, [{ id: 84, reason: '유효하지 않은 HTTP(S) 웹사이트 URL' }]);
  assert.equal(mapBusiness({ wr_subject: '업체', wr_link1: 'https://example.test' }).website_url, 'https://example.test');
});

test('제작 종류는 순서를 유지하며 중복만 제거한다', () => {
  assert.deepEqual(mapServices('LED 간판, 현수막, LED 간판'), ['LED 간판', '현수막']);
  assert.deepEqual(mapServices(''), []);
  assert.throws(() => mapServices('가'.repeat(101)));
});

test('고아 사례와 누락·잘못된 첨부를 분리한다', () => {
  const files = new Map([['sign', new Set(['ok.jpg'])], ['sign_portfolio', new Set()]]);
  const result = inspectReferences(
    [{ wr_id: 1 }],
    [{ wr_id: 2, wr_18: 'sign', wr_19: '99' }],
    [{ bo_table: 'sign', wr_id: 1, bf_file: 'ok.jpg' }, { bo_table: 'sign', wr_id: 3, bf_file: 'missing.jpg' }, { bo_table: 'sign_portfolio', wr_id: 2, bf_file: '../bad.jpg' }],
    files,
  );
  assert.deepEqual(result.orphanPortfolios, [2]);
  assert.equal(result.orphanAttachments.length, 1);
  assert.equal(result.missingImages.length, 1);
  assert.equal(result.invalidImages.length, 1);
});

test('기존 매핑의 원본과 대상이 모두 유효해야 재이관을 건너뛴다', () => {
  const row = { source_table: 'gg5_write_sign', source_record_id: '1', business_idx: 10, existing_business_idx: 10, portfolio_idx: null };
  assert.equal(validExistingMapping(row, new Set(['1']), new Set()), true);
  assert.equal(validExistingMapping({ ...row, existing_business_idx: null }, new Set(['1']), new Set()), false);
  assert.equal(validExistingMapping(row, new Set(), new Set()), false);
});
