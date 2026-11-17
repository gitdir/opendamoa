const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tossPosNotificationHtml } = require('../dist/toss-pos/toss-pos-notification-template.js');

test('토스 POS 알림 HTML은 신청 필드와 빈 값, 줄바꿈을 안전하게 표시한다', () => {
  const html = tossPosNotificationHtml({
    contactName: '<관리자>', mobilePhone: '010-1234-5678', storeStage: '현재 매장 운영 중',
    businessRegistrationNumber: '0123456789', industry: '카페·디저트', tossPosHistory: '가입·사용 이력 없음',
    inquiryContent: '첫째 줄\n<script>alert(1)</script>\n셋째 줄',
    privacyConsent: '동의', thirdPartyConsent: '동의', createdAtUtc: '2026-11-17 00:30:00.000000',
  }, 'https://example.test/odadmin/toss-pos?x=1&y=2');
  assert.match(html, /OPENDAMOA/);
  assert.match(html, /토스 POS 신규 상담 신청/);
  assert.match(html, /&lt;관리자&gt;/);
  assert.match(html, /첫째 줄<br>&lt;script&gt;alert\(1\)&lt;\/script&gt;<br>셋째 줄/);
  assert.match(html, /0123456789/);
  assert.match(html, /2026\. 11\. 17\./);
  assert.match(html, /href="https:\/\/example\.test\/odadmin\/toss-pos\?x=1&amp;y=2"/);
  assert.doesNotMatch(html, /<td[^>]*>상호명<\/td>/);
});

test('누락된 선택 입력은 하이픈으로 표시하고 추가 신청 필드는 실제 값만 표시한다', () => {
  const html = tossPosNotificationHtml({
    contactName: '담당자', mobilePhone: '010-1234-5678', storeStage: '오픈예정',
    tossPosHistory: '사용경험 없음', businessName: '우리 가게', openingRegion: '서울 강남구',
    inquiryContent: null, privacyConsent: '동의', thirdPartyConsent: '동의', createdAtUtc: '2026-11-17 00:30:00.000000',
  }, 'https://example.test/odadmin/toss-pos');
  assert.match(html, /상호명/);
  assert.match(html, /우리 가게/);
  assert.match(html, /서울 강남구/);
  assert.match(html, /추가문의<\/td><td[^>]*>-<\/td>/);
});
