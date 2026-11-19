const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { TossPosService } = require('../dist/toss-pos/toss-pos.service.js');
const { encryptMobilePhone, decryptMobilePhone, formatKoreanMobilePhone, getMobilePhoneLast4 } = require('../dist/toss-pos/mobile-phone.js');
process.env.TOSS_POS_PHONE_ENCRYPTION_KEY ||= randomBytes(32).toString('hex');

const valid = () => ({ requestId:randomUUID(),storeOpenStatus:'planned',tossPosUsage:'inexperienced',businessName:'검증 매장',openingRegion:'서울 강남구',contactName:'검증 담당자',mobilePhone:'010-1234-5678',inquiryContent:'문의 내용\n둘째 줄',privacyConsent:true,partnerShareConsent:true });

test('anonymous lead validates fields and stores normalized mobile without client status', async () => {
  let saved;
  const service=new TossPosService({ create:async input => { saved=input; } }, { validOpeningRegion:async value => value !== '없는 지역' });
  assert.deepEqual(await service.submit(valid(),'Mozilla/5.0','test-1'),{message:'상담 신청이 접수되었습니다.'});
  assert.equal(decryptMobilePhone(saved.mobilePhoneEncrypted),'01012345678');
  assert.equal(saved.mobilePhoneLast4,'5678');
  assert.equal('mobilePhone' in saved,false);
  assert.equal(saved.inquiryContent,'문의 내용\n둘째 줄');
  assert.equal('status' in saved,false);
  await assert.rejects(service.submit({...valid(),status:'completed'},'Mozilla/5.0','test-2'));
  await assert.rejects(service.submit({...valid(),mobilePhone:'02-123-4567'},'Mozilla/5.0','test-3'));
  await assert.rejects(service.submit({...valid(),privacyConsent:false},'Mozilla/5.0','test-4'));
  await assert.rejects(service.submit({...valid(),tossPosUsage:'experienced'},'Mozilla/5.0','test-5'));
  await assert.rejects(service.submit({...valid(),openingRegion:'없는 지역'},'Mozilla/5.0','test-6'));
  await assert.rejects(service.submit({...valid(),businessName:'A'},'Mozilla/5.0','test-7'));
  await assert.rejects(service.submit({...valid(),contactName:'A'},'Mozilla/5.0','test-8'));
});

test('AES-GCM uses fresh nonces, rejects tampering and formats legacy mobile numbers', () => {
  const first=encryptMobilePhone('0111234567');
  const second=encryptMobilePhone('0111234567');
  assert.notEqual(first,second);
  assert.equal(decryptMobilePhone(first),'0111234567');
  assert.equal(formatKoreanMobilePhone('0111234567'),'011-123-4567');
  assert.equal(formatKoreanMobilePhone('01012345678'),'010-1234-5678');
  assert.equal(getMobilePhoneLast4('0111234567'),'4567');
  const parts=first.split(':'); parts[3]=parts[3][0]==='A'?'B'+parts[3].slice(1):'A'+parts[3].slice(1);
  assert.throws(()=>decryptMobilePhone(parts.join(':')));
});

test('admin list decrypts valid numbers only and rejects incomplete suffix searches', async () => {
  const encrypted=encryptMobilePhone('01012345678');
  let searched;
  const service=new TossPosService({
    list:async filters => { searched=filters.search; return { items:[{idx:1,mobilePhoneEncrypted:encrypted,mobilePhoneLast4:'5678'},{idx:2,mobilePhoneEncrypted:encrypted,mobilePhoneLast4:'0000'}],total:2,page:1,pageSize:20 }; },
    counts:async () => [{status:'received',count:2}],
  },{});
  await assert.rejects(service.list({search:'567',page:'1'}));
  const report=await service.list({search:'5678',page:'1'});
  assert.equal(searched,'5678');
  assert.equal(report.items[0].mobilePhone,'010-1234-5678');
  assert.equal(report.items[1].mobilePhone,null);
  assert.equal('mobilePhoneEncrypted' in report.items[0],false);
});

test('bulk update rejects duplicate IDs and invalid statuses before repository write', async () => {
  let writes=0;
  const service=new TossPosService({ bulk:async () => { writes++; } }, { validOpeningRegion:async () => true });
  const row={idx:1,status:'transferred',expectedVersion:0};
  assert.throws(()=>service.bulk([row,row],'admin'));
  assert.throws(()=>service.bulk([{...row,status:'other'}],'admin'));
  assert.equal(writes,0);
  await service.bulk([row],'admin');
  assert.equal(writes,1);
});

test('landing policy gate, eligibility, validation and idempotent notification', async () => {
  const previousMode = process.env.NODE_ENV;
  const previousPolicy = process.env.LEGAL_DOCUMENTS_PUBLISHED;
  const landing = () => ({ requestId:randomUUID(), stage:'창업 준비 중', history:'잘 모르겠음', businessNumber:'0123456789', industry:'카페·디저트', contact:'홍길동', phone:'01012345678', memo:'문의', privacyConsent:true, thirdPartyConsent:true });
  let writes = 0;
  let notices = 0;
  let publishedContent = '게시된 개인정보처리방침';
  const service = new TossPosService({ createLanding: async () => { writes++; if (writes > 1) throw { code:'ER_DUP_ENTRY' }; return '2026-11-19 00:00:00'; } }, {}, { notifyNewLead: async () => { notices++; } }, { legalDocument: async () => ({ content:publishedContent, format:'html' }) });
  try {
    process.env.NODE_ENV = 'production';
    process.env.LEGAL_DOCUMENTS_PUBLISHED = 'false';
    await assert.rejects(service.submitLanding(landing(), 'Mozilla/5.0', 'test-policy'), /개인정보처리방침/);
    assert.equal(writes, 0);
    process.env.LEGAL_DOCUMENTS_PUBLISHED = 'true';
    publishedContent = '';
    await assert.rejects(service.submitLanding(landing(), 'Mozilla/5.0', 'test-empty-policy'), /개인정보처리방침/);
    assert.equal(writes, 0);
    publishedContent = '게시된 개인정보처리방침';
    const input = landing();
    await assert.rejects(service.submitLanding({ ...input, phone:'01012345' }, 'Mozilla/5.0', 'test-phone'), /휴대전화번호/);
    await assert.rejects(service.submitLanding({ ...input, businessNumber:'' }, 'Mozilla/5.0', 'test-business'), /사업자등록번호/);
    await assert.rejects(service.submitLanding({ ...input, privacyConsent:false }, 'Mozilla/5.0', 'test-consent'), /동의/);
    await assert.rejects(service.submitLanding({ ...input, history:'과거 또는 현재 가입 이력 있음' }, 'Mozilla/5.0', 'test-history'), /이용경험/);
    assert.deepEqual(await service.submitLanding(input, 'Mozilla/5.0', 'test-success'), { message:'상담 신청이 접수되었습니다.' });
    assert.deepEqual(await service.submitLanding(input, 'Mozilla/5.0', 'test-duplicate'), { message:'상담 신청이 접수되었습니다.' });
    assert.equal(notices, 1);
  } finally {
    if (previousMode === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previousMode;
    if (previousPolicy === undefined) delete process.env.LEGAL_DOCUMENTS_PUBLISHED; else process.env.LEGAL_DOCUMENTS_PUBLISHED = previousPolicy;
  }
});
